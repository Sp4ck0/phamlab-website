import type { Trip } from "./types";

/** The trip from its two queries (getTripCore, getTripItems): undefined while either is
 *  loading, null when there is no such trip or no access to it. */
export function joinTrip(
  core: Omit<Trip, "actionItems"> | null | undefined,
  actionItems: Trip["actionItems"] | null | undefined
): Trip | null | undefined {
  if (core === undefined || actionItems === undefined) return undefined;
  if (core === null || actionItems === null) return null;
  return { ...core, actionItems };
}
