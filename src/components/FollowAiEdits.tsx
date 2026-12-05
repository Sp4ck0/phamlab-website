import { useEffect, useRef, useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { useAccessCode } from "../hooks/useAccessCode";
import { useAiFocusFeed } from "../hooks/useAiFocus";
import { claimActiveTab, isActiveTab, releaseActiveTab } from "../lib/activeTab";
import { BLINK_MS, scrollBehavior } from "../lib/flash";
import { loadFollowAi, newSignal, subscribeFollowAi } from "../lib/followAi";

// When the AI edits a trip or a board through the MCP, the backend records
// where to look (mcpFocus.ts). If this device opted in (Settings → Follow AI
// edits) and this is the tab used most recently, line the pointer up behind any
// still being shown (useAiFocus). When its turn comes, open the trip (or board);
// the page that renders the day, action item or card takes it from there
// (DetailedView, ActionItems, KanbanPage). Renders nothing.
export function FollowAiEdits() {
  const enabled = useSyncExternalStore(subscribeFollowAi, loadFollowAi);
  const { code } = useAccessCode();
  const focus = useQuery(api.mcpFocus.getFocus, enabled ? (code ? { code } : {}) : "skip");
  const { aiFocus, enqueue, consume, dropAi } = useAiFocusFeed();
  const navigate = useNavigate();
  // Read inside the effect without making a route change re-run it.
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  // undefined = no baseline yet. The first value after turning this on is only
  // a baseline, so an old signal is never replayed on load or on enabling.
  const seen = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!enabled) return;
    claimActiveTab();
    const claim = () => document.visibilityState === "visible" && claimActiveTab();
    window.addEventListener("focus", claimActiveTab);
    document.addEventListener("visibilitychange", claim);
    window.addEventListener("pagehide", releaseActiveTab);
    return () => {
      window.removeEventListener("focus", claimActiveTab);
      document.removeEventListener("visibilitychange", claim);
      window.removeEventListener("pagehide", releaseActiveTab);
      releaseActiveTab();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      seen.current = undefined;
      dropAi();
      return;
    }
    if (focus === undefined) return; // still loading
    const next = newSignal(seen.current, focus?.nonce ?? null);
    seen.current = next.seen;
    if (!next.act || !focus) return;
    if (!isActiveTab()) return;
    // Clearing marks only concerns a map already open on that trip; a newly opened one has none.
    // Elsewhere it does nothing, so clear_map_markers hears that no map answered.
    if (focus.target.kind === "clearMarks" && pathRef.current !== `/trip/${focus.slug}`) return;
    enqueue(focus);
  }, [enabled, focus, enqueue, dropAi]);

  // Each pointer opens its page once, so a reader who then goes elsewhere isn't pulled back.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!aiFocus || opened.current === aiFocus.nonce) return;
    opened.current = aiFocus.nonce;
    const { slug, target, nonce } = aiFocus;
    // A board or card: open the board; the board page opens the card itself.
    const board = target.kind === "board" || target.kind === "card";
    const path = board ? `/kanban/${slug}` : `/trip/${slug}`;
    const there = pathRef.current === path;
    if (!there) navigate(path);
    // A fresh trip page already starts at its top; on the page, go back up.
    if (target.kind === "trip" && there) window.scrollTo({ top: 0, behavior: scrollBehavior() });
    if (target.kind === "trip" || target.kind === "board") consume(nonce, BLINK_MS);
  }, [aiFocus, consume, navigate]);

  return null;
}
