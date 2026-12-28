// Everything the travel stats page computes, and the parsing of pasted spreadsheet rows.
import { COUNTRIES, NORDIC, REGIONS, US_STATES, findCountry, findState } from "./travelData.ts";

export type Visit = {
  country: string;
  state?: string;
  cities: string[];
  year: number;
  from?: string;
  to?: string;
  who: string[];
};
export type StoredVisit = Visit & { _id: string };
export type ListItem = { name: string; place?: string; visited?: string };
export type StatsList = { _id: string; name: string; items: ListItem[] };

// ── Pasted rows ─────────────────────────────────────────

/** "12/04/2026" or "2026-12-04" as YYYY-MM-DD; blank or "-" is no date; anything else is null. */
export function parseDate(text: string): string | undefined | null {
  const t = text.trim();
  if (!t || t === "-") return undefined;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  const iso = us ? `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}` : t;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

const commaList = (text: string) => text.split(",").map((s) => s.trim()).filter(Boolean);

/** Names split on commas if there are any, else on spaces, keeping "Sam's Family" together. */
export function parseNames(text: string): string[] {
  const names = text.includes(",")
    ? commaList(text)
    : (text.match(/\S+['’]s\s+\S+|\S+/g) ?? []);
  // "+2" and "???" stand for people whose names weren't written down.
  return [...new Set(names.filter((n) => /\p{L}/u.test(n)))];
}

/** Rows copied from a spreadsheet: Country, State, City, Year, From, To, Who (tab-separated). */
export function parseVisits(text: string): { visits: Visit[]; errors: string[] } {
  const visits: Visit[] = [];
  const errors: string[] = [];
  text.split("\n").forEach((line, i) => {
    const [country = "", state = "", city = "", yearText = "", fromText = "", toText = "", who = ""] = line
      .split("\t")
      .map((c) => c.trim());
    if (!country || country.toLowerCase() === "country") return;
    const fail = (why: string) => errors.push(`Line ${i + 1} (${country}): ${why}`);
    const from = parseDate(fromText);
    const to = parseDate(toText);
    if (from === null || to === null) return fail("a date isn't MM/DD/YYYY");
    if (from && to && to < from) return fail("the end date is before the start date");
    const year = Number(yearText || (to ?? from)?.slice(0, 4));
    if (!Number.isInteger(year) || year < 1900 || year > 2200) return fail("no year");
    const known = findCountry(country);
    visits.push({
      country: known?.name ?? country,
      state: known?.name === "United States" ? (findState(state) ?? (state || undefined)) : state || undefined,
      cities: commaList(city),
      year,
      from,
      to,
      who: parseNames(who),
    });
  });
  return { visits, errors };
}

const YEARS = /^\d{4}(\s*,\s*\d{4})*$/;

/** One item per line: name, then when visited (years) and where, in either order. */
export function parseListItems(text: string): ListItem[] {
  const items = new Map<string, ListItem>();
  for (const line of text.split("\n")) {
    const [name = "", a = "", b = ""] = line.split("\t").map((c) => c.trim());
    if (!name || ["park", "name"].includes(name.toLowerCase())) continue;
    const visited = [a, b].find((c) => YEARS.test(c));
    const place = [a, b].find((c) => c && !YEARS.test(c));
    items.set(name, { name, ...(place ? { place } : {}), ...(visited ? { visited } : {}) });
  }
  return [...items.values()];
}

export const listText = (items: ListItem[]) =>
  items.map((i) => [i.name, i.visited ?? "", i.place ?? ""].join("\t")).join("\n");

// ── Stats ───────────────────────────────────────────────

const DAY = 86_400_000;
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);
export const dayIso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

export type Trip = { start: number; end: number; countries: string[] };

/** Dated visits run together into trips: one starting by the day after the last ended is the same trip. */
export function toTrips(visits: Visit[]): Trip[] {
  const dated = visits
    .filter((v) => v.from || v.to)
    .map((v) => ({ start: dayNumber((v.from ?? v.to)!), end: dayNumber((v.to ?? v.from)!), country: v.country }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const trips: Trip[] = [];
  for (const v of dated) {
    const last = trips.at(-1);
    if (last && v.start <= last.end + 1) {
      last.end = Math.max(last.end, v.end);
      if (!last.countries.includes(v.country)) last.countries.push(v.country);
    } else trips.push({ start: v.start, end: v.end, countries: [v.country] });
  }
  return trips;
}

export type Count = { name: string; count: number };
export type Coverage = { name: string; done: number; total: number };
export type YearStat = { year: number; days: number; countries: number; newCountries: number };

/** Most common first; ties by name. Each visit counts a name once. */
function tally(groups: string[][]): Count[] {
  const counts = new Map<string, number>();
  for (const g of groups) for (const name of new Set(g)) counts.set(name, (counts.get(name) ?? 0) + 1);
  return byCount(counts);
}

const byCount = (counts: Map<string, number>): Count[] =>
  [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

/** Days spent in each country and city, from the visits that have dates. */
function daysByPlace(visits: Visit[]) {
  const countries = new Map<string, Set<number>>();
  const cities = new Map<string, number>();
  for (const v of visits) {
    const first = v.from ?? v.to;
    if (!first) continue;
    const country = findCountry(v.country)!.name;
    const start = dayNumber(first);
    const end = dayNumber(v.to ?? first);
    let days = countries.get(country);
    if (!days) countries.set(country, (days = new Set()));
    for (let d = start; d <= end; d++) days.add(d);
    // A row has one date range for all its cities, so they share it evenly.
    for (const city of new Set(v.cities)) {
      const key = `${city}, ${country}`;
      cities.set(key, (cities.get(key) ?? 0) + (end - start + 1) / v.cities.length);
    }
  }
  return {
    countries: byCount(new Map([...countries].map(([name, days]) => [name, days.size]))),
    cities: byCount(new Map([...cities].map(([name, days]) => [name, Math.max(1, Math.round(days))]))),
  };
}

export function computeStats(visits: Visit[]) {
  const known = visits.filter((v) => findCountry(v.country));
  const names = new Map<string, { visits: number; last: number; first: number }>();
  const states = new Map<string, { visits: number; last: number; first: number }>();
  const add = (map: typeof names, key: string, year: number) => {
    const at = map.get(key);
    map.set(key, {
      visits: (at?.visits ?? 0) + 1,
      first: Math.min(at?.first ?? year, year),
      last: Math.max(at?.last ?? year, year),
    });
  };
  for (const v of known) {
    const country = findCountry(v.country)!.name;
    add(names, country, v.year);
    const state = country === "United States" && v.state ? findState(v.state) : undefined;
    if (state) add(states, state, v.year);
  }

  const coverage: Coverage[] = [
    { name: "World", done: names.size, total: COUNTRIES.length },
    ...REGIONS.map((region) => {
      const inRegion = COUNTRIES.filter((c) => c.region === region);
      return { name: region, done: inRegion.filter((c) => names.has(c.name)).length, total: inRegion.length };
    }),
    { name: "Nordic", done: NORDIC.filter((c) => names.has(c)).length, total: NORDIC.length },
    { name: "US states + DC", done: states.size, total: US_STATES.length },
  ];

  const trips = toTrips(known);
  const perYear = new Map<number, { days: number; countries: Set<string> }>();
  const atYear = (year: number) => {
    let at = perYear.get(year);
    if (!at) perYear.set(year, (at = { days: 0, countries: new Set() }));
    return at;
  };
  for (const v of known) atYear(v.year).countries.add(findCountry(v.country)!.name);
  // Days are counted on the calendar year they fall in, each once however many visits share it.
  for (const t of trips) for (let d = t.start; d <= t.end; d++) atYear(Number(dayIso(d).slice(0, 4))).days++;
  const years: YearStat[] = [...perYear.keys()].sort().map((year) => ({
    year,
    days: perYear.get(year)!.days,
    countries: perYear.get(year)!.countries.size,
    newCountries: [...names.values()].filter((n) => n.first === year).length,
  }));

  const length = (t: Trip) => t.end - t.start + 1;
  const longest = trips.reduce<Trip | undefined>((best, t) => (!best || length(t) > length(best) ? t : best), undefined);
  const widest = trips.reduce<Trip | undefined>((best, t) => (!best || t.countries.length > best.countries.length ? t : best), undefined);
  let homeGap: { start: number; end: number } | undefined;
  for (let i = 1; i < trips.length; i++) {
    const gap = { start: trips[i - 1].end + 1, end: trips[i].start - 1 };
    if (!homeGap || gap.end - gap.start > homeGap.end - homeGap.start) homeGap = gap;
  }

  return {
    countries: names,
    states,
    coverage,
    years,
    trips,
    longest,
    widest,
    homeGap,
    totalDays: trips.reduce((sum, t) => sum + length(t), 0),
    cities: tally(known.map((v) => v.cities.map((c) => `${c}, ${findCountry(v.country)!.name}`))),
    topCountries: tally(known.map((v) => [findCountry(v.country)!.name])),
    daysIn: daysByPlace(known),
    companions: tally(known.map((v) => v.who)),
    solo: known.filter((v) => !v.who.length).length,
    unknown: [...new Set(visits.filter((v) => !findCountry(v.country)).map((v) => v.country))],
  };
}
export type Stats = ReturnType<typeof computeStats>;
