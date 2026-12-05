// What the three AI features (follow edits, follow reads, the working glow) share.
import { useEffect, useRef } from "react";
import { newSignal } from "../lib/followAi";

// Calls `act` for each signal from the backend that arrives while the page is watching
// (newSignal). `signal` is undefined while loading and `key` tells one from the next. Turning
// `enabled` off forgets the baseline, so turning it on again replays nothing.
export function useNewSignal<T>(signal: T | null | undefined, key: (signal: T) => string, act: (signal: T) => void, enabled = true) {
  const seen = useRef<string | null | undefined>(undefined);
  // Read inside the effect, so a new callback each render doesn't re-run it.
  const fns = useRef({ key, act });
  fns.current = { key, act };

  useEffect(() => {
    if (!enabled) {
      seen.current = undefined;
      return;
    }
    if (signal === undefined) return; // still loading
    const next = newSignal(seen.current, signal === null ? null : fns.current.key(signal));
    seen.current = next.seen;
    if (next.act && signal !== null) fns.current.act(signal);
  }, [enabled, signal]);
}

// Ends a glow at `until` (this browser's clock); 0 = nothing is glowing.
export function useGlowEnd(until: number, end: () => void) {
  const endRef = useRef(end);
  endRef.current = end;
  useEffect(() => {
    if (!until) return;
    const timer = window.setTimeout(() => endRef.current(), until - Date.now());
    return () => window.clearTimeout(timer);
  }, [until]);
}
