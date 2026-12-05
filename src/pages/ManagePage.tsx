import { useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { PageShell } from "../components/layout/PageShell";
import { PageLoading } from "../components/layout/PageLoading";
import { SettingsSection } from "../components/SettingsSection";
import { useAccessCode } from "../hooks/useAccessCode";
import { useRememberTab } from "../hooks/useRememberTab";
import { serverMessage } from "../lib/serverError";

interface TripRow {
  _id: string;
  slug: string;
  title: string;
  navIcon: string;
  start?: string;
}
interface BoardRow {
  _id: string;
  name: string;
}
interface CodeRow {
  _id: string;
  code: string;
  name: string;
  active: boolean;
  tripIds: string[];
  boardIds: string[];
  datingAccess: boolean;
  accentAccess: boolean;
  financeAccess: boolean;
  mcpAccess: "read" | "write" | null;
}

// An edit on this page that the server can refuse (say, a name over the length
// limit). `run` keeps the row busy meanwhile and, on failure, keeps the server's
// reason in `error` for the caller to show; nothing else surfaces it.
function useGuardedAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(serverMessage(e, "Couldn't save that change — try again."));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function ManagePage() {
  const { code } = useAccessCode();
  const isAuthorized = useQuery(api.management.checkManagementAccess, code ? { code } : "skip");
  useRememberTab(isAuthorized ? "/manage" : null);

  // Without a code the query is skipped and useQuery returns undefined
  // forever — that must fall through to "Not authorized" below, not the
  // loading state, or a visitor with no code saved gets stuck on
  // "Loading…" indefinitely.
  if (code && isAuthorized === undefined) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  if (!isAuthorized) {
    return (
      <PageShell>
        <div style={{ padding: "80px 0" }}>
          <h2 className="shead" style={{ marginTop: 0 }}>
            Not authorized
          </h2>
          <p className="sdek">
            This page is restricted. <Link to="/unlock" style={{ color: "var(--accent-1)" }}>Enter a code</Link>.
          </p>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <ManagementConsole code={code!} />
    </PageShell>
  );
}

function ManagementConsole({ code }: { code: string }) {
  const trips = useQuery(api.management.listTrips, { code }) as TripRow[] | undefined;
  const boards = useQuery(api.management.listBoards, { code }) as BoardRow[] | undefined;
  const codes = useQuery(api.management.listAccessCodes, { code }) as CodeRow[] | undefined;

  if (trips === undefined || boards === undefined || codes === undefined) {
    return <PageLoading />;
  }

  return (
    <div style={{ padding: "40px 0 0" }}>
      <h2 className="shead" style={{ marginTop: 0 }}>
        Manage access
      </h2>
      <p className="sdek">Create access codes and control which trips and boards each one unlocks.</p>

      <h2 className="section-title" style={{ marginTop: 32 }}>
        Existing codes
      </h2>
      <AddCodeForm code={code} existingCodes={codes.map((c) => c.code)} />

      {codes.length === 0 ? (
        <p className="sdek">No access codes yet.</p>
      ) : (
        <div style={{ overflowX: "auto", marginTop: 14 }}>
          <table style={{ borderCollapse: "collapse", fontSize: 14 }}>
            <thead>
              <tr>
                {["Name", "Code", "", "Status", ""].map((h, i) => (
                  <th key={i} scope="col" style={{ ...cellStyle, textAlign: "left", fontWeight: 500 }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {codes.map((c) => (
                <CodeTableRow key={c._id} code={code} row={c} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <WhoHasAccess code={code} trips={trips} boards={boards} codes={codes} />

      <GoogleFeatures code={code} />
    </div>
  );
}

// Year first so a long list of trips is easy to place in time; the nav bar
// already shows the year under each title, so only the manage page needs it.
function tripLabel(t: TripRow) {
  const year = t.start?.slice(0, 4);
  return `${year ? `${year} ` : ""}${t.navIcon} ${t.title}`;
}

// Name + code only: what each code unlocks is set afterwards in the "Who has
// access" grid below, so there is one place to manage trips/boards/dating.
function AddCodeForm({ code, existingCodes }: { code: string; existingCodes: string[] }) {
  const upsert = useMutation(api.management.upsertAccessCode);
  const [name, setName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function generate() {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    setNewCode(Array.from(bytes, (b) => alphabet[b % alphabet.length]).join(""));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = newCode.trim().toLowerCase();
    if (!name.trim()) {
      setError("Enter a name.");
      return;
    }
    if (!normalized) {
      setError("Enter a code, or generate one.");
      return;
    }
    if (existingCodes.includes(normalized)) {
      setError(`Code "${normalized}" already exists.`);
      return;
    }
    setSubmitting(true);
    try {
      await upsert({
        code,
        targetCode: newCode,
        tripIds: [] as any,
        boardIds: [] as any,
        datingAccess: false,
        name: name.trim(),
        active: true,
      });
      setName("");
      setNewCode("");
    } catch (err) {
      setError(serverMessage(err, err instanceof Error ? err.message : "Couldn't create that code."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="card"
      style={{ display: "grid", gap: 12, maxWidth: 560, marginTop: 14, marginBottom: 24 }}
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name — e.g. Tony's cousins"
        aria-label="Name"
        style={inputStyle}
      />
      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={newCode}
          onChange={(e) => setNewCode(e.target.value)}
          placeholder="Code — e.g. sunshine"
          aria-label="Code"
          style={{ ...inputStyle, flex: 1, minWidth: 0 }}
        />
        <button className="btn" type="button" onClick={generate}>
          Generate
        </button>
      </div>
      <p className="sdek" style={{ margin: 0, fontSize: 13 }}>
        The new code starts with no access — turn on trips and boards in the grid below.
      </p>
      {error && <p style={{ color: "var(--danger)", fontSize: 13, margin: 0 }}>{error}</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" type="submit" disabled={submitting}>
          {submitting ? "Adding…" : "Add code"}
        </button>
      </div>
    </form>
  );
}

// The inverse of the per-code cards below: one row per trip/board, with a chip
// per code, so "who can see X?" is answered without scanning every code.
function WhoHasAccess({
  code,
  trips,
  boards,
  codes,
}: {
  code: string;
  trips: TripRow[];
  boards: BoardRow[];
  codes: CodeRow[];
}) {
  const upsert = useMutation(api.management.upsertAccessCode);
  const { busy, error, run } = useGuardedAction();

  async function toggleFlag(row: CodeRow, flag: "datingAccess" | "financeAccess") {
    await run(() =>
      upsert({
        code,
        id: row._id as any,
        targetCode: row.code,
        tripIds: row.tripIds as any,
        boardIds: row.boardIds as any,
        datingAccess: flag === "datingAccess" ? !row.datingAccess : row.datingAccess,
        accentAccess: row.accentAccess,
        financeAccess: flag === "financeAccess" ? !row.financeAccess : row.financeAccess,
        name: row.name,
        active: row.active,
      })
    );
  }

  async function setMcp(row: CodeRow, mcpAccess: CodeRow["mcpAccess"]) {
    await run(() =>
      upsert({
        code,
        id: row._id as any,
        targetCode: row.code,
        tripIds: row.tripIds as any,
        boardIds: row.boardIds as any,
        datingAccess: row.datingAccess,
        mcpAccess,
        name: row.name,
        active: row.active,
      })
    );
  }

  async function toggle(row: CodeRow, kind: "tripIds" | "boardIds", id: string) {
    const current = row[kind];
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    await run(() =>
      upsert({
        code,
        id: row._id as any,
        targetCode: row.code,
        tripIds: (kind === "tripIds" ? next : row.tripIds) as any,
        boardIds: (kind === "boardIds" ? next : row.boardIds) as any,
        datingAccess: row.datingAccess,
        name: row.name,
        active: row.active,
      })
    );
  }

  function renderRows(items: { id: string; label: string }[], kind: "tripIds" | "boardIds") {
    return items.map((item) => (
      <tr key={item.id}>
        <th scope="row" style={{ ...cellStyle, textAlign: "left", fontWeight: 500, whiteSpace: "nowrap", position: "sticky", left: 0, background: "var(--card)" }}>
          {item.label}
        </th>
        {codes.map((c) => {
          const has = c[kind].includes(item.id);
          return (
            <td key={c._id} style={{ ...cellStyle, textAlign: "center", opacity: c.active ? 1 : 0.5 }}>
              <button
                type="button"
                className="chip"
                aria-pressed={has}
                aria-label={`${c.name}: ${item.label}`}
                disabled={busy}
                style={{ minWidth: 32, justifyContent: "center" }}
                onClick={() => toggle(c, kind, item.id)}
              >
                {has ? "✓" : "–"}
              </button>
            </td>
          );
        })}
      </tr>
    ));
  }

  return (
    <>
      <h2 className="section-title" style={{ marginTop: 40 }}>
        Who has access
      </h2>
      {error && (
        <p role="alert" style={{ color: "var(--danger)", fontSize: 13, margin: "10px 0 0" }}>
          {error}
        </p>
      )}
      <div style={{ overflowX: "auto", marginTop: 14 }}>
        <table style={{ borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr>
              <th style={cellStyle} />
              {codes.map((c) => (
                <th key={c._id} scope="col" style={{ ...cellStyle, fontWeight: 500, opacity: c.active ? 1 : 0.5 }}>
                  {c.name}
                  {c.active ? "" : " (inactive)"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th colSpan={codes.length + 1} className="ctype" style={{ ...cellStyle, textAlign: "left" }}>
                Trips
              </th>
            </tr>
            {renderRows(trips.map((t) => ({ id: t._id, label: tripLabel(t) })), "tripIds")}
            {boards.length > 0 && (
              <tr>
                <th colSpan={codes.length + 1} className="ctype" style={{ ...cellStyle, textAlign: "left" }}>
                  Boards
                </th>
              </tr>
            )}
            {renderRows(boards.map((b) => ({ id: b._id, label: b.name })), "boardIds")}
            <tr>
              <th colSpan={codes.length + 1} className="ctype" style={{ ...cellStyle, textAlign: "left" }}>
                Experimental
              </th>
            </tr>
            <tr>
              <th scope="row" style={{ ...cellStyle, textAlign: "left", fontWeight: 500, whiteSpace: "nowrap", position: "sticky", left: 0, background: "var(--card)" }}>
                Dating Simulator
              </th>
              {codes.map((c) => (
                <td key={c._id} style={{ ...cellStyle, textAlign: "center", opacity: c.active ? 1 : 0.5 }}>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={c.datingAccess}
                    aria-label={`${c.name}: Dating Simulator`}
                    disabled={busy}
                    style={{ minWidth: 32, justifyContent: "center" }}
                    onClick={() => toggleFlag(c, "datingAccess")}
                  >
                    {c.datingAccess ? "✓" : "–"}
                  </button>
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" style={{ ...cellStyle, textAlign: "left", fontWeight: 500, whiteSpace: "nowrap", position: "sticky", left: 0, background: "var(--card)" }}>
                Transactions
              </th>
              {codes.map((c) => (
                <td key={c._id} style={{ ...cellStyle, textAlign: "center", opacity: c.active ? 1 : 0.5 }}>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={c.financeAccess}
                    aria-label={`${c.name}: Transactions`}
                    disabled={busy}
                    style={{ minWidth: 32, justifyContent: "center" }}
                    onClick={() => toggleFlag(c, "financeAccess")}
                  >
                    {c.financeAccess ? "✓" : "–"}
                  </button>
                </td>
              ))}
            </tr>
            <tr>
              <th colSpan={codes.length + 1} className="ctype" style={{ ...cellStyle, textAlign: "left" }}>
                MCP (AI assistant)
              </th>
            </tr>
            {/* Writing needs reading: Write on turns Read on, Read off turns both off. */}
            {(["read", "write"] as const).map((level) => (
              <tr key={level}>
                <th scope="row" style={{ ...cellStyle, textAlign: "left", fontWeight: 500, whiteSpace: "nowrap", position: "sticky", left: 0, background: "var(--card)" }}>
                  {level === "read" ? "Read" : "Write"}
                </th>
                {codes.map((c) => {
                  const has = level === "read" ? c.mcpAccess !== null : c.mcpAccess === "write";
                  const next = level === "read" ? (has ? null : "read") : has ? "read" : "write";
                  return (
                    <td key={c._id} style={{ ...cellStyle, textAlign: "center", opacity: c.active ? 1 : 0.5 }}>
                      <button
                        type="button"
                        className="chip"
                        aria-pressed={has}
                        aria-label={`${c.name}: AI assistant ${level} access`}
                        disabled={busy}
                        style={{ minWidth: 32, justifyContent: "center" }}
                        onClick={() => setMcp(c, next)}
                      >
                        {has ? "✓" : "–"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const cellStyle: CSSProperties = { padding: "6px 10px", borderBottom: "1px solid var(--border)" };

function CodeTableRow({ code, row }: { code: string; row: CodeRow }) {
  const upsert = useMutation(api.management.upsertAccessCode);
  const del = useMutation(api.management.deleteAccessCode);
  const { busy, error, run } = useGuardedAction();
  const [revealed, setRevealed] = useState(false);

  async function toggleActive() {
    await run(() =>
      upsert({
        code,
        id: row._id as any,
        targetCode: row.code,
        tripIds: row.tripIds as any,
        boardIds: row.boardIds as any,
        datingAccess: row.datingAccess,
        name: row.name,
        active: !row.active,
      })
    );
  }

  async function remove() {
    await run(() =>
      del({ code, id: row._id as any })
    );
  }

  return (
    <tr style={{ opacity: busy ? 0.6 : 1 }}>
      <th scope="row" style={{ ...cellStyle, textAlign: "left", fontWeight: 500 }}>
        {row.name}
        {error && (
          <div role="alert" style={{ color: "var(--danger)", fontSize: 12, fontWeight: 400 }}>
            {error}
          </div>
        )}
      </th>
      <td style={{ ...cellStyle, fontFamily: "monospace", letterSpacing: 1 }}>
        {revealed ? row.code : `${row.code.charAt(0)}${"•".repeat(8)}`}
      </td>
      <td style={cellStyle}>
        <button
          className="btn"
          onClick={() => setRevealed((r) => !r)}
          disabled={busy}
          style={{ padding: "2px 10px", fontSize: 12 }}
        >
          {revealed ? "Hide" : "Reveal"}
        </button>
      </td>
      <td style={cellStyle}>
        <button className="btn" aria-pressed={row.active} onClick={toggleActive} disabled={busy}>
          {row.active ? "Active" : "Inactive"}
        </button>
      </td>
      <td style={cellStyle}>
        <button className="btn" onClick={remove} disabled={busy} style={{ color: "var(--danger)", borderColor: "var(--danger)" }}>
          Delete
        </button>
      </td>
    </tr>
  );
}

const inputStyle: CSSProperties = {
  padding: "10px 14px",
  border: "1px solid var(--border)",
  borderRadius: 10,
  fontSize: 16,
  fontFamily: "inherit",
  background: "var(--page)",
  color: "var(--text-primary)",
};

const SWITCHES = [
  ["cityPhotos", "Day header photos", "The city photo at the top of each day."],
  ["placePhotos", "Place photos", "Photos on itinerary items."],
  ["placeLookups", "Place lookups", "Finding new places on Google, for their map pins."],
  ["map", "Map", "Google Maps on this site."],
] as const;

// Live switches and the shared photo budget for the Google-backed features (convex/appConfig.ts).
function GoogleFeatures({ code }: { code: string }) {
  const data = useQuery(api.management.getAppConfig, { code });
  const save = useMutation(api.management.setAppConfig);
  const { busy, error, run } = useGuardedAction();
  if (!data) return null;
  const { config, maxPhotosPerMonth, usedToday, usedThisMonth, lastChange } = data;

  return (
    <>
      <h2 className="section-title" style={{ marginTop: 40 }}>
        Google features
      </h2>
      <p className="sdek">Changes apply right away, for everyone.</p>
      {error && (
        <p role="alert" style={{ color: "var(--danger)", fontSize: 13, margin: "10px 0 0" }}>
          {error}
        </p>
      )}
      <div className="gfeatures">
        <SettingsSection title="Features">
          {SWITCHES.map(([key, label, description]) => (
            <div className="setting-row" key={key}>
              <div>
                <div className="setting-label">{label}</div>
                <div className="sdek">{description}</div>
              </div>
              <button
                type="button"
                role="switch"
                className="unit-toggle"
                aria-checked={config[key]}
                aria-label={label}
                disabled={busy}
                onClick={() => void run(() => save({ code, patch: { [key]: !config[key] } }))}
              >
                <span data-on={!config[key] ? "true" : undefined}>Off</span>
                <span data-on={config[key] ? "true" : undefined}>On</span>
              </button>
            </div>
          ))}
        </SettingsSection>
        <SettingsSection title="Photo budget">
          <BudgetRow label="Today" used={usedToday} limit={config.photosPerDay} />
          <BudgetRow label="This month" used={usedThisMonth} limit={config.photosPerMonth} />
          {/* Keyed on the saved values, so the fields follow a change made elsewhere. */}
          <LimitsForm
            key={`${config.photosPerDay}/${config.photosPerMonth}`}
            day={config.photosPerDay}
            month={config.photosPerMonth}
            max={maxPhotosPerMonth}
            busy={busy}
            onSave={(photosPerDay, photosPerMonth) =>
              void run(() => save({ code, patch: { photosPerDay, photosPerMonth } }))
            }
          />
        </SettingsSection>
        {lastChange && (
          <p className="sdek gfeatures__changed">
            Last changed by {lastChange.updatedBy}, {new Date(lastChange.updatedAt).toLocaleString()}
          </p>
        )}
      </div>
    </>
  );
}

function BudgetRow({ label, used, limit }: { label: string; used: number; limit: number }) {
  const percent = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div className="setting-row budget">
      <span className="setting-label">{label}</span>
      <span className="budget__count">
        {used} of {limit} photos
      </span>
      {/* The count above says it in words; the bar is only for the eye. */}
      <div className="budget__bar" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function LimitsForm({
  day,
  month,
  max,
  busy,
  onSave,
}: {
  day: number;
  month: number;
  max: number;
  busy: boolean;
  onSave: (day: number, month: number) => void;
}) {
  const [perDay, setPerDay] = useState(String(day));
  const [perMonth, setPerMonth] = useState(String(month));
  const changed = perDay !== String(day) || perMonth !== String(month);

  function submit(e: FormEvent) {
    e.preventDefault();
    onSave(Number(perDay), Number(perMonth));
  }

  const fields = [
    ["Limit per day", perDay, setPerDay],
    ["Limit per month", perMonth, setPerMonth],
  ] as const;

  return (
    <form className="setting-row limits" onSubmit={submit}>
      {fields.map(([label, value, set]) => (
        <label className="limits__field" key={label}>
          <span>{label}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={max}
            step={1}
            required
            value={value}
            onChange={(e) => set(e.target.value)}
            style={inputStyle}
          />
        </label>
      ))}
      <div className="limits__foot">
        <span className="sdek">At most {max} a month.</span>
        <button type="submit" className="btn btn--lg" disabled={busy || !changed}>
          Save limits
        </button>
      </div>
    </form>
  );
}
