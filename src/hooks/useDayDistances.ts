import { useEffect, useState } from "react";
import type { LatLng } from "../lib/distance";
import { currentAndNext, distanceChips, stopsOf, type DistanceChip } from "../lib/distanceChips";
import { placeKey } from "../lib/mapPoints";
import { useDistancesOn, useMyLocation } from "../lib/myLocation";
import type { NowPosition, Span } from "../lib/nowMarker";
import type { TimelineEntry } from "../lib/timeline";
import { cachedLatLng, geocodePlace } from "./useGeocodedPoints";

/**
 * The distance chips for one day's tiles, by tile key; none unless Distances is on and the day is
 * `shown`. Places are looked up only when `canLookUp` (the site's map switch); otherwise only ones
 * already known on this device are measured.
 */
export function useDayDistances(
  entries: TimelineEntry[],
  { shown, canLookUp, nowPos, spans }: { shown: boolean; canLookUp: boolean; nowPos: NowPosition | null; spans: Span[] }
): Map<string, DistanceChip> {
  const on = useDistancesOn() && shown;
  const fromYou = on ? currentAndNext(nowPos, spans) : [];
  const { pos } = useMyLocation(fromYou.length > 0);
  const stops = on ? stopsOf(entries) : [];
  const [found, setFound] = useState<Record<string, LatLng>>({});
  const locate = (p: { placeId?: string; address?: string; name: string }) => found[placeKey(p)!] ?? cachedLatLng(p);

  const missing = canLookUp ? stops.flatMap((s) => (s.place && !locate(s.place) ? [s.place] : [])) : [];
  const missingKey = missing.map(placeKey).join("|");
  useEffect(() => {
    let live = true;
    void (async () => {
      for (const p of missing) {
        const at = await geocodePlace(p);
        if (!live) return;
        if (at) setFound((f) => ({ ...f, [placeKey(p)!]: at }));
      }
    })();
    return () => {
      live = false;
    };
    // The places are tracked by their keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingKey]);

  return distanceChips(stops, locate, pos, fromYou);
}
