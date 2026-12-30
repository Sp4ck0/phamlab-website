// A day as one ordered list of tiles: what the timeline renders, top to bottom.
//
// The order never depends on a guessed time. Hotels come first ("All day"), then
// all-day activities, then
// transport with no usable time, then the activities in their stored order. A
// transport row with a real departure time on this day is slotted in among the
// activities that have times. On a day with transport, hotels checked into today
// follow the last of it instead of coming first. Only-gaps placeholders and the
// tour box close the day. Proposed items that cover the day follow the
// same rule as transport: one with a time is slotted among the timed activities, one
// without goes after the activities.
import type { Change } from "./changeDiff";
import { actWindow, parseTime } from "./calendar";
import type { Span } from "./nowMarker";
import { actParts, participants } from "./tripLogic";
import type { FlightGroup, HotelGroup } from "./tripLogic";
import type { Act, ActionItem, Group, ResolvedDay, Task, Who } from "./types";

/** An activity row as DayCard builds it: its diff state, its real index (-1 for a ghost) and, for a rewrite, the old wording. */
export type ActRow = Change<Act> & { prev?: Act; ai: number };

/** An action item on a day: a to-do (`todo`, shown in the day's own block, not the timeline) or a proposed item (`task`). `time` only counts on its own first day. */
export interface DayItem {
  id: string;
  time?: string;
  task?: Task;
  todo?: ActionItem;
}

export type TimelineEntry =
  // `key` is unique within the day and is what open/closed state is stored under;
  // `domKey` is set when the tile gets an element id (a removed ghost has none).
  | { kind: "hotel"; key: string; domKey?: string; change: Change<HotelGroup> }
  | { kind: "transport"; key: string; domKey?: string; time?: string; minutes?: number; change: Change<FlightGroup> }
  | { kind: "activity"; key: string; domKey?: string; time?: string; minutes?: number; row: ActRow }
  | { kind: "item"; key: string; domKey: string; time?: string; minutes?: number; item: DayItem }
  | { kind: "plan"; key: "plan" }
  | { kind: "gap"; key: string; task: Task }
  | { kind: "lodging"; key: "lodging"; done: boolean }
  | { kind: "tour"; key: "tour" };

const DEPARTS = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/;

/** The first hop's departure as "HH:MM", only when it has a time and falls on `date`. Free text (legacy legs) never counts. */
export function departureTime(g: Pick<FlightGroup, "segments">, date: string): string | undefined {
  const hit = DEPARTS.exec(g.segments?.[0]?.depart ?? "");
  return hit && hit[1] === date ? `${hit[2]}:${hit[3]}` : undefined;
}

const minutesOf = (hhmm: string) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5);

export interface TimelineInput {
  date: string;
  hotels: Change<HotelGroup>[];
  flights: Change<FlightGroup>[];
  acts: ActRow[];
  /** Only gaps: transport still to be entered, as placeholder tiles. */
  gaps: Task[];
  /** Proposed items that cover this day. */
  items?: DayItem[];
  /** Nothing is planned for the day yet: a placeholder tile where the activities would be. */
  plan?: boolean;
  /** The night has no hotel entry: a placeholder tile at the end of the day; `done` means none is needed. */
  lodging?: { done: boolean };
  tour: boolean;
}

