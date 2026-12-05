// Reads rows copied from a spreadsheet (tab separated, header row included):
// Date, City, Item, Local Cost, Cost, Paid by, Total Portions, one column of
// portions per person. Anything after those (the owes/receives columns) is
// ignored: the site works it out.
import { parseCents, parseWeight } from "./expenseMath";

export type ImportRow = {
  date: string;
  city: string;
  item: string;
  local?: string;
  usdCents: number;
  paidBy: string;
  shares: { name: string; weight: number }[];
};

export type ParsedLine = { line: number; row?: ImportRow; error?: string; text: string };
export type Parsed = { names: string[]; lines: ParsedLine[] } | { problem: string };

/** "08/09/2026" (month first) or "2026-08-09" as YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null {
  const s = text.trim();
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!us && !iso) return null;
  const [y, m, d] = us ? [us[3].length === 2 ? `20${us[3]}` : us[3], us[1], us[2]] : [iso![1], iso![2], iso![3]];
  const date = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

export function parseSheet(pasted: string): Parsed {
  const table = pasted.split(/\r?\n/).map((l) => l.split("\t").map((c) => c.trim()));
  const head = table.findIndex((cells) => cells.some((c) => /^paid by$/i.test(c)));
  if (head < 0) return { problem: "Copy the header row too: it needs a “Paid by” column." };
  const header = table[head].map((c) => c.toLowerCase());
  const col = (test: RegExp) => header.findIndex((c) => test.test(c));
  const at = {
    date: col(/^date$/),
    city: col(/^city$/),
    item: col(/^item( name)?$/),
    local: col(/^local/),
    usd: col(/^(usd )?cost$|^usd( cost)?$/),
    paidBy: col(/^paid by$/),
    total: col(/^total/),
  };
  if (at.date < 0 || at.item < 0 || at.usd < 0) return { problem: "The header needs Date, Item, Cost and Paid by columns." };

  // The people are the columns after Total Portions (or Paid by), up to a blank or a repeated name.
  const first = (at.total >= 0 ? at.total : at.paidBy) + 1;
  const names: string[] = [];
  for (const name of table[head].slice(first)) {
    if (!name || names.some((n) => n.toLowerCase() === name.toLowerCase())) break;
    names.push(name);
  }
  if (!names.length) return { problem: "The header needs a column of portions for each person." };

  const lines: ParsedLine[] = [];
  table.slice(head + 1).forEach((cells, i) => {
    const get = (n: number) => (n >= 0 ? (cells[n] ?? "") : "");
    const item = get(at.item);
    const cost = get(at.usd);
    if (!item && !cost) return; // a blank row, perhaps holding only formulas
    const line: ParsedLine = { line: head + i + 2, text: [get(at.date), item, cost].filter(Boolean).join(" · ") };
    const date = parseDate(get(at.date));
    const usdCents = parseCents(cost);
    const paidBy = get(at.paidBy);
    const weights = names.map((name, j) => ({ name, weight: parseWeight(cells[first + j] ?? "") }));
    const bad = weights.find((w) => w.weight === null);
    const shares = weights.flatMap((w) => (w.weight ? [{ name: w.name, weight: w.weight }] : []));
    if (!date) line.error = "Date isn't readable";
    else if (!item) line.error = "No item name";
    else if (usdCents === null) line.error = "Cost isn't an amount";
    else if (!paidBy) line.error = "No payer";
    else if (bad) line.error = `${bad.name}'s portion isn't a number in halves`;
    else if (!shares.length) line.error = "Nobody has a portion";
    else {
      const local = get(at.local);
      line.row = { date, city: get(at.city), item, ...(local && { local }), usdCents, paidBy, shares };
    }
    lines.push(line);
  });
  return { names, lines };
}
