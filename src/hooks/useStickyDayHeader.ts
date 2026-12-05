import { useEffect, type RefObject } from "react";

// On a phone the header pins under the date strip while its day scrolls by. It is marked
// (data-stuck) while pinned, so the tiles fade as they slide under it instead of being cut off
// at its edge (CSS). It pins somewhere between the strip's bottom (--daynav-bottom, the bars shown)
// and the site's top bar (the bars slid away), moving with the scroll in between. One observer per
// end, each with its top edge 1px below that line: a header cut off at either is pinned.
export function useStickyDayHeader(headRef: RefObject<HTMLHeadingElement | null>) {
  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    let observers: IntersectionObserver[] = [];
    const watch = () => {
      observers.forEach((o) => o.disconnect());
      const shown = parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue("--daynav-bottom")) || 0;
      const bar = Math.max(0, document.querySelector(".mobile-topbar")?.getBoundingClientRect().bottom ?? 0);
      const cut = new Map<number, boolean>();
      observers = [...new Set([shown, bar])].map((line) => {
        const io = new IntersectionObserver((hits) => {
          const hit = hits[hits.length - 1];
          // Cut off at the top, not at the bottom of the screen.
          cut.set(line, !!hit && hit.isIntersecting && hit.intersectionRatio < 1 && hit.boundingClientRect.top < (hit.rootBounds?.top ?? line + 1));
          if ([...cut.values()].some(Boolean)) el.dataset.stuck = "";
          else delete el.dataset.stuck;
        }, { rootMargin: `${-(line + 1)}px 0px 0px 0px`, threshold: [0, 1] });
        io.observe(el);
        return io;
      });
    };
    watch();
    window.addEventListener("resize", watch);
    return () => {
      observers.forEach((o) => o.disconnect());
      window.removeEventListener("resize", watch);
    };
  }, [headRef]);
}
