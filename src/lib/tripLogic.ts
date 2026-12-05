// Ported 1:1 from the original static site's trip.js — the pure logic
// functions, decoupled from DOM rendering.
import type { Act, Day, Flight, FlightLeg, Group, Hotel, HotelPrice, LegColor, Place, ResolvedDay, Segment, Status, TransportMode, Trip, Who } from "./types";

// Normalizes a legacy plain-string activity and a rich {tag,time,text}
// activity to the same shape for rendering.
export function actParts(a: Act): { tag?: string; time?: string; text: string; description?: string; places?: Place[] } {
  return typeof a === "string" ? { text: a } : a;
}

export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const COUNTRY: Record<string, string> = {
  US: "United States", TH: "Thailand", SG: "Singapore", VN: "Vietnam", JP: "Japan",
  KR: "South Korea", CN: "China", TW: "Taiwan", HK: "Hong Kong", ES: "Spain", IT: "Italy", DE: "Germany",
  MY: "Malaysia", KH: "Cambodia",
  TR: "Turkey", BE: "Belgium", FR: "France", PT: "Portugal", HR: "Croatia", BA: "Bosnia and Herzegovina",
  GR: "Greece", HU: "Hungary", SK: "Slovakia", AT: "Austria", CZ: "Czechia",
  NO: "Norway", JO: "Jordan", EG: "Egypt", SI: "Slovenia",
};

// ISO 3166 alpha-2 -> regional-indicator flag emoji
export function flagEmoji(cc?: string): { emoji: string; label: string } | null {
  if (!cc) return null;
  const code = cc.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  const emoji = String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
  return { emoji, label: COUNTRY[code] || code };
}

// Is this traveler on the trip yet/still, on a given ISO date?
// Groups with no from/to are on the trip start to finish.
export function presence(g: Group | undefined, dateStr: string): boolean {
  if (!g) return false;
  return (!g.from || dateStr >= g.from) && (!g.to || dateStr <= g.to);
}

// Order travelers: whoever is on the whole trip first, then by when they join,
// then when they leave (no `from` is the start of the trip, no `to` the end);
// ties by name.
export function byStay(a: Group, b: Group): number {
  const whole = (g: Group) => (g.from || g.to ? 1 : 0);
  return whole(a) - whole(b) || (a.from ?? "").localeCompare(b.from ?? "") || (a.to ?? "\uffff").localeCompare(b.to ?? "\uffff") || a.name.localeCompare(b.name);
}

export function presentGroups(groups: Group[], date: string): Group[] {
  return groups.filter((g) => presence(g, date));
}

// Who is joining an activity, hotel or transport on a date. No `who`, or "all" anywhere in it (a
// hotel or transport tile merges its rows' lists), is everyone present that day; picked groups that
// cover everyone present also read as everyone. `people` keeps the trip's group order.
// null on a trip with no travelers, where there is no one to name.
export function participants(who: Who | undefined, groups: Group[], date: string): { everyone: boolean; people: Group[] } | null {
  if (!groups.length) return null;
  const present = presentGroups(groups, date);
  const ids = who === undefined ? [] : Array.isArray(who) ? who : [who];
  const people = groups.filter((g) => ids.includes(g.id));
  if (!people.length || ids.includes("all")) return { everyone: true, people: present };
  return { everyone: present.length > 0 && present.every((g) => ids.includes(g.id)), people };
}

// "Everyone", or up to two names and a count for the rest ("A, B +2").
export function participantLabel(p: { everyone: boolean; people: Group[] }): string {
  if (p.everyone) return "Everyone";
  const names = p.people.map((g) => g.name);
  return names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}

// Compact { label, color } for a card/cell where `who` might be a single
// group id, 'all' (resolved to whoever is present that day), or an array
// of ids (a shared booking).
export function whoLabel(who: Who, groups: Group[], date: string): { label: string; color: string } {
  const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
  if (Array.isArray(who)) {
    return { label: who.map((id) => byId[id]?.name || id).join(" & "), color: "var(--text-secondary)" };
  }
  const g = byId[who];
  if (g) return { label: g.name, color: g.color };
  const label = presentGroups(groups, date).map((x) => x.name).join(", ") || "Everyone";
  return { label, color: "var(--text-secondary)" };
}

