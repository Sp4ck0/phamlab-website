import type { AiFocus, FocusTarget } from "../hooks/useAiFocus";

const KEY = "phamlab.followAi";
const EVENT = "phamlab:followAi";

// Per browser, off by default: a shared access code means every device on it
// is the same "user" to the backend, so whether a page jumps when the AI edits
// something is each device's own choice. Storage can throw (private mode,
// blocked site data) — that just leaves it off.
export function loadFollowAi(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function saveFollowAi(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT));
}

// Whether the AI button also says what the AI is doing (the "thinking" bubble). Per browser,
// on by default, so only "off" is stored.
const SHOW_KEY = "phamlab.showAiActivity";

export function loadShowAiActivity(): boolean {
  try {
    return localStorage.getItem(SHOW_KEY) !== "0";
  } catch {
    return true;
  }
}

export function saveShowAiActivity(on: boolean) {
  try {
    if (on) localStorage.removeItem(SHOW_KEY);
    else localStorage.setItem(SHOW_KEY, "0");
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT));
}

// Whether day cards glow while the AI reads the trip. Per browser, off by default, and its own
// switch: it never moves the page, unlike following edits.
const READS_KEY = "phamlab.followAiReads";

export function loadFollowAiReads(): boolean {
  try {
    return localStorage.getItem(READS_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveFollowAiReads(on: boolean) {
  try {
    if (on) localStorage.setItem(READS_KEY, "1");
    else localStorage.removeItem(READS_KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT));
}

// One sweep of the reading glow; matches --read-glow-speed in globals.css.
export const READ_SWEEP_MS = 2600;

// When a glow that began at `startedAt` should stop, given a read arrived `now`: at least two
// sweeps later, and on a sweep boundary, so the light is never cut off halfway across a card.
export function readGlowUntil(startedAt: number, now: number): number {
  return startedAt + (Math.ceil((now - startedAt) / READ_SWEEP_MS) + 2) * READ_SWEEP_MS;
}

// For useSyncExternalStore: `storage` covers other tabs, EVENT this one.
export function subscribeFollowAi(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

// Whether a signal from the backend is one to act on, and the nonce to remember. `seen` is
// undefined until the first value arrives, which is only a baseline: a signal left from before
// a reload (or before turning this on) is never replayed, so the AI's marks don't come back.
export function newSignal(seen: string | null | undefined, nonce: string | null): { seen: string | null | undefined; act: boolean } {
  if (seen === undefined) return { seen: nonce, act: false };
  if (nonce === null || nonce === seen) return { seen, act: false };
  return { seen: nonce, act: true };
}

// The header's AI button glows green while an AI connected to this access is calling a tool
// (mcpFocus.getActivity), and for a moment after: most calls finish too fast to see. Timed by
// this browser's clock from when a change arrives, so a clock that disagrees with the server's
// can't hide it. Like newSignal, the first value is only a baseline: a call from before the
// page loaded doesn't glow. A call that never reports its end stops glowing after a minute.
export const GLOW_AFTER_MS = 4000;
export const GLOW_MAX_MS = 60000;

export type AiActivity = {
  startedAt: number;
  endedAt: number | null;
  label?: string | null;
  // Where the call is (a trip's slug or a board's id, and what in it); unset if nowhere in particular.
  slug?: string | null;
  target?: FocusTarget | null;
} | null;

// The pointer for what the bubble is talking about, for the header button to go to when it turns
// following on (Settings doesn't). The nonce is new per tap, so tapping again goes there again.
export function activityFocus(activity: AiActivity | undefined, now: number): AiFocus | null {
  if (!activity?.slug || !activity.target) return null;
  return { slug: activity.slug, target: activity.target, nonce: `activity:${activity.startedAt}:${now}` };
}

export function activityGlow(
  seen: string | undefined,
  activity: AiActivity,
  now: number
): { seen: string; glowUntil: number | null } {
  const key = activity ? `${activity.startedAt}:${activity.endedAt}` : "none";
  if (seen === undefined || key === seen || !activity) return { seen: key, glowUntil: null };
  return { seen: key, glowUntil: now + (activity.endedAt === null ? GLOW_MAX_MS : GLOW_AFTER_MS) };
}

// Where the thinking bubble goes: just under the button, lined up with whichever of its sides
// keeps the bubble on screen. Null for a button that isn't shown (the header is in the page
// twice, once for phones and once for the side menu).
export function bubblePosition(
  button: { left: number; right: number; bottom: number; width: number },
  viewportWidth: number
): { top: number; left: number } | { top: number; right: number } | null {
  if (!button.width) return null;
  const top = button.bottom + 8; // clears the phone's top bar, which is layered above the bubble
  return button.left < viewportWidth / 2
    ? { top, left: Math.max(8, button.left) }
    : { top, right: Math.max(8, viewportWidth - button.right) };
}
