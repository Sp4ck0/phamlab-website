import { netTone, signedUsd, usd } from "../../lib/expenseMath";
import { formatDay } from "../../lib/transactions";
import type { Expense, Person } from "../../hooks/useExpenses";

// Expenses by date, newest first (the order the backend sends). With a person
// selected, only the ones they are part of, each with their + or −.
export function ExpenseList({ expenses, people, selected, onOpen }: {
  expenses: Expense[];
  people: Person[];
  selected: string | null;
  onOpen: (expense: Expense) => void;
}) {
  const name = new Map(people.map((p) => [p.id, p.name]));
  const shown = selected ? expenses.filter((e) => selected in e.nets) : expenses;
  const thisYear = new Date().getFullYear();
  const dates = [...new Set(shown.map((e) => e.date))];

  if (!shown.length) {
    return <p className="sdek">{selected ? `Nothing involves ${name.get(selected)} yet.` : "No expenses yet."}</p>;
  }
  return (
    <>
      {dates.map((date) => (
        <section key={date}>
          <h3 className="exp-date">{formatDay(date, thisYear)}</h3>
          <ul className="exp-list">
            {shown
              .filter((e) => e.date === date)
              .map((e) => (
                <li key={e.id}>
                  <button type="button" className="exp-row" onClick={() => onOpen(e)}>
                    <span className="exp-what">
                      <span className="exp-item">{e.item}</span>
                      <span className="exp-meta">
                        {e.city && `${e.city} · `}
                        {name.get(e.paidBy)} paid
                      </span>
                      <span className="exp-shares">
                        {e.shares.map((s) => (
                          <span key={s.person} className="seg-chip">
                            {name.get(s.person)} {s.weight}
                          </span>
                        ))}
                      </span>
                    </span>
                    <span className="exp-money">
                      <span className="exp-usd">{usd(e.usdCents)}</span>
                      {e.local && <span className="exp-meta">{e.local}</span>}
                      {selected && <span className={netTone(e.nets[selected])}>{signedUsd(e.nets[selected])}</span>}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
