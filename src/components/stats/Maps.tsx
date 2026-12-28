import { useState } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-50m.json";
import us from "us-atlas/states-albers-10m.json";
import { COUNTRIES } from "../../lib/travelData";
import type { Stats } from "../../lib/travelStats";

const shapes = (topology: unknown, key: string) => {
  const t = topology as Topology;
  return feature(t, t.objects[key] as GeometryCollection<{ name: string }>).features;
};

const WIDTH = 960;
const projection = geoNaturalEarth1().fitWidth(WIDTH, { type: "Sphere" });
const worldPath = geoPath(projection);
const countryName = new Map(COUNTRIES.map((c) => [c.shape, c.name]));

const WORLD = shapes(world, "countries")
  .filter((f) => f.properties.name !== "Antarctica")
  .map((f) => ({
    name: countryName.get(f.properties.name) ?? f.properties.name,
    d: worldPath(f) ?? "",
    // Somewhere too small to see gets a dot.
    dot: worldPath.area(f) < 6 ? worldPath.centroid(f) : null,
  }));

// The states file is already projected (with Alaska and Hawaii moved in).
const usPath = geoPath();
const STATES = shapes(us, "states").map((f) => ({ name: f.properties.name, d: usPath(f) ?? "", dot: null }));

/** The part of the world map between two corners, as a viewBox. */
function crop(west: number, south: number, east: number, north: number) {
  const corners = [[west, south], [east, south], [west, north], [east, north], [(west + east) / 2, north], [(west + east) / 2, south]]
    .map((c) => projection(c as [number, number])!);
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

const [, top] = projection([0, 84])!;
const [, bottom] = projection([0, -58])!;
const VIEWS = {
  World: { box: [0, top, WIDTH, bottom - top], shapes: WORLD },
  Europe: { box: crop(-24, 35, 40, 71), shapes: WORLD },
  Asia: { box: crop(30, -11, 148, 55), shapes: WORLD },
  "US states": { box: [0, 0, 975, 610], shapes: STATES },
};
type View = keyof typeof VIEWS;

export function Maps({ stats }: { stats: Stats }) {
  const [view, setView] = useState<View>("World");
  const [by, setBy] = useState<"last" | "visits">("last");
  const [picked, setPicked] = useState<string | null>(null);
  const data = view === "US states" ? stats.states : stats.countries;
  const values = [...data.values()].map((v) => v[by]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // One hue: deeper green is more recent (or more often).
  const fill = (name: string) => {
    const v = data.get(name);
    if (!v) return undefined;
    const t = high > low ? (v[by] - low) / (high - low) : 1;
    return `color-mix(in oklab, var(--accent-3) ${Math.round(30 + 70 * t)}%, var(--card))`;
  };
  const describe = (name: string) => {
    const v = data.get(name);
    if (!v) return `${name}: not yet`;
    return `${name}: ${v.visits} visit${v.visits === 1 ? "" : "s"}, ${v.first === v.last ? v.last : `${v.first}–${v.last}`}`;
  };
  const { box, shapes: list } = VIEWS[view];

  return (
    <section className="card stats-map">
      <div className="stats-row">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <button key={v} type="button" className="chip" aria-pressed={view === v} onClick={() => { setView(v); setPicked(null); }}>
            {v}
          </button>
        ))}
        <select className="ai-input stats-end" aria-label="Shade by" value={by} onChange={(e) => setBy(e.target.value as "last" | "visits")}>
          <option value="last">Shade by last visit</option>
          <option value="visits">Shade by times visited</option>
        </select>
      </div>
      <svg viewBox={box.join(" ")} role="img" aria-label={`Map of visited places: ${view}`}>
        {list.map((s) => (
          <path key={s.name} d={s.d} style={{ fill: fill(s.name) }} onMouseEnter={() => setPicked(s.name)} onClick={() => setPicked(s.name)}>
            <title>{describe(s.name)}</title>
          </path>
        ))}
        {list.map((s) =>
          s.dot && data.has(s.name) ? (
            <circle key={s.name} cx={s.dot[0]} cy={s.dot[1]} r={box[2] / 190} style={{ fill: fill(s.name) }} onMouseEnter={() => setPicked(s.name)} onClick={() => setPicked(s.name)}>
              <title>{describe(s.name)}</title>
            </circle>
          ) : null,
        )}
      </svg>
      <div className="stats-row stats-legend">
        <span>{picked ? describe(picked) : "Tap a place for details"}</span>
        {values.length > 0 && (
          <span className="stats-end">
            {low} <i className="stats-ramp" /> {high}
          </span>
        )}
      </div>
    </section>
  );
}
