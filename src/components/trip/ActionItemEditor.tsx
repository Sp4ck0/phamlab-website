import { ConvexError } from "convex/values";
import { useState } from "react";
import type { ActionItem, Choice, Group, Place, Priority } from "../../lib/types";
import type { ActionItemFields } from "../../hooks/useActionItemEdits";
import { fmtShort } from "../../lib/tripLogic";
import { PRIORITY_LABELS } from "../../lib/tasks";
import { cleanPlaces } from "./PlacesEditor";
import { EditSheet } from "./EditSheet";
import { AllDayField, DetailsField, PlacesField, TimeFields, TitleField, TypeField, WhoField } from "./editFields";
import { isTouch, sameIds, whoIds } from "./editText";

interface Props {
  // The kind a new item starts as (an existing item keeps its own).
  defaultKind?: "custom" | "proposed";
  groups: Group[];
  minDate: string;
  maxDate: string;
  initial?: ActionItem;
  // `due` is the to-do's new due date, sent only when it was changed ("" = back to the default).
  onSave: (fields: ActionItemFields, due?: string) => Promise<unknown>;
  onCancel: () => void;
  // Removes the item (an existing one only). Omitted = no Delete button.
  onDelete?: () => Promise<unknown>;
  // Ask "Delete this ...?" first; without it Delete runs at once (the caller offers Undo).
  confirmDelete?: boolean;
  // The day an itinerary entry was approved from this item: while it is there, the item can't be deleted.
  linkedOn?: string;
  // The trip's questions, to put a proposed item in one. Left out, the item stays where it is.
  choices?: Choice[];
  // The question a new item starts in.
  defaultChoiceId?: string;
  // The day a new item starts on.
  defaultDate?: string;
  // The to-do's due date now. Left out, there is no due date field.
  due?: string;
}

type Scope = "trip" | "day" | "range";
const SCOPES: { id: Scope; label: string }[] = [
  { id: "trip", label: "Whole trip" },
  { id: "day", label: "One day" },
  { id: "range", label: "Date range" },
];
const KIND_LABELS = { custom: "To-do", proposed: "Proposed item" } as const;
const PRIORITIES: Priority[] = ["high", "medium", "low"];

const toWho = (ids: string[]) => (ids.length === 0 ? undefined : ids.length === 1 ? ids[0] : ids);

