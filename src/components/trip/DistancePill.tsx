import { formatDistance } from "../../lib/distance";
import type { DistanceChip } from "../../lib/distanceChips";
import { useDistanceUnit } from "../../lib/myLocation";

export function DistancePill({ chip }: { chip: DistanceChip }) {
  const text = formatDistance(chip.meters, useDistanceUnit());
  const what = chip.fromYou ? "from you" : "from the previous place";
  return (
    <span className="dist-pill" title={`${text} ${what}, in a straight line`}>
      <span aria-hidden="true">{chip.fromYou ? "📍" : "↔"}</span> {text}
      {chip.fromYou ? " away" : ""}
    </span>
  );
}
