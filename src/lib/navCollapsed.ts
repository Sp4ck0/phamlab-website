import { useSyncExternalStore } from "react";
import { readStored, subscribeStored, writeStored } from "./storedChoice";

// Per browser: whether the desktop left menu is shrunk to an icon strip. Phones have their own
// slide-out menu and ignore this. With no choice saved, a mid-size window starts with the strip.
const KEY = "phamlab.navCollapsed";
const MID_SIZE = "(max-width: 1100px)";

export function loadNavCollapsed(): boolean {
  const saved = readStored(KEY);
  return saved === null ? window.matchMedia(MID_SIZE).matches : saved === "1";
}

// Both answers are stored, so choosing the full menu holds in a mid-size window too.
export function saveNavCollapsed(collapsed: boolean) {
  writeStored(KEY, collapsed ? "1" : "0");
}

export function subscribeNavCollapsed(onChange: () => void) {
  const unsubscribe = subscribeStored(onChange);
  const midSize = window.matchMedia(MID_SIZE);
  midSize.addEventListener("change", onChange);
  return () => {
    unsubscribe();
    midSize.removeEventListener("change", onChange);
  };
}

export function useNavCollapsed(): boolean {
  return useSyncExternalStore(subscribeNavCollapsed, loadNavCollapsed, () => false);
}
