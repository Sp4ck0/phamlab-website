import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import { useAccessCode } from "../../hooks/useAccessCode";
import { useEditing } from "../../lib/editing";
import {
  activityGlow,
  bubblePosition,
  loadFollowAi,
  loadShowAiActivity,
  saveFollowAi,
  subscribeFollowAi,
} from "../../lib/followAi";

// Header shortcut for Settings → Follow AI edits (same per-browser setting, so the two stay in
// sync), colored when on. It glows green while an AI connected to this access is working, with a
// bubble under it saying what the AI is doing (Settings can turn the bubble off). It dims while
// following waits for the reader to finish editing.
export function AiButton() {
  const on = useSyncExternalStore(subscribeFollowAi, loadFollowAi);
  const { code } = useAccessCode();
  const activity = useQuery(api.mcpFocus.getActivity, code ? { code } : {});
  const seen = useRef<string | undefined>(undefined);
  const [glowUntil, setGlowUntil] = useState(0);

  useEffect(() => {
    if (activity === undefined) return; // still loading
    const next = activityGlow(seen.current, activity, Date.now());
    seen.current = next.seen;
    if (next.glowUntil !== null) setGlowUntil(next.glowUntil);
  }, [activity]);

  const working = glowUntil > Date.now();
  useEffect(() => {
    if (!working) return;
    const t = setTimeout(() => setGlowUntil(0), glowUntil - Date.now());
    return () => clearTimeout(t);
  }, [working, glowUntil]);

  // The bubble stays in the page once placed, so it can fade out with the glow.
  const showSetting = useSyncExternalStore(subscribeFollowAi, loadShowAiActivity);
  const showBubble = working && showSetting;
  const button = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<ReturnType<typeof bubblePosition>>(null);
  useLayoutEffect(() => {
    if (showBubble && button.current) setAt(bubblePosition(button.current.getBoundingClientRect(), window.innerWidth));
  }, [showBubble, activity]);

  const paused = useEditing() && on;
  const label = `Follow AI edits: ${paused ? "paused while you edit" : on ? "on" : "off"}${working ? " (an AI is working now)" : ""}`;
  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn btn-icon follow-ai-btn"
        aria-pressed={on}
        aria-label="Follow AI edits"
        title={label}
        data-working={working ? "true" : undefined}
        data-paused={paused ? "true" : undefined}
        onClick={() => saveFollowAi(!on)}
      >
        <span className="follow-ai-eyes" aria-hidden="true">
          👀
        </span>
      </button>
      {at &&
        createPortal(
          <div className="ai-activity" role="status" style={at} data-show={showBubble ? "true" : undefined}>
            <span className="ai-activity__text">{activity?.label ?? "Working"}</span>
            <span className="ai-activity__dots" aria-hidden="true">
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
          </div>,
          document.body
        )}
    </>
  );
}