// Check ids are content-derived, not positional: they're persisted on the
// backend (see useChecks), and a positional `${dayIndex}.f.${i}` would shift
// onto the wrong tile whenever a day or flight is inserted. If a tile's
// route/name/who is later edited its id changes and the check harmlessly
// falls back to the data's own status.
const whoKey = (who: Who) => [...(Array.isArray(who) ? who : [who])].sort().join("+");
export const hotelId = (date: string, h: Pick<Hotel, "name" | "who">) => `${date}|h|${h.name}|${whoKey(h.who)}`;
export const flightId = (date: string, f: Pick<Flight, "route" | "who">) => `${date}|f|${f.route}|${whoKey(f.who)}`;

export const statusOf = (ticks: Record<string, Status>, id: string, raw: Status): Status => ticks[id] ?? raw;

/**
 * Port of trip.js's top-level `days = TRIP.days.map(...)` + carry-forward
 * loop: resolves `hotels:'same'` sentinels by copying the previous
 * explicit night's hotel array forward (tagging entries `carried:true`,
 * keeping the *original* night's `src` id so ticking the source booking
 * updates every carried night), and assigns every hotel a stable
 * content-derived id (flights get theirs via `flightId`).
 */
export function resolveDays(trip: Pick<Trip, "days">): ResolvedDay[] {
  let carried: ResolvedDay["hotels"] = [];
  const days = trip.days.map((d: Day) => {
    let hotels: ResolvedDay["hotels"];
    if (d.hotels === "same") {
      hotels = carried.map((h) => ({ ...h, carried: true }));
    } else {
      hotels = (d.hotels || []).map((h: Hotel) => ({ ...h, src: hotelId(d.date, h) }));
      carried = hotels;
    }
    return { ...d, hotels, flights: d.flights || [], _d: new Date(d.date + "T00:00:00") };
  });

  // Tag each hotel entry as check-in / check-out by comparing its name
  // against the adjacent days' hotel names — independent of `carried`,
  // since a hotel now gets an explicit (non-"same") entry on both its
  // check-in day and its check-out day.
  const namesByDay = days.map((d) => new Set(d.hotels.map((h) => h.name)));
  days.forEach((d, di) => {
    const prevNames = di > 0 ? namesByDay[di - 1] : new Set<string>();
    const nextNames = di < days.length - 1 ? namesByDay[di + 1] : new Set<string>();
    d.hotels = d.hotels.map((h) => ({
      ...h,
      checkIn: !prevNames.has(h.name),
      checkOut: !nextNames.has(h.name),
    }));
  });

  // A stay's facts (times, room, price, confirmation, area) may sit on any one of
  // its entries; a carried day copies the whole entry, and a transition day has
  // its own. Give every entry of a contiguous run of the same hotel the first
  // value found in the run, so the tile never depends on which day it was typed on.
  const STAY_FACTS = ["checkInTime", "checkOutTime", "room", "price", "freeCancelUntil", "phone", "budget", "confirmation", "area"] as const;
  days.forEach((d, di) => {
    d.hotels = d.hotels.map((h) => {
      if (!h.name) return h;
      let lo = di, hi = di;
      while (lo > 0 && namesByDay[lo - 1].has(h.name)) lo--;
      while (hi < days.length - 1 && namesByDay[hi + 1].has(h.name)) hi++;
      const filled = { ...h };
      for (const k of STAY_FACTS) {
        if (filled[k] !== undefined) continue;
        for (let i = lo; i <= hi && filled[k] === undefined; i++) {
          const same = days[i].hotels.find((x) => x.name === h.name && x[k] !== undefined);
          if (same) (filled as Record<string, unknown>)[k] = same[k];
        }
      }
      return filled;
    });
  });

  return days;
}

