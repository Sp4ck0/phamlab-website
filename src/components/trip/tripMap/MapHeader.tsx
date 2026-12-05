interface Props {
  pinned: boolean;
  side: boolean;
  pin?: { on: boolean; set: (on: boolean) => void; side?: { on: boolean; set: (side: boolean) => void } };
  geocodedMarks: unknown[];
  onClearMarks?: () => void;
}

// The "Map" heading and its buttons.
export function MapHeader({ pinned, side, pin, geocodedMarks, onClearMarks }: Props) {
  return (
    <div className="map-head">
      <h2 className="section-title">Map</h2>
      <div className="map-head-actions">
        {onClearMarks && geocodedMarks.length > 0 && (
          <button
            type="button"
            className="map-pin-toggle"
            title="Remove the places the AI marked; the trip's own pins stay"
            onClick={onClearMarks}
          >
            ✕ Clear marks ({geocodedMarks.length})
          </button>
        )}
        {pinned && pin?.side && (
          <button
            type="button"
            className="map-pin-toggle"
            title={side ? "Put the map above the itinerary" : "Put the map beside the itinerary, filling the window's height"}
            onClick={() => pin.side?.set(!side)}
          >
            {side ? "⬒ Map on top" : "◨ Map at the side"}
          </button>
        )}
        {pin && (
          <button
            type="button"
            className="map-pin-toggle"
            aria-pressed={pin.on}
            title={pin.on ? "Let the map scroll with the page" : "Keep the map on screen while you scroll; it follows the day you're looking at"}
            onClick={() => pin.set(!pin.on)}
          >
            📌 {pin.on ? "Unpin map" : "Pin map"}
          </button>
        )}
      </div>
    </div>
  );
}
