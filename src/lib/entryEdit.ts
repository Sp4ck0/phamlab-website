// Finding, in the stored days, the hotel stay or transport row a tile stands
// for. The stay rules mirror convex/travel/stays.ts, which checks each write.
import { flightId, flightTileKey, hotelId } from "./tripLogic";
import type { Day, Flight, Hotel, Who } from "./types";

const whoKey = (who: Who) => [...(Array.isArray(who) ? who : [who])].sort().join("+");
const sameBooking = (a: Hotel, b: { name: string; who: Who }) => a.name === b.name && whoKey(a.who) === whoKey(b.who);

function resolve(days: Day[]): Hotel[][] {
  const out: Hotel[][] = [];
  days.forEach((d, i) => out.push(d.hotels === "same" ? out[i - 1] ?? [] : d.hotels ?? []));
  return out;
}

export interface StoredStay {
  /** The night it was found on, and the stay's name and travelers: what a write names it by. */
  date: string;
  name: string;
  who: Who;
  start: string;
  end: string;
  /** Every field of the stay: for each, the first of its rows that has it. */
  hotel: Hotel;
  /** The ids of its own rows (booked ticks are kept under them). */
  rows: { id: string; hotel: Hotel }[];
}

/** The stay a hotel tile stands for, from its row id ("date|h|name|who"). */
export function storedStay(days: Day[], src: string): StoredStay | null {
  const date = src.split("|")[0];
  const at = days.findIndex((d) => d.date === date);
  const resolved = resolve(days);
  const booking = resolved[at]?.find((h) => hotelId(date, h) === src);
  if (!booking) return null;
  const has = (i: number) => resolved[i]?.some((h) => sameBooking(h, booking)) ?? false;
  const adjacent = (i: number, j: number) => Math.abs(Date.parse(days[i].date) - Date.parse(days[j].date)) === 864e5;
  let first = at;
  let last = at;
  while (has(first - 1) && adjacent(first - 1, first)) first--;
  while (has(last + 1) && adjacent(last + 1, last)) last++;
  const rows = days.slice(first, last + 1).flatMap((d) =>
    d.hotels === "same" ? [] : d.hotels.filter((h) => sameBooking(h, booking)).map((h) => ({ id: hotelId(d.date, h), hotel: h }))
  );
  const merged: Record<string, unknown> = {};
  for (const { hotel } of rows) {
    for (const [k, v] of Object.entries(hotel)) if (v !== undefined && merged[k] === undefined) merged[k] = v;
  }
  return { date, name: booking.name, who: booking.who, start: days[first].date, end: days[last].date, hotel: merged as unknown as Hotel, rows };
}

/**
 * The transport row a tile stands for, from its row id ("date|f|route|who") and,
 * since two bookings can share an id, what the tile shows (`flightTileKey`).
 */
export function storedFlight(days: Day[], id: string, tile?: string): { date: string; row: Flight } | null {
  const date = id.split("|")[0];
  const row = days.find((d) => d.date === date)?.flights?.find((f) => flightId(date, f) === id && (tile === undefined || flightTileKey(f) === tile));
  return row ? { date, row } : null;
}

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
export const nextDay = (date: string) => shift(date, 1);
export const prevDay = (date: string) => shift(date, -1);
