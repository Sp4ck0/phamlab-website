// "Add to Google Calendar" links. Uses Google's prefilled-event URL
// (calendar.google.com/calendar/render?action=TEMPLATE), so there is no
// OAuth or API key — the link opens a "Save event" page in the viewer's own
// Google account. Every helper returns null when it can't be sure of the
// time or timezone, which is how "no specific time → no button" is enforced.
import { AIRLINES } from "./airlines";
import { googleMapsUrl } from "./mapPoints";
import { terminalText } from "./segments";
import { isPlaceholderHotel } from "./tileHeaders";
import type { Act, ResolvedDay, Segment, TransportMode } from "./types";

// Country code (as stored on days) -> IANA zone. Multi-zone countries get
// their most common zone here and CITY_TZ below overrides it per city.
const COUNTRY_TZ: Record<string, string> = {
  US: "America/Los_Angeles", TH: "Asia/Bangkok", SG: "Asia/Singapore", VN: "Asia/Ho_Chi_Minh",
  JP: "Asia/Tokyo", KR: "Asia/Seoul", CN: "Asia/Shanghai", TW: "Asia/Taipei", HK: "Asia/Hong_Kong",
  ES: "Europe/Madrid", IT: "Europe/Rome", DE: "Europe/Berlin", MY: "Asia/Kuala_Lumpur",
  KH: "Asia/Phnom_Penh", TR: "Europe/Istanbul", BE: "Europe/Brussels", FR: "Europe/Paris",
  PT: "Europe/Lisbon", HR: "Europe/Zagreb", BA: "Europe/Sarajevo", GR: "Europe/Athens",
  HU: "Europe/Budapest", SK: "Europe/Bratislava", AT: "Europe/Vienna", CZ: "Europe/Prague",
  NO: "Europe/Oslo", JO: "Asia/Amman", EG: "Africa/Cairo", SI: "Europe/Ljubljana",
};
const CITY_TZ: Record<string, string> = {
  "New York": "America/New_York", Boston: "America/New_York", Washington: "America/New_York",
  Miami: "America/New_York", Chicago: "America/Chicago", Denver: "America/Denver",
  Honolulu: "Pacific/Honolulu",
};

export const zoneFor = (city: string | undefined, country: string | undefined) =>
  (city && CITY_TZ[city]) || (country && COUNTRY_TZ[country.toUpperCase()]) || null;

// ---- time parsing ---------------------------------------------------------

export interface Clock { h: number; m: number }

const CLOCK = /\b(\d{1,2}):(\d{2})\s*([ap]m)?/gi;
function toClock(h: string, m: string, ap?: string): Clock | null {
  let hh = +h;
  const mm = +m;
  if (ap) {
    if (hh < 1 || hh > 12) return null;
    hh = (hh % 12) + (ap.toLowerCase() === "pm" ? 12 : 0);
  }
  return hh > 23 || mm > 59 ? null : { h: hh, m: mm };
}

/** A whole-string clock time ("19:30", "7:30 pm"); anything vague → null. */
export function parseTime(s?: string): Clock | null {
  const hit = s && /^\s*(\d{1,2}):(\d{2})\s*([ap]m)?\s*$/i.exec(s);
  return hit ? toClock(hit[1], hit[2], hit[3]) : null;
}

/** Departure/arrival clocks anywhere in a leg string, e.g. "10:05 → 14:30 (+1)". */
export function parseLegTime(s?: string): { dep: Clock; arr?: Clock; arrDayOffset: number } | null {
  if (!s) return null;
  const clocks = [...s.matchAll(CLOCK)].map((x) => toClock(x[1], x[2], x[3]));
  if (!clocks.length || !clocks[0]) return null;
  const off = /\(\s*\+(\d)\s*\)|\+(\d)\s*d/i.exec(s);
  return { dep: clocks[0], arr: clocks[1] ?? undefined, arrDayOffset: off ? +(off[1] || off[2]) : 0 };
}

// ---- date/zone math -------------------------------------------------------

interface Wall { y: number; mo: number; d: number; h: number; mi: number }
const p2 = (n: number) => String(n).padStart(2, "0");

function wall(date: string, c: Clock, addDays = 0, addMinutes = 0): Wall {
  const [y, mo, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d + addDays, c.h, c.m + addMinutes));
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes() };
}
const fmtWall = (w: Wall) => `${w.y}${p2(w.mo)}${p2(w.d)}T${p2(w.h)}${p2(w.mi)}00`;

