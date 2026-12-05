import { netTone, signedUsd, usd } from "../../lib/expenseMath";
import type { ExpenseData } from "../../hooks/useExpenses";

// One row per person: what they paid, their share of the costs, and the difference
// (+ they are owed, − they owe). Tapping a person filters the list to them.
export function Balances({ data, selected, onSelect }: {
  data: ExpenseData;
  selected: string | null;
  onSelect: (person: string | null) => void;
}) {
  const name = new Map(data.people.map((p) => [p.id, p.name]));
  const sum = data.balances.reduce((n, b) => n + b.net, 0);
  return (
    <section className="card exp-balances" aria-label="Balances">
      <table>
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col">Paid</th>
            <th scope="col">Share</th>
            <th scope="col">Owed / owes</th>
          </tr>
        </thead>
        <tbody>
          {data.balances.map((b) => (
            <tr key={b.person} data-selected={selected === b.person || undefined}>
              <th scope="row">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={selected === b.person}
                  onClick={() => onSelect(selected === b.person ? null : b.person)}
                >
                  {name.get(b.person)}
                </button>
              </th>
              <td>{usd(b.paid)}</td>
              <td>{usd(b.share)}</td>
              <td className={netTone(b.net)}>{signedUsd(b.net)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{usd(data.totalCents)}</td>
            <td>{usd(data.balances.reduce((n, b) => n + b.share, 0))}</td>
            <td>{signedUsd(sum)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
