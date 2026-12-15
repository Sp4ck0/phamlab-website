// When the phone's bottom bar steps aside: scrolling down hides it, scrolling back up brings it back.
// Small wobbles change nothing, so it takes a little travel in one direction.
const HIDE_PX = 24;
const SHOW_PX = 12;
const TOP_PX = 8;

/** `travel` is how far the page has gone in its current direction, down positive. */
export type BarScroll = { away: boolean; top: number; travel: number };

export function barAfterScroll(was: BarScroll, top: number): BarScroll {
  // At the top (or pulled past it) there is nothing to make room for.
  if (top <= TOP_PX) return { away: false, top, travel: 0 };
  const by = top - was.top;
  const travel = by * was.travel < 0 ? by : was.travel + by;
  return { away: travel > HIDE_PX ? true : travel < -SHOW_PX ? false : was.away, top, travel };
}

/** The page a section's button opens: the one last visited there if it is still open to you, else the first. */
export function lastOrFirst(paths: string[], last: string | undefined): string | undefined {
  return last !== undefined && paths.includes(last) ? last : paths[0];
}
