import { useMemo } from "react";
import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import { useAccessCode } from "./useAccessCode";
import { useOfflineCopy } from "./useOffline";
import type { Trip } from "../lib/types";
import { joinTrip } from "../lib/joinTrip";

export function useTrip(slug: string | undefined) {
  const { code } = useAccessCode();
  // Two queries, so an edit to the days or to the action items re-sends only that half.
  const args = slug ? { slug, code } : "skip";
  const core = useQuery(api.trips.getTripCore, args) as Omit<Trip, "actionItems"> | null | undefined;
  const items = useQuery(api.trips.getTripItems, args) as Trip["actionItems"] | null | undefined;
  const result = useMemo(() => joinTrip(core, items), [core, items]);
  // Offline, the copy kept on this device from the last visit (lib/offline.ts).
  const { value, offline, savedAt, missing } = useOfflineCopy(slug ? `trip:${slug}` : null, result);
  return {
    trip: value,
    isLoading: slug !== undefined && value === undefined && !missing,
    // undefined = loading, null = not found/not authorized, Trip = ok
    offline,
    // Set when the trip shown is the copy on this device (offline).
    savedAt,
    // Offline, and this trip was never opened on this device.
    notSaved: missing,
  };
}
