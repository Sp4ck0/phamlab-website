import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { pacedMs } from "./useChangeQueue";
import { useEditing } from "../lib/editing";
import type { Place } from "../lib/types";

export type FocusTarget =
  | { kind: "trip" }
  | { kind: "day"; date: string }
  | { kind: "actionItem"; id: string }
  // One tile (hotel, flight, activity) on a day; see lib/tileId.ts.
  | { kind: "tile"; date: string; tile: string }
  // Any task by its key (item:…, booking:…, plan:…); what a shared link points at.
  | { kind: "task"; key: string }
  | { kind: "board" }
  | { kind: "card"; id: string }
  // Places the AI marked on the trip's map for a while (mark_on_map); see TripPage.
  // `icon` (a lib/markIcons.ts name or one emoji) goes in each of the call's dots; a place's own
  // `icon` overrides it.
  | { kind: "mark"; places: (Place & { icon?: string })[]; icon?: string }
  // Remove all of those marks and answer with how many went (clear_map_markers); see TripPage.
  | { kind: "clearMarks" }
  // Move the trip's map to fit these places, adding no marks (show_on_map); see TripPage.
  | { kind: "mapView"; places: Place[] };

// Mirrors the backend's mcp_focus row (mcpFocus.ts getFocus). For the board
// and card targets, `slug` is the board's id.
export interface AiFocus {
  slug: string;
  target: FocusTarget;
  nonce: string;
}

// AI pointers queue up and are shown one at a time, in order: none replaces
// another, and the next waits until the page has finished with the one before.
// The one at the head is offered to the page (useAiFocus); the page `claim`s it
// while it plays, and `consume`s it when done, saying how long it should stay
// on screen first (shortened while others wait; see pacedMs).
// While the reader is editing something (lib/editing), the AI's pointers are not
// offered: they wait in line and are shown once the reader is done.

// The signal and the trip data arrive on separate subscriptions, so the signal
// can land before the day or item it points at; it waits this long for it.
const FOCUS_TTL_MS = 5000;

interface Entry {
  focus: AiFocus;
  /** From the AI (FollowAiEdits opens its page when its turn comes), not the reader's own link. */
  ai: boolean;
  state: "new" | "playing" | "leaving";
  /** How long a "leaving" entry stays on screen with nothing waiting, and since when. */
  linger: number;
  since: number;
}

interface Ctx {
  /** The pointer whose turn it is and that no page has taken yet. */
  focus: AiFocus | null;
  /** `focus`, if it came from the AI. */
  aiFocus: AiFocus | null;
  /** Every pointer no page has taken yet, in order. */
  queued: AiFocus[];
  // clear_map_markers isn't queued: it shows nothing, and the AI is waiting for the answer.
  clear: AiFocus | null;
  show: (focus: AiFocus) => void;
  enqueue: (focus: AiFocus) => void;
  claim: (nonce: string) => void;
  consume: (nonce: string, linger?: number) => void;
  redirect: (nonce: string, focus: AiFocus) => void;
  dropAi: () => void;
}

const FocusCtx = createContext<Ctx | null>(null);

const entry = (focus: AiFocus, ai: boolean): Entry => ({ focus, ai, state: "new", linger: 0, since: 0 });

// The day a day or tile pointer is at.
const dayOf = ({ slug, target }: AiFocus) => (target.kind === "day" || target.kind === "tile" ? `${slug}|${target.date}` : null);

