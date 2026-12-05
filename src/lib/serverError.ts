import { ConvexError } from "convex/values";

/**
 * The text to show a person for a failed Convex call. Production redacts the
 * message of a plain Error ("Server Error"), so only a ConvexError's data
 * carries what the backend meant to say; anything else gets `fallback`.
 */
export function serverMessage(err: unknown, fallback: string): string {
  return err instanceof ConvexError && typeof err.data === "string" ? err.data : fallback;
}

/**
 * For the screens that show whatever the backend said: its ConvexError text, or
 * (on a dev deployment, which doesn't redact them) a plain Error's.
 */
export function errorText(e: unknown) {
  const msg = e instanceof Error ? e.message : "";
  // Production redacts the text of a plain Error, so the backend throws a
  // ConvexError for what people should read (serverMessage). The regex still
  // covers a dev deployment, which shows plain Errors.
  const m = msg.match(/Uncaught Error: (.*?)(?: at |\n|$)/);
  return serverMessage(e, m?.[1] ?? "Something went wrong");
}
