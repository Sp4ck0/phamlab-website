import { netTone, signedUsd, usd } from "../../lib/expenseMath";
import { formatDay } from "../../lib/transactions";
import { PencilIcon } from "../trip/taskParts";
import type { Expense, Person } from "../../hooks/useExpenses";

// Expenses as a spreadsheet, newest first (the order the backend sends), with a
// column per person: their portions and their + or −. With a person selected,
// only the ones they are part of. The totals add up the rows shown. Nothing in a
// row opens on a click, so text can be selected and copied; the pencil opens it.
export function ExpenseList({ expenses, people, selected, onOpen }: {
  expenses: Expense[];
  people: Person[];
  selected: string | null;
  onOpen: (expense: Expense) => void;
}) {
  const name = new Map(people.map((p) => [p.id, p.name]));
  const shown = selected ? expenses.filter((e) => selected in e.nets) : expenses;
  const thisYear = new Date().getFullYear();
  const mark = (id: string) => selected === id || undefined;

  if (!shown.length) {
    return <p className="sdek">{selected ? `Nothing involves ${name.get(selected)} yet.` : "No expenses yet."}</p>;
  }
  return (
    <div className="exp-table" role="region" aria-label="Expenses" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col" className="exp-col-date">Date</th>
            <th scope="col" className="exp-col-item">Item</th>
            <th scope="col" className="exp-col-text">City</th>
            <th scope="col">USD</th>
            <th scope="col" className="exp-col-text">Paid by</th>
            {people.map((p) => (
              <th key={p.id} scope="col" data-selected={mark(p.id)}>{p.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((e) => {
            const weight = new Map(e.shares.map((s) => [s.person, s.weight]));
            return (
              <tr key={e.id}>
                <td className="exp-col-date">{formatDay(e.date, thisYear)}</td>
                <th scope="row" className="exp-col-item">
                  {e.item}
                  <button type="button" className="icon-btn exp-edit" aria-label={`Edit ${e.item}`} onClick={() => onOpen(e)}>
                    <PencilIcon />
                  </button>
                </th>
                <td className="exp-col-text">{e.city}</td>
                <td>
                  {usd(e.usdCents)}
                  {e.local && <span className="exp-sub">{e.local}</span>}
                </td>
                <td className="exp-col-text">{name.get(e.paidBy)}</td>
                {people.map((p) => (
                  <td key={p.id} data-selected={mark(p.id)}>
                    {p.id in e.nets && (
                      <>
                        {weight.has(p.id) && <span className="exp-weight">{weight.get(p.id)} · </span>}
                        <span className={netTone(e.nets[p.id])}>{signedUsd(e.nets[p.id])}</span>
                      </>
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td className="exp-col-date" />
            <th scope="row" className="exp-col-item">Total</th>
            <td />
            <td>{usd(shown.reduce((n, e) => n + e.usdCents, 0))}</td>
            <td />
            {people.map((p) => {
              const net = shown.reduce((n, e) => n + (e.nets[p.id] ?? 0), 0);
              return (
                <td key={p.id} data-selected={mark(p.id)}>
                  <span className={netTone(net)}>{signedUsd(net)}</span>
                </td>
              );
            })}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
