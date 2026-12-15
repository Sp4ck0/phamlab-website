import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { EDGE_PX, canSwipeFrom, settlesOpen, swipeAxis, swipeShift } from "../lib/navSwipe";

const SETTLE_MS = 280;
const EASE = "cubic-bezier(.32,.72,0,1)";

type Parts = {
  /** The page's content, which slides over to make room. */
  page: HTMLElement | null;
  nav: RefObject<HTMLElement | null>;
  backdrop: RefObject<HTMLElement | null>;
  button: RefObject<HTMLButtonElement | null>;
  /** The bottom bar, which moves with the page; not there for someone with nothing to open. */
  bar?: RefObject<HTMLElement | null>;
};

// Phones: the menu and the page move together, under the finger while it is down and eased to fully
// open or shut once it lifts. Positions are written straight to the elements, so a drag renders nothing.
// The page is only moved (and the page only marked, data-nav-moved) while the menu is not fully shut:
// a moved element is what its position:fixed children are placed against, so it must not stay that way.
export function useNavSwipe({ page, nav, backdrop, button, bar }: Parts, on: boolean, isOpen: boolean, setOpen: (open: boolean) => void) {
  const shift = useRef(0);
  const openRef = useRef(isOpen);
  const move = useRef<{ to: (x: number, animate: boolean) => void; settle: (open: boolean) => void } | null>(null);

  // Before the effect below that settles, so it has something to call.
  useLayoutEffect(() => {
    const pageEl = page, navEl = nav.current, dimEl = backdrop.current, buttonEl = button.current;
    if (!on || !pageEl || !navEl || !dimEl || !buttonEl) return;
    const root = document.documentElement;
    // Looked up each time: the bar comes once the trips and boards have loaded.
    const withPage = () => [pageEl, buttonEl, bar?.current].filter((el) => !!el);
    const all = () => [...withPage(), navEl, dimEl];
    const width = () => navEl.offsetWidth || 1;
    let done: ReturnType<typeof setTimeout> | undefined;

    const clear = () => {
      clearTimeout(done);
      for (const el of all()) for (const prop of ["translate", "transition", "opacity"]) el.style.removeProperty(prop);
      root.removeAttribute("data-nav-moved");
      shift.current = 0;
    };
    const to = (x: number, animate: boolean) => {
      clearTimeout(done);
      shift.current = x;
      root.setAttribute("data-nav-moved", "");
      for (const el of all()) el.style.transition = animate ? `translate ${SETTLE_MS}ms ${EASE}, opacity ${SETTLE_MS}ms ${EASE}` : "none";
      for (const el of withPage()) el.style.translate = `${x}px 0`;
      navEl.style.translate = `${x - width()}px 0`;
      dimEl.style.opacity = String(x / width());
    };
    const settle = (open: boolean) => {
      if (!open && !root.hasAttribute("data-nav-moved")) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      to(open ? width() : 0, !still);
      if (!open) {
        if (still) clear();
        else done = setTimeout(clear, SETTLE_MS + 40);
      }
    };
    move.current = { to, settle };

    let touch: { x: number; y: number; from: number; swiping: boolean; target: Element } | null = null;
    let trail: { x: number; t: number }[] = [];
    let frame = 0;
    let next = 0;

    const onStart = (e: TouchEvent) => {
      // A second finger is a pinch: let go of the menu where it was headed.
      if (e.touches.length !== 1) return onCancel();
      const { clientX: x, clientY: y } = e.touches[0];
      const target = e.target as Element;
      if (!openRef.current && (x < EDGE_PX || !canSwipeFrom(target, pageEl))) return;
      touch = { x, y, from: 0, swiping: false, target };
      trail = [{ x, t: e.timeStamp }];
    };
    const onMove = (e: TouchEvent) => {
      if (!touch) return;
      const { clientX: x, clientY: y } = e.touches[0];
      if (!touch.swiping) {
        const dx = x - touch.x;
        const axis = swipeAxis(dx, y - touch.y);
        if (!axis) return;
        // Up and down is a scroll; leftward has nothing to close when shut, and rightward nothing to
        // open when open; a tile picked up meanwhile is a drag.
        if (axis === "y" || (openRef.current ? dx > 0 : dx < 0) || touch.target.closest("[data-dragging]")) {
          touch = null;
          return;
        }
        // Caught mid-slide, it goes on from where it is on screen.
        const at = parseFloat(getComputedStyle(pageEl).translate);
        // From here on, so the first frame doesn't jump by the distance it took to tell.
        touch = { ...touch, x, from: Number.isFinite(at) ? at : shift.current, swiping: true };
      }
      trail = [...trail.filter((p) => e.timeStamp - p.t < 100), { x, t: e.timeStamp }];
      next = swipeShift(touch.from, x - touch.x, width());
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          to(next, false);
        });
    };
    const finish = (open: boolean) => {
      cancelAnimationFrame(frame);
      frame = 0;
      touch = null;
      // Opening or shutting settles through the isOpen effect; ending where it began, here.
      if (open === openRef.current) settle(open);
      else setOpen(open);
    };
    const onEnd = (e: TouchEvent) => {
      if (!touch?.swiping) {
        touch = null;
        return;
      }
      const first = trail[0];
      const last = trail[trail.length - 1];
      // A finger that stopped before lifting isn't a flick.
      const speed = last.t > first.t && e.timeStamp - last.t < 80 ? (last.x - first.x) / (last.t - first.t) : 0;
      finish(settlesOpen(next, width(), speed));
    };
    const onCancel = () => {
      if (touch?.swiping) finish(openRef.current);
      touch = null;
    };

    for (const el of [pageEl, navEl, dimEl]) {
      el.addEventListener("touchstart", onStart, { passive: true });
      el.addEventListener("touchmove", onMove, { passive: true });
      el.addEventListener("touchend", onEnd, { passive: true });
      el.addEventListener("touchcancel", onCancel, { passive: true });
    }
    // The menu is a share of the screen's width, so turning the phone resizes it.
    const onResize = () => {
      if (openRef.current) to(width(), false);
    };
    window.addEventListener("resize", onResize);
    return () => {
      for (const el of [pageEl, navEl, dimEl]) {
        el.removeEventListener("touchstart", onStart);
        el.removeEventListener("touchmove", onMove);
        el.removeEventListener("touchend", onEnd);
        el.removeEventListener("touchcancel", onCancel);
      }
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
      clear();
      move.current = null;
    };
  }, [on, page, nav, backdrop, button, bar, setOpen]);

  // What is off screen or behind the menu can't be reached by keyboard or screen reader.
  useLayoutEffect(() => {
    openRef.current = isOpen;
    const pageEl = page, navEl = nav.current;
    if (!on || !pageEl || !navEl) return;
    move.current?.settle(isOpen);
    pageEl.inert = isOpen;
    navEl.inert = !isOpen;
    return () => {
      pageEl.inert = false;
      navEl.inert = false;
    };
  }, [on, isOpen, page, nav]);

  // Focus goes into the menu with the reader and back to the button after; not on the first render.
  const was = useRef(false);
  useEffect(() => {
    if (!on || was.current === isOpen) return;
    was.current = isOpen;
    (isOpen ? nav.current : button.current)?.focus({ preventScroll: true });
  }, [on, isOpen, nav, button]);
}
