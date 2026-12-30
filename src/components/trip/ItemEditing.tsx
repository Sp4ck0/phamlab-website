import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ActionItem, Choice, Group, ResolvedDay, Task } from "../../lib/types";
import type { ActionItemFields } from "../../hooks/useActionItemEdits";
import { useUndoableDelete } from "../../hooks/useUndoableDelete";
import { fmtShort } from "../../lib/tripLogic";
import { plain } from "../../lib/calendar";
import { sanitizeHtml } from "../../lib/sanitizeHtml";
import { ActionItemEditor } from "./ActionItemEditor";
import { Sheet } from "./EditSheet";
import { UndoBar } from "./UndoBar";
import { errorText } from "./editText";
import { linkedItems } from "./itemTile";
import { ItemEditingContext, type ItemEditing } from "./itemEditingContext";

interface Props {
  tasks: Task[];
  items: ActionItem[];
  groups: Group[];
  days: ResolvedDay[];
  choices?: Choice[];
  tripStart: string;
  tripEnd: string;
  // Every to-do's due date unless overridden: the trip's start date.
  defaultDue: string;
  onAddItem: (fields: ActionItemFields & { id?: string }) => Promise<unknown>;
  // `expected` is the item as the editor showed it; the server refuses a save over a newer change.
  onUpdateItem: (id: string, fields: ActionItemFields, expected?: ActionItem) => Promise<unknown>;
  onRemoveItem: (id: string) => Promise<unknown>;
  onSetDone: (keys: string[], done: boolean) => void;
  onSetDue: (key: string, dueDate: string | undefined) => void;
  children: ReactNode;
}

type Open = { id: string } | { kind: "custom" | "proposed"; choiceId?: string; date?: string };

const keyOf = (id: string) => `item:${id}`;

// Adding, editing and deleting a trip's to-dos and proposed items, the same from wherever it
// is asked: the Action Items and Proposed lists, a day card, or the High priority panel.
export function ItemEditingProvider({ tasks, items, groups, days, choices, tripStart, tripEnd, defaultDue, onAddItem, onUpdateItem, onRemoveItem, onSetDone, onSetDue, children }: Props) {
  // `item` is the item as it was when opened.
  const [open, setOpen] = useState<(Open & { item?: ActionItem }) | null>(null);
  const [asking, setAsking] = useState<ActionItem | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const undoable = useUndoableDelete({ onAddItem, onRemoveItem, onSetDone, onSetDue });
  const saveListeners = useRef(new Set<(id: string) => void>());
  const linked = useMemo(() => linkedItems(days), [days]);
  const taskOf = (id: string) => tasks.find((t) => t.key === keyOf(id));

  // Votes and comments are removed with an item and Undo can't bring them back, so ask first.
  // Not loaded yet means not known, so that asks too.
  const hasHistory = (id: string) => {
    const t = taskOf(id);
    return !t || !!(t.votes?.yes.length || t.votes?.no.length || t.comments?.length);
  };

  const destroy = async (item: ActionItem) => {
    const task = taskOf(item.id);
    if (hasHistory(item.id) || !task) return await onRemoveItem(item.id);
    // A settled proposed item comes back open: done-without-an-outcome is not a state it can be in.
    await undoable.remove(task.kind === "proposed" ? { ...task, done: false } : task, item);
  };

  // Delete from a menu or a row (the editor has its own footer for this).
  const remove = async (item: ActionItem) => {
    setError("");
    setBusy(true);
    try {
      await destroy(item);
      setAsking(null);
    } catch (e) {
      setAsking(null);
      setError(errorText(e, "delete"));
    } finally {
      setBusy(false);
    }
  };

  // Stable handlers for the surfaces, reading the latest values through a ref.
  const live = useRef({ items, linked, remove, hasHistory });
  live.current = { items, linked, remove, hasHistory };
  const edit = useCallback((id: string) => {
    const item = live.current.items.find((i) => i.id === id);
    if (item) setOpen({ id, item });
  }, []);
  const compose = useCallback((kind: "custom" | "proposed" = "custom", choiceId?: string, date?: string) => setOpen({ kind, choiceId, date }), []);
  const requestRemove = useCallback((id: string) => {
    const { items, linked, remove, hasHistory } = live.current;
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const on = linked.get(id);
    if (on) setError(`In the itinerary on ${fmtShort(on)}. Use “Back to proposed” first to delete it.`);
    else if (hasHistory(id)) setAsking(item);
    else void remove(item);
  }, []);
  const onSave = useCallback((listener: (id: string) => void) => {
    saveListeners.current.add(listener);
    return () => void saveListeners.current.delete(listener);
  }, []);
  const api = useMemo<ItemEditing>(() => ({ edit, compose, remove: requestRemove, onSave }), [edit, compose, requestRemove, onSave]);

  const item = open?.item;
  const task = item && taskOf(item.id);
  const close = () => setOpen(null);

  return (
    <ItemEditingContext.Provider value={api}>
      {children}
      {open && (
        <ActionItemEditor
          key={item?.id ?? "new"}
          groups={groups}
          minDate={tripStart}
          maxDate={tripEnd}
          choices={choices}
          initial={item}
          defaultKind={"kind" in open ? open.kind : undefined}
          defaultChoiceId={"kind" in open ? open.choiceId : undefined}
          defaultDate={"kind" in open ? open.date : undefined}
          due={item ? task?.dueDate ?? defaultDue : defaultDue}
          linkedOn={item && linked.get(item.id)}
          confirmDelete={!!item && hasHistory(item.id)}
          onCancel={close}
          onSave={async (fields, due) => {
            let id = item?.id;
            if (item) {
              saveListeners.current.forEach((l) => l(item.id));
              await onUpdateItem(item.id, fields, item);
            } else {
              const added = await onAddItem(fields);
              id = typeof added === "string" ? added : undefined;
            }
            // "" (cleared) or the trip's start date both mean the default.
            if (due !== undefined && id) onSetDue(keyOf(id), due && due !== defaultDue ? due : undefined);
            close();
          }}
          onDelete={item && (async () => {
            // As it is now, not as opened: Undo must not revert someone else's change.
            await destroy(items.find((i) => i.id === item.id) ?? item);
            close();
          })}
        />
      )}
      {asking && (
        <Sheet label="Delete item" onClose={() => !busy && setAsking(null)}>
          <div className="edit-confirm">
            <p role="alert">Delete “{plain(sanitizeHtml(asking.title))}”? Any votes and comments go with it.</p>
            <div className="ai-editor-actions">
              <button type="button" className="ai-btn" onClick={() => setAsking(null)} disabled={busy} autoFocus>
                Keep it
              </button>
              <button type="button" className="ai-btn ai-btn-danger" onClick={() => void remove(asking)} disabled={busy}>
                {busy ? "Deleting…" : "Yes, delete"}
              </button>
            </div>
          </div>
        </Sheet>
      )}
      {(undoable.deletedTitle || error) &&
        createPortal(
          <div className="edit-toast">
            {error ? (
              <div className="undo-bar" role="alert">
                <span className="ai-error">{error}</span>
                <button type="button" onClick={() => setError("")}>
                  OK
                </button>
              </div>
            ) : (
              <UndoBar title={undoable.deletedTitle!} onUndo={() => void undoable.undo()} />
            )}
          </div>,
          document.body,
        )}
    </ItemEditingContext.Provider>
  );
}
