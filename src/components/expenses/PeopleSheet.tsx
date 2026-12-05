import { useState } from "react";
import { Sheet } from "../trip/EditSheet";
import { errorText } from "../../lib/serverError";
import type { Person } from "../../hooks/useExpenses";

// The names expenses are split between. Each change saves on its own.
export function PeopleSheet({ people, onSave, onRemove, onClose }: {
  people: Person[];
  onSave: (name: string, id?: string) => Promise<unknown>;
  onRemove: (id: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [added, setAdded] = useState("");
  const [renamed, setRenamed] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, done?: () => void) {
    setBusy(true);
    setError("");
    try {
      await fn();
      done?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const forget = (id: string) =>
    setRenamed((r) => Object.fromEntries(Object.entries(r).filter(([key]) => key !== id)));

  return (
    <Sheet label="People" onClose={onClose}>
      <div className="ai-editor">
        <header className="edit-head">
          <h2>People</h2>
          <button type="button" className="edit-close" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="edit-body">
          {people.map((p) => {
            const value = renamed[p.id] ?? p.name;
            const changed = value.trim() !== p.name;
            return (
              <form
                key={p.id}
                className="exp-person"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (changed && !busy) void run(() => onSave(value, p.id), () => forget(p.id));
                }}
              >
                <input
                  className="ai-input"
                  aria-label={`Name of ${p.name}`}
                  maxLength={60}
                  value={value}
                  onChange={(e) => setRenamed((r) => ({ ...r, [p.id]: e.target.value }))}
                />
                {changed ? (
                  <button type="submit" className="ai-btn ai-btn-primary" disabled={busy || !value.trim()}>Rename</button>
                ) : (
                  <button type="button" className="ai-btn" disabled={busy} onClick={() => void run(() => onRemove(p.id))}>Remove</button>
                )}
              </form>
            );
          })}
          <form
            className="exp-person"
            onSubmit={(e) => {
              e.preventDefault();
              if (added.trim() && !busy) void run(() => onSave(added), () => setAdded(""));
            }}
          >
            <input
              className="ai-input"
              aria-label="New person"
              placeholder="Add a name"
              maxLength={60}
              value={added}
              onChange={(e) => setAdded(e.target.value)}
            />
            <button type="submit" className="ai-btn" disabled={busy || !added.trim()}>Add</button>
          </form>
        </div>
        <footer className="edit-foot">
          {error && <p className="ai-error" role="alert">{error}</p>}
          <div className="ai-editor-actions">
            <button type="button" className="ai-btn" onClick={onClose}>Done</button>
          </div>
        </footer>
      </div>
    </Sheet>
  );
}
