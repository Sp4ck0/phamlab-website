import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { PageShell } from "../components/layout/PageShell";
import { PageLoading } from "../components/layout/PageLoading";
import { GateLink, GateMessage } from "../components/layout/GateMessage";
import { NotFoundOrDenied } from "./NotFoundOrDenied";
import { Balances } from "../components/expenses/Balances";
import { ExpenseList } from "../components/expenses/ExpenseList";
import { ExpenseEditor } from "../components/expenses/ExpenseEditor";
import { PeopleSheet } from "../components/expenses/PeopleSheet";
import { ImportSheet } from "../components/expenses/ImportSheet";
import { UndoBar } from "../components/trip/UndoBar";
import { useAccessibleTrips } from "../hooks/useAccessibleTrips";
import { useExpenseTrips } from "../hooks/useExpenseTrips";
import { useExpenses, type Expense, type ExpenseFields } from "../hooks/useExpenses";
import { readStored, writeStored } from "../lib/storedChoice";

const LAST_TRIP = "phamlab.expensesTrip";
const UNDO_MS = 6000;

// The trips this person may use Expenses on, in the side menu's order; undefined while loading.
function useAllowedTrips() {
  const { trips } = useAccessibleTrips();
  const allowed = useExpenseTrips();
  return trips && allowed && trips.filter((t) => allowed.includes(t.slug));
}

/** /expenses opens the trip last looked at here, else the first one. */
export function ExpensesPage() {
  const { slug } = useParams<{ slug: string }>();
  const trips = useAllowedTrips();
  if (!slug) {
    if (!trips) return <PageLoading />;
    const last = readStored(LAST_TRIP);
    const target = trips.find((t) => t.slug === last) ?? trips[0];
    if (target) return <Navigate to={`/expenses/${target.slug}`} replace />;
    return (
      <PageShell>
        <GateMessage title="Not authorized">
          This page is restricted. <GateLink to="/unlock">Enter a code</GateLink>.
        </GateMessage>
      </PageShell>
    );
  }
  // Keyed, so a filter or an open editor never carries over to another trip.
  return <TripExpenses key={slug} slug={slug} />;
}

// Today in the viewer's own time zone.
const today = () => new Date().toLocaleDateString("en-CA");

function TripExpenses({ slug }: { slug: string }) {
  const navigate = useNavigate();
  const trips = useAllowedTrips();
  const { data, notSaved, edits } = useExpenses(slug);
  const [selected, setSelected] = useState<string | null>(null);
  // The expense as it was when opened: saving is refused if it has changed since.
  const [open, setOpen] = useState<{ expense?: Expense } | "people" | "import" | null>(null);
  const [deleted, setDeleted] = useState<ExpenseFields | null>(null);

  useEffect(() => {
    if (data) writeStored(LAST_TRIP, slug, false);
  }, [slug, data]);

  useEffect(() => {
    if (!deleted) return;
    const t = setTimeout(() => setDeleted(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [deleted]);

  if (data === null) {
    return (
      <PageShell>
        <NotFoundOrDenied />
      </PageShell>
    );
  }
  if (data === undefined) {
    if (!notSaved) return <PageLoading />;
    return (
      <PageShell>
        <GateMessage title="Offline">These expenses haven't been opened on this device yet.</GateMessage>
      </PageShell>
    );
  }

  const latest = data.expenses.reduce<Expense | null>((a, e) => (!a || e.updatedAt > a.updatedAt ? e : a), null);
  const close = () => setOpen(null);
  const editing = open && typeof open === "object" ? open : null;

  async function remove(expense: Expense) {
    const { id, updatedAt, nets: _nets, ...fields } = expense;
    await edits.remove(id, updatedAt);
    setDeleted(fields);
  }

  return (
    <PageShell>
      <header className="exp-head">
        <h1>Expenses</h1>
        <select className="ai-input" aria-label="Trip" value={slug} onChange={(e) => navigate(`/expenses/${e.target.value}`)}>
          {(trips ?? []).map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.navIcon} {t.title}
            </option>
          ))}
        </select>
      </header>
      <div className="view-row">
        <button type="button" className="btn btn--lg" onClick={() => setOpen({})} disabled={!data.people.length}>
          + Add expense
        </button>
        <button type="button" className="btn" onClick={() => setOpen("people")}>
          People
        </button>
        <button type="button" className="btn" onClick={() => setOpen("import")}>
          Paste from a spreadsheet
        </button>
      </div>
      {!data.people.length && <p className="sdek">Add the people sharing costs first.</p>}

      {data.people.length > 0 && <Balances data={data} selected={selected} onSelect={setSelected} />}
      <ExpenseList
        expenses={data.expenses}
        people={data.people}
        selected={selected}
        onOpen={(expense) => setOpen({ expense })}
      />

      {editing && (
        <ExpenseEditor
          expense={editing.expense}
          defaults={{ date: latest?.date ?? today(), city: latest?.city ?? "" }}
          people={data.people}
          onSave={(fields) =>
            editing.expense ? edits.update(editing.expense.id, editing.expense.updatedAt, fields) : edits.add(fields)
          }
          onDelete={editing.expense && (() => remove(editing.expense!))}
          onClose={close}
        />
      )}
      {open === "people" && (
        <PeopleSheet people={data.people} onSave={edits.savePerson} onRemove={edits.removePerson} onClose={close} />
      )}
      {open === "import" && <ImportSheet people={data.people} onImport={edits.importRows} onClose={close} />}
      {deleted && (
        <div className="edit-toast">
          <UndoBar
            title={deleted.item}
            onUndo={() => {
              setDeleted(null);
              void edits.add(deleted);
            }}
          />
        </div>
      )}
    </PageShell>
  );
}
