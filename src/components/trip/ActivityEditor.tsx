import { ConvexError } from "convex/values";
import { useState } from "react";
import type { Act, ActTiming, Group, Place, Who } from "../../lib/types";
import { cleanPlaces } from "./PlacesEditor";
import { EditSheet } from "./EditSheet";
import { AllDayField, DetailsField, PlacesField, TimeFields, TitleField, TypeField, WhoField } from "./editFields";
import { isTouch, sameIds, whoIds } from "./editText";

interface Props {
  /** The sheet's heading. */
  title?: string;
  /** The title. */
  initial: string;
  /** The supporting line under the title, or none. */
  initialDescription?: string;
  initialPlaces?: Place[];
  /** The activity's time and end time ("HH:MM"), or none. */
  initialTime?: string;
  initialEndTime?: string;
  /** It takes the whole day, like a hotel. */
  initialAllDay?: boolean;
  /** Who is joining (absent = everyone), and the trip's travelers to pick from; no picker without any. */
  initialWho?: Who;
  groups?: Group[];
  /** Its type (Food, Sightsee…), or none. */
  initialTag?: string;
  /** `timing` holds only what changed (null = cleared). */
  onSave: (text: string, places: Place[], timing: ActTiming) => Promise<unknown>;
  onCancel: () => void;
  /** Removes the activity. The editor asks "Delete this activity?" first. Omitted = no Delete button. */
  onDelete?: (expected: Act) => Promise<unknown>;
  /** The whole activity as shown when the editor opened; a delete is checked against it. */
  openedAct?: Act;
  /** It was approved from an item: `onDelete` then takes it back out of the itinerary (the item reopens) instead of deleting it. */
  fromProposal?: boolean;
}

// Edits one activity: title, timing (all day, or a time and an end time), who, places,
// description and type. The end time isn't shown on the card; it sets when the Add to
// Google Calendar event ends.
export function ActivityEditor({ title = "Edit activity", initial, initialDescription, initialPlaces, initialTime, initialEndTime, initialAllDay = false, initialWho, groups = [], initialTag, onSave, onCancel, onDelete, openedAct, fromProposal = false }: Props) {
  // What the person opened, kept even if the day updates underneath: saving sends only what
  // differs from this, and a delete is checked against it, not the current row.
  const [start] = useState(() => ({
    act: openedAct ?? (initial as Act),
    description: initialDescription ?? "",
    places: initialPlaces ?? [],
    time: initialTime ?? "",
    endTime: initialEndTime ?? "",
    allDay: initialAllDay,
    who: whoIds(initialWho),
    tag: initialTag ?? "",
    text: initial,
  }));
  const [text, setText] = useState(start.text);
  const [description, setDescription] = useState(start.description);
  const [allDay, setAllDay] = useState(start.allDay);
  const [time, setTime] = useState(start.time);
  const [endTime, setEndTime] = useState(start.endTime);
  const [places, setPlaces] = useState<Place[]>(start.places);
  const [who, setWho] = useState<string[]>(start.who);
  const [tag, setTag] = useState(start.tag);

  const dirty =
    text !== start.text || description !== start.description || allDay !== start.allDay || time !== start.time ||
    endTime !== start.endTime || tag !== start.tag || !sameIds(who, start.who) ||
    JSON.stringify(places) !== JSON.stringify(start.places);

  async function save() {
    // The same checks the server makes, said before a round trip.
    if (!allDay && endTime && !time) throw new ConvexError("Set a start time before an end time.");
    if (!allDay && endTime && endTime === time) throw new ConvexError("End time can't be the same as the start time.");
    // Only what changed is sent: a text-only edit never moves the activity.
    const timing: ActTiming = {};
    if (allDay !== start.allDay) timing.allDay = allDay;
    if (!allDay) {
      if (time !== start.time) timing.time = time || null;
      // Sent with a new start too, so what's saved is the end (and day) the editor shows.
      if (endTime !== start.endTime || (timing.time && endTime)) timing.endTime = endTime || null;
    }
    // Same for the description: only a change is sent, and an emptied box clears it.
    if (description.trim() !== start.description.trim()) timing.description = description.trim() || null;
    if (!sameIds(who, start.who)) timing.who = who.length ? who : null;
    if (tag !== start.tag) timing.tag = tag || null;
    await onSave(text, cleanPlaces(places), timing);
  }

  return (
    <EditSheet
      title={title}
      dirty={dirty}
      canSave={!!text.trim()}
      autoFocus={!initial || !isTouch()}
      onSave={save}
      onClose={onCancel}
      remove={
        onDelete && {
          label: fromProposal ? "Take out of itinerary" : "Delete",
          question: fromProposal ? "Take this out of the itinerary? Its item goes back to Action Items." : "Delete this activity?",
          yes: fromProposal ? "Yes, take it out" : "Yes, delete",
          busy: fromProposal ? "Taking out…" : "Deleting…",
          run: () => onDelete(start.act),
        }
      }
    >
      <TitleField value={text} onChange={setText} maxLength={2000} placeholder="What's happening?" name="Activity text" />
      <div className="ai-row">
        <span className="ai-label">When</span>
        <AllDayField checked={allDay} onChange={setAllDay} />
        {!allDay && <TimeFields time={time} endTime={endTime} setTime={setTime} setEndTime={setEndTime} />}
      </div>
      <WhoField groups={groups} who={who} setWho={setWho} />
      <PlacesField places={places} setPlaces={setPlaces} />
      <DetailsField value={description} onChange={setDescription} maxLength={2000} name="Activity description" />
      <TypeField tag={tag} setTag={setTag} />
    </EditSheet>
  );
}
