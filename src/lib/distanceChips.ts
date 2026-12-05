// Which of a day's tiles get a distance chip, and what it measures: from you for the tile under
// way and the next one today, otherwise from the previous tile with a place.
import { distanceMeters, type LatLng } from "./distance";
import { placeKey } from "./mapPoints";
import type { NowPosition, Span } from "./nowMarker";
import { isPlaceholderHotel } from "./tileHeaders";
import type { TimelineEntry } from "./timeline";
import { actParts } from "./tripLogic";
import type { Place } from "./types";

/** A tile that is somewhere (`place`), or one that travels (`leg`), which no distance is measured across.
 *  A `proposal` is measured like any place, but isn't in the plan, so nothing is measured from it. */
export type Stop = { key: string; place: Place; proposal?: true; leg?: never } | { key: string; leg: true; place?: never; proposal?: never };

export interface DistanceChip {
  fromYou: boolean;
  meters: number;
}

// A place can be looked up by Place ID or address; a bare name can't.
const findable = (places?: Place[]) => places?.find((p) => placeKey(p));
const hotelPlace = (h: { name: string; address?: string; placeId?: string }) =>
  isPlaceholderHotel(h) ? undefined : findable([{ name: h.name, address: h.address, placeId: h.placeId }]);

/** The day's tiles that matter for distance, in timeline order. Tiles with no place are left out. */
export function stopsOf(entries: TimelineEntry[]): Stop[] {
  return entries.flatMap((e): Stop[] => {
    let place: Place | undefined;
    if (e.kind === "gap") return [{ key: e.key, leg: true }];
    if (e.kind === "transport") return e.change.state === "gone" ? [] : [{ key: e.key, leg: true }];
    if (e.kind === "hotel") place = e.change.state === "gone" ? undefined : hotelPlace(e.change.item);
    else if (e.kind === "activity") place = e.row.state === "gone" ? undefined : findable(actParts(e.row.item).places);
    else if (e.kind === "item") {
      const { task, todo } = e.item;
      const proposes = task?.proposes ?? todo?.proposes;
      place = findable(task?.places ?? todo?.places) ?? (proposes?.type === "hotel" ? hotelPlace(proposes.entry) : undefined);
    }
    if (!place) return [];
    return [e.kind === "item" ? { key: e.key, place, proposal: true } : { key: e.key, place }];
  });
}

/** The keys of the tile under way and the one after it, or of the next one when nothing is under way. */
export function currentAndNext(pos: NowPosition | null, spans: Span[]): string[] {
  if (pos?.kind === "before" || pos?.kind === "between") return [pos.beforeKey];
  if (pos?.kind !== "during") return [];
  const timed = [...spans].sort((a, b) => a.start - b.start);
  const next = timed[timed.findIndex((s) => s.key === pos.key) + 1];
  return next ? [pos.key, next.key] : [pos.key];
}

/** A chip per tile key. A tile that can't be located is skipped, as if it had no place. */
export function distanceChips(
  stops: Stop[],
  locate: (p: Place) => LatLng | undefined,
  here: LatLng | null,
  fromYou: string[]
): Map<string, DistanceChip> {
  const chips = new Map<string, DistanceChip>();
  let previous: LatLng | null = null;
  for (const stop of stops) {
    if (stop.leg) {
      previous = null;
      continue;
    }
    const at = locate(stop.place);
    if (!at) continue;
    const mine = !!here && fromYou.includes(stop.key);
    const from = mine ? here : previous;
    if (from) chips.set(stop.key, { fromYou: mine, meters: distanceMeters(from, at) });
    if (!stop.proposal) previous = at;
  }
  return chips;
}
