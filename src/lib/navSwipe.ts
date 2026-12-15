// The arithmetic of swiping the phone menu open and closed (useNavSwipe does the moving).

// The browser's own "back" swipe starts at the very edge, and a page can't turn it off: leave it that strip.
export const EDGE_PX = 24;
// How far a finger goes before the touch counts as a swipe or a scroll.
const SLOP_PX = 10;
// Sideways has to clearly win over up and down, or a sloppy scroll would drag the menu in.
const SIDEWAYS = 1.5;
// A flick this fast (px per ms) decides by its direction alone, however short it was.
const FLICK = 0.35;

/** What a touch that has moved by (dx, dy) is: sideways, up and down, or too short to say (null). */
export function swipeAxis(dx: number, dy: number): "x" | "y" | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP_PX) return null;
  return Math.abs(dx) > Math.abs(dy) * SIDEWAYS ? "x" : "y";
}

/** How far the page is moved over: where it was plus the finger's travel, between shut and fully open. */
export function swipeShift(from: number, dx: number, width: number): number {
  return Math.min(width, Math.max(0, from + dx));
}

/** Whether the menu ends up open once the finger lifts. `velocity` is px per ms, rightward positive. */
export function settlesOpen(shift: number, width: number, velocity: number): boolean {
  if (Math.abs(velocity) >= FLICK) return velocity > 0;
  return shift > width / 2;
}

// Things with sideways gestures of their own, or that a swipe shouldn't take a touch from.
// `data-nav-swipe="off"` opts any element out (a board's lanes, other than the first).
const OWN_GESTURE =
  'input, textarea, select, [contenteditable="true"], dialog, [role="dialog"], [role="slider"], .trip-map, .day-scrubber, .map-divider, .drawer, [data-dragging], [data-nav-swipe="off"]';

/** Whether a touch starting on `target` may open the menu. */
export function canSwipeFrom(target: Element, page: Element): boolean {
  if (target.closest(OWN_GESTURE)) return false;
  for (let el: Element | null = target; el && el !== page; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return false;
  }
  return true;
}
