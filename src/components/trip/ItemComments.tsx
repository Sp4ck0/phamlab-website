import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ItemComment } from "../../lib/types";
import { serverMessage } from "../../lib/serverError";
import { dayLabel } from "../../kanban/lib";
import { Linkify } from "./Linkify";

export interface CommentActions {
  add: (itemId: string, text: string) => Promise<unknown>;
  remove: (commentId: string) => Promise<unknown>;
}

// Provided by the trip page, so the tiles on the days and in the list needn't pass the handlers down.
// Without it (nowhere to save) a thread is read-only.
export const CommentsContext = createContext<CommentActions | null>(null);

const timeOf = (at: number) => `${dayLabel(new Date(at).toISOString())} ${new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;

// The comments as written, oldest first. `onRemove` gives your own a ✕.
export function CommentList({ comments, onRemove }: { comments: ItemComment[]; onRemove?: (id: string) => void }) {
  if (comments.length === 0) return null;
  return (
    <ol className="item-comments-list">
      {comments.map((c) => (
        <li key={c.id} className="item-comment">
          <span className="item-comment-meta">
            <b>{c.mine ? "You" : c.by}</b> · {timeOf(c.at)}
          </span>
          {c.mine && onRemove && (
            <button type="button" className="item-comment-del" aria-label="Delete comment" onClick={() => onRemove(c.id)}>
              ✕
            </button>
          )}
          <p className="item-comment-text">
            <Linkify text={c.text} />
          </p>
        </li>
      ))}
    </ol>
  );
}

// A proposed item's thread, with the box to write on it.
export function ItemComments({ itemId, title, comments }: { itemId: string; title: string; comments: ItemComment[] }) {
  const actions = useContext(CommentsContext);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);

  // Grow the box with what's typed instead of scrolling inside one line.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    if (draft) el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  const run = async (fn: () => Promise<unknown>, fallback: string) => {
    setError("");
    try {
      await fn();
      return true;
    } catch (e) {
      setError(serverMessage(e, fallback));
      return false;
    }
  };
  const canSend = !!draft.trim() && !sending;
  const send = async () => {
    if (!canSend || !actions) return;
    setSending(true);
    if (await run(() => actions.add(itemId, draft), "Couldn't send that — try again.")) setDraft("");
    setSending(false);
  };

  return (
    <div className="item-comments">
      <CommentList comments={comments} onRemove={actions ? (id) => void run(() => actions.remove(id), "Couldn't delete that — try again.") : undefined} />
      {actions && (
        <div className="item-comment-composer">
          <textarea
            ref={input}
            rows={1}
            value={draft}
            maxLength={2000}
            placeholder="Add a comment…"
            aria-label={`Comment on ${title}`}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Touch keyboards have no Shift+Enter, so Enter stays a newline there.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !window.matchMedia("(hover: none)").matches) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <button type="button" className="ai-btn" disabled={!canSend} onClick={() => void send()}>
            {sending ? "Sending…" : "Send"}
          </button>
        </div>
      )}
      {error && (
        <p className="cmeta item-comment-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
