// "Distances" and its units, per browser: location belongs to a device, and an access code can be
// shared by several. The position itself is only held in memory, never saved or sent anywhere.
import { useCallback, useSyncExternalStore } from "react";
import type { DistanceUnit, LatLng } from "./distance";
import { readStored, storedSwitch, subscribeStored, writeStored } from "./storedChoice";

const KEY = "phamlab.distances";
const UNIT_KEY = "phamlab.distanceUnit";

export const { load: loadDistances, save: saveDistances } = storedSwitch(KEY, false);

export function loadDistanceUnit(): DistanceUnit {
  const saved = readStored(UNIT_KEY);
  if (saved === "mi" || saved === "km") return saved;
  return typeof navigator !== "undefined" && navigator.language === "en-US" ? "mi" : "km";
}
export const saveDistanceUnit = (unit: DistanceUnit) => writeStored(UNIT_KEY, unit);

// The server snapshots are for rendering outside a browser (the tests).
export const useDistancesOn = () => useSyncExternalStore(subscribeStored, loadDistances, () => false);
export const useDistanceUnit = () => useSyncExternalStore(subscribeStored, loadDistanceUnit, loadDistanceUnit);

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
