// Display helpers for the Transactions page. The backend sends amounts the way a bank
// statement reads: money out is negative, money in is positive.

export interface TxRow {
  id: string;
  accountId: string;
  date: string; // YYYY-MM-DD
  merchant: string;
  amount: number;
  currency: string; // ISO code, e.g. "USD"
  pending: boolean;
  category: string | null;
}

/** A linked bank, as finance.listEnrollments returns it (never the access token). */
export interface Enrollment {
  enrollmentId: string;
  institutionName: string;
  createdAt: number;
}

export interface LinkedAccount {
  id: string;
  enrollmentId: string;
  institutionName: string;
  label: string;
  type: string;
}

/** A bank that couldn't be read just now; the rest still show. `reconnect` means the person
 *  must sign in to that bank again (the page offers a Reconnect button). */
export interface Problem {
  enrollmentId: string;
  institutionName: string;
  kind: "reconnect" | "notReady" | "gone" | "fault";
  message: string;
}

/** What financeActions.listTransactions returns. */
export interface TransactionsResult {
  accounts: LinkedAccount[];
  transactions: TxRow[];
  problems: Problem[];
  since: string;
}

/** What finance.getFinanceSetup returns: only whether linking is set up on the server. */
export interface FinanceSetup {
  configured: boolean;
}

const MONTHS =["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const formatters = new Map<string, Intl.NumberFormat>();

/** "-$12.50" / "$12.50": a charge is negative, money in is positive. Other currencies use
 *  their own symbol; a code the browser doesn't know is shown after the number. */
export function formatAmount(amount: number, currency = "USD"): string {
  try {
    let format = formatters.get(currency);
    if (!format) {
      format = new Intl.NumberFormat("en-US", { style: "currency", currency });
      formatters.set(currency, format);
    }
    return format.format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** "Dec 1" (or "Dec 1, 2025" outside the given year), from a YYYY-MM-DD date. Read as plain
 *  text, so a time zone can't move it a day. */
export function formatDay(date: string, thisYear: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return date;
  const day = Number(m[3]);
  return Number(m[1]) === thisYear ? `${month} ${day}` : `${month} ${day}, ${m[1]}`;
}

/** The transactions of one account, or all of them. */
export function forAccount<T extends { accountId: string }>(rows: T[], accountId: string | "all"): T[] {
  return accountId === "all" ? rows : rows.filter((r) => r.accountId === accountId);
}
