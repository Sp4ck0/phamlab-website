import { useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { parseNames, parseVisits, type StoredVisit, type Visit } from "../../lib/travelStats";
import { COUNTRIES, US_STATES, findCountry } from "../../lib/travelData";
import { useGuardedAction } from "../manage/shared";

const blank = { country: "", state: "", cities: "", year: "", from: "", to: "", who: "" };
type Form = typeof blank;

const toForm = (v: StoredVisit): Form => ({
  country: v.country, state: v.state ?? "", cities: v.cities.join(", "), year: String(v.year),
  from: v.from ?? "", to: v.to ?? "", who: v.who.join(", "),
});

function toVisit(f: Form): Visit {
  return {
    country: findCountry(f.country)?.name ?? f.country.trim(),
    state: f.state.trim() || undefined,
    cities: f.cities.split(",").map((s) => s.trim()).filter(Boolean),
    year: Number(f.year || (f.to || f.from).slice(0, 4)),
    from: f.from || undefined,
    to: f.to || undefined,
    who: parseNames(f.who),
  };
}

export function Visits({ code, visits }: { code: string; visits: StoredVisit[] }) {
  const save = useMutation(api.stats.saveVisit);
  const remove = useMutation(api.stats.removeVisit);
  const importVisits = useMutation(api.stats.importVisits);
  const { busy, error, run } = useGuardedAction();
  const [editing, setEditing] = useState<{ id?: StoredVisit["_id"]; form: Form } | null>(null);
  const [pasted, setPasted] = useState<string | null>(null);
  const [imported, setImported] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const preview = parseVisits(pasted ?? "");

  const field = (key: keyof Form, label: string, extra: object = {}) => (
    <label>
      {label}
      <input
        className="ai-input"
        value={editing!.form[key]}
        onChange={(e) => setEditing({ ...editing!, form: { ...editing!.form, [key]: e.target.value } })}
        {...extra}
      />
    </label>
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { id, form } = editing!;
    await run(async () => {
      await save({ code, id: id as never, visit: toVisit(form) });
      setEditing(null);
    });
  }

  async function doImport() {
    await run(async () => {
      const result = (await importVisits({ code, visits: preview.visits })) as { added: number; skipped: number };
      setImported(`Added ${result.added}${result.skipped ? `, skipped ${result.skipped} already logged` : ""}.`);
      setPasted(null);
    });
  }

  const term = search.trim().toLowerCase();
  const shown = [...visits]
    .filter((v) => !term || [v.country, v.state, String(v.year), ...v.cities, ...v.who].join(" ").toLowerCase().includes(term))
    .sort((a, b) => b.year - a.year || (b.from ?? "").localeCompare(a.from ?? "") || a.country.localeCompare(b.country));

  return (
    <>
      <div className="stats-row">
        <button type="button" className="btn" onClick={() => { setEditing({ form: blank }); setPasted(null); }}>Add a visit</button>
        <button type="button" className="btn" onClick={() => { setPasted(""); setEditing(null); setImported(""); }}>Paste from a spreadsheet</button>
        <input className="ai-input stats-end" type="search" placeholder="Search visits" aria-label="Search visits" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {error && <p className="note" role="alert">{error}</p>}
      {imported && <p className="note" role="status">{imported}</p>}

      {editing && (
        <form className="card stats-form" onSubmit={submit}>
          {field("country", "Country", { required: true, list: "stats-countries" })}
          {field("state", "State", { list: "stats-states" })}
          {field("cities", "Cities (comma-separated)")}
          {field("year", "Year", { inputMode: "numeric" })}
          {field("from", "From", { type: "date" })}
          {field("to", "To", { type: "date" })}
          {field("who", "Who (comma-separated)")}
          <datalist id="stats-countries">{COUNTRIES.map((c) => <option key={c.name} value={c.name} />)}</datalist>
          <datalist id="stats-states">{US_STATES.map((s) => <option key={s} value={s} />)}</datalist>
          <div className="stats-row">
            <button type="submit" className="btn" disabled={busy}>Save</button>
            <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}

      {pasted !== null && (
        <div className="card stats-form stats-form--wide">
          <label>
            Copy rows with these columns: Country, State, City, Year, From, To, Who. Separate several cities with commas.
            <textarea className="ai-input stats-paste" rows={10} value={pasted} onChange={(e) => setPasted(e.target.value)} />
          </label>
          {preview.errors.length > 0 && (
            <ul className="note" role="alert">{preview.errors.map((e) => <li key={e}>{e}</li>)}</ul>
          )}
          <div className="stats-row">
            <button type="button" className="btn" disabled={busy || !preview.visits.length} onClick={doImport}>
              Import {preview.visits.length} visit{preview.visits.length === 1 ? "" : "s"}
            </button>
            <button type="button" className="btn" onClick={() => setPasted(null)}>Cancel</button>
          </div>
        </div>
      )}

      <div className="card stats-years">
        <table>
          <thead>
            <tr><th>Country</th><th>State</th><th>Cities</th><th>Year</th><th>Dates</th><th>Who</th><th><span className="stats-hidden">Actions</span></th></tr>
          </thead>
          <tbody>
            {shown.map((v) => (
              <tr key={v._id}>
                <th scope="row">{v.country}</th>
                <td>{v.state}</td>
                <td>{v.cities.join(", ")}</td>
                <td>{v.year}</td>
                <td className="stats-nowrap">{[v.from, v.to].filter(Boolean).join(" → ")}</td>
                <td>{v.who.join(", ")}</td>
                <td className="stats-nowrap">
                  <button type="button" className="chip" onClick={() => { setEditing({ id: v._id, form: toForm(v) }); setPasted(null); window.scrollTo({ top: 0 }); }}>
                    Edit
                  </button>{" "}
                  <button
                    type="button"
                    className="chip"
                    disabled={busy}
                    onClick={() => (confirming === v._id ? run(() => remove({ code, id: v._id as never })) : setConfirming(v._id))}
                    onBlur={() => setConfirming(null)}
                  >
                    {confirming === v._id ? "Confirm delete" : "Delete"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="note">{visits.length ? "Nothing matches." : "No visits yet. Paste your spreadsheet to start."}</p>}
      </div>
    </>
  );
}
