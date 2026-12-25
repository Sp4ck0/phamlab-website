import { useEffect, useLayoutEffect, type RefObject } from 'react';
import { scrollPane } from '../lib/keepTypingInView';

interface Options {
  /** A border-box textarea with borders: scrollHeight leaves them out. */
  borders?: boolean;
  /** Hide the scrollbar until the CSS max-height is reached. */
  toggleOverflow?: boolean;
  /** An empty box goes back to its natural height. */
  emptyIsAuto?: boolean;
  /** Grow before the first paint. Not for a box inside a dialog that isn't showing yet. */
  beforePaint?: boolean;
}

/** Grows a textarea to fit its text, up to its CSS max-height. */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: unknown, options: Options = {}) {
  const { borders, toggleOverflow, emptyIsAuto, beforePaint } = options;
  const useGrowEffect = beforePaint ? useLayoutEffect : useEffect;

  useGrowEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pane = scrollPane(el);
    const top = pane.scrollTop;
    el.style.height = 'auto';
    if (!emptyIsAuto || value) {
      el.style.height = `${el.scrollHeight + (borders ? el.offsetHeight - el.clientHeight : 0)}px`;
    }
    if (toggleOverflow) el.style.overflowY = el.scrollHeight > el.clientHeight ? 'auto' : 'hidden';
    // Collapsing to measure can shorten the pane enough to move it; put it back.
    if (pane.scrollTop !== top) pane.scrollTop = top;
  }, [value]);
}
