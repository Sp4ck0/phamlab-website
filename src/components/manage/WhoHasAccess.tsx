import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { type TripRow, type BoardRow, type CodeRow, useGuardedAction, tripLabel, cellStyle } from "./shared";

// The inverse of the per-code cards below: one row per trip/board, with a chip
// per code, so "who can see X?" is answered without scanning every code.
export function WhoHasAccess({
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

  async function toggleFlag(row: CodeRow, flag: "datingAccess" | "financeAccess" | "expenseAccess" | "groupsAccess" | "statsAccess") {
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
        expenseAccess: flag === "expenseAccess" ? !row.expenseAccess : row.expenseAccess,
        groupsAccess: flag === "groupsAccess" ? !row.groupsAccess : row.groupsAccess,
        statsAccess: flag === "statsAccess" ? !row.statsAccess : row.statsAccess,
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
                Expenses
              </th>
            </tr>
            <tr>
              <th scope="row" style={{ ...cellStyle, textAlign: "left", fontWeight: 500, whiteSpace: "nowrap", position: "sticky", left: 0, background: "var(--card)" }}>
                Split expenses
              </th>
              {codes.map((c) => (
                <td key={c._id} style={{ ...cellStyle, textAlign: "center", opacity: c.active ? 1 : 0.5 }}>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={c.expenseAccess}
                    aria-label={`${c.name}: Split expenses`}
                    disabled={busy}
                    style={{ minWidth: 32, justifyContent: "center" }}
                    onClick={() => toggleFlag(c, "expenseAccess")}
                  >
                    {c.expenseAccess ? "✓" : "–"}
                  </button>
                </td>
              ))}
            </tr>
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
              <th scope="row" style={{ ...cellStyle, textAlign: "left", fontWeight: 500, whiteSpace: "nowrap", position: "sticky", left: 0, background: "var(--card)" }}>
                Groups
              </th>
              {codes.map((c) => (
                <td key={c._id} style={{ ...cellStyle, textAlign: "center", opacity: c.active ? 1 : 0.5 }}>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={c.groupsAccess}
                    aria-label={`${c.name}: Groups`}
                    disabled={busy}
                    style={{ minWidth: 32, justifyContent: "center" }}
                    onClick={() => toggleFlag(c, "groupsAccess")}
                  >
                    {c.groupsAccess ? "✓" : "–"}
                  </button>
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" style={{ ...cellStyle, textAlign: "left", fontWeight: 500, whiteSpace: "nowrap", position: "sticky", left: 0, background: "var(--card)" }}>
                Travel Stats
              </th>
              {codes.map((c) => (
                <td key={c._id} style={{ ...cellStyle, textAlign: "center", opacity: c.active ? 1 : 0.5 }}>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={c.statsAccess}
                    aria-label={`${c.name}: Travel Stats`}
                    disabled={busy}
                    style={{ minWidth: 32, justifyContent: "center" }}
                    onClick={() => toggleFlag(c, "statsAccess")}
                  >
                    {c.statsAccess ? "✓" : "–"}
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
