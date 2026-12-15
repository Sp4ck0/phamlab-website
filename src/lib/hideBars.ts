import { useEffect, type RefObject } from "react";
import { topLine } from "./topLine";

// Phones: the trip tabs and the date strip move with the reader's own scrolling, like a phone
// browser's address bar. "The top" below is the top of the screen, or the bottom of the offline bar.
//
// For it to be smooth, nothing here moves the bars frame by frame: the page's own scrolling does.
// - Shown, the bars are pinned (sticky) at the top, and the day header pins under them, all
//   in CSS.
// - When the reader scrolls down, the bars are "released": made position:relative with a fixed
//   offset that keeps them exactly where they are, so from then on they scroll away with the
//   content, at the same pace, on the browser's scrolling thread.
// - When the reader scrolls back up after they have gone, they are placed just above the screen,
//   so the same scrolling brings them back in. Once fully back they pin again.
// - If scrolling stops with them half shown, they ease to the nearer end.
// The only thing that follows the bars frame by frame, while they are released and partly on
// screen, is the pinned day header (a transform: no layout).

// A released bar's offset from where the page would put it: never upward (a bar near the top of the
// page that is still in its place stays there).
export function releaseOffset(screenTop: number, naturalTop: number): number {
  return Math.max(0, screenTop - naturalTop);
}

// Offsets that place the bars, stacked, with their bottom at `line` (just hidden above the
// top) or their top at `line` (`from: "top"`, fully shown). `bars` are their natural tops and heights.
export function stackOffsets(bars: { natural: number; height: number }[], line: number, from: "top" | "bottom"): number[] {
  const total = bars.reduce((h, b) => h + b.height, 0);
  let at = from === "top" ? line : line - total;
  return bars.map((b) => {
    const offset = releaseOffset(at, b.natural);
    at += b.height;
    return offset;
  });
}

// Where a half-shown pair of bars settles once scrolling stops: shown if at least half of them is.
export function settleShown(hiddenBy: number, height: number): boolean {
  return hiddenBy < height / 2;
}

// How far to move a day header whose top is at `top` (before any move)
// so it sits under the bars' bottom (`line`) instead, without leaving its day (`maxTop`).
export function headerOffset(top: number, line: number, maxTop: number): number {
  return Math.min(Math.max(top, line), maxTop) - top;
}

// The day scrubber (DayScrubber) sends this, with `active` true while it is being dragged.
export const SCRUBBER_EVENT = "day-scrubber";
// The offline bar opened or closed, so the top moved: the bars pin again from the new line.
export const BARS_MOVED_EVENT = "bars-moved";

const SETTLE_AFTER_MS = 120; // no scroll events for this long (and no finger down): scrolling has stopped
const SETTLE_MS = 180;
const MENU_BUTTON_PX = 50; // how far down the screen the floating menu button reaches (globals.css .navtoggle)

