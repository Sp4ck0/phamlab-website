import { useState } from "react";
import { computeStats, dayIso, type Count, type StatsList, type Visit } from "../../lib/travelStats";
import { Maps } from "./Maps";

export function Bar({ name, done, total }: { name: string; done: number; total: number }) {
  const pct = total ? (100 * done) / total : 0;
  return (
    <div className="stats-bar">
      <span>{name}</span>
      <span className="stats-track"><i style={{ width: `${pct}%` }} /></span>
      <span>{done} / {total}</span>
      <span>{pct.toFixed(1)}%</span>
    </div>
  );
}

function Top({ title, rows, unit, note }: { title: string; rows: Count[]; unit: string; note?: string }) {
  if (!rows.length) return null;
  return (
    <section className="card">
      <h3>{title}</h3>
      {note && <p className="stats-footnote">{note}</p>}
      {rows.slice(0, 10).map((r) => (
        <div key={r.name} className="stats-bar stats-bar--top">
          <span title={r.name}>{r.name}</span>
          <span className="stats-track"><i style={{ width: `${(100 * r.count) / rows[0].count}%` }} /></span>
          <span>{r.count} {unit}{r.count === 1 ? "" : "s"}</span>
        </div>
      ))}
    </section>
  );
}

const day = (n: number) =>
  new Date(`${dayIso(n)}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

export function Overview({ visits, lists }: { visits: Visit[]; lists: StatsList[] }) {
  const [companion, setCompanion] = useState("");
  const [rankBy, setRankBy] = useState<"visit" | "day">("visit");
  const everyone = computeStats(visits).companions;
  const chosen = everyone.some((c) => c.name === companion) ? companion : "";
  const stats = computeStats(chosen ? visits.filter((v) => v.who.includes(chosen)) : visits);
  const { longest, widest, homeGap, years } = stats;
  const busiest = [...years].sort((a, b) => b.days - a.days)[0];
  const mostNew = [...years].sort((a, b) => b.newCountries - a.newCountries)[0];
  const maxDays = Math.max(1, ...years.map((y) => y.days));
  const tiles = [
    ["Countries", stats.countries.size],
    ["US states + DC", stats.states.size],
    ["Cities", stats.cities.length],
    ["Trips", stats.trips.length],
    ["Days traveling", stats.totalDays],
  ] as const;

  const records = [
    longest && ["Longest trip", `${plural(longest.end - longest.start + 1, "day")}, from ${day(longest.start)}`, longest.countries.join(", ")],
    widest && ["Most countries in one trip", `${widest.countries.length} ${widest.countries.length === 1 ? "country" : "countries"}, from ${day(widest.start)}`, widest.countries.join(", ")],
    homeGap && ["Longest stretch at home", plural(homeGap.end - homeGap.start + 1, "day"), `${day(homeGap.start)} – ${day(homeGap.end)}`],
    busiest?.days && ["Busiest year", `${busiest.year}`, `${busiest.days} days traveling`],
    mostNew?.newCountries && ["Most new countries", `${mostNew.year}`, `${mostNew.newCountries} first visits`],
    stats.countries.size && ["Came back", `${[...stats.countries.values()].filter((c) => c.visits > 1).length} of ${stats.countries.size}`, "countries visited more than once"],
  ].filter(Boolean) as string[][];

  return (
    <>
      {everyone.length > 0 && (
        <label className="stats-row">
          Travel with
          <select className="ai-input" value={chosen} onChange={(e) => setCompanion(e.target.value)}>
            <option value="">anyone</option>
            {everyone.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </label>
      )}
      {stats.unknown.length > 0 && (
        <p className="note">Not counted, because these aren't recognized country names: {stats.unknown.join(", ")}. Fix them under Visits.</p>
      )}
      <div className="stats-tiles">
        {tiles.map(([label, value]) => (
          <div key={label} className="card">
            <strong>{value.toLocaleString()}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <Maps stats={stats} />
      <section className="card">
        <h3>How much of it you've seen</h3>
        {stats.coverage.map((c) => <Bar key={c.name} {...c} />)}
        {/* Checklists don't record who came along, so they show only for "anyone". */}
        {!chosen && lists.map((l) => <Bar key={l._id} name={l.name} done={l.items.filter((i) => i.visited).length} total={l.items.length} />)}
      </section>
      {records.length > 0 && (
        <div className="stats-tiles stats-records">
          {records.map(([label, value, detail]) => (
            <div key={label} className="card">
              <span>{label}</span>
              <strong>{value}</strong>
              <span>{detail}</span>
            </div>
          ))}
        </div>
      )}
      {years.length > 0 && (
        <section className="card stats-years">
          <h3>Year by year</h3>
          <table>
            <thead>
              <tr><th>Year</th><th>Days traveling</th><th>Countries</th><th>New</th></tr>
            </thead>
            <tbody>
              {[...years].reverse().map((y) => (
                <tr key={y.year}>
                  <th scope="row">{y.year}</th>
                  <td><span className="stats-track"><i style={{ width: `${(100 * y.days) / maxDays}%` }} /></span>{y.days || "–"}</td>
                  <td>{y.countries}</td>
                  <td>{y.newCountries || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <div className="stats-row">
        Most visited by
        {(["visit", "day"] as const).map((u) => (
          <button key={u} type="button" className="chip" aria-pressed={rankBy === u} onClick={() => setRankBy(u)}>
            {u === "visit" ? "Visits" : "Days"}
          </button>
        ))}
      </div>
      <div className="stats-columns">
        <Top title="Who you travel with" rows={stats.companions} unit="visit" />
        <Top title="Most visited countries" rows={rankBy === "day" ? stats.daysIn.countries : stats.topCountries} unit={rankBy} />
        <Top
          title="Most visited cities"
          rows={rankBy === "day" ? stats.daysIn.cities : stats.cities}
          unit={rankBy}
          note={rankBy === "day" ? "Estimate: a visit listing several cities shares its days evenly." : undefined}
        />
      </div>
    </>
  );
}
