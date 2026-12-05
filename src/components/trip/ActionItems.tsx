import { Fragment, useEffect, useState, type ReactNode } from "react";
import type { ActionItem, Group, Outcome, Priority, ResolvedDay, Task, Vote, Choice, ChoicePick } from "../../lib/types";
import { gapLabel } from "../../lib/tripLogic";
import { dueLabel, dueState } from "../../lib/dueDates";
import { kindLabel, PRIORITY_LABELS, priorityRank, scopeStart } from "../../lib/tasks";
import type { ActionItemFields } from "../../hooks/useActionItemEdits";
import { useAiFocus, useQueuedAiFocus } from "../../hooks/useAiFocus";
import { useRecentChanges } from "../../hooks/useRecentChanges";
import { useHoldForAi } from "../../hooks/useHoldForAi";
import { sanitizeHtml } from "../../lib/sanitizeHtml";
import { useUndoableDelete } from "../../hooks/useUndoableDelete";
import { BLINK_MS, afterScroll, flash, scrollBehavior, SETTLE_MS } from "../../lib/flash";
import { ActionItemEditor } from "./ActionItemEditor";
import { ProposedItems } from "./ProposedItems";
import { ShareLinkButton } from "./ShareLinkButton";
import { PencilIcon, PlaceLinks, ScopeLinks, TrashIcon } from "./taskParts";
import { DueDateInput } from "./DueDateInput";
import { TaskRow } from "./TaskRow";
import { UndoBar } from "./UndoBar";

// How long an item's change (or the ghost of a removed one) shows.
const CHANGE_MS = 4200;

interface Props {
  // Every task for the trip. High-priority ones are also listed in the panel at the top.
  tasks: Task[];
  // The stored items behind the editable tasks, for editing and undoing a delete.
  items: ActionItem[];
  groups: Group[];
  onSetDone: (keys: string[], done: boolean) => void;
  today: string;
  // Every row's due date unless overridden: the trip's start date.
  defaultDue: string;
  onSetDue: (key: string, dueDate: string | undefined) => void;
  // Bounds for an item's optional day / range pickers.
  tripStart: string;
  tripEnd: string;
  onAddItem: (fields: ActionItemFields & { id?: string }) => Promise<unknown>;
  onUpdateItem: (id: string, fields: ActionItemFields) => Promise<unknown>;
  onRemoveItem: (id: string) => Promise<unknown>;
  // ProposedItems: voting and settling (see ProposedItems.tsx).
  pendingVotes: Record<string, Vote | null>;
  onVote: (itemId: string, vote: Vote | null) => void;
  onSetOutcome: (key: string, outcome: Outcome | null) => void;
  // The trip's days, and adding an idea to them / taking it back out (ProposedItems.tsx).
  days: ResolvedDay[];
  onPromote?: (id: string, date: string) => Promise<unknown>;
  onUnpromote?: (id: string) => Promise<unknown>;
  // The questions grouping proposed items (ProposedItems.tsx).
  choices?: Choice[];
  onAddChoice?: (question: string, pick: ChoicePick) => Promise<unknown>;
  onUpdateChoice?: (id: string, question: string, pick: ChoicePick) => Promise<unknown>;
  onRemoveChoice?: (id: string) => Promise<unknown>;
}

interface Row {
  priority?: Priority;
  date?: string;
  due: string;
  done: boolean;
  node: ReactNode;
}

const itemId = (task: Task) => task.key.slice("item:".length);
// The row's element id: stored items keep the id the AI focus has always used.
const rowDomId = (task: Task) => (task.editable ? `ai-row-${itemId(task)}` : `task-row-${task.key}`);

// High priority first, then medium, then low or none; within each, soonest due first; ties (and the common case where everything still has the
// default due date) fall back to the task's own date. Whole-trip tasks sort to
// the end, after everything with a date.
function byPriorityDueDate(a: Row, b: Row) {
  const byPriority = priorityRank(a.priority) - priorityRank(b.priority);
  if (byPriority) return byPriority;
  if (a.due !== b.due) return a.due.localeCompare(b.due);
  if (!a.date && !b.date) return 0;
  if (!a.date) return 1;
  if (!b.date) return -1;
  return a.date.localeCompare(b.date);
}

