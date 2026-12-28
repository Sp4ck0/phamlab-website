import { useState } from "react";
import { PencilIcon } from "../trip/taskParts";
import { usd } from "../../lib/expenseMath";
import { formatDay } from "../../lib/transactions";
import type { GroupData, GroupEntry } from "../../hooks/useGroups";

// Expenses and paybacks together, newest first. An expense opens with its pencil;
// a payment can only be removed, after asking.
export function GroupEntries({ group, onOpen, onRemove }: {
  group: GroupData;
  onOpen: (expense: GroupEntry) => void;
  onRemove: (payment: GroupEntry) => void;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  const name = new Map(group.people.map((p) => [p.id, p.name]));
  const thisYear = new Date().getFullYear();

  if (!group.entries.length) return <p className="sdek">No expenses yet.</p>;
  return (
    <div className="exp-table" role="region" aria-label="Expenses and payments" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col" className="exp-col-date">Date</th>
            <th scope="col" className="exp-col-item">Item</th>
            <th scope="col">USD</th>
            <th scope="col" className="exp-col-text">Paid by</th>
            <th scope="col" className="exp-col-text">Split between</th>
          </tr>
        </thead>
        <tbody>
          {group.entries.map((e) => (
            <tr key={e.id}>
              <td className="exp-col-date">{formatDay(e.date, thisYear)}</td>
              <th scope="row" className="exp-col-item">
                {e.payment ? `Payment to ${name.get(e.shares[0].person)}` : e.item}
                {!e.payment && (
                  <button type="button" className="icon-btn exp-edit" aria-label={`Edit ${e.item}`} onClick={() => onOpen(e)}>
                    <PencilIcon />
                  </button>
                )}
              </th>
              <td>{usd(e.usdCents)}</td>
              <td className="exp-col-text">{name.get(e.paidBy)}</td>
              <td className="exp-col-text">
                {!e.payment ? (
                  e.shares.map((s) => (s.weight === 1 ? name.get(s.person) : `${name.get(s.person)} ×${s.weight}`)).join(", ")
                ) : asking === e.id ? (
                  <>
                    <button type="button" className="ai-chip" onClick={() => onRemove(e)}>Remove payment</button>{" "}
                    <button type="button" className="ai-chip" onClick={() => setAsking(null)}>Keep</button>
                  </>
                ) : (
                  <button type="button" className="ai-chip" onClick={() => setAsking(e.id)}>Remove…</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