// Adds or edits a to-do or proposed item. The fields every entry has come first, in the
// same order as the activity editor; what only this kind has follows.
export function ActionItemEditor({ defaultKind, groups, minDate, maxDate, initial, onSave, onCancel, onDelete, confirmDelete = true, linkedOn, choices, defaultChoiceId, defaultDate, due: initialDue }: Props) {
  // The item as opened, kept even if it changes underneath: the server refuses a save over a newer change.
  const [opened] = useState(initial);
  const draft = opened?.proposes;
  // What a proposed item would add once chosen: nothing in particular (an activity from its title), or an
  // activity drafted here. A hotel or transport draft comes from the AI and is kept as it is.
  const aiDraft = draft && draft.type !== "activity" ? draft : undefined;
  const actDraft = draft?.type === "activity" ? draft.entry : undefined;
  // Who and places are the item's own; a draft that has its own (and the item none) shows those.
  const [start] = useState(() => ({
    title: opened?.title ?? "",
    detail: opened?.detail ?? "",
    kind: ((opened?.kind ?? defaultKind) === "proposed" ? "proposed" : "custom") as "custom" | "proposed",
    priority: opened?.priority,
    choiceId: opened?.choiceId ?? defaultChoiceId ?? "",
    places: (opened?.places?.length ? opened.places : actDraft?.places) ?? ([] as Place[]),
    // The scope follows from the fields: no date = whole trip, a date = that day, a date and an end date = a range.
    scope: (opened?.endDate ? "range" : opened?.date || (!opened && defaultDate) ? "day" : "trip") as Scope,
    date: opened ? opened.date ?? "" : defaultDate ?? "",
    endDate: opened?.endDate ?? "",
    // A time of day places a dated item on its day's timeline.
    time: opened?.time ?? actDraft?.time ?? "",
    who: whoIds(opened?.who ?? actDraft?.who),
    adds: (actDraft ? "activity" : "idea") as "idea" | "activity",
    actText: actDraft?.text ?? "",
    actDescription: actDraft?.description ?? "",
    tag: actDraft?.tag ?? "",
    endTime: actDraft?.endTime ?? "",
    allDay: !!actDraft?.allDay,
    due: initialDue ?? "",
  }));
  const [title, setTitle] = useState(start.title);
  const [detail, setDetail] = useState(start.detail);
  const [kind, setKind] = useState(start.kind);
  const [priority, setPriority] = useState(start.priority);
  const [choiceId, setChoiceId] = useState(start.choiceId);
  const [places, setPlaces] = useState<Place[]>(start.places);
  const [scope, setScope] = useState(start.scope);
  const [date, setDate] = useState(start.date);
  const [endDate, setEndDate] = useState(start.endDate);
  const [time, setTime] = useState(start.time);
  const [who, setWho] = useState<string[]>(start.who);
  const [adds, setAdds] = useState(start.adds);
  const [actText, setActText] = useState(start.actText);
  const [actDescription, setActDescription] = useState(start.actDescription);
  const [tag, setTag] = useState(start.tag);
  const [endTime, setEndTime] = useState(start.endTime);
  const [allDay, setAllDay] = useState(start.allDay);
  const [due, setDue] = useState(start.due);

  const addsActivity = kind === "proposed" && !aiDraft && adds === "activity";
  // An activity draft being given up: what the form showed from it moves to the item.
  const dropsDraft = !!actDraft && kind === "proposed" && adds === "idea";
  const placesChanged = JSON.stringify(places) !== JSON.stringify(start.places);
  const whoChanged = !sameIds(who, start.who);
  const dirty =
    placesChanged || whoChanged || title !== start.title || detail !== start.detail || kind !== start.kind ||
    priority !== start.priority || choiceId !== start.choiceId || scope !== start.scope || date !== start.date ||
    endDate !== start.endDate || time !== start.time || adds !== start.adds || actText !== start.actText ||
    actDescription !== start.actDescription || tag !== start.tag || endTime !== start.endTime ||
    allDay !== start.allDay || due !== start.due;

  // A day or range needs its date(s); a range can't end before it starts.
  const scopeOk = scope === "trip" || (!!date && (scope === "day" || (!!endDate && endDate >= date)));

  // The activity this item would add: the stored draft with what was changed here, so nothing it holds is lost.
  function activityEntry() {
    const entry: Record<string, unknown> = { ...actDraft, text: actText.trim() || title.trim() };
    const put = (key: string, value: unknown) => {
      if (value) entry[key] = value;
      else delete entry[key];
    };
    put("tag", tag);
    put("description", actDescription.trim());
    put("allDay", allDay);
    const timed = scope !== "trip" && !allDay;
    // A whole-trip item has no time fields; a draft that never had a day keeps what it holds.
    if (timed || allDay || opened?.date) {
      // An untouched time stays the draft's own, which can differ from the item's.
      if (!timed || !actDraft || time !== start.time || (endTime && !actDraft.time)) put("time", timed ? time : "");
      put("endTime", timed && time ? endTime : "");
    }
    if (placesChanged || (!actDraft && places.length)) put("places", cleanPlaces(places).length ? cleanPlaces(places) : undefined);
    if (whoChanged || (!actDraft && who.length)) put("who", toWho(who));
    return entry as NonNullable<typeof actDraft>;
  }

  async function save() {
    const timesShown = addsActivity && !allDay && scope !== "trip";
    if (timesShown && endTime && !time) throw new ConvexError("Set a start time before an end time.");
    if (timesShown && endTime && endTime === time) throw new ConvexError("End time can't be the same as the start time.");
    await onSave(
      {
        title: title.trim(),
        detail: detail.trim(),
        date: scope === "trip" ? undefined : date,
        endDate: scope === "range" ? endDate : undefined,
        kind,
        priority,
        // Only a proposed item can be an option of a question.
        choiceId: kind === "proposed" ? choiceId || undefined : undefined,
        // Places, who and time that only the draft had stay the draft's until they are changed or it is dropped.
        places: placesChanged || (dropsDraft && !opened?.places?.length) ? cleanPlaces(places) : opened ? opened.places : [],
        who: whoChanged || (dropsDraft && !opened?.who) ? toWho(who) : opened?.who,
        time: scope === "trip" || (addsActivity && allDay) ? undefined : time !== start.time || dropsDraft || !opened ? time || undefined : opened.time,
        // A hotel or transport draft (the AI's) is kept, since the save replaces the whole item.
        proposes:
          kind === "proposed" && !aiDraft
            ? adds === "activity"
              ? { type: "activity", entry: activityEntry() }
              : undefined
            : opened?.proposes,
      },
      due !== start.due ? due : undefined,
    );
  }

  const noun = kind === "proposed" ? "proposed item" : "to-do";

  return (
    <EditSheet
      title={`${opened ? "Edit" : "New"} ${noun}`}
      dirty={dirty}
      canSave={!!title.trim() && scopeOk}
      autoFocus={!opened || !isTouch()}
      onSave={save}
      onClose={onCancel}
      note={opened && onDelete && linkedOn ? `In the itinerary on ${fmtShort(linkedOn)}. Use “Back to proposed” first to delete it.` : undefined}
      remove={
        opened && onDelete && !linkedOn
          ? {
              label: "Delete",
              question: confirmDelete ? `Delete this ${kind === "proposed" ? "proposal" : "item"}?` : undefined,
              yes: "Yes, delete",
              busy: "Deleting…",
              run: onDelete,
            }
          : undefined
      }
    >
      <TitleField value={title} onChange={setTitle} maxLength={120} placeholder={kind === "proposed" ? "What are we proposing?" : "What needs doing?"} />

      <div className="ai-row">
        <span className="ai-label">When</span>
        <div className="ai-who" role="group" aria-label="When">
          {SCOPES.map((s) => (
            <button key={s.id} type="button" className="ai-chip" aria-pressed={scope === s.id} onClick={() => setScope(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        {scope !== "trip" && (
          <div className="ai-time">
            <label>
              <span>{scope === "range" ? "From" : "Day"}</span>
              <input type="date" className="ai-input" min={minDate} max={maxDate} value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            {scope === "range" && (
              <label>
                <span>To</span>
                <input type="date" className="ai-input" min={date || minDate} max={maxDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </label>
            )}
          </div>
        )}
        {scope !== "trip" && addsActivity && <AllDayField checked={allDay} onChange={setAllDay} />}
        {scope !== "trip" && !(addsActivity && allDay) && (
          <TimeFields time={time} endTime={endTime} setTime={setTime} setEndTime={setEndTime} startLabel={addsActivity ? "Start" : "Time"} withEnd={addsActivity} />
        )}
      </div>
      <WhoField groups={groups} who={who} setWho={setWho} />
      {/* Any kind can name a place (a Google Maps link on the row); a proposed item also gets a map pin. */}
      <PlacesField places={places} setPlaces={setPlaces} />
      <DetailsField value={detail} onChange={setDetail} maxLength={500} />

      <div className="edit-section">
        <div className="ai-row">
          <span className="ai-label">Kind</span>
          <div className="ai-who" role="group" aria-label="Kind">
            {(["custom", "proposed"] as const).map((k) => (
              <button key={k} type="button" className="ai-chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
                {KIND_LABELS[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="ai-row">
          <span className="ai-label">Priority</span>
          <div className="ai-who" role="group" aria-label="Priority">
            <button type="button" className="ai-chip" aria-pressed={priority === undefined} onClick={() => setPriority(undefined)}>
              None
            </button>
            {PRIORITIES.map((p) => (
              <button key={p} type="button" className="ai-chip" aria-pressed={priority === p} onClick={() => setPriority(p)}>
                {PRIORITY_LABELS[p]}
              </button>
            ))}
          </div>
        </div>
        {kind === "custom" && initialDue !== undefined && (
          <label className="ai-field">
            <span className="ai-label">Due date</span>
            <input type="date" className="ai-input" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        )}
        {kind === "proposed" && !!choices?.length && (
          <label className="ai-field">
            <span className="ai-label">Question</span>
            <select className="ai-input ai-question" aria-label="Part of question" value={choiceId} onChange={(e) => setChoiceId(e.target.value)}>
              <option value="">None</option>
              {choices.map((c) => <option key={c.id} value={c.id}>{c.question}</option>)}
            </select>
          </label>
        )}
        {kind === "proposed" && (
          <div className="ai-row">
            <span className="ai-label">Adds to the itinerary</span>
            {aiDraft ? (
              <span className="cmeta">
                {aiDraft.type === "hotel" ? `A stay at ${aiDraft.entry.name}` : `A ${aiDraft.entry.mode || "flight"} · ${aiDraft.entry.route}`} (drafted by the AI)
              </span>
            ) : (
              <div className="ai-who" role="group" aria-label="What it adds">
                <button type="button" className="ai-chip" aria-pressed={adds === "idea"} onClick={() => setAdds("idea")}>
                  Just an idea
                </button>
                <button type="button" className="ai-chip" aria-pressed={adds === "activity"} onClick={() => setAdds("activity")}>
                  An activity
                </button>
              </div>
            )}
          </div>
        )}
        {addsActivity && (
          <>
            <label className="ai-field">
              <span className="ai-label">As it reads on the day</span>
              <input className="ai-input" value={actText} placeholder={title.trim() || "The title"} maxLength={2000} onChange={(e) => setActText(e.target.value)} />
            </label>
            <DetailsField label="Description on the day" value={actDescription} onChange={setActDescription} maxLength={2000} />
            <TypeField tag={tag} setTag={setTag} />
          </>
        )}
      </div>
    </EditSheet>
  );
}
