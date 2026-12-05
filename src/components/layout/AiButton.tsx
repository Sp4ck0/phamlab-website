import { useSyncExternalStore } from "react";
import { useAiWorking } from "../../hooks/useAiWorking";
import { useEditing } from "../../lib/editing";
import { loadFollowAi, saveFollowAi, subscribeFollowAi } from "../../lib/followAi";

// Header shortcut for Settings → Follow AI edits (same per-browser setting, so the two stay in
// sync), colored when on. It glows green while an AI connected to this access is working, and
// dims while following waits for the reader to finish editing.
export function AiButton() {
  const on = useSyncExternalStore(subscribeFollowAi, loadFollowAi);
  const working = useAiWorking();

  const paused = useEditing() && on;
  const label = `Follow AI edits: ${paused ? "paused while you edit" : on ? "on" : "off"}${working ? " (an AI is working now)" : ""}`;
  return (
    <button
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
  );
}
