import { OFFLINE_MESSAGE } from "../../lib/offline";
import { serverMessage } from "../../lib/serverError";
import type { Who } from "../../lib/types";

// What a failed save or delete says: the ConvexError text meant for a person (from the
// backend, or an editor's own check), otherwise a plain line. Never a raw error's text.
// An empty ConvexError is an edit refused while offline (lib/offline.ts): its toast would
// be behind the sheet, so say it here too.
export function errorText(e: unknown, what: "save" | "delete") {
  return serverMessage(e, `Couldn't ${what} — try again.`) || OFFLINE_MESSAGE;
}

// "Everyone" is stored as no `who` at all, so only real group ids are chips.
export const whoIds = (who: Who | undefined) =>
  (who === undefined ? [] : Array.isArray(who) ? who : [who]).filter((id) => id !== "all");

export const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

// On a touch screen, opening an existing entry doesn't throw the keyboard over it.
export const isTouch = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