// Wall-clock time in an IANA zone -> UTC instant (two passes settle DST edges).
function wallToUtc(w: Wall, zone: string): Date {
  const want = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  let guess = want;
  for (let i = 0; i < 2; i++) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
      }).formatToParts(new Date(guess)).map((p) => [p.type, +p.value]),
    );
    guess += want - Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  }
  return new Date(guess);
}
const fmtUtc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const BASE = "https://calendar.google.com/calendar/render?action=TEMPLATE";
function link(p: { title: string; dates: string; tz?: string; location?: string; details?: string }) {
  const q = new URLSearchParams({ text: p.title, dates: p.dates });
  if (p.tz) q.set("ctz", p.tz);
  if (p.location) q.set("location", p.location);
  if (p.details) q.set("details", p.details);
  return `${BASE}&${q}`;
}

// The backend serves a link's event as a calendar file (calendarHttp.ts), which is
// what iOS needs to show its "Add to Calendar" sheet.
const icsBase = () => `${String(import.meta.env?.VITE_CONVEX_URL).replace(".convex.cloud", ".convex.site")}/calendar.ics`;

/**
 * The same event as a Google link made here, for Apple Calendar. Floating wall times
 * (read in `ctz`) become UTC instants; UTC and all-day dates pass through.
 */
export function appleCalendarUrl(googleUrl: string): string {
  const q = new URL(googleUrl).searchParams;
  const zone = q.get("ctz");
  const dates = q.get("dates")!.split("/").map((s) => {
    const hit = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})00$/.exec(s);
    if (!hit || !zone) return s;
    const [, y, mo, d, h, mi] = hit.map(Number);
    return fmtUtc(wallToUtc({ y, mo, d, h, mi }, zone));
  });
  q.delete("action");
  q.delete("ctz");
  q.set("dates", dates.join("/"));
  return `${icsBase()}?${q}`;
}

interface TimedArgs {
  title: string; date: string; start: Clock; tz: string | null;
  end?: Clock; endDayOffset?: number; endTz?: string | null; defaultMinutes: number;
  location?: string; details?: string;
}
/**
 * Same-zone events use floating wall times + `ctz`, so Google reads them in
 * the location's zone with no client conversion. Events whose end is in a
 * different zone (a flight) are converted to UTC instants instead.
 */
export function timedUrl(a: TimedArgs): string | null {
  if (!a.tz) return null;
  const s = wall(a.date, a.start);
  const crossZone = !!a.end && !!a.endTz && a.endTz !== a.tz;
  // A trip can't end before it starts, so an arrival that lands "before" the
  // departure (older data omits the "+1") is taken to be the next day.
  let off = a.endDayOffset ?? 0;
  if (crossZone) {
    const sUtc = wallToUtc(s, a.tz);
    let eUtc = wallToUtc(wall(a.date, a.end!, off), a.endTz!);
    for (let i = 0; i < 2 && eUtc <= sUtc; i++) eUtc = wallToUtc(wall(a.date, a.end!, ++off), a.endTz!);
    return link({ title: a.title, dates: `${fmtUtc(sUtc)}/${fmtUtc(eUtc)}`, tz: a.tz, location: a.location, details: a.details });
  }
  if (a.end && off === 0 && a.end.h * 60 + a.end.m <= a.start.h * 60 + a.start.m) off = 1;
  const e = a.end ? wall(a.date, a.end, off) : wall(a.date, a.start, 0, a.defaultMinutes);
  return link({ title: a.title, dates: `${fmtWall(s)}/${fmtWall(e)}`, tz: a.tz, location: a.location, details: a.details });
}

/** All-day span; `endDate` is the last day shown (inclusive). Google's own end is exclusive, so +1 day. */
export function allDayUrl(a: { title: string; startDate: string; endDate: string; location?: string; details?: string }) {
  const d = (s: string) => s.replace(/-/g, "");
  const [y, mo, day] = a.endDate.split("-").map(Number);
  const end = new Date(Date.UTC(y, mo - 1, day + 1)).toISOString().slice(0, 10);
  return link({ title: a.title, dates: `${d(a.startDate)}/${d(end)}`, location: a.location, details: a.details });
}

// ---- titles ---------------------------------------------------------------