export function buildTimeline({ date, hotels, flights, acts, gaps, tour, items = [], plan = false, lodging }: TimelineInput): TimelineEntry[] {
  const out: TimelineEntry[] = [];

  // The hotel being left goes first, then one stayed in last night, then one checked into
  // today, each in data order. The old hotel may also be listed on the next day, so
  // "being left" alone isn't enough: anything not checked into today sits above what is.
  const rank = (g: HotelGroup) => (g.checkOut && !g.checkIn ? 0 : !g.checkIn ? 1 : 2);
  const ordered = [...hotels].sort((a, b) => rank(a.item) - rank(b.item));
  const hotelEntries = ordered.map((change, i): TimelineEntry & { kind: "hotel" } => {
    const gone = change.state === "gone";
    const key = gone ? `gone:hotel:${i}` : change.item.srcs[0];
    return { kind: "hotel", key, domKey: gone ? undefined : key, change };
  });
  // You can't check in before you get there: with transport on the day, these wait for it.
  const arriving = flights.length ? hotelEntries.filter((e) => e.change.item.checkIn) : [];
  out.push(...hotelEntries.filter((e) => !arriving.includes(e)));

  const actEntries = acts.map((row, i): TimelineEntry & { kind: "activity" } => {
    const gone = row.state === "gone";
    const key = gone ? `gone:act:${i}` : `act:${row.ai}`;
    const { time } = actParts(row.item);
    const clock = parseTime(time);
    return { kind: "activity", key, domKey: gone ? undefined : key, time: time || undefined, minutes: clock ? clock.h * 60 + clock.m : undefined, row };
  });
  // All-day activities take the whole day, like a hotel: right after the hotels, in data order.
  const wholeDay = (e: TimelineEntry & { kind: "activity" }) => typeof e.row.item !== "string" && !!e.row.item.allDay;
  out.push(...actEntries.filter(wholeDay));
  const dayActs = actEntries.filter((e) => !wholeDay(e));

  const transport = flights.map((change, i): TimelineEntry & { kind: "transport" } => {
    const gone = change.state === "gone";
    const key = gone ? `gone:transport:${i}` : change.item.ids[0];
    const time = departureTime(change.item, date);
    return { kind: "transport", key, domKey: gone ? undefined : key, time, minutes: time ? minutesOf(time) : undefined, change };
  });
  for (const t of transport) if (t.minutes === undefined) out.push(t);
  const itemEntries = items.map((item): TimelineEntry & { kind: "item" } => {
    const clock = parseTime(item.time);
    const key = `item:${item.id}`;
    return { kind: "item", key, domKey: key, time: clock ? item.time : undefined, minutes: clock ? clock.h * 60 + clock.m : undefined, item };
  });
  // Timed transport and items, earliest first (transport first, then data order, for equal times).
  type Timed = (TimelineEntry & { kind: "transport" }) | (TimelineEntry & { kind: "item" });
  const timed: Timed[] = [...transport, ...itemEntries].filter((t) => t.minutes !== undefined).sort((a, b) => a.minutes! - b.minutes!);

  const lastTimed = dayActs.reduce((last, e, i) => (e.minutes !== undefined ? i : last), -1);

  // No timed activity to slot between: timed transport and items close the transport block together, in time order.
  if (lastTimed < 0) out.push(...timed.splice(0));
  dayActs.forEach((e, i) => {
    if (e.minutes !== undefined) {
      // Before the first activity that starts later; an equal time sorts after the activity.
      while (timed.length && timed[0].minutes! < e.minutes) out.push(timed.shift()!);
    }
    out.push(e);
    if (i === lastTimed) out.push(...timed.splice(0));
  });

  if (plan) out.push({ kind: "plan", key: "plan" });
  out.push(...timed.splice(0));
  for (const e of itemEntries) if (e.minutes === undefined) out.push(e);
  for (const task of gaps) out.push({ kind: "gap", key: `gap:${task.key}`, task });
  if (lodging) out.push({ kind: "lodging", key: "lodging", done: lodging.done });
  if (tour) out.push({ kind: "tour", key: "tour" });
  out.splice(out.findLastIndex((e) => e.kind === "transport") + 1, 0, ...arriving);
  return out;
}

const ARRIVES = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/;

// When transport leaving at `start` on `date` is over: the last hop's arrival that day, the end
// of the day when it lands on a later one, `start` itself when no arrival is known.
function arrivalMinutes(g: Pick<FlightGroup, "segments">, date: string, start: number): number {
  const segs = g.segments ?? [];
  const hit = ARRIVES.exec(segs[segs.length - 1]?.arrive ?? "");
  const end = !hit ? start : hit[1] === date ? +hit[2] * 60 + +hit[3] : hit[1] > date ? 24 * 60 : start;
  return Math.max(end, start);
}

