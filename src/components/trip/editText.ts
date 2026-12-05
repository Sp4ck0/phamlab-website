import { OFFLINE_MESSAGE } from "../../lib/offline";
import { serverMessage } from "../../lib/serverError";
import type { Who } from "../../lib/types";

// What a failed save or delete says. A ConvexError carries what the backend meant to say
// (production hides plain Errors); otherwise Convex wraps server errors and the useful part
// is the last line. An empty ConvexError is an edit refused while offline (lib/offline.ts):
// its toast would be behind the sheet, so say it here too.
export function errorText(e: unknown, what: "save" | "delete") {
  const last = e instanceof Error ? (e.message.split("\n").pop() ?? "") : "";
  const fallback = last.replace(/^(Uncaught )?Error:\s*/, "") || `Couldn't ${what} — try again.`;
  return serverMessage(e, fallback) || OFFLINE_MESSAGE;
}

// "Everyone" is stored as no `who` at all, so only real group ids are chips.
export const whoIds = (who: Who | undefined) =>
  (who === undefined ? [] : Array.isArray(who) ? who : [who]).filter((id) => id !== "all");

export const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

// On a touch screen, opening an existing entry doesn't throw the keyboard over it.
export const isTouch = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
