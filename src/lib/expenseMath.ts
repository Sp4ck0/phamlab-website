// Money and splitting for the Expenses page. splitRow is a copy of the backend's
// travel/expenseMath.ts for the editor's preview; backendParity.test.mjs keeps them equal.
import { fmtMoney } from "./stay";

export type Share = { person: string; weight: number };

/** What each person is owed (+) or owes (−) for one expense, in whole cents. */
export function splitRow({ usdCents, paidBy, shares }: { usdCents: number; paidBy: string; shares: Share[] }): Map<string, number> {
  const parts = shares.filter((s) => s.weight > 0).map((s) => ({ person: s.person, halves: Math.round(s.weight * 2) }));
  const total = parts.reduce((n, p) => n + p.halves, 0);
  if (total === 0) return new Map([[paidBy, 0]]);
  const cut = parts.map((p) => ({
    person: p.person,
    cents: Math.floor((usdCents * p.halves) / total),
    rest: (usdCents * p.halves) % total,
  }));
  let left = usdCents - cut.reduce((n, c) => n + c.cents, 0);
  const order = [...cut].sort(
    (a, b) =>
      b.rest - a.rest ||
      Number(a.person === paidBy) - Number(b.person === paidBy) ||
      (a.person < b.person ? -1 : 1)
  );
  for (const c of order) {
    if (left <= 0) break;
    c.cents += 1;
    left -= 1;
  }
  const net = new Map<string, number>([[paidBy, usdCents]]);
  for (const c of cut) net.set(c.person, (net.get(c.person) ?? 0) - c.cents);
  return net;
}

/** "$1,135.01", "1135.01" or ".5" as cents; null when it isn't a plain amount. */
export function parseCents(text: string): number | null {
  const s = text.replace(/[$,\s]/g, "");
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** A portion as typed: "" is none; null when it isn't 0–100 in halves. */
export function parseWeight(text: string): number | null {
  const s = text.trim();
  if (!s) return 0;
  const n = Number(s);
  return n >= 0 && n <= 100 && Number.isInteger(n * 2) ? n : null;
}

export const usd = (cents: number) => fmtMoney(cents / 100, "USD");

/** "+$4.00", "−$4.00" or "$0.00": what someone is owed or owes. */
export const signedUsd = (cents: number) => `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${usd(Math.abs(cents))}`;

export const netTone = (cents: number) => (cents > 0 ? "exp-owed" : cents < 0 ? "exp-owes" : "exp-even");
