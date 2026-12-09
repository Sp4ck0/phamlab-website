import { useEffect, useLayoutEffect, useRef } from "react";
import type { ItineraryRow } from "../../lib/itineraryState";
import { DOW, MON } from "../../lib/tripLogic";
import { scrollBehavior } from "../../lib/flash";

// The mouse wheel over the strip (see DayNav): wheel distance per day, the pause that ends a burst,
// and how long a smooth glide is assumed to still be under way.
const STEP_PX = 60, BURST_MS = 250, GLIDE_MS = 600;

// Scrolls the strip (not the page) so chip `i` sits second from the left: the day before it
// first, just right of the Today button. Then you can see where you came from and what's next.
function lineUp(n: HTMLElement, i: number, smooth: boolean) {
  const lead = n.querySelectorAll<HTMLElement>("[data-row]")[Math.max(0, i - 1)];
  if (!lead) return;
  const pad = parseFloat(n.style.scrollPaddingLeft) || 0;
  const left = n.scrollLeft + lead.getBoundingClientRect().left - n.getBoundingClientRect().left - pad;
  if (smooth && typeof n.scrollTo === "function") n.scrollTo({ left, behavior: scrollBehavior() });
  else n.scrollLeft = left;
}

// currentId: the day the reader is looking at (filled); todayId: today (outlined, labelled "Today").
// todayOpen: today's day is expanded. Once the reader is on it, the pinned button reads "Now".
// Either way it calls onNow: to the current time on today. The date chips call onJump (top of the day).
export function DayNav({ rows, todayId, currentId, todayOpen = false, onJump, onNow }: { rows: ItineraryRow[]; todayId?: string; currentId?: string; todayOpen?: boolean; onJump: (rowId: string) => void; onNow: (rowId: string) => void }) {
  const nav = useRef<HTMLElement>(null);
  // Chips snap to whole buttons after a swipe; they line up just right of the sticky
  // Today button, so none sits half under it.
  const jumpBtn = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const n = nav.current, j = jumpBtn.current;
    if (!n) return;
    const pad = () => { n.style.scrollPaddingLeft = j && j.offsetWidth ? `${j.offsetWidth + 6}px` : ""; };
    pad();
    window.addEventListener("resize", pad);
    return () => window.removeEventListener("resize", pad);
  }, [todayId]);
  // Open on today, with yesterday before it.
  useLayoutEffect(() => {
    const n = nav.current, i = rows.findIndex(r => r.id === todayId);
    if (n && i >= 0) lineUp(n, i, false);
    // Only when today changes, not on every edit to the days.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayId]);
  // Keep the day being looked at on the strip: when its chip is out of sight, line it up the same way.
  useEffect(() => {
    const n = nav.current, i = rows.findIndex(r => r.id === currentId);
    const chip = n?.querySelectorAll<HTMLElement>("[data-row]")[i];
    if (!n || !chip) return;
    const box = n.getBoundingClientRect(), c = chip.getBoundingClientRect();
    const pad = parseFloat(n.style.scrollPaddingLeft) || 0;
    if (c.left < box.left + pad - 1 || c.right > box.right + 1) lineUp(n, i, true);
    // Only when that day changes: an edit to the days shouldn't slide the strip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);
  // A mouse wheel sends vertical deltas, which a horizontal-only strip ignores. While the pointer is
  // over the bar, turn them into sideways scrolling: a glide of one day per notch (about 60px of
  // wheel), landing on a whole chip so the strip's snapping never fights it. Wheel turns less than
  // BURST_MS apart are one burst: a burst that started at either end scrolls the page as usual, but
  // one that moved the strip stops at the end, so the page only moves after a pause.
  // Native listener: React's onWheel is passive, so it couldn't preventDefault.
  const shell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = shell.current, n = nav.current;
    if (!s || !n) return;
    let last = 0, lastGlide = 0, acc = 0, target = 0, moved = false;
    // Where the strip rests with each chip first after the Today button (as lineUp), clamped and deduplicated.
    const stops = () => {
      const max = Math.max(0, n.scrollWidth - n.clientWidth);
      const pad = parseFloat(n.style.scrollPaddingLeft) || 0, box = n.getBoundingClientRect().left;
      const out: number[] = [];
      for (const c of n.querySelectorAll<HTMLElement>("[data-row]")) {
        const p = Math.min(max, Math.max(0, Math.round(n.scrollLeft + c.getBoundingClientRect().left - box - pad)));
        if (out[out.length - 1] !== p) out.push(p);
      }
      return out;
    };
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? n.clientWidth : 1);
      const now = Date.now();
      if (now - last > BURST_MS) {
        // A new burst starts from where the strip is, or from where the last glide is still heading.
        if (now - lastGlide > GLIDE_MS) target = n.scrollLeft;
        acc = 0;
        moved = false;
      }
      last = now;
      const at = stops();
      if (!at.length) return;
      let i = 0;
      at.forEach((p, k) => { if (Math.abs(p - target) < Math.abs(at[i] - target)) i = k; });
      const next = i + Math.sign(dy);
      if (next < 0 || next >= at.length) {
        if (moved) e.preventDefault();
        return;
      }
      e.preventDefault();
      moved = true;
      acc += dy;
      if (Math.abs(acc) < STEP_PX) return;
      acc = 0;
      target = at[next];
      lastGlide = now;
      if (typeof n.scrollTo === "function") n.scrollTo({ left: target, behavior: scrollBehavior() });
      else n.scrollLeft = target;
    };
    s.addEventListener("wheel", onWheel, { passive: false });
    return () => s.removeEventListener("wheel", onWheel);
  }, []);
  // Where the pinned strip ends on screen (--daynav-bottom), for a phone's day header to pin under it.
  // Measured while pinned: when the bars scroll away (hideBars.ts) its position is an offset instead.
  useEffect(() => {
    const s = shell.current;
    if (!s || typeof window.getComputedStyle !== "function") return;
    const root = document.documentElement;
    const set = () => {
      if (s.style.position) return;
      root.style.setProperty("--daynav-bottom", `${(parseFloat(window.getComputedStyle(s).top) || 0) + s.offsetHeight}px`);
    };
    set();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(set) : undefined;
    ro?.observe(s);
    window.addEventListener("resize", set);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", set);
      root.style.removeProperty("--daynav-bottom");
    };
  }, []);
  // The spacer before the strip: on a phone, hideBars.ts sizes it to move the strip while it scrolls away.
  return (
    <>
    <div className="trip-bars-spacer" aria-hidden="true" />
    <div className="daynav-shell" ref={shell}>
      <nav className="daynav" aria-label="Jump to itinerary day" ref={nav}>
        {/* Stays at the strip's left edge so now is one tap away from any day; on today it reads "Now".
            Both words sit in one spot, the other one hidden, so the button keeps its width. */}
        {todayId && (() => {
          const nowMode = todayOpen && currentId === todayId;
          return (
            <button
              type="button"
              className="daynav-jump"
              ref={jumpBtn}
              aria-label="Jump to the current time today"
              onClick={() => onNow(todayId)}
            >
              <span className={nowMode ? "daynav-jump-off" : undefined} aria-hidden={nowMode || undefined}>↩ Today</span>
              <span className={nowMode ? undefined : "daynav-jump-off"} aria-hidden={!nowMode || undefined}>↩ Now</span>
            </button>
          );
        })()}
        {rows.map(({ id, day: d }, i) => {
          const date = `${MON[d._d.getMonth()]} ${d._d.getDate()}`;
          const dow = DOW[d._d.getDay()];
          const today = id === todayId, current = id === currentId;
          // Chips: the weekday (or "Today") over the date. The day number is in the label and tooltip.
          return (
            <button
              type="button"
              key={id}
              data-row={id}
              className={[today && "daynav-today", current && "daynav-current"].filter(Boolean).join(" ") || undefined}
              aria-current={current ? "location" : today ? "date" : undefined}
              aria-label={`${today ? "Today, " : ""}Day ${i}, ${dow} ${date}`}
              title={`Day ${i}`}
              onClick={() => onJump(id)}
            >
              <span className="dn-dow">{today ? "Today" : dow}</span>
              <span className="dn-date">{date}</span>
            </button>
          );
        })}
      </nav>
    </div>
    </>
  );
}