// Different people can each hold a separate booking at the *same* named
// hotel (e.g. two rooms) — merge those into one entry instead of repeating
// the hotel name once per person. Shared by both the timeline card view
// and the grid row view (the original had two near-duplicate
// implementations of this; consolidated here).
export interface HotelGroup {
  name: string;
  address?: string;
  placeId?: string;
  detail?: string;
  checkInTime?: string;
  checkOutTime?: string;
  room?: string;
  price?: HotelPrice;
  freeCancelUntil?: string;
  phone?: string;
  budget?: HotelPrice;
  confirmation?: string;
  area?: string;
  tentative?: boolean; // maybe: only if every merged entry is
  who: string[];
  srcs: string[];
  fromItem?: string; // the action item it was approved from
  statuses: Status[];
  carriedAll: boolean;
  checkIn: boolean;
  checkOut: boolean;
}
export function mergeHotelsByName(hotels: ResolvedDay["hotels"], ticks: Record<string, Status>): HotelGroup[] {
  const groups: HotelGroup[] = [];
  const byName = new Map<string, HotelGroup>();
  hotels.forEach((h) => {
    const ids = Array.isArray(h.who) ? h.who : [h.who];
    const status = statusOf(ticks, h.src, h.status);
    if (h.name && byName.has(h.name)) {
      const g = byName.get(h.name)!;
      g.who.push(...ids);
      g.srcs.push(h.src);
      g.statuses.push(status);
      g.carriedAll = g.carriedAll && !!h.carried;
      // The ID may be on a later day's entry of the same hotel, not the first.
      g.placeId ??= h.placeId;
      g.confirmation ??= h.confirmation;
      g.fromItem ??= h.fromItem;
      g.tentative = g.tentative && !!h.tentative;
    } else {
      const g: HotelGroup = {
        name: h.name,
        address: h.address,
        placeId: h.placeId,
        detail: h.detail,
        checkInTime: h.checkInTime,
        checkOutTime: h.checkOutTime,
        room: h.room,
        price: h.price,
        freeCancelUntil: h.freeCancelUntil,
        phone: h.phone,
        budget: h.budget,
        confirmation: h.confirmation,
        area: h.area,
        tentative: h.tentative,
        fromItem: h.fromItem,
        who: [...ids],
        srcs: [h.src],
        statuses: [status],
        carriedAll: !!h.carried,
        checkIn: !!h.checkIn,
        checkOut: !!h.checkOut,
      };
      groups.push(g);
      if (h.name) byName.set(h.name, g);
    }
  });
  return groups;
}

// Different people can each be booked on the *identical* flight (same
// route + detail) — merge those into one card/box instead of repeating it
// once per person, same principle as mergeHotelsByName above, now applied
// to flights too.
const MODE_LABEL: Record<TransportMode, string> = { flight: "Flight", train: "Train", bus: "Bus", ferry: "Ferry" };
export const modeLabel = (mode?: TransportMode) => MODE_LABEL[mode || "flight"];

export interface FlightGroup {
  mode?: TransportMode;
  route: string;
  detail?: string;
  title?: string;
  price?: string;
  legs?: FlightLeg[];
  layovers?: string[];
  segments?: Segment[];
  confirmation?: string;
  ticketUrl?: string;
  tentative?: boolean; // maybe: only if every merged row is
  fromItem?: string; // the action item it was approved from
  who: string[];
  ids: string[];
  statuses: Status[];
}
// Different flights can share a route and day once `detail` is empty, so the
// merge key also names each segment's flight and departure.
const segmentsKey = (segs?: Segment[]) =>
  (segs ?? []).map((s) => `${s.airline ?? s.carrier ?? ""}${s.number ?? ""}@${s.depart ?? ""}`).join(",");

/** What makes two transport rows the same tile. */
export const flightTileKey = (f: Pick<Flight, "mode" | "route" | "detail" | "segments">) =>
  `${f.mode || "flight"}|${f.route}|${f.detail || ""}|${segmentsKey(f.segments)}`;

export function mergeFlightsByRoute(
  allFlights: Flight[],
  date: string,
  ticks: Record<string, Status>,
  filter?: (f: Flight) => boolean
): FlightGroup[] {
  const groups: FlightGroup[] = [];
  const byKey = new Map<string, FlightGroup>();
  allFlights.forEach((f) => {
    if (filter && !filter(f)) return;
    const id = flightId(date, f);
    const ids = Array.isArray(f.who) ? f.who : [f.who];
    const status = statusOf(ticks, id, f.status);
    const key = flightTileKey(f);
    if (byKey.has(key)) {
      const g = byKey.get(key)!;
      g.who.push(...ids);
      g.ids.push(id);
      g.statuses.push(status);
      g.fromItem ??= f.fromItem;
      g.tentative = g.tentative && !!f.tentative;
    } else {
      const g: FlightGroup = {
        mode: f.mode,
        route: f.route,
        detail: f.detail,
        title: f.title,
        price: f.price,
        legs: f.legs,
        layovers: f.layovers,
        segments: f.segments,
        confirmation: f.confirmation,
        ticketUrl: f.ticketUrl,
        tentative: f.tentative,
        fromItem: f.fromItem,
        who: [...ids],
        ids: [id],
        statuses: [status],
      };
      groups.push(g);
      byKey.set(key, g);
    }
  });
  return groups;
}

