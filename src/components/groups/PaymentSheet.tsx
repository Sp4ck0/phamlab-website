import { useState } from "react";
import { EditSheet } from "../trip/EditSheet";
import { DateField, TextField } from "../trip/editFields";
import { parseCents } from "../../lib/expenseMath";
import type { Person } from "../../hooks/useExpenses";

export type PaymentDraft = { from: string; to: string; cents: number };

// Record that one person paid another back (in cash, Venmo, …). Nothing is sent anywhere.
export function PaymentSheet({ draft, date, people, onSave, onClose }: {
  draft: PaymentDraft;
  date: string;
  people: Person[];
  onSave: (payment: { date: string; from: string; to: string; usdCents: number }) => Promise<unknown>;
  onClose: () => void;
}) {
  const [start] = useState(() => ({
    from: draft.from,
    to: draft.to,
    date,
    amount: draft.cents ? (draft.cents / 100).toFixed(2) : "",
  }));
  const [form, setForm] = useState(start);
  const set = (patch: Partial<typeof start>) => setForm((f) => ({ ...f, ...patch }));
  const usdCents = parseCents(form.amount);
  const canSave = !!form.date && !!form.from && !!form.to && form.from !== form.to && !!usdCents;

  return (
    <EditSheet
      title="Record payment"
      dirty={JSON.stringify(form) !== JSON.stringify(start)}
      canSave={canSave}
      onSave={async () => {
        await onSave({ date: form.date, from: form.from, to: form.to, usdCents: usdCents! });
        onClose();
      }}
      onClose={onClose}
    >
      {(["from", "to"] as const).map((side) => (
        <div key={side} className="ai-row">
          <span className="ai-label">{side === "from" ? "Who paid" : "Who was paid"}</span>
          <div className="ai-who" role="group" aria-label={side === "from" ? "Who paid" : "Who was paid"}>
            {people.map((p) => (
              <button key={p.id} type="button" className="ai-chip" aria-pressed={form[side] === p.id} onClick={() => set({ [side]: p.id })}>
                {p.name}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="exp-fields">
        <TextField label="Amount (USD)" value={form.amount} onChange={(amount) => set({ amount })} inputMode="decimal" placeholder="0.00" />
        <DateField label="Date" value={form.date} onChange={(d) => set({ date: d })} />
      </div>
    </EditSheet>
  );
}
