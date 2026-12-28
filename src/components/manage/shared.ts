import { useState, type CSSProperties } from "react";
import { serverMessage } from "../../lib/serverError";

export interface TripRow {
  _id: string;
  slug: string;
  title: string;
  navIcon: string;
  start?: string;
}
export interface BoardRow {
  _id: string;
  name: string;
}
export interface CodeRow {
  _id: string;
  code: string;
  name: string;
  active: boolean;
  tripIds: string[];
  boardIds: string[];
  datingAccess: boolean;
  accentAccess: boolean;
  financeAccess: boolean;
  expenseAccess: boolean;
  statsAccess: boolean;
  groupsAccess: boolean;
  mcpAccess: "read" | "write" | null;
}

// An edit on this page that the server can refuse (say, a name over the length
// limit). `run` keeps the row busy meanwhile and, on failure, keeps the server's
// reason in `error` for the caller to show; nothing else surfaces it.
export function useGuardedAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(serverMessage(e, "Couldn't save that change — try again."));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

// Year first so a long list of trips is easy to place in time; the nav bar
// already shows the year under each title, so only the manage page needs it.
export function tripLabel(t: TripRow) {
  const year = t.start?.slice(0, 4);
  return `${year ? `${year} ` : ""}${t.navIcon} ${t.title}`;
}

export const cellStyle: CSSProperties = { padding: "6px 10px", borderBottom: "1px solid var(--border)" };

export const inputStyle: CSSProperties = {
  padding: "10px 14px",
  border: "1px solid var(--border)",
  borderRadius: 10,
  fontSize: 16,
  fontFamily: "inherit",
  background: "var(--page)",
  color: "var(--text-primary)",
};
