import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { type CodeRow, useGuardedAction, cellStyle } from "./shared";

export function CodeTableRow({ code, row }: { code: string; row: CodeRow }) {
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
