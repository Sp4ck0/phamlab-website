import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { ActionItem, Choice, ChoicePick, Group, Outcome, ResolvedDay, Task, Vote } from "../../lib/types";
import { priorityRank, scopeStart } from "../../lib/tasks";
import { googleMapsUrl } from "../../lib/mapPoints";
import { copyShareLink } from "../../lib/shareLink";
import { useAiFocus, useShowAiFocus } from "../../hooks/useAiFocus";
import type { ActionItemFields } from "../../hooks/useActionItemEdits";
import { ActionItemEditor } from "./ActionItemEditor";
import { TimelineTile } from "./TimelineTile";
import { ChoiceForm, ChoiceHead } from "./Choices";
import { describeItemTile, itineraryTarget, linkedItems } from "./itemTile";

interface Props {
  // Only the proposed tasks.
  tasks: Task[];
  items: ActionItem[];
  groups: Group[];
  // The trip's days: the days an idea can be added to, and where an added one is.
  days: ResolvedDay[];
  tripStart: string;
  tripEnd: string;
  // "new-proposed" = the composer is open; "new-choice" = asking a question; "option:<id>" = adding an
  // option to that question; "choice:<id>" = editing it; an id = that item is being edited.
  editing: string | null;
  setEditing: (v: string | null) => void;
  pendingVotes: Record<string, Vote | null>;
  onVote: (itemId: string, vote: Vote | null) => void;
  onSetOutcome: (key: string, outcome: Outcome | null) => void;
  onAddItem: (fields: ActionItemFields) => Promise<unknown>;
  onUpdateItem: (id: string, fields: ActionItemFields) => Promise<unknown>;
  onRemove: (task: Task, item: ActionItem) => void;
  // The editor's Delete (asked to confirm first): resolves once removed, rejects with the reason.
  onRemoveItem: (id: string) => Promise<unknown>;
  onPromote?: (id: string, date: string) => Promise<unknown>;
  onUnpromote?: (id: string) => Promise<unknown>;
  settledOpen: boolean;
  onSettledOpenChange: (open: boolean) => void;
  // The questions grouping proposed items. Without the handlers they are shown but can't be changed.
  choices?: Choice[];
  onAddChoice?: (question: string, pick: ChoicePick) => Promise<unknown>;
  onUpdateChoice?: (id: string, question: string, pick: ChoicePick) => Promise<unknown>;
  onRemoveChoice?: (id: string) => Promise<unknown>;
}

const itemId = (task: Task) => task.key.slice("item:".length);

// High priority first; then soonest first, whole-trip candidates last.
function byDate(a: Task, b: Task) {
  const byPriority = priorityRank(a.priority) - priorityRank(b.priority);
  if (byPriority) return byPriority;
  const x = scopeStart(a.scope);
  const y = scopeStart(b.scope);
  if (x && y) return x.localeCompare(y) || a.title.localeCompare(b.title);
  if (x) return -1;
  if (y) return 1;
  return a.title.localeCompare(b.title);
}

// The days an idea can be added to: its own day or range, or any day for a whole-trip idea.
function promoteDays(task: Task, days: ResolvedDay[]) {
  const s = task.scope;
  return days
    .map((d) => d.date)
    .filter((date) => (s.kind === "trip" ? true : s.kind === "day" ? date === s.date : date >= s.start && date <= s.end));
}

