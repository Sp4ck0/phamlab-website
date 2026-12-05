import { useState } from "react";
import { Sheet } from "../trip/EditSheet";
import { errorText } from "../../lib/serverError";
import { parseSheet } from "../../lib/expenseImport";
import { usd } from "../../lib/expenseMath";
import type { ImportArgs, Person } from "../../hooks/useExpenses";

// Paste rows copied from a spreadsheet, check what was read, then add them all.
export function ImportSheet({ people, onImport, onClose }: {
  people: Person[];
  onImport: (args: ImportArgs) => Promise<{ added: number; skipped: number }>;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ added: number; skipped: number } | null>(null);

  const parsed = text.trim() ? parseSheet(text) : null;
  const read = parsed && "lines" in parsed ? parsed : null;
  const rows = read?.lines.flatMap((l) => (l.row ? [l.row] : [])) ?? [];
  const bad = read?.lines.filter((l) => l.error) ?? [];
  const known = new Set(people.map((p) => p.name.toLowerCase()));
  const newNames = read
    ? [...new Set([...read.names, ...rows.map((r) => r.paidBy)])].filter((n) => !known.has(n.toLowerCase()))
    : [];

  async function run() {
    setBusy(true);
    setError("");
    try {
      setResult(await onImport({ names: read!.names, rows }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet label="Paste from a spreadsheet" onClose={() => !busy && onClose()}>
      <div className="ai-editor">
        <header className="edit-head">
          <h2>Paste from a spreadsheet</h2>
          <button type="button" className="edit-close" aria-label="Close" onClick={onClose} disabled={busy}>✕</button>
        </header>
        <div className="edit-body">
          {result ? (
            <p role="status">
              Added {result.added} {result.added === 1 ? "expense" : "expenses"}.
              {result.skipped > 0 && ` Skipped ${result.skipped} already on the list.`}
            </p>
          ) : (
            <>
              <p className="sdek">
                Select the rows in your sheet, including the header row (Date, City, Item, Local Cost, Cost, Paid by,
                Total Portions, then a column per person), copy, and paste here.
              </p>
              {/* A plain textarea: the auto-growing one used elsewhere would swallow the tabs' layout. */}
              <textarea className="ai-input exp-paste" aria-label="Rows" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
              {parsed && "problem" in parsed && <p className="ai-error" role="alert">{parsed.problem}</p>}
              {read && (
                <>
                  <p role="status">
                    {rows.length} ready, {usd(rows.reduce((n, r) => n + r.usdCents, 0))} in total.
                    {newNames.length > 0 && ` New people: ${newNames.join(", ")}.`}
                  </p>
                  {bad.length > 0 && (
                    <>
                      <p className="ai-error">{bad.length === 1 ? "This row" : `These ${bad.length} rows`} will be left out:</p>
                      <ul className="exp-bad">
                        {bad.map((l) => (
                          <li key={l.line}>
                            Line {l.line}: {l.error} ({l.text})
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
        <footer className="edit-foot">
          {error && <p className="ai-error" role="alert">{error}</p>}
          <div className="ai-editor-actions">
            <button type="button" className="ai-btn" onClick={onClose} disabled={busy}>
              {result ? "Done" : "Cancel"}
            </button>
            {!result && (
              <button type="button" className="ai-btn ai-btn-primary" disabled={!rows.length || busy} onClick={() => void run()}>
                {busy ? "Adding…" : `Add ${rows.length} ${rows.length === 1 ? "expense" : "expenses"}`}
              </button>
            )}
          </div>
        </footer>
      </div>
    </Sheet>
  );
}