export const TAG_EMOJI: Record<string, string> = {
  Food: "🍜", Sightsee: "📸", Activity: "🎟️", Transport: "🚕", Boat: "⛴️", Trek: "🥾", Nature: "🌿",
  Shopping: "🛍️", Evening: "🌙", Sunset: "🌅", Event: "🎉", Venue: "🏟️", Rest: "💆", Hotel: "🏨",
  Flight: "✈️", Note: "📝", Optional: "✨",
};
export const MODE_EMOJI: Record<TransportMode, string> = { flight: "✈️", train: "🚆", bus: "🚌", ferry: "⛴️" };
const DEFAULT_MINUTES: Record<string, number> = { Food: 90, Sightsee: 120, Activity: 120 };

export const plain = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent?.trim() || "";
// Older data writes airport pairs as "SEA-NRT"; treat that as "SEA → NRT".
const hyphenAirports = (route: string) => route.replace(/\b([A-Z]{3})-([A-Z]{3})\b/g, "$1 → $2");
const arrow = (route: string) => hyphenAirports(route).replace(/\s*(?:→|->|–|—)\s*|\s+to\s+/gi, " → ").trim();

/** "KE018", "ke 18" etc. → "KE 018"; the first plausible flight number in the text. */
export function flightNumber(...texts: (string | undefined)[]): string | null {
  for (const t of texts) {
    const hit = t && /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{1,4})\b/.exec(t);
    if (hit) return `${hit[1]} ${hit[2].padStart(3, "0")}`;
  }
  return null;
}

export function transportTitle(mode: TransportMode | undefined, route: string, ...numberSources: (string | undefined)[]) {
  const m = mode || "flight";
  const num = m === "flight" ? flightNumber(...numberSources) : null;
  return `${MODE_EMOJI[m]} ${num ? `${num}: ` : ""}${arrow(route)}`;
}

// ---- builders used by the UI ---------------------------------------------

const where = (d: Pick<ResolvedDay, "city" | "country">) => [d.city, d.country].filter(Boolean).join(", ");
// calendarHttp.ts cuts a description past this (in code points), so the body gives way
// and the link at the end stays whole.
const MAX_DETAILS = 1500;

/**
 * An event's description: the item's own lines, then the link back to it and the day.
 * Confirmation numbers, seats, phones, ticket links, hotel notes and prices stay out:
 * this text travels in the link and then lives in someone's calendar.
 */
function detailsFor(lines: (string | false | undefined)[], dayNumber: number, link?: string): string {
  const footer = [link && `Open in Pham Lab: ${link}`, `Pham Lab · Day ${dayNumber}`].filter(Boolean).join("\n");
  const body = Array.from(lines.filter(Boolean).join("\n"));
  const room = MAX_DETAILS - Array.from(footer).length - 2;
  const kept = body.length > room ? `${body.slice(0, room - 1).join("")}…` : body.join("");
  return kept ? `${kept}\n\n${footer}` : footer;
}

// Default length per tag, capped at the next timed act that day so back-to-back
// events don't overlap in the calendar. An explicit endTime wins unless it equals
// the start; one earlier than the start is the next day. `endMinutes` is the end in
// minutes from the day's midnight (past 1440 when it runs into the next day).
export function actWindow(a: Act, day: Pick<ResolvedDay, "acts">, index = -1): { start: Clock; end?: Clock; minutes: number; endMinutes: number } | null {
  if (typeof a === "string") return null;
  const start = parseTime(a.time);
  if (!start) return null;
  let minutes = (a.tag && DEFAULT_MINUTES[a.tag]) || 60;
  const startMin = start.h * 60 + start.m;
  for (const n of index >= 0 ? day.acts.slice(index + 1) : []) {
    const next = typeof n === "string" ? null : parseTime(n.time);
    if (!next) continue;
    const gap = next.h * 60 + next.m - startMin;
    if (gap > 0) minutes = Math.min(minutes, gap);
    break;
  }
  const explicitEnd = parseTime(a.endTime);
  const endMin = explicitEnd ? explicitEnd.h * 60 + explicitEnd.m : startMin;
  const end = explicitEnd && endMin !== startMin ? explicitEnd : undefined;
  const endMinutes = !end ? startMin + minutes : endMin > startMin ? endMin : endMin + 24 * 60;
  return { start, end, minutes, endMinutes };
}

