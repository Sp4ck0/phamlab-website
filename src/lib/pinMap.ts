import { useSyncExternalStore } from "react";
import { readStored, storedSwitch, subscribeStored, writeStored } from "./storedChoice";

const KEY = "phamlab.pinMap";

// Desktop only, per browser, off by default: whether the trip map stays pinned above the date
// strip while you scroll.
export const { load: loadPinMap, save: savePinMap } = storedSwitch(KEY, false);

export function usePinMap(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribeStored, loadPinMap, () => false), savePinMap];
}

// The pinned map's height, set by dragging the divider under it (desktop, per browser). None
// stored means the stylesheet's default. It stays at least a short strip, and never so tall that
// the date strip and some of the itinerary can't fit under it (.trip-map.is-sized says the same).
const HEIGHT_KEY = "phamlab.pinMapHeight";
export const MAP_MIN_H = 160;
const ROOM_BELOW_PX = 260;

export function clampMapHeight(h: number, viewport: number): number {
  return Math.round(Math.max(MAP_MIN_H, Math.min(h, viewport - ROOM_BELOW_PX)));
}

export function maxMapHeight(viewport: number): number {
  return clampMapHeight(Infinity, viewport);
}

export function loadPinMapHeight(): number | null {
  const h = Number(readStored(HEIGHT_KEY));
  return h > 0 ? h : null;
}

export function savePinMapHeight(h: number | null) {
  writeStored(HEIGHT_KEY, h ? String(h) : null, false);
}

// Wide desktop windows can pin the map at the side instead of on top: the itinerary on the left,
// the map filling the window's height on the right. Side is the default; "top" is stored when
// someone switches back. Narrower windows always pin on top (TripPage decides what's wide).
const LAYOUT_KEY = "phamlab.pinMapLayout";

export function loadPinMapSide(): boolean {
  return readStored(LAYOUT_KEY) !== "top";
}

export function savePinMapSide(side: boolean) {
  writeStored(LAYOUT_KEY, side ? null : "top");
}

export function usePinMapSide(): [boolean, (side: boolean) => void] {
  return [useSyncExternalStore(subscribeStored, loadPinMapSide, () => true), savePinMapSide];
}

// The side map's width, set by dragging the divider down its left edge. None stored means the
// stylesheet's default. It stays at least a narrow column, and never so wide that the side menu
// and a readable itinerary column can't fit beside it (.wrap:has(> .map-side) says the same).
const WIDTH_KEY = "phamlab.pinMapWidth";
export const MAP_MIN_W = 320;
const ROOM_LEFT_PX = 800;

export function clampMapWidth(w: number, viewport: number): number {
  return Math.round(Math.max(MAP_MIN_W, Math.min(w, viewport - ROOM_LEFT_PX)));
}

export function maxMapWidth(viewport: number): number {
  return clampMapWidth(Infinity, viewport);
}

export function loadPinMapWidth(): number | null {
  const w = Number(readStored(WIDTH_KEY));
  return w > 0 ? w : null;
}

export function savePinMapWidth(w: number | null) {
  writeStored(WIDTH_KEY, w ? String(w) : null, false);
}
