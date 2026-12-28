import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { GatedPage } from "../components/layout/GatedPage";
import { GateMessage } from "../components/layout/GateMessage";
import { PageLoading } from "../components/layout/PageLoading";
import { ExpenseEditor } from "../components/expenses/ExpenseEditor";
import { PeopleSheet } from "../components/expenses/PeopleSheet";
import { PaymentSheet, type PaymentDraft } from "../components/groups/PaymentSheet";
import { GroupSettingsSheet } from "../components/groups/GroupSettingsSheet";
import { GroupEntries } from "../components/groups/GroupEntries";
import { useGroup, type GroupEntry } from "../hooks/useGroups";
import { netTone, signedUsd, usd } from "../lib/expenseMath";
import { errorText, serverMessage } from "../lib/serverError";

export function GroupsPage() {
  const { groupId } = useParams<{ groupId: string }>();
  return (
    <GatedPage check={api.groups.checkGroupsAccess} tab="/groups">
      {(code) => (groupId ? <Group key={groupId} groupId={groupId} code={code} /> : <GroupList code={code} />)}
    </GatedPage>
  );
}

function GroupList({ code }: { code: string }) {
  const groups = useQuery(api.groups.listGroups, { code });
  const create = useMutation(api.groups.createGroup);
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add() {
    setBusy(true);
    setError("");
    try {
      const id = await create({ code, name });
      navigate(`/groups/${id}`);
    } catch (e) {
      setError(serverMessage(e, "Couldn't make the group. Try again."));
      setBusy(false);
    }
  }

  return (
    <>
      <header className="exp-head">
        <h1>Groups</h1>
      </header>
      <p className="sdek">Split costs with any group of people. This only keeps track; no money moves.</p>
      <form
        className="exp-person grp-new"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && !busy) void add();
        }}
      >
        <input className="ai-input" aria-label="New group name" placeholder="New group name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="ai-btn ai-btn-primary" disabled={busy || !name.trim()}>Create</button>
      </form>
      {error && <p className="ai-error" role="alert">{error}</p>}
      {!groups ? (
        <PageLoading />
      ) : (
        <ul className="grp-list">
          {groups.map((g) => (
            <li key={g.id}>
              <Link className="card grp-item" to={`/groups/${g.id}`}>
                <strong>{g.name}</strong>
                <span className="cmeta">{g.people.join(", ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// Today in the viewer's own time zone.
const today = () => new Date().toLocaleDateString("en-CA");

type Open = { expense?: GroupEntry } | { payment: PaymentDraft } | "people" | "settings" | null;

function Group({ groupId, code }: { groupId: string; code: string }) {
  const navigate = useNavigate();
  const { data, edits } = useGroup(groupId, code);
  // An expense is kept as it was when opened: saving is refused if it has changed since.
  const [open, setOpen] = useState<Open>(null);
  const [error, setError] = useState("");

  if (data === undefined) return <PageLoading />;
  if (data === null) {
    return (
      <GateMessage title="Group not found" flush>
        It may have been deleted. <Link to="/groups">All groups</Link>
      </GateMessage>
    );
  }

  const name = new Map(data.people.map((p) => [p.id, p.name]));
  const close = () => setOpen(null);
  const object = open && typeof open === "object" ? open : null;
  const editing = object && !("payment" in object) ? object : null;
  const paying = object && "payment" in object ? object.payment : null;
  const tooFew = data.people.length < 2;

  async function removePayment(entry: GroupEntry) {
    setError("");
    try {
      await edits.remove(entry.id, entry.updatedAt);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <>
      <p className="grp-back">
        <Link to="/groups">← All groups</Link>
      </p>
      <header className="exp-head grp-head">
        <h1>{data.name}</h1>
      </header>
      <div className="view-row">
        <button type="button" className="btn btn--lg" onClick={() => setOpen({})}>+ Add expense</button>
        <button type="button" className="btn" onClick={() => setOpen({ payment: { from: "", to: "", cents: 0 } })} disabled={tooFew}>
          Record payment
        </button>
        <button type="button" className="btn" onClick={() => setOpen("people")}>People</button>
        <button type="button" className="btn" onClick={() => setOpen("settings")}>Settings</button>
      </div>
      {tooFew && <p className="sdek">Add the people sharing costs under People.</p>}

      {data.settleUp.length > 0 && (
        <section className="card grp-settle" aria-label="Settle up">
          <h2>Settle up</h2>
          <ul>
            {data.settleUp.map((p) => (
              <li key={`${p.from}-${p.to}`}>
                <span>
                  <strong>{name.get(p.from)}</strong> pays <strong>{name.get(p.to)}</strong> {usd(p.cents)}
                </span>
                <button type="button" className="ai-chip" onClick={() => setOpen({ payment: p })}>Mark paid</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card exp-balances" aria-label="Balances">
        <table>
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Owed / owes</th>
            </tr>
          </thead>
          <tbody>
            {data.balances.map((b) => (
              <tr key={b.person}>
                <th scope="row">{name.get(b.person)}</th>
                <td className={netTone(b.net)}>{signedUsd(b.net)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total spent</th>
              <td>{usd(data.totalCents)}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      {error && <p className="ai-error" role="alert">{error}</p>}
      <GroupEntries group={data} onOpen={(expense) => setOpen({ expense })} onRemove={removePayment} />

      {editing && (
        <ExpenseEditor
          simple
          expense={editing.expense && { ...editing.expense, city: "" }}
          defaults={{ date: today(), city: "" }}
          people={data.people}
          onSave={({ city: _city, local: _local, ...fields }) =>
            editing.expense ? edits.update(editing.expense.id, editing.expense.updatedAt, fields) : edits.add(fields)
          }
          onDelete={editing.expense && (() => edits.remove(editing.expense!.id, editing.expense!.updatedAt))}
          onClose={close}
        />
      )}
      {paying && <PaymentSheet draft={paying} date={today()} people={data.people} onSave={edits.pay} onClose={close} />}
      {open === "people" && (
        <PeopleSheet people={data.people} onSave={edits.savePerson} onRemove={edits.removePerson} onClose={close} />
      )}
      {open === "settings" && (
        <GroupSettingsSheet code={code} group={data} edits={edits} onDeleted={() => navigate("/groups")} onClose={close} />
      )}
    </>
  );
}
