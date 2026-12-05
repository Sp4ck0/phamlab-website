import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useAction, useQuery } from "convex/react";
import { api } from "@convex/api";
import { PageShell } from "../components/layout/PageShell";
import { PageLoading } from "../components/layout/PageLoading";
import { useAccessCode } from "../hooks/useAccessCode";
import { useRememberTab } from "../hooks/useRememberTab";
import { serverMessage } from "../lib/serverError";
import { openTellerConnect } from "../lib/tellerConnect";
import {
  forAccount,
  formatAmount,
  formatDay,
  type Enrollment,
  type FinanceSetup,
  type TransactionsResult,
} from "../lib/transactions";

const cell: CSSProperties = { padding: "8px 10px", borderBottom: "1px solid var(--border)", textAlign: "left" };

export function TransactionsPage() {
  const { code } = useAccessCode();
  const isAuthorized = useQuery(api.finance.checkFinanceAccess, code ? { code } : "skip");
  useRememberTab(isAuthorized ? "/transactions" : null);

  // Without a code the query is skipped and stays undefined, which must fall through to
  // "Not authorized" rather than loading forever (same as the Dating page).
  if (code && isAuthorized === undefined) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  if (!isAuthorized) {
    return (
      <PageShell>
        <div style={{ padding: "80px 0" }}>
          <h2 className="shead" style={{ marginTop: 0 }}>
            Not authorized
          </h2>
          <p className="sdek">
            This page is restricted. <Link to="/unlock" style={{ color: "var(--accent-1)" }}>Enter a code</Link>.
          </p>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <Transactions code={code!} />
    </PageShell>
  );
}

function Transactions({ code }: { code: string }) {
  // The generated API types are loose in this repo, so results are typed here (as ManagePage does).
  const setup = useQuery(api.finance.getFinanceSetup, { code }) as FinanceSetup | undefined;
  const enrollments = useQuery(api.finance.listEnrollments, { code }) as Enrollment[] | undefined;
  const list = useAction(api.financeActions.listTransactions);
  const connect = useAction(api.financeActions.connect);
  const disconnect = useAction(api.financeActions.disconnect);

  const [data, setData] = useState<TransactionsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  // Only the newest request may fill the list (a slow answer must not overwrite a newer one).
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const result = (await list({ code })) as TransactionsResult;
      if (mine === latest.current) setData(result);
    } catch (err) {
      if (mine === latest.current) setError(serverMessage(err, "Couldn't load transactions. Try again."));
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }, [list, code]);

  // Load when the set of linked banks first arrives or changes (linking or disconnecting).
  const linked = enrollments ? enrollments.map((e) => e.enrollmentId).join(",") : null;
  useEffect(() => {
    if (linked === null) return;
    if (linked === "") {
      latest.current++;
      setData(null);
      setLoading(false);
      return;
    }
    void refresh();
  }, [linked, refresh]);

  // A filter on an account that is gone falls back to all.
  useEffect(() => {
    if (filter !== "all" && data && !data.accounts.some((a) => a.id === filter)) setFilter("all");
  }, [data, filter]);

  async function link() {
    if (!setup?.applicationId) return;
    setLinking(true);
    setError(null);
    try {
      await openTellerConnect({
        applicationId: setup.applicationId,
        environment: setup.environment,
        onToken: async (accessToken) => {
          try {
            await connect({ code, accessToken });
          } catch (err) {
            setError(serverMessage(err, "Couldn't save that bank link. Try again."));
          } finally {
            setLinking(false);
          }
        },
        onExit: () => setLinking(false),
      });
    } catch {
      setError("Couldn't open Teller. Check your connection and try again.");
      setLinking(false);
    }
  }

  async function unlink(enrollmentId: string) {
    setRemoving(enrollmentId);
    setError(null);
    try {
      await disconnect({ code, enrollmentId });
      setConfirming(null);
    } catch (err) {
      setError(serverMessage(err, "Couldn't disconnect that bank. Try again."));
    } finally {
      setRemoving(null);
    }
  }

  const thisYear = new Date().getFullYear();
  const accountLabel = new Map((data?.accounts ?? []).map((a) => [a.id, `${a.institutionName} · ${a.label}`]));
  const shown = data ? forAccount(data.transactions, filter) : [];

  return (
    <div style={{ padding: "48px 0" }}>
      <h2 className="shead" style={{ marginTop: 0 }}>
        Transactions
      </h2>
      <p className="sdek">
        Link a bank or card through Teller to see its recent charges here. Only people using your access code can see
        what you link.
      </p>

      {setup && !setup.applicationId && (
        <p className="note" role="status">
          Bank linking isn't set up on the server yet.
        </p>
      )}
      {error && (
        <p role="alert" style={{ color: "var(--danger)", fontSize: 13 }}>
          {error}
        </p>
      )}

      <h3 className="section-title" style={{ marginTop: 28 }}>
        Connected
      </h3>
      {enrollments === undefined && <p className="sdek">Loading…</p>}
      {enrollments && enrollments.length === 0 && <p className="sdek">Nothing linked yet.</p>}
      {enrollments && enrollments.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 8 }}>
          {enrollments.map((e) => (
            <li
              key={e.enrollmentId}
              className="card"
              style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "space-between" }}
            >
              <span>{e.institutionName}</span>
              {confirming === e.enrollmentId ? (
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="sdek" style={{ margin: 0, fontSize: 13 }}>
                    Disconnect this bank?
                  </span>
                  <button className="btn" disabled={removing !== null} onClick={() => unlink(e.enrollmentId)}>
                    {removing === e.enrollmentId ? "Disconnecting…" : "Yes, disconnect"}
                  </button>
                  <button className="btn" disabled={removing !== null} onClick={() => setConfirming(null)}>
                    Cancel
                  </button>
                </span>
              ) : (
                <button className="btn" onClick={() => setConfirming(e.enrollmentId)}>
                  Disconnect
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div style={{ marginTop: 12 }}>
        <button className="btn" onClick={link} disabled={linking || !setup?.applicationId} aria-busy={linking}>
          {linking ? "Connecting…" : "Connect a bank"}
        </button>
      </div>

      {enrollments && enrollments.length > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginTop: 36 }}>
            <h3 className="section-title" style={{ margin: 0 }}>
              Last 90 days
            </h3>
            <button className="btn" onClick={() => void refresh()} disabled={loading} aria-busy={loading}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
            {data && data.accounts.length > 1 && (
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label="Account"
                style={{ padding: "6px 8px" }}
              >
                <option value="all">All accounts</option>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.institutionName} · {a.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {data?.problems.map((p) => (
            <p key={p.enrollmentId} className="note" role="status" style={{ marginTop: 10 }}>
              {p.message}
            </p>
          ))}

          {loading && !data && <p className="sdek">Loading…</p>}
          {data && shown.length === 0 && !loading && <p className="sdek">No transactions in this period.</p>}
          {shown.length > 0 && (
            <>
              <div style={{ overflowX: "auto", marginTop: 12 }}>
                <table style={{ borderCollapse: "collapse", fontSize: 14, width: "100%" }}>
                  <thead>
                    <tr>
                      <th scope="col" style={{ ...cell, fontWeight: 500 }}>Date</th>
                      <th scope="col" style={{ ...cell, fontWeight: 500 }}>Merchant</th>
                      <th scope="col" style={{ ...cell, fontWeight: 500 }}>Account</th>
                      <th scope="col" style={{ ...cell, fontWeight: 500, textAlign: "right" }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((t) => (
                      <tr key={t.id} style={{ opacity: loading ? 0.6 : 1 }}>
                        <td style={{ ...cell, whiteSpace: "nowrap" }}>{formatDay(t.date, thisYear)}</td>
                        <td style={cell}>
                          {t.merchant}
                          {t.pending && (
                            <span className="chip" style={{ marginLeft: 8 }}>
                              Pending
                            </span>
                          )}
                        </td>
                        <td style={{ ...cell, color: "var(--text-secondary)" }}>{accountLabel.get(t.accountId)}</td>
                        <td style={{ ...cell, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                          {formatAmount(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="sdek" style={{ fontSize: 13 }}>
                Amounts are shown as your bank reports them.
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}
