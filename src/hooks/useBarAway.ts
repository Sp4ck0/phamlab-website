import { useEffect, useState } from "react";
import { barAfterScroll, type BarScroll } from "../lib/barScroll";

// Whether the bottom bar is out of the way, from the reader's own scrolling of the page. A jump (a trip
// opening on today, a tapped date) is not the reader scrolling, so it changes nothing. On a board only the
// lanes scroll, above the bar, so it stays. `page` is the page's path: the bar is back on every new page.
export function useBarAway(page: string): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    setAway(false);
    let byHand = false;
    let at: BarScroll = { away: false, top: window.scrollY, travel: 0 };
    const hand = () => { byHand = true; };
    const tap = () => { byHand = false; };
    const onScroll = () => {
      at = byHand ? barAfterScroll(at, window.scrollY) : { ...at, top: window.scrollY, travel: 0 };
      setAway(at.away);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("touchmove", hand, { passive: true });
    window.addEventListener("wheel", hand, { passive: true });
    window.addEventListener("click", tap, true);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("touchmove", hand);
      window.removeEventListener("wheel", hand);
      window.removeEventListener("click", tap, true);
    };
  }, [page]);
  return away;
}