// The timed tiles of a day as spans, for placing "now" among them. An activity lasts as
// actWindow says. Transport runs from its departure to the last hop's arrival that day
// (to the end of the day when it lands on a later one; a moment when no arrival is known).
// A timed proposed item is a moment too: the line passes it, but it is never "under way".
// Ghosts and untimed tiles are left out.
export function timelineSpans(entries: TimelineEntry[], day: Pick<ResolvedDay, "date" | "acts">): Span[] {
  const out: Span[] = [];
  for (const e of entries) {
    if (e.kind === "activity" && e.domKey && e.minutes !== undefined) {
      const w = actWindow(e.row.item, day, e.row.ai);
      if (w) out.push({ key: e.key, start: e.minutes, end: w.endMinutes });
    } else if (e.kind === "transport" && e.domKey && e.minutes !== undefined) {
      out.push({ key: e.key, start: e.minutes, end: arrivalMinutes(e.change.item, day.date, e.minutes) });
    } else if (e.kind === "item" && e.minutes !== undefined) {
      out.push({ key: e.key, start: e.minutes, end: e.minutes });
    }
  }
  return out;
}

// Which tiles clash: an open proposed item with a time against an activity or transport already
// in the plan, when it starts at the same time or inside that entry's known span (an activity's
// own end time, transport until it arrives). Starting inside the guessed length of an activity
// with no end time (as actWindow has it) is only a `maybe`. Two proposals never clash: they are
// options to vote between. Nor do entries with nobody in common.
// Each clashing tile's key maps to the others'.
export interface Clash { key: string; maybe: boolean }

export function timelineConflicts(entries: TimelineEntry[], day: Pick<ResolvedDay, "date" | "acts">, groups: Group[]): Map<string, Clash[]> {
  // False only when both sides name people on the day and no one is on both.
  const shareSomeone = (a: Who | undefined, b: Who | undefined) => {
    const x = participants(a, groups, day.date)?.people;
    const y = participants(b, groups, day.date)?.people;
    return !x?.length || !y?.length || x.some((g) => y.includes(g));
  };
  const planned: { key: string; start: number; end: number; guessed?: boolean; who?: Who }[] = [];
  for (const e of entries) {
    if (e.kind === "activity" && e.domKey && e.minutes !== undefined) {
      const a = e.row.item;
      if (typeof a !== "string" && a.allDay) continue;
      const w = actWindow(a, day, e.row.ai);
      planned.push({ key: e.key, start: e.minutes, end: w?.endMinutes ?? e.minutes, guessed: !!w && !w.end, who: typeof a === "string" ? undefined : a.who });
    } else if (e.kind === "transport" && e.domKey && e.minutes !== undefined) {
      planned.push({ key: e.key, start: e.minutes, end: arrivalMinutes(e.change.item, day.date, e.minutes), who: e.change.item.who });
    }
  }
  const out = new Map<string, Clash[]>();
  const add = (key: string, other: string, maybe: boolean) => out.set(key, [...(out.get(key) ?? []), { key: other, maybe }]);
  for (const e of entries) {
    if (e.kind !== "item" || e.minutes === undefined) continue;
    const { task } = e.item;
    if (!task || task.done || task.outcome) continue;
    // Who the entry it would add names, else who the proposal itself is for.
    const who = task.proposes?.entry.who ?? task.who;
    for (const p of planned) {
      if ((e.minutes === p.start || (e.minutes > p.start && e.minutes < p.end)) && shareSomeone(who, p.who)) {
        const maybe = !!p.guessed && e.minutes !== p.start;
        add(e.key, p.key, maybe);
        add(p.key, e.key, maybe);
      }
    }
  }
  return out;
}
