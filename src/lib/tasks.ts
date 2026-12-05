// Helpers for the backend's task list (convex/travel/tasks.ts).
import type { Choice, Priority, Status, Task, TaskScope, Vote } from "./types";

import { fmtDow, modeLabel } from "./tripLogic";

// Yes / no counts for a proposed item, with the viewer's own tap (`pending`,
// null = cleared) laid over what the server last said.
export function voteTally(task: Task, pending: Vote | null | undefined) {
  const votes = task.votes ?? { yes: [], no: [], mine: null };
  const mine = pending !== undefined ? pending : votes.mine;
  const count = (v: Vote) => votes[v].length - (votes.mine === v ? 1 : 0) + (mine === v ? 1 : 0);
  return { mine, yes: count("yes"), no: count("no"), votes };
}

// Each option of a question gets its `choice`. The options with the most picks (dropped ones
// aside) are leading; `pending` votes count, so the marks move as soon as the viewer taps.
export function withChoices(tasks: Task[], choices: Choice[] | undefined, pending: Record<string, Vote | null>): Task[] {
  if (!choices?.length) return tasks;
  const byId = new Map(choices.map((c) => [c.id, c]));
  const id = (t: Task) => t.key.slice("item:".length);
  const options = tasks
    .filter((t) => t.choiceId && byId.has(t.choiceId))
    .map((t) => ({ task: t, ...voteTally(t, pending[id(t)]) }));
  return tasks.map((t) => {
    const choice = t.choiceId ? byId.get(t.choiceId) : undefined;
    if (!choice) return t;
    const peers = options.filter((o) => o.task.choiceId === choice.id && o.task.outcome !== "dropped");
    const most = Math.max(0, ...peers.map((o) => o.yes));
    return {
      ...t,
      choice: {
        question: choice.question,
        pick: choice.pick,
        leading: most > 0 && peers.some((o) => o.task.key === t.key && o.yes === most),
        otherPicks: peers.filter((o) => o.task.key !== t.key && !o.task.outcome && o.mine === "yes").map((o) => id(o.task)),
      },
    };
  });
}

export const dow = (iso: string) => fmtDow(new Date(iso + "T00:00:00"));

export const scopeStart = (s: TaskScope): string | undefined => (s.kind === "day" ? s.date : s.kind === "range" ? s.start : undefined);
export const scopeEnd = (s: TaskScope): string | undefined => (s.kind === "day" ? s.date : s.kind === "range" ? s.end : undefined);

// "Fri Nov 20", "Fri Nov 20 – Sun Nov 22", or "Whole trip".
export function scopeLabel(s: TaskScope): string {
  if (s.kind === "trip") return "Whole trip";
  if (s.kind === "day") return dow(s.date);
  return `${dow(s.start)} – ${dow(s.end)}`;
}

// Does the task apply on this day? A whole-trip task applies on every day.
export function coversDay(s: TaskScope, date: string): boolean {
  if (s.kind === "trip") return true;
  if (s.kind === "day") return s.date === date;
  return s.start <= date && date <= s.end;
}

// The pill beside a task: what is being booked, or the kind of task.
export function kindLabel(t: Task): string | undefined {
  if (t.kind === "booking") return t.mode === "hotel" ? "Hotel" : modeLabel(t.mode);
  if (t.kind === "lodging") return "Hotel";
  if (t.kind === "plan") return "Plan";
  if (t.kind === "transport") return "Transport";
  if (t.kind === "details") return "Missing details";
  if (t.kind === "deadline") return "Free cancellation";
  if (t.kind === "proposed") return "Proposed";
  return undefined;
}

// High first, then medium, then low or none (which sort together).
export const priorityRank = (p: Priority | undefined) => (p === "high" ? 0 : p === "medium" ? 1 : 2);
export const PRIORITY_LABELS: Record<Priority, string> = { high: "High", medium: "Medium", low: "Low" };

const BOOKING = "booking:";

// A state key as the tiles know it (the bare `<date>|f|…` / `<date>|h|…` id).
export const bookingId = (key: string) => key.slice(BOOKING.length);
export const bookingKey = (id: string) => BOOKING + id;

