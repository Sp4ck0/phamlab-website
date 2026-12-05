import { useEffect, type RefObject } from "react";
import type { TempUnit } from "../../../hooks/useSettings";
import { CATEGORY_COLORS, CATEGORY_EMOJI, googleMapsUrl, jumpTargetFor, placeKey, type JumpTarget } from "../../../lib/mapPoints";
import type { MapPointData, Task } from "../../../lib/types";
import { infoHtml } from "./infoCard";
import { GHOST_SIZE, ghostIcon, makePin, pinElement, type Pin } from "./pins";

interface GhostPins {
  mapInstance: RefObject<google.maps.Map | null>;
  mapReady: boolean;
  geocodedCandidates: (MapPointData & google.maps.LatLngLiteral)[];
  showCandidates: boolean;
  candidateMarkers: RefObject<Pin[]>;
  candidatePins: RefObject<Map<string, Pin>>;
  pinDates: RefObject<Map<Pin, string[] | undefined>>;
  proposedById: RefObject<Map<string, Task>>;
  jumpTargets: RefObject<Map<string, JumpTarget>>;
  tempUnitRef: RefObject<TempUnit>;
  pendingFocus: RefObject<string | null>;
  focusHandler: RefObject<(key: string) => void>;
  dimOtherDays: RefObject<() => void>;
  openInfo: (map: google.maps.Map, info: ReturnType<typeof infoHtml>, at?: Pin) => void;
}

// Ghost pins (not in the plan yet): their own layer, so a vote, a toggle or a new idea never
// rebuilds the planned pins or moves the view.
export function useGhostPins(ghosts: GhostPins) {
  const { mapInstance, mapReady, geocodedCandidates, showCandidates, candidateMarkers, candidatePins } = ghosts;
  const { pinDates, proposedById, jumpTargets, tempUnitRef, pendingFocus, focusHandler, dimOtherDays, openInfo } = ghosts;
  useEffect(() => {
    const map = mapInstance.current;
    if (!mapReady || !map || !showCandidates) return;
    const made = geocodedCandidates.map((p) => {
      const chosen = p.candidate === "chosen";
      const title = `${p.name} (${chosen ? "chosen, not in the plan yet" : "not settled yet"})`;
      const look = pinElement(GHOST_SIZE, ghostIcon(CATEGORY_EMOJI[p.category] ?? "📍", CATEGORY_COLORS[p.category], chosen));
      const marker = makePin(map, { lat: p.lat, lng: p.lng }, title, look, () => {
        const task = proposedById.current.get(p.id.split("|")[1] ?? "");
        const live =
          task?.kind === "proposed"
            ? task.outcome === "chosen" ? "Chosen" : "Proposed"
            : `To-do${task?.done ? " (done)" : ""}`;
        const votes = task?.votes ? ` · 👍 ${task.votes.yes.length} · 👎 ${task.votes.no.length}` : "";
        openInfo(map, infoHtml(p.name, `${live}${task ? `: ${task.title}` : ""}${votes}`, tempUnitRef.current, undefined, googleMapsUrl(p), jumpTargetFor(jumpTargets.current, p)), marker);
      }, 1);
      const key = placeKey(p);
      if (key) candidatePins.current.set(key, marker);
      if (p.dates) pinDates.current.set(marker, p.dates);
      return marker;
    });
    candidateMarkers.current = made;
    dimOtherDays.current();
    const pins = candidatePins.current;
    const dates = pinDates.current;
    if (pendingFocus.current) {
      const key = pendingFocus.current;
      pendingFocus.current = null;
      focusHandler.current(key);
    }
    return () => {
      made.forEach((m) => {
        m.map = null;
        dates.delete(m);
      });
      candidateMarkers.current = [];
      pins.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, geocodedCandidates, showCandidates]);
}
