import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { useAccessCode } from "../../hooks/useAccessCode";
import { HeaderPopover } from "./HeaderPopover";

import { TOPIC_EVENTS, type NotifyKind as Kind } from "../../lib/notifyTopics";

// Typed by hand: Convex infers the notifications query results as `any` (see
// NotificationChannels).
function useSubscribedEvents(kind: Kind, targetId: string) {
  const { code } = useAccessCode();
  const args = code ? { code } : {};
  const subs = useQuery(api.notifications.listSubscriptions, args) as
    | { kind: Kind; targetId: string; events: string[] }[]
    | null
    | undefined;
  return { args, current: subs?.find((s) => s.kind === kind && s.targetId === targetId)?.events ?? [] };
}

function useToggleEvent(kind: Kind, targetId: string) {
  const { args, current } = useSubscribedEvents(kind, targetId);
  const save = useMutation(api.notifications.setSubscription);
  const [error, setError] = useState("");

  async function toggle(id: string) {
    const events = current.includes(id) ? current.filter((e) => e !== id) : [...current, id];
    setError("");
    try {
      await save({ ...args, kind, targetId, events });
    } catch {
      setError("Couldn't save that");
    }
  }
  return { current, error, toggle };
}

// The event checkboxes for one thing you can subscribe to.
export function NotifyOptions({ kind, targetId }: { kind: Kind; targetId: string }) {
  const { current, error, toggle } = useToggleEvent(kind, targetId);
  return (
    <>
      {TOPIC_EVENTS[kind].map((e) => (
        <label key={e.id} className="notify__row">
          <input type="checkbox" checked={current.includes(e.id)} onChange={() => void toggle(e.id)} />
          {e.label}
        </label>
      ))}
      {error && <div className="notify__note" role="alert">{error}</div>}
    </>
  );
}

// The checkboxes for one board, in the board's bell menu.
export function BoardNotifyOptions({ boardId }: { boardId: Id<"kanban_boards"> }) {
  return <NotifyOptions kind="board" targetId={boardId} />;
}

// The same choices as compact on/off chips, for the Settings page.
export function NotifyChips({ kind, targetId }: { kind: Kind; targetId: string }) {
  const { current, error, toggle } = useToggleEvent(kind, targetId);
  return (
    <div className="notif-chips">
      {TOPIC_EVENTS[kind].map((e) => (
        <button
          key={e.id}
          type="button"
          className="notif-chip"
          aria-pressed={current.includes(e.id)}
          title={e.label}
          onClick={() => void toggle(e.id)}
        >
          {e.short}
        </button>
      ))}
      {error && <span className="notify__note" role="alert">{error}</span>}
    </div>
  );
}

export function BoardNotifyChips({ boardId }: { boardId: Id<"kanban_boards"> }) {
  return <NotifyChips kind="board" targetId={boardId} />;
}

// Bell in the board header: which events on this board to be notified about.
// `compact` (phones) shows only the bell, so the header's buttons fit on one line.
export function NotifyMenu({ boardId, compact }: { boardId: Id<"kanban_boards">; compact?: boolean }) {
  const { args, current } = useSubscribedEvents("board", boardId);
  const channels = useQuery(api.notifications.listChannels, args) as { status: "pending" | "verified" }[] | null | undefined;
  const hasVerified = (channels ?? []).some((c) => c.status === "verified");
  const on = current.length > 0;

  return (
    <HeaderPopover
      label={compact ? (on ? "🔔" : "🔕") : on ? "🔔 Notifying" : "🔕 Notify me"}
      ariaLabel={compact ? (on ? "Notifying" : "Notify me") : undefined}
      title="Notification settings for this board"
    >
      <BoardNotifyOptions boardId={boardId} />
      {channels && !hasVerified && (
        <div className="notify__note">
          Nothing will send until you confirm a channel in <Link to="/settings">Settings</Link>.
        </div>
      )}
    </HeaderPopover>
  );
}