// Tile ticks, derived from the booking tasks: each ref's own done-state,
// "booked" when done. A booking the itinerary already marks booked and nobody
// flipped is not a task, so it has no tick and its own status shows.
export function ticksFromTasks(tasks: Task[]): Record<string, Status> {
  const out: Record<string, Status> = {};
  for (const t of tasks) {
    if (t.kind !== "booking") continue;
    t.refs.forEach((ref, i) => {
      out[bookingId(ref)] = t.refsDone[i] ? "booked" : "needed";
    });
  }
  return out;
}

// Dates that still have something open: a hotel/transport still to book, a
// night with no hotel entered, a blank day still to plan, a move with no transport entered, or an open
// decision / proposed item / to-do tied to a day or date range (it marks each
// date it covers; a whole-trip item would mark every day, so it marks none).
// A free-cancellation `deadline` is information, not something missing, so it
// marks nothing (it stays in the task list).
// Each ref's key carries its own date right after the prefix
// (`booking:2040-01-02|…`), so a stay or run of blank days that merged into one
// task still marks only the nights/days that are actually open.
export function gapDates(tasks: Task[]): Set<string> {
  const out = new Set<string>();
  for (const t of tasks) {
    if (t.kind === "deadline") continue;
    if (t.kind !== "booking" && t.kind !== "lodging" && t.kind !== "plan" && t.kind !== "transport" && t.kind !== "details") {
      const start = scopeStart(t.scope);
      const end = scopeEnd(t.scope);
      if (t.done || !start || !end) continue;
      for (let d = new Date(start + "T00:00:00Z"); ; d.setUTCDate(d.getUTCDate() + 1)) {
        const iso = d.toISOString().slice(0, 10);
        if (iso > end) break;
        out.add(iso);
      }
      continue;
    }
    let firstOpen: string | undefined;
    t.refs.forEach((ref, i) => {
      if (t.refsDone[i]) return;
      const start = ref.indexOf(":") + 1;
      const date = ref.slice(start, start + 10);
      out.add(date);
      if (!firstOpen || date < firstOpen) firstOpen = date;
    });
    // A hotel stay's carried nights ("same") have no entry of their own, but each is
    // still a night without a booking: count every night from the first open one.
    const end = t.kind === "booking" && t.mode === "hotel" ? scopeEnd(t.scope) : undefined;
    if (firstOpen && end) {
      for (let d = new Date(firstOpen + "T00:00:00Z"); ; d.setUTCDate(d.getUTCDate() + 1)) {
        const iso = d.toISOString().slice(0, 10);
        if (iso > end) break;
        out.add(iso);
      }
    }
  }
  return out;
}

// The gaps a day card can't see from its own tiles, per date: whether it is still
// blank and needs a plan, which moves have no transport entered, and which booked
// transport tiles still lack a required field (`details`, matched to its tile by
// key). (An unbooked hotel or flight already shows on its tile as "needed".)
export interface DayGaps {
  plan: boolean;
  transport: Task[];
  details: Task[];
  /** The night has no hotel entry; `done` means no lodging is needed. */
  lodging?: { done: boolean };
}

export function dayGaps(tasks: Task[]): Record<string, DayGaps> {
  const out: Record<string, DayGaps> = {};
  for (const t of tasks) {
    if (t.kind !== "lodging" && t.kind !== "plan" && t.kind !== "transport" && t.kind !== "details") continue;
    t.refs.forEach((ref, i) => {
      // A ticked night is still told to its day card, which says no lodging is needed.
      if (t.refsDone[i] && t.kind !== "lodging") return;
      const start = ref.indexOf(":") + 1;
      const gaps = (out[ref.slice(start, start + 10)] ??= { plan: false, transport: [], details: [] });
      if (t.kind === "lodging") gaps.lodging = { done: t.refsDone[i] };
      else if (t.kind === "plan") gaps.plan = true;
      else if (t.kind === "details") gaps.details.push(t);
      else if (!gaps.transport.includes(t)) gaps.transport.push(t);
    });
  }
  return out;
}

// Stored item ids that are done, for the per-day checklists.
export function doneItems(tasks: Task[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const t of tasks) if (t.editable && t.kind !== "proposed" && t.done) out[t.key.slice("item:".length)] = true;
  return out;
}