export function actUrl(a: Act, day: ResolvedDay, dayNumber: number, index = -1, link?: string): string | null {
  if (typeof a === "string") return null;
  const text = plain(a.text);
  const [place, ...others] = (a.places ?? []).filter((p) => p.name);
  const location = place ? [place.name, place.address || where(day)].filter(Boolean).join(", ") : where(day);
  const details = detailsFor([
    a.description && plain(a.description.replace(/<br\s*\/?>|<\/(p|li|div)>/gi, "$&\n")),
    ...others.map((p) => `Also: ${[p.name, p.address].filter(Boolean).join(", ")}`),
    place && `Map: ${googleMapsUrl(place)}`,
  ], dayNumber, link);
  if (a.allDay && text) {
    const emoji = (a.tag && TAG_EMOJI[a.tag]) || "📍";
    return allDayUrl({ title: `${emoji} ${text}`, startDate: day.date, endDate: day.date, location, details });
  }
  const win = actWindow(a, day, index);
  if (!win || !text) return null;
  const emoji = (a.tag && TAG_EMOJI[a.tag]) || "📍";
  return timedUrl({
    title: `${emoji} ${text}`, date: day.date, start: win.start, end: win.end, tz: zoneFor(day.city, day.country),
    defaultMinutes: win.minutes, location, details,
  });
}

/** The wall-clock date and time in an IANA zone at instant `now` (ms). */
export function zoneNow(now: number, zone: string): { date: string; minutes: number; hhmm: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
    }).formatToParts(new Date(now)).map((x) => [x.type, +x.value]),
  );
  return { date: `${p.year}-${p2(p.month)}-${p2(p.day)}`, minutes: p.hour * 60 + p.minute, hhmm: `${p2(p.hour)}:${p2(p.minute)}` };
}

// IATA airport code -> IANA zone, so each leg of a multi-leg flight gets its
// own departure and arrival zone from the route text ("SEA → TPE").
const AIRPORT_TZ: Record<string, string> = {};
const addAirports = (zone: string, codes: string) => codes.split(" ").forEach((c) => (AIRPORT_TZ[c] = zone));
addAirports("America/Los_Angeles", "SEA SFO SJC OAK LAX SAN SNA BUR PDX LAS");
addAirports("America/Phoenix", "PHX");
addAirports("America/Denver", "DEN SLC");
addAirports("America/Chicago", "DFW IAH AUS ORD MDW MSP");
addAirports("America/New_York", "ATL JFK EWR LGA BOS IAD DCA PHL MIA MCO CLT DTW YYZ");
addAirports("America/Anchorage", "ANC");
addAirports("Pacific/Honolulu", "HNL OGG");
addAirports("Asia/Taipei", "TPE TSA KHH RMQ");
addAirports("Asia/Seoul", "ICN GMP PUS CJU");
addAirports("Asia/Tokyo", "NRT HND KIX ITM NGO FUK CTS OKA HIJ");
addAirports("Asia/Shanghai", "PEK PKX PVG SHA CAN SZX CTU TFU CKG XIY HGH NKG TAO XMN KMG");
addAirports("Asia/Hong_Kong", "HKG");
addAirports("Asia/Macau", "MFM");
addAirports("Asia/Bangkok", "BKK DMK HKT CNX USM KBV");
addAirports("Asia/Ho_Chi_Minh", "SGN HAN DAD CXR PQC");
addAirports("Asia/Singapore", "SIN");
addAirports("Asia/Kuala_Lumpur", "KUL PEN BKI");
addAirports("Asia/Manila", "MNL CEB");
addAirports("Asia/Jakarta", "CGK");
addAirports("Asia/Makassar", "DPS LOP");
addAirports("Asia/Phnom_Penh", "PNH REP");
addAirports("Asia/Kolkata", "DEL BOM BLR");
addAirports("Asia/Dubai", "DXB AUH");
addAirports("Asia/Qatar", "DOH");
addAirports("Europe/Istanbul", "IST SAW");
addAirports("Europe/London", "LHR LGW");
addAirports("Europe/Dublin", "DUB");
addAirports("Europe/Paris", "CDG ORY BOD");
addAirports("Europe/Amsterdam", "AMS");
addAirports("Europe/Berlin", "FRA MUC BER DUS CGN");
addAirports("America/Vancouver", "YVR");
addAirports("Europe/Madrid", "MAD BCN SVQ");
addAirports("Europe/Rome", "FCO MXP VCE");
addAirports("Europe/Zurich", "ZRH");
addAirports("Europe/Vienna", "VIE KLU");
addAirports("Europe/Lisbon", "LIS OPO FAO");
addAirports("Europe/Athens", "ATH ZTH JTR JNX");
addAirports("Europe/Prague", "PRG");
addAirports("Europe/Budapest", "BUD");
addAirports("Europe/Oslo", "OSL EVE");
addAirports("Europe/Brussels", "BRU");
addAirports("Europe/Zagreb", "ZAG SPU DBV");
addAirports("Asia/Amman", "AMM");
addAirports("Africa/Cairo", "CAI");
addAirports("Australia/Sydney", "SYD MEL CBR");
addAirports("Australia/Brisbane", "BNE");
addAirports("Pacific/Auckland", "AKL");

