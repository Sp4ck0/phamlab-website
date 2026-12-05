import { CATEGORY_COLORS, CATEGORY_EMOJI, CATEGORY_LABELS } from "../../../lib/mapPoints";
import type { MapPointData } from "../../../lib/types";
import { ghostIcon } from "./pins";

interface Props {
  geocoded: MapPointData[];
  geocodedMarks: unknown[];
  geocodedCandidates: unknown[];
  showCandidates: boolean;
  setShowCandidates: (update: (shown: boolean) => boolean) => void;
}

export function MapLegend({ geocoded, geocodedMarks, geocodedCandidates, showCandidates, setShowCandidates }: Props) {
  return (
    <div className="map-legend">
      {Object.entries(CATEGORY_LABELS).map(([cat, label]) => {
        const inUse = geocoded.some((p) => p.category === cat);
        if (!inUse) return null;
        return (
          <span className="map-legend-item" key={cat}>
            <span className="dot" style={{ background: CATEGORY_COLORS[cat as keyof typeof CATEGORY_COLORS] }} />
            {CATEGORY_EMOJI[cat as keyof typeof CATEGORY_EMOJI] ?? ""} {label}
          </span>
        );
      })}
      {geocodedMarks.length > 0 && (
        <span className="map-legend-item">
          <span className="map-mark-swatch" />
          Marked by the AI
        </span>
      )}
      {geocodedCandidates.length > 0 && (
        <button
          type="button"
          className="map-legend-item map-legend-toggle"
          aria-pressed={showCandidates}
          title={showCandidates ? "Hide places that aren't in the plan yet (ideas and to-dos)" : "Show places that aren't in the plan yet (ideas and to-dos)"}
          onClick={() => setShowCandidates((v) => !v)}
        >
          <img className="ghost" src={ghostIcon("📍", CATEGORY_COLORS.other, false)} alt="" />
          Not settled yet
        </button>
      )}
    </div>
  );
}
