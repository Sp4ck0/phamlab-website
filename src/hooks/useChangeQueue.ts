import { useEffect, useRef, useState } from "react";

// Plays a list of steps one at a time (an AI edit's changes, see DetailedView).
// `play(i, left, done)` runs step i, with `left` steps still to play (this one
// included), and calls `done` when it is over; it may return a cancel function.
// A new `key` starts a new list from its first step, cancelling whatever was
// playing (what was left of the old list is simply shown as it ends up). After
// the last step `onEnd` runs.

// How long a playback lasts with `backlog` things waiting behind it: the full
// `base` with none, quicker with each one, so it catches up and then slows back
// down. Never below MIN_MS, and nothing is skipped.
const MIN_MS = 250;
export const pacedMs = (base: number, backlog: number) => Math.max(MIN_MS, Math.round(base * 0.6 ** backlog));

export function useChangeQueue(
  key: string | null,
  count: number,
  play: (i: number, left: number, done: () => void) => (() => void) | void,
  onEnd: () => void
): number {
  const [at, setAt] = useState<{ key: string | null; i: number }>({ key, i: 0 });
  const i = at.key === key ? at.i : 0;
  const playRef = useRef(play);
  const endRef = useRef(onEnd);
  useEffect(() => {
    playRef.current = play;
    endRef.current = onEnd;
  });

  useEffect(() => {
    if (key === null) return;
    if (i >= count) {
      endRef.current();
      return;
    }
    let over = false;
    const done = () => {
      if (over) return;
      over = true;
      setAt({ key, i: i + 1 });
    };
    const cancel = playRef.current(i, count - i, done);
    return () => {
      over = true;
      cancel?.();
    };
  }, [key, i, count]);

  return key === null ? -1 : i;
}