const ROTATING_ACCENTS = [
  { color: "var(--accent-1)", tint: "var(--accent-1-tint)" },
  { color: "var(--accent-2)", tint: "var(--accent-2-tint)" },
  { color: "var(--accent-3)", tint: "var(--accent-3-tint)" },
  { color: "var(--accent-4)", tint: "var(--accent-4-tint)" },
  { color: "var(--accent-5)", tint: "var(--accent-5-tint)" },
];
const EVENT_ACCENT = { color: "var(--accent-event)", tint: "var(--accent-event-tint)" };
const TRANSIT_ACCENT = { color: "var(--accent-transit)", tint: "var(--accent-transit-tint)" };

/**
 * Assigns each day a leg color + badge label, computed from data already
 * on the trip — no color field to hand-maintain per day:
 *   - tag === 'event'                 -> reserved event/milestone accent
 *   - 2+ *distinct* routes that day   -> reserved multi-leg transit accent
 *                                        (several people sharing the same
 *                                        single route doesn't count)
 *   - otherwise                       -> colored by city, cycling through 5
 *                                         rotating accents in order of each
 *                                         city's first appearance in the trip
 */
export function assignLegColors(days: Pick<Day, "city" | "to" | "tag" | "event" | "flights">[]): LegColor[] {
  const cityIndex = new Map<string, number>();
  let next = 0;
  return days.map((d) => {
    const label = d.event ? d.event : d.to ? `${d.city} → ${d.to}` : d.city;
    if (d.tag === "event") return { ...EVENT_ACCENT, label };
    const uniqueRoutes = new Set((d.flights || []).map((f) => f.route));
    const isTransit = uniqueRoutes.size >= 2;
    if (isTransit) return { ...TRANSIT_ACCENT, label };
    if (!cityIndex.has(d.city)) {
      cityIndex.set(d.city, next % ROTATING_ACCENTS.length);
      next++;
    }
    return { ...ROTATING_ACCENTS[cityIndex.get(d.city)!], label };
  });
}

export interface RouteStop {
  label: string;
  color: string;
  // ISO country code of this stop, when the day says.
  country?: string;
  // Days spent here (days whose city is this stop). Empty for a departure
  // from home (a first day that moves on with no hotel) and for a final
  // arrival, which get no headcount.
  dates: string[];
  // Who is on the trip on any of those days, and who joined/left since the
  // previous stop that has dates.
  who: Group[];
  joined: Group[];
  left: Group[];
}

// Consecutive route stops in the same country, with the same headcount fields
// (who/joined/left relative to the previous country).
export interface CountryStop extends Omit<RouteStop, "color" | "country"> {
  code?: string;
  emoji: string;
  stops: RouteStop[];
}

type Headcount = Pick<RouteStop, "dates" | "who" | "joined" | "left">;

function fillWho(items: Headcount[], groups: Group[]) {
  let prev: Group[] | null = null;
  for (const s of items) {
    if (!s.dates.length) continue;
    s.who = groups.filter((g) => s.dates.some((date) => presence(g, date)));
    if (prev) {
      const before: Group[] = prev;
      s.joined = s.who.filter((g) => !before.includes(g));
      s.left = before.filter((g) => !s.who.includes(g));
    }
    prev = s.who;
  }
}

// Unique consecutive city waypoints for the hero's route stepper.
export function deriveRoute(
  days: (Pick<Day, "city" | "to"> & Partial<Pick<Day, "date" | "hotels" | "country" | "toCountry">>)[],
  legColors: LegColor[],
  groups: Group[] = []
): RouteStop[] {
  const stops: RouteStop[] = [];
  const push = (label: string, color: string, country?: string) =>
    stops.push({ label, color, country, dates: [], who: [], joined: [], left: [] });
  days.forEach((d, i) => {
    const color = legColors[i]?.color || ROTATING_ACCENTS[0].color;
    const last = stops[stops.length - 1];
    if (!last || last.label !== d.city) push(d.city, color, d.country);
    if (d.date) stops[stops.length - 1].dates.push(d.date);
    if (d.to) {
      const last2 = stops[stops.length - 1];
      if (!last2 || last2.label !== d.to) push(d.to, color, d.toCountry);
    }
  });
  const first = days[0];
  if (first?.to && Array.isArray(first.hotels) && first.hotels.length === 0 && stops[0].dates.length === 1) stops[0].dates = [];
  fillWho(stops, groups);
  return stops;
}

