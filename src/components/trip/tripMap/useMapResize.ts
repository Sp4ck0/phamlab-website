import { useEffect, useState, type RefObject } from "react";
import { clampMapHeight, clampMapWidth, loadPinMapHeight, loadPinMapWidth, savePinMapHeight, savePinMapWidth } from "../../../lib/pinMap";

// The pinned map's size, and the divider that changes it.
export function useMapResize(mapRef: RefObject<HTMLDivElement | null>, side: boolean) {
  // Pinned: the height dragged to with the divider under the map (null: the stylesheet's).
  const [mapHeight, setMapHeight] = useState(loadPinMapHeight);
  // Pinned at the side: the width dragged to (null: the stylesheet's).
  const [mapWidth, setMapWidth] = useState(loadPinMapWidth);

  // At the side, the width is a variable on the page root, since the page's own column makes room
  // for it too (.wrap:has(> .map-side)). Unset, the stylesheet's default applies.
  useEffect(() => {
    const root = document.documentElement;
    if (!side || !mapWidth) return;
    root.style.setProperty("--side-map-w", `${mapWidth}px`);
    return () => {
      root.style.removeProperty("--side-map-w");
    };
  }, [side, mapWidth]);

  // The divider under the pinned map: drag it, or use the arrow keys, to make the map taller or
  // shorter; double-click goes back to the default. While dragging, only the map's own style changes.
  // At the side, it runs down the map's left edge and sets the width the same way.
  function sizeMap(h: number | null) {
    setMapHeight(h);
    savePinMapHeight(h);
  }
  function widenMap(w: number | null) {
    setMapWidth(w);
    savePinMapWidth(w);
  }
  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    const el = mapRef.current;
    if (!el || e.button !== 0) return;
    if (side) return startWiden(e);
    e.preventDefault();
    const handle = e.currentTarget;
    const startY = e.clientY;
    const startH = el.offsetHeight;
    let h = startH;
    const move = (ev: PointerEvent) => {
      h = clampMapHeight(startH + ev.clientY - startY, window.innerHeight);
      el.style.height = `${h}px`;
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      handle.classList.remove("is-dragging");
      if (h !== startH) sizeMap(h);
    };
    handle.setPointerCapture(e.pointerId);
    handle.classList.add("is-dragging");
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }
  // The section is the map's column: dragging left widens it.
  function startWiden(e: React.PointerEvent<HTMLDivElement>) {
    const col = e.currentTarget.closest("section");
    if (!col) return;
    e.preventDefault();
    const root = document.documentElement;
    const handle = e.currentTarget;
    const startX = e.clientX;
    const startW = col.offsetWidth;
    let w = startW;
    const move = (ev: PointerEvent) => {
      w = clampMapWidth(startW - (ev.clientX - startX), window.innerWidth);
      root.style.setProperty("--side-map-w", `${w}px`);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      handle.classList.remove("is-dragging");
      if (w !== startW) widenMap(w);
      else if (!mapWidth) root.style.removeProperty("--side-map-w");
    };
    handle.setPointerCapture(e.pointerId);
    handle.classList.add("is-dragging");
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }
  function resizeByKey(e: React.KeyboardEvent<HTMLDivElement>) {
    if (side) {
      const step = e.key === "ArrowLeft" ? 24 : e.key === "ArrowRight" ? -24 : 0;
      const col = e.currentTarget.closest("section");
      if (!step || !col) return;
      e.preventDefault();
      widenMap(clampMapWidth(col.offsetWidth + step, window.innerWidth));
      return;
    }
    const step = e.key === "ArrowUp" ? -24 : e.key === "ArrowDown" ? 24 : 0;
    const el = mapRef.current;
    if (!step || !el) return;
    e.preventDefault();
    sizeMap(clampMapHeight(el.offsetHeight + step, window.innerHeight));
  }

  return { mapHeight, mapWidth, sizeMap, widenMap, startResize, resizeByKey };
}