export function ActionItems({
  tasks,
  items,
  groups,
  onSetDone,
  today,
  defaultDue,
  onSetDue,
  tripStart,
  tripEnd,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
  pendingVotes,
  onVote,
  onSetOutcome,
  days,
  onPromote,
  onUnpromote,
  choices,
  onAddChoice,
  onUpdateChoice,
  onRemoveChoice,
}: Props) {
  // "new" = the composer is open; "new-proposed" = the proposed items composer;
  // an id = that item's row is being edited.
  const [editing, setEditing] = useState<"new" | "new-proposed" | string | null>(null);
  const [completedOpen, setCompletedOpen] = useState(false);
  const [settledOpen, setSettledOpen] = useState(false);
  const undoable = useUndoableDelete({ onAddItem, onRemoveItem, onSetDone, onSetDue });

  // The AI (mcpFocus.ts) or a shared link pointed at a task: scroll to it and
  // blink it. A done task sits in a collapsed list, so open that first; the task
  // may also not have arrived yet, so wait for it.
  const { focus: itemFocus, claim, consume } = useAiFocus("actionItem");
  const { focus: taskFocus } = useAiFocus("task");
  const focus = itemFocus ?? taskFocus;
  // When the AI edited the item, show what changed instead of a plain blink: the
  // old wording stays above it, struck through, while the row glows. An item it
  // removed is shown the same way (useRecentChanges remembers the "before").
  const queuedItems = useQueuedAiFocus().flatMap((f) => (f.target.kind === "actionItem" ? [f.target.id] : []));
  const recent = useRecentChanges(items, (i) => i.id, useHoldForAi(), queuedItems);
  // The reader's own edit shows at once; only the AI's is held for its focus signal.
  const updateItem: typeof onUpdateItem = (id, fields) => {
    recent.skip(id);
    return onUpdateItem(id, fields);
  };
  const [diff, setDiff] = useState<{ id: string; prev: ActionItem } | null>(null);
  const [ghost, setGhost] = useState<ActionItem | null>(null);
  useEffect(() => {
    if (!diff && !ghost) return;
    if (ghost) document.getElementById("removed-item")?.scrollIntoView({ block: "center", behavior: scrollBehavior() });
    const t = setTimeout(() => {
      setDiff(null);
      setGhost(null);
    }, CHANGE_MS);
    return () => {
      clearTimeout(t);
      // Also when the next pointer's change replaces this one.
      if (diff) document.getElementById(`ai-row-${diff.id}`)?.classList.remove("chg-row");
    };
  }, [diff, ghost]);
  useEffect(() => {
    if (!focus) return;
    const key = focus.target.kind === "task" ? focus.target.key : `item:${focus.target.id}`;
    const task = tasks.find((t) => t.key === key);
    if (!task) {
      const removed = focus.target.kind === "actionItem" ? focus.target.id : null;
      if (!removed || !recent.peek(removed)?.gone) return;
      const t = setTimeout(() => {
        consume(focus.nonce, CHANGE_MS);
        const prev = recent.take(removed)?.prev;
        if (prev) setGhost(prev);
      }, SETTLE_MS);
      return () => clearTimeout(t);
    }
    if (task.done) (task.kind === "proposed" ? setSettledOpen : setCompletedOpen)(true);
    const t = setTimeout(() => {
      const el = document.getElementById(rowDomId(task));
      if (!el) return;
      claim(focus.nonce);
      const change = focus.target.kind === "actionItem" && task.editable && task.kind !== "proposed" ? recent.take(itemId(task)) : null;
      // An item the AI edited was held at its old text; once the page has
      // stopped scrolling, show the new text and play the change from the old.
      afterScroll(() => {
        recent.release(itemId(task));
        if (change?.prev && !change.gone) {
          setDiff({ id: itemId(task), prev: change.prev });
          document.getElementById(rowDomId(task))?.classList.add("chg-row");
        } else flash(el);
        consume(focus.nonce, change?.prev && !change.gone ? CHANGE_MS : BLINK_MS);
      });
      el.scrollIntoView({ block: "center", behavior: scrollBehavior() });
    }, SETTLE_MS);
    return () => clearTimeout(t);
  }, [focus, tasks, claim, consume, recent]);

  // What an item said before the AI changed it: struck through, then folded away.
  const ghostRow = (prev: ActionItem, id?: string) => (
    <div className="action-item chg-gone" id={id} inert aria-hidden="true">
      <div>
        <b dangerouslySetInnerHTML={{ __html: sanitizeHtml(prev.title) }} />{" "}
        <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(prev.detail ?? "") }} />
      </div>
    </div>
  );

  const editorProps = { groups, minDate: tripStart, maxDate: tripEnd, onCancel: () => setEditing(null) };

  function startEdit(id: string, isDone: boolean) {
    if (isDone) setCompletedOpen(true);
    setEditing(id);
  }

  function remove(task: Task, item: ActionItem) {
    if (editing === item.id) setEditing(null);
    // A settled proposed item comes back open: its votes are gone with it, and
    // done-without-an-outcome is not a state it can be in.
    undoable.remove(task.kind === "proposed" ? { ...task, done: false } : task, item);
  }

  const rowFor = (task: Task): Row => {
    const start = scopeStart(task.scope);
    const due = task.dueDate ?? defaultDue;
    const state = dueState(due, today, task.done);
    const dueControl = (
      <div className="due-chip">
        {!task.done && <span className="due-text">{dueLabel(due, today, task.done)}</span>}
        <DueDateInput
          value={due}
          onCommit={(next) => onSetDue(task.key, next !== defaultDue ? next : undefined)}
          onReset={() => onSetDue(task.key, undefined)}
        />
      </div>
    );
    const row = (node: ReactNode): Row => ({ priority: task.priority, date: start, due, done: task.done, node });
    const badge = task.who !== undefined ? gapLabel(task.who, groups, start ?? "") : null;

    const item = task.editable ? items.find((i) => i.id === itemId(task)) : undefined;
    if (task.editable && item) {
      if (editing === item.id) {
        return row(
          <div className="action-item" key={task.key}>
            <ActionItemEditor
              {...editorProps}
              initial={item}
              onSave={async (fields) => {
                await updateItem(item.id, fields);
                setEditing(null);
              }}
            />
          </div>
        );
      }
      // Edited by the AI, not shown yet: keep the old wording until the page is pointed at it.
      const held = task.kind !== "proposed" ? recent.held(item.id) : undefined;
      const reworded = diff?.id === item.id && (diff.prev.title !== item.title || diff.prev.detail !== item.detail);
      return row(
        <Fragment key={task.key}>
        <TaskRow
          key={task.key}
          domId={`ai-${item.id}`}
          rowId={`ai-row-${item.id}`}
          done={task.done}
          onToggle={() => onSetDone(task.refs, !task.done)}
          badge={badge}
          pill={task.priority ? PRIORITY_LABELS[task.priority] : undefined}
          lead={held ? held.title : task.title}
          body={held ? held.detail : task.detail}
          leadPrev={reworded ? diff.prev.title : undefined}
          bodyPrev={reworded ? diff.prev.detail ?? "" : undefined}
          scope={
            task.scope.kind === "trip" && !task.places?.length ? undefined : (
              <>
                {task.scope.kind !== "trip" && <ScopeLinks scope={task.scope} />}
                {task.scope.kind !== "trip" && !!task.places?.length && " · "}
                {!!task.places?.length && <PlaceLinks places={task.places} />}
              </>
            )
          }
          dueState={state}
          due={dueControl}
          actions={
            <>
              <ShareLinkButton param={{ task: task.key }} label={`Share link to ${task.title}`} />
              <button type="button" className="icon-btn" aria-label={`Edit ${task.title}`} onClick={() => startEdit(item.id, task.done)}>
                <PencilIcon />
              </button>
              <button type="button" className="icon-btn" aria-label={`Delete ${task.title}`} onClick={() => remove(task, item)}>
                <TrashIcon />
              </button>
            </>
          }
        />
        </Fragment>
      );
    }

    // Derived: a booking, a blank day or a move with no transport. Ticking covers every night/day merged into it.
    return row(
      <TaskRow
        key={task.key}
        domId={`task-${task.key}`}
        rowId={rowDomId(task)}
        done={task.done}
        onToggle={() => onSetDone(task.refs, !task.done)}
        badge={badge}
        lead={kindLabel(task) ?? task.title}
        body={
          (task.mode === "hotel" || task.kind === "details") && task.detail
            ? `${task.title} · ${task.detail}`
            : task.kind === "transport"
              ? `${task.title} · nothing entered yet`
              : task.title
        }
        scope={<ScopeLinks scope={task.scope} />}
        dueState={state}
        due={dueControl}
        actions={<ShareLinkButton param={{ task: task.key }} label={`Share link to ${kindLabel(task) ?? task.title}`} />}
      />
    );
  };

  const proposedTasks = tasks.filter((t) => t.kind === "proposed");
  const rows = tasks.filter((t) => t.kind !== "proposed").map(rowFor).sort(byPriorityDueDate);
  const open = rows.filter((r) => !r.done);
  const completed = rows.filter((r) => r.done);
  const total = rows.length;

  const composer = editing === "new" && (
    <div className="action-item">
      <ActionItemEditor
        {...editorProps}
        onSave={async (fields) => {
          await onAddItem(fields);
          setEditing(null);
        }}
      />
    </div>
  );

  return (
    <>
      <div className="section-head-row">
        <h2 className="section-title">Action Items</h2>
        <div className="head-actions">
          {total > 0 && (
            <span className="progress-pill">
              {completed.length} of {total} done
            </span>
          )}
          <button type="button" className="add-btn" onClick={() => setEditing("new")}>
            + Add
          </button>
        </div>
      </div>
      <p className="section-sub">
        Bookings still needed and things to nail down — check them off as they're settled. Each has a due date
        (the trip start unless you change it): yellow within a week, red once it's past due.
      </p>
      {undoable.deletedTitle && <UndoBar title={undoable.deletedTitle} onUndo={() => void undoable.undo()} />}
      {open.length > 0 || composer || ghost ? (
        <div className="action-items">
          {composer}
          {ghost && ghostRow(ghost, "removed-item")}
          {open.map((r) => r.node)}
        </div>
      ) : (
        <div className="action-items action-items-empty">All caught up — nothing left to do.</div>
      )}
      {completed.length > 0 && (
        <details className="action-completed" open={completedOpen} onToggle={(e) => setCompletedOpen(e.currentTarget.open)}>
          <summary>Completed ({completed.length})</summary>
          <div className="action-items">{completed.map((r) => r.node)}</div>
        </details>
      )}
      <ProposedItems
        tasks={proposedTasks}
        items={items}
        groups={groups}
        tripStart={tripStart}
        tripEnd={tripEnd}
        editing={editing === "new" ? null : editing}
        setEditing={setEditing}
        pendingVotes={pendingVotes}
        onVote={onVote}
        onSetOutcome={onSetOutcome}
        days={days}
        onPromote={onPromote}
        onUnpromote={onUnpromote}
        choices={choices}
        onAddChoice={onAddChoice}
        onUpdateChoice={onUpdateChoice}
        onRemoveChoice={onRemoveChoice}
        onAddItem={onAddItem}
        onUpdateItem={updateItem}
        onRemove={remove}
        onRemoveItem={onRemoveItem}
        settledOpen={settledOpen}
        onSettledOpenChange={setSettledOpen}
      />
    </>
  );
}