// The route folded to countries: consecutive stops in one country become one.
// A stop with no country stands alone under its city name.
export function deriveCountries(stops: RouteStop[], groups: Group[] = []): CountryStop[] {
  const out: CountryStop[] = [];
  for (const s of stops) {
    const last = out[out.length - 1];
    if (last && s.country && last.code === s.country) {
      last.stops.push(s);
      last.dates.push(...s.dates);
      continue;
    }
    const flag = flagEmoji(s.country);
    out.push({
      code: s.country,
      label: flag?.label ?? s.label,
      emoji: flag?.emoji ?? "",
      stops: [s],
      dates: [...s.dates],
      who: [],
      joined: [],
      left: [],
    });
  }
  fillWho(out, groups);
  return out;
}

export function fmtShort(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return `${MON[d.getMonth()]} ${d.getDate()}`;
}

// "Feb 6 – Mar 27, 2027" from the itinerary's own first/last day, so the header
// can't drift from the rows. Falls back to the stored label when there are no days.
export function dateRangeFromDays(days: { date: string }[], fallback: string) {
  if (days.length === 0) return fallback;
  const dates = days.map((d) => d.date).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const year = (iso: string) => iso.slice(0, 4);
  if (first === last) return `${fmtShort(first)}, ${year(first)}`;
  return year(first) === year(last)
    ? `${fmtShort(first)} – ${fmtShort(last)}, ${year(last)}`
    : `${fmtShort(first)}, ${year(first)} – ${fmtShort(last)}, ${year(last)}`;
}

export function fmtDow(d: Date) {
  return `${DOW[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}`;
}

export function gapLabel(who: Who, groups: Group[], date: string) {
  const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
  if (Array.isArray(who)) return { label: who.map((id) => byId[id]?.name || id).join(" & "), color: null as string | null };
  const g = byId[who];
  if (g) return { label: g.name, color: g.color };
  return { label: presentGroups(groups, date).map((x) => x.name).join(", ") || "Everyone", color: null };
}

export function renderCountdown(days: Day[]): string {
  if (!days.length) return "";
  const start = new Date(days[0].date + "T00:00:00");
  const end = new Date(days[days.length - 1].date + "T00:00:00");
  const now = new Date();
  if (now < start) {
    const dd = Math.ceil((start.getTime() - now.getTime()) / 864e5);
    return dd === 0 ? "Departure day" : `${dd} days to go`;
  } else if (now <= end) {
    return "In progress";
  }
  return "Trip completed";
}

// Compact "Mar–Apr 2026" / "Sep 2026" label for the sidebar, derived from
// a trip's first/last day (the original hardcoded this per page; here it's
// computed once from data instead).
export function navMonthLabel(start?: string, end?: string): string {
  if (!start) return "";
  const s = new Date(start + "T00:00:00");
  const e = new Date((end || start) + "T00:00:00");
  const sm = MON[s.getMonth()];
  const em = MON[e.getMonth()];
  return sm === em ? `${e.getFullYear()} ${sm}` : `${e.getFullYear()} ${sm}–${em}`;
}

export function navCountdown(start?: string, end?: string): string {
  if (!start) return "";
  const now = new Date();
  const s = new Date(start + "T00:00:00");
  const e = new Date((end || start) + "T00:00:00");
  if (now < s) {
    const dd = Math.ceil((s.getTime() - now.getTime()) / 864e5);
    return dd === 0 ? "today" : `${dd}d`;
  } else if (now <= e) {
    return "now";
  }
  return "";
}

export function statline(groups: Group[], days: Day[]): string {
  const travelers = groups.reduce((a, g) => a + g.members, 0);
  const totalRooms = groups.reduce((a, g) => a + (g.rooms || 0), 0);
  if (totalRooms > 0) {
    return `${travelers} travelers · ${totalRooms} room${totalRooms === 1 ? "" : "s"}`;
  }
  const countries = new Set(days.flatMap((d) => [d.country, d.toCountry]).filter(Boolean));
  return `${travelers} travelers · ${countries.size} countries`;
}
