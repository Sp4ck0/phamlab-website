import { useState } from "react";
import { EditSheet } from "../trip/EditSheet";
import { DateField, TextField, TitleField } from "../trip/editFields";
import { netTone, parseCents, parseWeight, signedUsd, splitRow } from "../../lib/expenseMath";
import type { ExpenseFields, Person } from "../../hooks/useExpenses";

// Add (no `expense`) or change one expense, showing who would owe what before saving.
export function ExpenseEditor({ expense, defaults, people, onSave, onDelete, onClose, simple }: {
  expense?: ExpenseFields;
  // What a new expense starts with: the last one's date and city.
  defaults: { date: string; city: string };
  people: Person[];
  onSave: (fields: ExpenseFields) => Promise<unknown>;
  onDelete?: () => Promise<unknown>;
  onClose: () => void;
  // Groups: no city or local cost, and Delete asks first (there is no Undo there).
  simple?: boolean;
}) {
  const [start] = useState(() => ({
    date: expense?.date ?? defaults.date,
    city: expense?.city ?? defaults.city,
    item: expense?.item ?? "",
    cost: expense ? (expense.usdCents / 100).toFixed(2) : "",
    local: expense?.local ?? "",
    paidBy: expense?.paidBy ?? "",
    weights: Object.fromEntries((expense?.shares ?? []).map((s) => [s.person, String(s.weight)])) as Record<string, string>,
  }));
  const [form, setForm] = useState(start);
  const set = (patch: Partial<typeof start>) => setForm((f) => ({ ...f, ...patch }));
  const setWeight = (id: string, value: string) => setForm((f) => ({ ...f, weights: { ...f.weights, [id]: value } }));

  const usdCents = parseCents(form.cost);
  const parsed = people.map((p) => ({ person: p.id, weight: parseWeight(form.weights[p.id] ?? "") }));
  const portionsOk = parsed.every((s) => s.weight !== null);
  const shares = parsed.flatMap((s) => (s.weight ? [{ person: s.person, weight: s.weight }] : []));
  const nets = usdCents !== null && form.paidBy && portionsOk && shares.length
    ? splitRow({ usdCents, paidBy: form.paidBy, shares })
    : null;
  const canSave = !!form.date && !!form.item.trim() && nets !== null;

  const step = (id: string, by: number) => {
    const next = Math.min(100, Math.max(0, (parseWeight(form.weights[id] ?? "") ?? 0) + by));
    setWeight(id, next ? String(next) : "");
  };

  return (
    <EditSheet
      title={expense ? "Edit expense" : "Add expense"}
      dirty={JSON.stringify(form) !== JSON.stringify(start)}
      canSave={canSave}
      autoFocus={!expense}
      onSave={async () => {
        await onSave({
          date: form.date,
          city: form.city,
          item: form.item,
          ...(form.local.trim() && { local: form.local }),
          usdCents: usdCents!,
          paidBy: form.paidBy,
          shares,
        });
        onClose();
      }}
      onClose={onClose}
      remove={
        onDelete && {
          label: "Delete",
          question: simple ? "Delete this expense?" : undefined,
          yes: "Delete",
          busy: "Deleting…",
          run: async () => {
            await onDelete();
            onClose();
          },
        }
      }
    >
      <TitleField label="Item" value={form.item} onChange={(item) => set({ item })} maxLength={200} placeholder="What was it?" />
      <div className="exp-fields">
        <TextField label="Cost (USD)" value={form.cost} onChange={(cost) => set({ cost })} inputMode="decimal" placeholder="0.00" />
        {!simple && <TextField label="Local cost" value={form.local} onChange={(local) => set({ local })} maxLength={50} placeholder="Optional" />}
        <DateField label="Date" value={form.date} onChange={(date) => set({ date })} />
        {!simple && <TextField label="City" value={form.city} onChange={(city) => set({ city })} maxLength={100} />}
      </div>
      {usdCents === null && form.cost.trim() && <p className="ai-error" role="alert">Enter the cost as a number.</p>}

      <div className="ai-row">
        <span className="ai-label">Paid by</span>
        <div className="ai-who" role="group" aria-label="Paid by">
          {people.map((p) => (
            <button key={p.id} type="button" className="ai-chip" aria-pressed={form.paidBy === p.id} onClick={() => set({ paidBy: p.id })}>
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="exp-split">
        <div className="exp-split-head">
          <span className="ai-label">Portions</span>
          <button type="button" className="ai-chip" onClick={() => set({ weights: Object.fromEntries(people.map((p) => [p.id, "1"])) })}>
            Everyone equally
          </button>
          <button type="button" className="ai-chip" disabled={!form.paidBy} onClick={() => set({ weights: { [form.paidBy]: "1" } })}>
            Only the payer
          </button>
        </div>
        {people.map((p) => {
          const net = nets?.get(p.id);
          return (
            <div key={p.id} className="exp-split-row">
              <span className="exp-split-name">{p.name}</span>
              <span className="exp-stepper">
                <button type="button" className="ai-chip" aria-label={`Less for ${p.name}`} onClick={() => step(p.id, -1)}>−</button>
                <input
                  className="ai-input"
                  inputMode="decimal"
                  aria-label={`Portions for ${p.name}`}
                  placeholder="0"
                  value={form.weights[p.id] ?? ""}
                  onChange={(e) => setWeight(p.id, e.target.value)}
                />
                <button type="button" className="ai-chip" aria-label={`More for ${p.name}`} onClick={() => step(p.id, 1)}>+</button>
              </span>
              <span className={`exp-preview ${net === undefined ? "" : netTone(net)}`}>{net === undefined ? "" : signedUsd(net)}</span>
            </div>
          );
        })}
        {!portionsOk && <p className="ai-error" role="alert">Portions go from 0 to 100 in halves.</p>}
      </div>
    </EditSheet>
  );
}
