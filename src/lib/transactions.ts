// Display helpers for the Transactions page. Teller's docs don't say which sign of an
// amount is money out, so the amount is shown exactly as the bank reports it.

export interface TxRow {
  id: string;
  accountId: string;
  date: string; // YYYY-MM-DD
  merchant: string;
  amount: number;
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

/** A bank that couldn't be read just now (say it needs reconnecting); the rest still show. */
export interface Problem {
  enrollmentId: string;
  institutionName: string;
  message: string;
}

/** What financeActions.listTransactions returns. */
export interface TransactionsResult {
  accounts: LinkedAccount[];
  transactions: TxRow[];
  problems: Problem[];
  since: string;
}

/** What finance.getFinanceSetup returns: all Teller Connect needs, nothing secret. */
export interface FinanceSetup {
  applicationId: string | null;
  environment: string;
}

const MONTHS =["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** "-$12.50" / "$12.50", with the sign the bank gave. */
export function formatAmount(amount: number): string {
  return usd.format(amount);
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