export const airportZone = (side: string) => {
  const code = /\b[A-Z]{3}\b/.exec(side)?.[0];
  return (code && AIRPORT_TZ[code]) || null;
};

/** "YYYY-MM-DDTHH:MM" local wall-clock in `zone` -> UTC milliseconds. */
export function localToUtcMs(dt: string, zone: string): number {
  const [date, time] = dt.split("T");
  const [h, m] = time.split(":").map(Number);
  return wallToUtc(wall(date, { h, m }), zone).getTime();
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** A leg's own date ("Wed, Nov 4 · 12:10 AM → …"), else `fallback`; the year comes from `fallback`. */
function legDate(time: string, fallback: string): string {
  const hit = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i.exec(time);
  if (!hit) return fallback;
  const base = new Date(fallback + "T00:00:00Z");
  let year = base.getUTCFullYear();
  const at = (y: number) => Date.UTC(y, MONTHS.indexOf(hit[1].toLowerCase()), +hit[2]);
  // A Jan leg on a Dec day (or the reverse) belongs to the adjacent year.
  if (at(year) - base.getTime() < -182 * 864e5) year++;
  else if (at(year) - base.getTime() > 182 * 864e5) year--;
  return new Date(at(year)).toISOString().slice(0, 10);
}

/**
 * One leg of a transport booking. Zones come from the route's airport codes
 * when known; otherwise the day's origin (first leg) and destination (last
 * leg) are used. With no departure zone there is no button, and with no
 * arrival zone the event is a one-hour departure marker — never a guessed zone.
 */
export function legUrl(
  leg: { route: string; time: string; meta?: string }, legIndex: number, legCount: number,
  mode: TransportMode | undefined, day: ResolvedDay, dayNumber: number, detail?: string, link?: string,
): string | null {
  const t = parseLegTime(leg.time);
  const [from, to = ""] = hyphenAirports(leg.route).split(/\s*(?:→|->|–|—)\s*/);
  const depTz = airportZone(from) || (legIndex === 0 ? zoneFor(day.city, day.country) : null);
  if (!t || !depTz) return null;
  const arrTz = airportZone(to) || (legIndex === legCount - 1 ? zoneFor(day.to || day.city, day.toCountry || day.country) : null);
  return timedUrl({
    title: transportTitle(mode, leg.route, leg.meta, detail), date: legDate(leg.time, day.date), start: t.dep, tz: depTz,
    end: arrTz ? t.arr : undefined, endDayOffset: t.arrDayOffset, endTz: arrTz, defaultMinutes: 60,
    location: from, details: detailsFor([], dayNumber, link),
  });
}

/**
 * One structured segment. Exact dates and times, so nothing is parsed from
 * text. Zones come from the airport codes; as with legUrl, the first segment
 * may fall back to the day's origin and the last to its destination, and no
 * departure zone means no button.
 */
export function segmentUrl(
  seg: Segment, mode: TransportMode | undefined, day: ResolvedDay, dayNumber: number,
  edge: { first?: boolean; last?: boolean; link?: string } = {},
): string | null {
  if (!seg.depart || !seg.depart.includes("T")) return null; // a day with no time is not an event yet
  const depTz = airportZone(seg.from ?? "") || (edge.first ? zoneFor(day.city, day.country) : null);
  if (!depTz) return null;
  const arrTz = airportZone(seg.to ?? "") || (edge.last ? zoneFor(day.to || day.city, day.toCountry || day.country) : null);
  const [date, time] = seg.depart.split("T");
  const [h, m] = time.split(":").map(Number);
  let end: Clock | undefined, endDayOffset = 0;
  if (seg.arrive && seg.arrive.includes("T")) {
    const [adate, atime] = seg.arrive.split("T");
    const [ah, am] = atime.split(":").map(Number);
    end = { h: ah, m: am };
    endDayOffset = Math.round((Date.parse(adate) - Date.parse(date)) / 864e5);
  }
  const m0 = seg.mode || mode || "flight";
  // "CI 21", else the operator ("Seatran") for a ferry or train
  const num = seg.airline && seg.number ? `${seg.airline} ${seg.number}` : seg.carrier || "";
  const operator = (seg.airline && AIRLINES[seg.airline]?.name) || seg.carrier || seg.airline;
  const fromStop = seg.fromTerminal && terminalText(m0, seg.fromTerminal);
  const toStop = seg.toTerminal && terminalText(m0, seg.toTerminal);
  return timedUrl({
    title: `${MODE_EMOJI[m0]} ${num ? `${num}: ` : ""}${seg.from ?? "?"} → ${seg.to ?? "?"}`, date, start: { h, m }, tz: depTz,
    end: arrTz ? end : undefined, endDayOffset, endTz: arrTz, defaultMinutes: 60,
    location: [seg.from, fromStop].filter(Boolean).join(", "),
    details: detailsFor([
      [operator, seg.number && (seg.airline ? `${seg.airline} ${seg.number}` : seg.number)].filter(Boolean).join(" "),
      fromStop && `From: ${[seg.from, fromStop].filter(Boolean).join(", ")}`,
      toStop && `To: ${[seg.to, toStop].filter(Boolean).join(", ")}`,
      seg.cabin && `Cabin: ${seg.cabin}`,
      seg.aircraft && `Aircraft: ${seg.aircraft}`,
      seg.note,
    ], dayNumber, edge.link),
  });
}

/** Plain (single-line) flight/train/bus/ferry card: only when `detail` carries a time. */
export function transportUrl(
  f: { mode?: TransportMode; route: string; detail?: string }, day: ResolvedDay, dayNumber: number,
): string | null {
  return legUrl({ route: f.route, time: f.detail || "" }, 0, 1, f.mode, day, dayNumber, f.detail);
}

/** First day on/after `from` whose copy of the hotel is flagged as the check-out. */
export function stayEndDate(days: ResolvedDay[], from: number, name: string): string | null {
  for (let i = from; i < days.length; i++) {
    if (days[i].hotels.some((h) => h.name === name && h.checkOut)) return days[i].date;
  }
  return null;
}

/** Day the stay containing `from` began: walk back while the prior day holds the same hotel and it wasn't checked out. */
export function stayStartIndex(days: ResolvedDay[], from: number, name: string): number {
  let i = from;
  while (i > 0 && !days[i].hotels.some((h) => h.name === name && h.checkIn)) {
    const prev = days[i - 1].hotels.filter((h) => h.name === name);
    if (!prev.length || prev.some((h) => h.checkOut)) break;
    i--;
  }
  return i;
}

/**
 * Same whole-stay event (check-in → check-out) from any day of the stay: timed
 * (in the hotel city's zone) when the stay has both times, else all-day.
 */
export function hotelUrl(
  name: string, address: string | undefined, days: ResolvedDay[], dayIndex: number, link?: string,
): string | null {
  const start = stayStartIndex(days, dayIndex, name);
  const end = stayEndDate(days, dayIndex, name);
  if (!name || !end || end <= days[start].date) return null;
  const stay = days[start].hotels.find((h) => h.name === name);
  const details = detailsFor([
    stay?.checkInTime && `Check-in: ${stay.checkInTime}`,
    stay?.checkOutTime && `Check-out: ${stay.checkOutTime}`,
    stay?.room && `Room: ${stay.room}`,
    stay?.tentative ? "Maybe" : stay?.status === "needed" && "Not booked yet",
    // A hotel not chosen yet has no place to open.
    stay && !isPlaceholderHotel(stay) && `Map: ${googleMapsUrl(stay)}`,
  ], start, link);
  if (stay?.checkInTime && stay.checkOutTime) {
    const tz = zoneFor(days[start].city, days[start].country);
    const [ih, im] = stay.checkInTime.split(":").map(Number);
    const [oh, om] = stay.checkOutTime.split(":").map(Number);
    const timed = timedUrl({
      title: `🏨 ${name}`, date: days[start].date, start: { h: ih, m: im }, tz,
      end: { h: oh, m: om }, endDayOffset: Math.round((Date.parse(end) - Date.parse(days[start].date)) / 864e5), endTz: tz,
      defaultMinutes: 60, location: address || name, details,
    });
    if (timed) return timed; // no known zone: fall back to the all-day event
  }
  return allDayUrl({
    title: `🏨 ${name}`, startDate: days[start].date, endDate: end,
    location: address || name, details,
  });
}
