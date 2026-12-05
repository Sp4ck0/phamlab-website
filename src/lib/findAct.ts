import type { Act, Place } from "./types";

// Activities are saved by their row on the day, and rows move while an editor is open (someone
// else, or an AI, adds or removes one). This finds the activity the editor was opened on.

// The server fills in a place's map id some time after a save; that isn't someone changing it.
const comparable = (act: Act, opened: Act) => {
  if (typeof act === "string" || typeof opened === "string" || !act.places) return JSON.stringify(act);
  const places = act.places.map((p: Place, i) => (opened.places?.[i] && !opened.places[i].placeId ? { ...p, placeId: undefined } : p));
  return JSON.stringify({ ...act, places });
};
const title = (act: Act) => (typeof act === "string" ? act : act.text);

/** The row `opened` is on now (`same`), or, if it was changed or removed, the row to leave its editor on. */
export function findAct(acts: Act[], opened: Act, row: number): { row: number; same: boolean } {
  // Its old row wins, so of two identical activities the one opened is kept.
  const find = (match: (a: Act) => boolean) => (acts[row] !== undefined && match(acts[row]) ? row : acts.findIndex(match));
  const want = JSON.stringify(opened);
  const same = find((a) => comparable(a, opened) === want);
  if (same >= 0) return { row: same, same: true };
  const titled = find((a) => title(a) === title(opened));
  return { row: titled >= 0 ? titled : Math.max(0, Math.min(row, acts.length - 1)), same: false };
}
