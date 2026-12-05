// "Distances" and its units, per browser: location belongs to a device, and an access code can be
// shared by several. The position itself is only held in memory, never saved or sent anywhere.
import { useCallback, useSyncExternalStore } from "react";
import type { DistanceUnit, LatLng } from "./distance";

const KEY = "phamlab.distances";
const UNIT_KEY = "phamlab.distanceUnit";
const EVENT = "phamlab:distances";

// Storage can throw (private mode, blocked site data) — that just leaves the defaults.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT));
}

export const loadDistances = () => read(KEY) === "1";
export const saveDistances = (on: boolean) => write(KEY, on ? "1" : null);

export function loadDistanceUnit(): DistanceUnit {
  const saved = read(UNIT_KEY);
  if (saved === "mi" || saved === "km") return saved;
  return typeof navigator !== "undefined" && navigator.language === "en-US" ? "mi" : "km";
}
export const saveDistanceUnit = (unit: DistanceUnit) => write(UNIT_KEY, unit);

function subscribeSettings(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

// The server snapshots are for rendering outside a browser (the tests).
export const useDistancesOn = () => useSyncExternalStore(subscribeSettings, loadDistances, () => false);
export const useDistanceUnit = () => useSyncExternalStore(subscribeSettings, loadDistanceUnit, loadDistanceUnit);

export interface MyLocation {
  status: "off" | "asking" | "ok" | "denied" | "unavailable";
  pos: LatLng | null;
}

const OFF: MyLocation = { status: "off", pos: null };

// One watch shared by everything on the page, running only while something is listening and the
// page is visible.
let current: MyLocation = OFF;
let watch: number | null = null;
const listeners = new Set<() => void>();

function publish(next: MyLocation) {
  current = next;
  listeners.forEach((l) => l());
}

function stop() {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
}

function start() {
  if (watch !== null || document.visibilityState === "hidden") return;
  if (!navigator.geolocation) return publish({ status: "unavailable", pos: null });
  if (!current.pos) publish({ status: "asking", pos: null });
  watch = navigator.geolocation.watchPosition(
    (p) => publish({ status: "ok", pos: { lat: p.coords.latitude, lng: p.coords.longitude } }),
    (err) => {
      if (err.code === err.PERMISSION_DENIED) publish({ status: "denied", pos: null });
      // A passing failure keeps the last position.
      else if (!current.pos) publish({ status: "unavailable", pos: null });
    },
    { enableHighAccuracy: false, maximumAge: 60_000 }
  );
}

const onVisibility = () => (document.visibilityState === "hidden" ? stop() : start());

function subscribeLocation(onChange: () => void) {
  listeners.add(onChange);
  if (listeners.size === 1) document.addEventListener("visibilitychange", onVisibility);
  start();
  return () => {
    listeners.delete(onChange);
    if (listeners.size) return;
    document.removeEventListener("visibilitychange", onVisibility);
    stop();
    current = OFF;
  };
}

const never = () => () => {};

/** Where this device is, watched only while `wanted` (the caller needs it and Distances is on). */
export function useMyLocation(wanted: boolean): MyLocation {
  const subscribe = useCallback((onChange: () => void) => (wanted ? subscribeLocation(onChange) : never()), [wanted]);
  return useSyncExternalStore(subscribe, () => (wanted ? current : OFF), () => OFF);
}