export function useScrollLinkedBars(page: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = page.current;
    if (!on || !el) return;
    const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The bars on screen, top to bottom (the date strip is only there on the Agenda tab).
    const bars = () => [...el.querySelectorAll<HTMLElement>(".trip-tabs-bar, .daynav-shell")].filter((b) => b.offsetParent !== null);
    let released = false;
    const offsets = new Map<HTMLElement, number>();
    const moved = new Map<HTMLElement, number>(); // day headers we have moved, by how much
    let lastY = window.scrollY;
    // Only the reader's own scrolling releases the bars: a jump to a day (after a tap) scrolls the
    // page too, and the bars should stay where the reader left them.
    let byHand = false;
    let touching = false;
    let frame = 0;
    let idle = 0;
    let tween = 0;
    // While the day scrubber is dragged the bars stay hidden, and stay hidden after it lets go: only
    // the reader scrolling back up by hand brings them back (the same path as after any scroll down).
    let scrubbing = false;

    // Each bar's pinned line and own margins, read while it is still pinned by CSS.
    const pinned = new Map<HTMLElement, { line: number; mb: number }>();
    const capture = (b: HTMLElement) => {
      if (pinned.has(b)) return;
      const cs = window.getComputedStyle(b);
      pinned.set(b, { line: parseFloat(cs.top) || 0, mb: parseFloat(cs.marginBottom) || 0 });
    };
    // A released bar sits `offset` below its place in the page: the empty spacer just before it
    // (.trip-bars-spacer) grows by that much, and an equal negative bottom margin keeps everything
    // after it where it was. (Not its own top margin: a sticky box can't be moved into its margins.)
    // It is sticky with only a bottom limit, set at its pinned line: scrolling up brings it back in
    // with the content, and the browser itself stops it at that line, on its scrolling thread, not a
    // frame late from here (which overshot and snapped back). A bar whose place is still lower down
    // the page gets no limit, or the browser would pull it up.
    const spacer = (b: HTMLElement) => {
      const s = b.previousElementSibling;
      return s instanceof HTMLElement && s.classList.contains("trip-bars-spacer") ? s : null;
    };
    const setOffset = (b: HTMLElement, offset: number, natural: number) => {
      const p = pinned.get(b);
      const s = spacer(b);
      if (!p || !s) return;
      offsets.set(b, offset);
      s.style.height = `${offset}px`;
      b.style.position = "sticky";
      b.style.top = "auto";
      b.style.marginBottom = `${p.mb - offset}px`;
      b.style.bottom = natural <= p.line + 0.5 ? `calc(100% - ${p.line + b.offsetHeight}px)` : "";
    };
    // Where a bar's place in the page is on screen now (with no offset and no limit).
    const naturalOf = (b: HTMLElement) => {
      const p = pinned.get(b);
      const s = spacer(b);
      if (s) s.style.height = "";
      b.style.position = "relative";
      b.style.top = "0px";
      b.style.bottom = "";
      if (p) b.style.marginBottom = `${p.mb}px`;
      return b.getBoundingClientRect().top;
    };
    const naturals = (list: HTMLElement[]) =>
      list.map((b) => {
        const offset = offsets.get(b) ?? 0;
        const natural = naturalOf(b);
        setOffset(b, offset, natural);
        return { b, natural, height: b.offsetHeight };
      });

    // Day headers: pinned by CSS at the top while the bars are released; each one up there is
    // moved down to sit under whatever is left of the bars.
    const placeHeaders = () => {
      const list = bars();
      const line = Math.max(topLine(), list.length ? list[list.length - 1].getBoundingClientRect().bottom : 0);
      // With the bars gone, the pinned day header is what the floating menu button sits on: it makes room (CSS).
      el.toggleAttribute("data-bars-away", released && line < topLine() + MENU_BUTTON_PX);
      const reads: [HTMLElement, number][] = [];
      for (const card of el.querySelectorAll<HTMLElement>(".day-card")) {
        const head = card.querySelector<HTMLElement>(":scope > .day-heading");
        if (!head) continue;
        const had = moved.get(head) ?? 0;
        const box = card.getBoundingClientRect();
        // A closed day is just its header: it never pins (CSS), so there is nothing to move.
        const closed = head.querySelector(".day-head-btn")?.getAttribute("aria-expanded") === "false";
        // Only phones pin the header (CSS); a tablet's stays in its card, so it is never moved (and one
        // moved before the window widened goes back: the timeline's resize runs this again).
        const pins = getComputedStyle(head).position === "sticky";
        if (!released || closed || !pins || box.bottom < 0 || box.top > line + 4) {
          if (had) reads.push([head, 0]);
          continue;
        }
        const h = head.getBoundingClientRect();
        const top = h.top - had;
        reads.push([head, headerOffset(top, line, box.bottom - 1 - h.height)]);
      }
      for (const [head, by] of reads) {
        if (Math.abs(by - (moved.get(head) ?? 0)) < 0.25) continue;
        if (by) moved.set(head, by);
        else moved.delete(head);
        head.style.transform = by ? `translateY(${by}px)` : "";
        // The space it was moved down from (up to the top), filled with the page's colour: when
        // the bars scroll away faster than this follows, that shows instead of the tiles behind.
        if (by) head.style.setProperty("--under-bars", `${by}px`);
        else head.style.removeProperty("--under-bars");
      }
    };

    // Released where they are on screen now. (Not "where they'd be had they moved with the scroll that
    // set this off": on a phone the page has already drawn that frame without them moving, so they'd
    // jump twice as far on the next one.)
    const release = () => {
      const list = bars();
      if (!list.length) return;
      list.forEach(capture);
      const at = list.map((b) => b.getBoundingClientRect().top);
      const naturalTops = list.map(naturalOf);
      list.forEach((b, i) => setOffset(b, releaseOffset(at[i], naturalTops[i]), naturalTops[i]));
      released = true;
      // The day headers now pin at the top (CSS), moved down under the bars by placeHeaders.
      el.style.setProperty("--pinned-top", `${topLine()}px`);
      placeHeaders();
    };
    const pin = () => {
      for (const b of bars()) {
        for (const prop of ["position", "top", "bottom", "marginBottom"] as const) b.style[prop] = "";
        const s = spacer(b);
        if (s) s.style.height = "";
      }
      offsets.clear();
      pinned.clear();
      released = false;
      el.style.removeProperty("--pinned-top");
      placeHeaders();
    };
    // Stack the bars with their bottom at the top (just hidden) or their top there (shown).
    const stack = (from: "top" | "bottom") => {
      const list = naturals(bars());
      stackOffsets(list, topLine(), from).forEach((offset, i) => setOffset(list[i].b, offset, list[i].natural));
    };
    const first = () => bars()[0];
    // How far the bars have gone up past the top: 0 = all shown, up to their height = gone.
    const hiddenBy = () => {
      const b = first();
      return b ? Math.max(0, topLine() - b.getBoundingClientRect().top) : 0;
    };
    const height = () => bars().reduce((h, b) => h + b.offsetHeight, 0);

    const stopTween = () => {
      cancelAnimationFrame(tween);
      tween = 0;
    };
    // Ease the released bars to fully shown (then pin them) or just hidden.
    const easeTo = (shown: boolean) => {
      stopTween();
      const list = naturals(bars());
      const to = stackOffsets(list, topLine(), shown ? "top" : "bottom");
      const from = list.map(({ b }) => offsets.get(b) ?? 0);
      const done = () => {
        if (shown) pin();
        else placeHeaders();
      };
      if (reduced()) {
        list.forEach(({ b, natural }, i) => setOffset(b, to[i], natural));
        done();
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / SETTLE_MS);
        const k = 1 - (1 - t) ** 3;
        list.forEach(({ b, natural }, i) => setOffset(b, from[i] + (to[i] - from[i]) * k, natural));
        placeHeaders();
        if (t < 1) tween = requestAnimationFrame(step);
        else {
          tween = 0;
          done();
        }
      };
      tween = requestAnimationFrame(step);
    };
    const settle = () => {
      if (touching || !released) return;
      const by = hiddenBy();
      const h = height();
      if (by > 0.5 && by < h - 0.5) easeTo(settleShown(by, h));
    };
    const settleLater = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(settle, SETTLE_AFTER_MS);
    };

    const measure = () => {
      frame = 0;
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      if (scrubbing) {
        stack("bottom");
        placeHeaders();
        return;
      }
      if (!released) {
        if (byHand && dy > 0 && y > 0) release();
      } else {
        // Scrolling back up after the bars have gone: put them just above, so they come back in.
        if (byHand && dy < 0 && hiddenBy() >= height() - 0.5) stack("bottom");
        // Fully back (or the page is back at its top): pinned again.
        const b = first();
        if (!b || b.getBoundingClientRect().top >= topLine() - 0.5) pin();
      }
      if (released || moved.size) placeHeaders();
      settleLater();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const onTouchStart = () => {
      byHand = true;
      touching = true;
      stopTween();
      window.clearTimeout(idle);
    };
    const onTouchEnd = () => {
      touching = false;
      settleLater(); // momentum scrolling keeps pushing this back until it stops
    };
    const hand = () => {
      byHand = true;
      stopTween();
    };
    const tap = () => { byHand = false; };
    const onScrubber = (e: Event) => {
      scrubbing = !!(e as CustomEvent<{ active: boolean }>).detail?.active;
      stopTween();
      window.clearTimeout(idle);
      if (scrubbing && !released) release();
      if (!released) return;
      // Hidden right away (also when it lets go), and the page's own bar logic
      // ignores this scrolling: it is not the reader scrolling by hand.
      stack("bottom");
      placeHeaders();
      byHand = false;
    };
    const onKey = (e: KeyboardEvent) => { if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key)) byHand = true; };
    // Keyboard focus reaching a bar brings them back, so you can see where you are.
    const onFocus = (e: FocusEvent) => {
      if (released && (e.target as Element | null)?.closest?.(".trip-tabs-bar, .daynav-shell")) {
        stopTween();
        pin();
      }
    };
    // A day opening or closing moves the headers without any scrolling.
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (released || moved.size) placeHeaders(); }) : undefined;
    const timeline = el.querySelector(".timeline");
    if (timeline) ro?.observe(timeline);

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    window.addEventListener("wheel", hand, { passive: true });
    window.addEventListener("click", tap, true);
    window.addEventListener(SCRUBBER_EVENT, onScrubber);
    window.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    // Released positions were captured under the old top line: start over from pinned.
    const onMoved = () => {
      stopTween();
      pin();
      // A drag on the day scrubber in progress keeps the bars away: hide them again from the new line.
      if (scrubbing) {
        // The strip is measured while pinned (DayNav), so let it before the bars are released again.
        window.dispatchEvent(new Event("resize"));
        release();
        stack("bottom");
        placeHeaders();
      }
    };
    window.addEventListener(BARS_MOVED_EVENT, onMoved);
    return () => {
      window.removeEventListener(BARS_MOVED_EVENT, onMoved);
      if (frame) cancelAnimationFrame(frame);
      stopTween();
      window.clearTimeout(idle);
      ro?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("wheel", hand);
      window.removeEventListener("click", tap, true);
      window.removeEventListener(SCRUBBER_EVENT, onScrubber);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
      pin();
    };
  }, [page, on]);
}