// Proposed items the group is still weighing, each drawn as the tile it would become on its day (itemTile.tsx):
// dashed, voted on in its header, added to the itinerary or dropped from its body. Settled ones fold away.
export function ProposedItems({
  tasks,
  items,
  groups,
  days,
  tripStart,
  tripEnd,
  editing,
  setEditing,
  pendingVotes,
  onVote,
  onSetOutcome,
  onAddItem,
  onUpdateItem,
  onRemove,
  onRemoveItem,
  onPromote,
  onUnpromote,
  settledOpen,
  onSettledOpenChange,
  choices = [],
  onAddChoice,
  onUpdateChoice,
  onRemoveChoice,
}: Props) {
  const { slug } = useParams<{ slug: string }>();
  const showFocus = useShowAiFocus();
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  // A link to an item (a comment's notification) opens it, so a settled one shows its thread too.
  const { focus } = useAiFocus("task");
  const focused = focus?.target.key.startsWith("item:") ? focus.target.key.slice("item:".length) : undefined;
  useEffect(() => {
    if (focused) setOpened((o) => ({ ...o, [focused]: true }));
  }, [focused, focus?.nonce]);
  const editorProps = { groups, choices, minDate: tripStart, maxDate: tripEnd, onCancel: () => setEditing(null) };
  const linkedOn = linkedItems(days);

  const tile = (task: Task) => {
    const id = itemId(task);
    const item = items.find((i) => i.id === id);
    if (!item) return null;
    const start = scopeStart(task.scope);
    const at = Math.max(0, start ? days.findIndex((d) => d.date === start) : 0);
    const place = task.places?.[0];
    // Up to it on its day in the itinerary (the Agenda tab on a phone), opened and blinked.
    const there = slug ? itineraryTarget(task, days, linkedOn.get(id)) : null;
    const x = describeItemTile({
      item: { id, task },
      domId: `ai-row-${id}`,
      time: task.time,
      day: days[at] ? { day: days[at], dayNumber: at } : undefined,
      groups,
      pendingVotes,
      onVote,
      done: !!task.done,
      linkedOn: linkedOn.get(id),
      promoteDays: promoteDays(task, days),
      onPromote,
      onUnpromote,
      onSetOutcome,
      showDay: true,
      menu: [
        { label: "Edit", icon: "edit", onSelect: () => setEditing(id) },
        ...(place?.name ? [{ label: "Open in Google Maps", icon: "pin" as const, href: googleMapsUrl(place) }] : []),
        ...(there
          ? [{ label: "Show in itinerary", icon: "list" as const, onSelect: () => showFocus({ slug: slug!, target: there.tile ? { kind: "tile", date: there.date, tile: there.tile } : { kind: "day", date: there.date }, nonce: `${Date.now()}` }) }]
          : []),
        { label: "Copy link", icon: "link", onSelect: () => copyShareLink(slug, { task: task.key }) },
        { label: "Delete", onSelect: () => onRemove(task, item) },
      ],
      editor:
        editing === id ? (
          <ActionItemEditor
            {...editorProps}
            initial={item}
            linkedOn={linkedOn.get(id)}
            onSave={async (fields) => {
              await onUpdateItem(id, fields);
              setEditing(null);
            }}
            onDelete={async () => {
              await onRemoveItem(id);
              setEditing(null);
            }}
          />
        ) : undefined,
    });
    const open = !!x.forceOpen || (opened[id] ?? x.defaultOpen);
    return (
      <TimelineTile
        key={task.key}
        {...x.tile}
        open={open}
        onToggle={() => setOpened((o) => ({ ...o, [id]: !open }))}
        onReveal={() => setOpened((o) => ({ ...o, [id]: true }))}
      />
    );
  };

  const sorted = [...tasks].sort(byDate);
  const open = sorted.filter((t) => !t.outcome);
  const settled = sorted.filter((t) => t.outcome);
  // Open options sit under their question; the rest are listed on their own.
  const asked = new Set(choices.map((c) => c.id));
  const loose = open.filter((t) => !t.choiceId || !asked.has(t.choiceId));

  const composer = (choiceId?: string) => (
    <div className="proposed-composer">
      <ActionItemEditor
        {...editorProps}
        defaultKind="proposed"
        defaultChoiceId={choiceId}
        onSave={async (fields) => {
          await onAddItem(fields);
          setEditing(null);
        }}
      />
    </div>
  );

  const question = (c: Choice) => {
    const options = open.filter((t) => t.choiceId === c.id);
    return (
      <section key={c.id} className="choice-block" aria-label={c.question}>
        {editing === `choice:${c.id}` && onUpdateChoice ? (
          <ChoiceForm
            initial={c}
            onSave={async (q, pick) => {
              await onUpdateChoice(c.id, q, pick);
              setEditing(null);
            }}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <ChoiceHead
            choice={c}
            onEdit={onUpdateChoice && (() => setEditing(`choice:${c.id}`))}
            onRemove={onRemoveChoice && (() => onRemoveChoice(c.id))}
          />
        )}
        {options.length > 0 ? (
          <ol className="tl proposed-list">{options.map(tile)}</ol>
        ) : (
          <p className="cmeta">{settled.some((t) => t.choiceId === c.id) ? "No open options." : "No options yet."}</p>
        )}
        {editing === `option:${c.id}` ? (
          composer(c.id)
        ) : (
          <button type="button" className="add-btn" onClick={() => setEditing(`option:${c.id}`)}>
            + Add option
          </button>
        )}
      </section>
    );
  };

  return (
    <>
      <div className="section-head-row">
        <h2 className="section-title">Proposed items</h2>
        <div className="head-actions">
          {onAddChoice && (
            <button type="button" className="add-btn" onClick={() => setEditing("new-choice")}>
              + Ask a question
            </button>
          )}
          <button type="button" className="add-btn" onClick={() => setEditing("new-proposed")}>
            + Propose
          </button>
        </div>
      </div>
      <p className="section-sub">
        Not finalized: possible additions to the itinerary. Vote 👍 or 👎, or pick among a question’s options, then add the winner to the itinerary or drop it.
      </p>
      {editing === "new-choice" && onAddChoice && (
        <div className="proposed-composer">
          <ChoiceForm
            onSave={async (q, pick) => {
              await onAddChoice(q, pick);
              setEditing(null);
            }}
            onCancel={() => setEditing(null)}
          />
        </div>
      )}
      {editing === "new-proposed" && composer()}
      {choices.map(question)}
      {loose.length > 0 ? (
        <ol className="tl proposed-list">{loose.map(tile)}</ol>
      ) : (
        editing !== "new-proposed" && editing !== "new-choice" && choices.length === 0 && <div className="action-items action-items-empty">No proposed items.</div>
      )}
      {settled.length > 0 && (
        <details className="action-completed" open={settledOpen} onToggle={(e) => onSettledOpenChange(e.currentTarget.open)}>
          <summary>Settled ({settled.length})</summary>
          <ol className="tl proposed-list">{settled.map(tile)}</ol>
        </details>
      )}
    </>
  );
}