export function AiFocusProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Entry[]>([]);
  const [clear, setClear] = useState<AiFocus | null>(null);

  const editing = useEditing();

  const head = queue[0];
  // The AI's next pointer waits for the reader to finish; their own links don't.
  const held = editing && head?.ai === true && head.state === "new";
  const waiting = head?.state === "leaving" ? queue.length - 1 : 0;
  useEffect(() => {
    // A page that took it says when it is done. One that is waiting for the reader doesn't run out.
    if (!head || head.state === "playing" || held) return;
    const ms = head.state === "new" ? FOCUS_TTL_MS : pacedMs(head.linger, waiting) - (Date.now() - head.since);
    const t = setTimeout(() => setQueue((q) => q.filter((e) => e !== head)), Math.max(0, ms));
    return () => clearTimeout(t);
  }, [head, waiting, held]);
  useEffect(() => {
    if (!clear) return;
    const t = setTimeout(() => setClear(null), FOCUS_TTL_MS);
    return () => clearTimeout(t);
  }, [clear]);

  // The reader's own pointer (a link, "Show in itinerary") goes first, ahead of the AI's.
  const show = useCallback((focus: AiFocus) => {
    setQueue((q) => [entry(focus, false), ...(q[0] && q[0].state !== "new" ? q.slice(1) : q)]);
  }, []);
  const enqueue = useCallback((focus: AiFocus) => {
    if (focus.target.kind === "clearMarks") {
      // Marks still waiting their turn go too.
      setQueue((q) => q.filter((e) => e.focus.target.kind !== "mark"));
      setClear(focus);
      return;
    }
    setQueue((q) => {
      // Two pointers at one day that are both still waiting are one visit.
      const day = dayOf(focus);
      const at = day ? q.findIndex((e) => e.state === "new" && dayOf(e.focus) === day) : -1;
      return at < 0 ? [...q, entry(focus, true)] : q.map((e, i) => (i === at ? entry(focus, true) : e));
    });
  }, []);
  const claim = useCallback((nonce: string) => {
    setQueue((q) => q.map((e): Entry => (e.focus.nonce === nonce ? { ...e, state: "playing" } : e)));
  }, []);
  const consume = useCallback((nonce: string, linger = 0) => {
    setClear((cur) => (cur?.nonce === nonce ? null : cur));
    setQueue((q) => {
      if (!q.some((e) => e.focus.nonce === nonce)) return q;
      if (!linger) return q.filter((e) => e.focus.nonce !== nonce);
      return q.map((e): Entry => (e.focus.nonce === nonce && e.state !== "leaving" ? { ...e, state: "leaving", linger, since: Date.now() } : e));
    });
  }, []);
  const redirect = useCallback((nonce: string, focus: AiFocus) => {
    setQueue((q) => q.map((e) => (e.focus.nonce === nonce ? entry(focus, false) : e)));
  }, []);
  const dropAi = useCallback(() => {
    setQueue((q) => (q.some((e) => e.ai) ? q.filter((e) => !e.ai) : q));
    setClear(null);
  }, []);

  const value = useMemo(() => {
    const offered = queue[0]?.state === "new" && !held ? queue[0] : null;
    return {
      focus: offered?.focus ?? null,
      aiFocus: offered?.ai ? offered.focus : null,
      queued: queue.filter((e) => e.state === "new").map((e) => e.focus),
      clear,
      show,
      enqueue,
      claim,
      consume,
      redirect,
      dropAi,
    };
  }, [queue, held, clear, show, enqueue, claim, consume, redirect, dropAi]);
  return <FocusCtx.Provider value={value}>{children}</FocusCtx.Provider>;
}

function useCtx() {
  const ctx = useContext(FocusCtx);
  if (!ctx) throw new Error("useAiFocus must be used within AiFocusProvider");
  return ctx;
}

export const useShowAiFocus = () => useCtx().show;
export const useRedirectAiFocus = () => useCtx().redirect;
/** For FollowAiEdits, which feeds the queue and opens each pointer's page in turn. */
export const useAiFocusFeed = () => {
  const { aiFocus, enqueue, consume, dropAi } = useCtx();
  return { aiFocus, enqueue, consume, dropAi };
};

/** The pointer whose turn it is, if it targets the trip on screen and is of this kind. */
export function useAiFocus<K extends FocusTarget["kind"]>(kind: K) {
  const { focus, clear, claim, consume } = useCtx();
  const { slug } = useParams();
  const next = kind === "clearMarks" ? clear : focus;
  const match = next && next.slug === slug && next.target.kind === kind ? next : null;
  return { focus: match as (AiFocus & { target: Extract<FocusTarget, { kind: K }> }) | null, claim, consume };
}

/** The pointers still waiting for the trip on screen. */
export function useQueuedAiFocus(): AiFocus[] {
  const { queued } = useCtx();
  const { slug } = useParams();
  return useMemo(() => queued.filter((f) => f.slug === slug), [queued, slug]);
}

/** The pending card focus, if it targets the board on screen. */
export function useAiCardFocus() {
  const { focus, consume } = useCtx();
  const { boardId } = useParams();
  const match = focus && focus.slug === boardId && focus.target.kind === "card" ? focus : null;
  return { focus: match as (AiFocus & { target: Extract<FocusTarget, { kind: "card" }> }) | null, consume };
}
