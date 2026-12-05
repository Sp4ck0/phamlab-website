import type { AiFocus, FocusTarget } from "../hooks/useAiFocus";

const EVENT = "phamlab:followAi";

// One of this browser's AI switches. Per browser: a shared access code means every device on
// it is the same "user" to the backend, so each device makes its own choice. Only the choice
// that isn't the default is stored. Storage can throw (private mode, blocked site data), which
// leaves the switch at its default.
function setting(key: string, byDefault: boolean) {
  return {
    load(): boolean {
      try {
        const stored = localStorage.getItem(key);
        return byDefault ? stored !== "0" : stored === "1";
      } catch {
        return byDefault;
      }
    },
    save(on: boolean) {
      try {
        if (on === byDefault) localStorage.removeItem(key);
        else localStorage.setItem(key, on ? "1" : "0");
      } catch {
        // ignore
      }
      window.dispatchEvent(new Event(EVENT));
    },
  };
}

// Follow AI edits: whether the page jumps to what the AI changes.
export const { load: loadFollowAi, save: saveFollowAi } = setting("phamlab.followAi", false);
// Whether the AI button also says what the AI is doing (the "thinking" bubble).
export const { load: loadShowAiActivity, save: saveShowAiActivity } = setting("phamlab.showAiActivity", true);
// Follow AI reads: day cards glow while the AI reads the trip. It never moves the page.
export const { load: loadFollowAiReads, save: saveFollowAiReads } = setting("phamlab.followAiReads", false);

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
  // The trip last read, for "Follow AI reads"; its nonce is new per read.
  lastRead?: { slug: string; nonce: string } | null;
} | null;

// The pointer for what the bubble is talking about, for the header button to go to when it turns
// following on (Settings doesn't). The nonce is new per tap, so tapping again goes there again.
export function activityFocus(activity: AiActivity | undefined, now: number): AiFocus | null {
  if (!activity?.slug || !activity.target) return null;
  return { slug: activity.slug, target: activity.target, nonce: `activity:${activity.startedAt}:${now}` };
}

// Which call, and whether it has ended: each change is a new signal (newSignal), which glows
// until activityGlowUntil.
export const activityKey = (activity: NonNullable<AiActivity>) => `${activity.startedAt}:${activity.endedAt}`;
export const activityGlowUntil = (activity: NonNullable<AiActivity>, now: number) =>
  now + (activity.endedAt === null ? GLOW_MAX_MS : GLOW_AFTER_MS);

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
