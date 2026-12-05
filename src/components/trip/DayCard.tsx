import { ConvexError } from "convex/values";
import { Fragment, type MouseEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Act, ActionItem, Group, LegColor, Outcome, Place, ResolvedDay, Status, Task, Vote, ActTiming } from "../../lib/types";
import { diffLines, pairRewrites, type Change } from "../../lib/changeDiff";
import { MAPS_PIN_ICON, focusOnMap, glanceOnMap, googleMapsUrl, placeKey } from "../../lib/mapPoints";
import { COUNTRY, DOW, MON, actParts, flightTileKey, mergeFlightsByRoute, mergeHotelsByName } from "../../lib/tripLogic";
import type { FlightGroup, HotelGroup } from "../../lib/tripLogic";
import { TransportBody } from "./TransportBody";
import { HotelBody } from "./HotelCard";
import { hotelHeader, isPlaceholderHotel, segmentsOf, transportHeader } from "../../lib/tileHeaders";
import { copyShareLink, shareUrl } from "../../lib/shareLink";
import { TileMenu, type TileMenuItem } from "./TileMenu";
import { routeSearchUrl } from "../../lib/segments";
import { RIDE_APPS, rideAppsFor, rideUrl } from "../../lib/rideHail";
import { cachedLatLng, geocodePlace } from "../../hooks/useGeocodedPoints";
import { useDayDistances } from "../../hooks/useDayDistances";
import { DistancePill } from "./DistancePill";
import { ALL_DAY, OWN_CLICK, TileStatePill, TimelineTile, type TimelineTileProps, type TileState } from "./TimelineTile";
import { buildTimeline, timelineConflicts, timelineSpans, type ActRow, type DayItem, type TimelineEntry } from "../../lib/timeline";
import type { TileOpen } from "../../hooks/useTileOpen";
import { countdownText, nextUp } from "../../lib/nextUp";
import { useNow } from "../../lib/useNow";
import { gapMinutes, hotelSearchUrl, phoneHref, stayInfo } from "../../lib/stay";
import { TourBox } from "./TourBox";
import { WeatherBlock } from "./WeatherBadge";
import type { CityPhoto, CityPhotoFetcher, PlacePhotoFetcher } from "../../lib/cityPhoto";
import type { TilePlace } from "../../hooks/usePlacePhotos";
import { TAG_EMOJI, actUrl, hotelUrl, legUrl, plain, segmentUrl, zoneNow } from "../../lib/calendar";
import { NOW_EMOJI, dayZone, nowPosition, untilText, viewerHint, type NowPosition } from "../../lib/nowMarker";
import { sanitizeHtml } from "../../lib/sanitizeHtml";
import type { DayWeather } from "../../lib/weather";
import { useParams } from "react-router-dom";
import { voteTally } from "../../lib/tasks";
import type { DayGaps } from "../../lib/tasks";
import { useShowAiFocus } from "../../hooks/useAiFocus";
import { useUntilFound } from "../../hooks/useUntilFound";
import { ActivityEditor } from "./ActivityEditor";
import { ParticipantPill } from "./ParticipantPill";
import { tileDomId } from "../../lib/tileId";
import { findAct } from "../../lib/findAct";
import { InlineDiff } from "./InlineDiff";
import { CALENDAR_NAMES, calendarLink, useCalendarApp } from "../../lib/calendarApp";
import { describeItemTile, linkedItems } from "./itemTile";
import { CommentList } from "./ItemComments";
import { useItemEditing } from "./itemEditingContext";
import { useEntryEditing, type EntryKind } from "./entryEditingContext";

// What a line is, for telling an edited line from an untouched one (not its
// ids or ticks, which change without the content changing).
const actKey = (a: Act) => JSON.stringify(a);
const flightKey = (g: FlightGroup) => JSON.stringify([g.mode, g.route, g.title, g.price, g.detail, g.legs, g.layovers, g.segments]);
const hotelKey = (g: HotelGroup) => JSON.stringify([g.name, g.address, g.placeId, g.detail, g.checkIn, g.checkOut]);
const unchanged = <T,>(items: T[]): Change<T>[] => items.map((item) => ({ item, state: "same" }));
// A tile's places that can show a photo (those with a Google Place ID), each once.
const photoPlacesOf = (places: Place[] | undefined): TilePlace[] => {
  const seen = new Set<string>();
  return (places ?? []).flatMap((p) => (p.placeId && !seen.has(p.placeId) && seen.add(p.placeId) ? [{ name: p.name, placeId: p.placeId }] : []));
};

interface Props {
  day: ResolvedDay;
  // How this day looked before an AI edit, to show what changed (see useRecentChanges).
  changedFrom?: ResolvedDay;
  // While the page scrolls to the change, it waits (paused); a long queue plays it in changeMs.
  changePaused?: boolean;
  changeMs?: number;
  // Whole resolved trip, to find a hotel's check-out date for its calendar link.
  days?: ResolvedDay[];
  dayNumber: number;
  legColor: LegColor;
  weather?: DayWeather;
  groups: Group[];
  ticks: Record<string, Status>;
  rowId: string;
  isToday?: boolean;
  /** The AI just read this trip (useAiReading): a light sweeps across the card. */
  aiReading?: boolean;
  expanded: boolean;
  // Only gaps: show just what is still open, each with the reason it is listed.
  gapsOnly?: boolean;
  gaps?: DayGaps;
  onExpandedChange: () => void;
  // Which timeline tiles are open (the reader's choices, a link's reveal), kept above the days.
  tiles: TileOpen;
  onToggle: (ids: string[], status: Status) => void;
  dayActionItems: ActionItem[];
  // Proposed items that cover this day (day / range scope; open or chosen), shown
  // as a dashed strip so they read as candidates, not plans.
  dayProposed: Task[];
  pendingVotes: Record<string, Vote | null>;
  onVote: (itemId: string, vote: Vote | null) => void;
  actionItemsDone: Record<string, boolean>;
  onToggleActionItem: (id: string) => void;
  // Saves new text and places for the activity at `index`; `expected` is the text it had
  // when the editor opened. The pencil only shows when this is passed.
  onEditActivity?: (date: string, index: number, expected: string, text: string, places: Place[], timing?: ActTiming) => Promise<unknown>;
  onRemoveActivity?: (date: string, index: number, expected: Act) => Promise<unknown>;
  // Every stored item by id (its wording, votes and outcome), for the History of an entry approved from one.
  itemTasks?: Record<string, Task>;
  // "Add to itinerary": approves an item into the days (convex actionItems.promoteActionItem).
  onPromote?: (id: string, date: string) => Promise<unknown>;
  // "Back to proposed": takes what was approved from an item back out (actionItems.unpromoteActionItem).
  onUnpromote?: (id: string) => Promise<unknown>;
  // Drop or reopen a proposed item.
  onSetOutcome?: (key: string, outcome: Outcome | null) => void;
  // A photo of the day's city for its header; without it the header shows the leg's colour.
  cityPhoto?: CityPhotoFetcher;
  // A photo of a place on a tile (a hotel, an activity's or an item's place with a Place ID).
  placePhoto?: PlacePhotoFetcher;
  /** The site's map switch is on, so a place with no known position may be looked up for its distance. */
  canLookUpPlaces?: boolean;
}

export function DayCard({
  day: d,
  changedFrom: old,
  changePaused = false,
  changeMs,
  days,
  dayNumber,
  legColor,
  weather,
  groups,
  ticks,
  rowId,
  isToday = false,
  aiReading = false,
  expanded,
  gapsOnly = false,
  gaps,
  onExpandedChange,
  tiles,
  onToggle,
  dayActionItems,
  dayProposed,
  pendingVotes,
  onVote,
  actionItemsDone,
  onToggleActionItem,
  onEditActivity,
  onRemoveActivity,
  itemTasks,
  onPromote,
  onUnpromote,
  onSetOutcome,
  cityPhoto,
  placePhoto,
  canLookUpPlaces,
}: Props) {
  const calendarApp = useCalendarApp();
  // The activity being edited, as it was when opened, and the row it was on (lib/findAct).
  const [editingAct, setEditingAct] = useState<{ act: Act; row: number } | null>(null);
  const itemEditor = useItemEditing();
  const entryEditor = useEntryEditing();
  // A pinned trip map flies to the place of the tile under the pointer (or keyboard focus) once it
  // has stayed there a moment, so sweeping across the list doesn't send the map hopping.
  const glanceTimer = useRef<number | undefined>(undefined);
  const glanced = useRef<string | undefined>(undefined);
  const glanceSoon = (e: { target: EventTarget }) => {
    const key = (e.target as Element).closest<HTMLElement>("[data-map-key]")?.dataset.mapKey;
    if (key === glanced.current) return;
    glanced.current = key;
    window.clearTimeout(glanceTimer.current);
    if (key) glanceTimer.current = window.setTimeout(() => glanceOnMap(key), 250);
  };
  const stopGlance = () => {
    window.clearTimeout(glanceTimer.current);
    glanced.current = undefined;
  };
  useEffect(() => () => window.clearTimeout(glanceTimer.current), []);
  const { slug } = useParams<{ slug: string }>();
  const showFocus = useShowAiFocus();
  // While the trip is under way, the next departure or check-in says how long is left.
  const now = useNow();
  const up = days ? nextUp(days, now) : null;
  const upText = (ids: string[]) => (up && ids.includes(up.id) ? countdownText(up, now) : undefined);
  const zone = dayZone(d);
  const mine = isToday ? viewerHint(now, zone) : null;
  const clock = isToday && zone ? zoneNow(now, zone).hhmm : null;
  // "Now" as a red line between two rows (or above/below them). During a timed row it is drawn inside that row instead.
  const nowLine = (pos: Exclude<NowPosition, { kind: "during" }>, key: string) => (
    <li className="tl-now" key={key} aria-label="Current time">
      <span className="tl-now-label">
        Now {pos.hhmm}
        {pos.kind === "after" ? " · that's the plan for today"
          : pos.kind === "untimed" ? (actRows.length ? " · today's plans have no times" : " · no activities listed")
          : ` · ${pos.kind === "before" ? "first up" : "next"} ${pos.next.hhmm} (in ${untilText(pos.next.inMin)})`}
        {mine && <span className="now-line-mine"> · {mine} your time</span>}
      </span>
    </li>
  );
  // The city's photo, asked for once the day's header nears the screen (each city once per page),
  // so a page view pays only for the days someone scrolls to.
  const headRef = useRef<HTMLHeadingElement>(null);
  const [photo, setPhoto] = useState<CityPhoto | null>(null);
  useEffect(() => {
    const el = headRef.current;
    if (!el || !cityPhoto || typeof IntersectionObserver === "undefined") return;
    let live = true;
    const seen = new IntersectionObserver((hits) => {
      if (!hits.some((h) => h.isIntersecting)) return;
      seen.disconnect();
      void cityPhoto(d.city, d.country).then((p) => live && setPhoto(p));
    }, { rootMargin: "300px 0px" });
    seen.observe(el);
    return () => { live = false; seen.disconnect(); };
  }, [cityPhoto, d.city, d.country]);
  // On a phone the header pins under the date strip while its day scrolls by. It is marked
  // (data-stuck) while pinned, so the tiles fade as they slide under it instead of being cut off
  // at its edge (CSS). It pins somewhere between the strip's bottom (--daynav-bottom, the bars shown)
  // and the site's top bar (the bars slid away), moving with the scroll in between. One observer per
  // end, each with its top edge 1px below that line: a header cut off at either is pinned.
  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    let observers: IntersectionObserver[] = [];
    const watch = () => {
      observers.forEach((o) => o.disconnect());
      const shown = parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue("--daynav-bottom")) || 0;
      const bar = Math.max(0, document.querySelector(".mobile-topbar")?.getBoundingClientRect().bottom ?? 0);
      const cut = new Map<number, boolean>();
      observers = [...new Set([shown, bar])].map((line) => {
        const io = new IntersectionObserver((hits) => {
          const hit = hits[hits.length - 1];
          // Cut off at the top, not at the bottom of the screen.
          cut.set(line, !!hit && hit.isIntersecting && hit.intersectionRatio < 1 && hit.boundingClientRect.top < (hit.rootBounds?.top ?? line + 1));
          if ([...cut.values()].some(Boolean)) el.dataset.stuck = "";
          else delete el.dataset.stuck;
        }, { rootMargin: `${-(line + 1)}px 0px 0px 0px`, threshold: [0, 1] });
        io.observe(el);
        return io;
      });
    };
    watch();
    window.addEventListener("resize", watch);
    return () => {
      observers.forEach((o) => o.disconnect());
      window.removeEventListener("resize", watch);
    };
  }, []);
  // A collapsed panel is hidden="until-found": still in the page, so Ctrl+F finds its text,
  // and a match opens the day.
  const panelRef = useUntilFound(expanded, onExpandedChange);
  // Safari skips laying out a closed day's contents, and when the day opens it keeps the closed
  // tiles inside at their full height (a blank gap under each) until something touches them.
  // Re-applying their closed state as the day opens makes it measure them again.
  useLayoutEffect(() => {
    if (!expanded) return;
    panelRef.current?.querySelectorAll<HTMLElement>(".tl-body[hidden]").forEach((body) => {
      const value = body.getAttribute("hidden") ?? "until-found";
      body.removeAttribute("hidden");
      void body.offsetHeight;
      body.setAttribute("hidden", value);
    });
  }, [expanded, panelRef]);
  const flightGroups = mergeFlightsByRoute(d.flights, d.date, ticks);
  const hotelGroups = mergeHotelsByName(d.hotels, ticks);
  // After an AI edit each list is merged with how it was before: what changed is
  // marked new, and what was removed (or reworded) stays as a ghost for a moment.
  const flightChanges = old ? diffLines(mergeFlightsByRoute(old.flights, old.date, ticks), flightGroups, flightKey) : unchanged(flightGroups);
  const hotelChanges = old ? diffLines(mergeHotelsByName(old.hotels, ticks), hotelGroups, hotelKey) : unchanged(hotelGroups);
  // Under Only gaps, booked hotels and transport still show as context for planning; only open ones are labelled.
  const transportGaps = gapsOnly ? gaps?.transport ?? [] : [];
  // A booked transport tile that still lacks a required field has an open `details` task
  // (until it is dismissed). A merged tile matches any of its rows.
  const missingDetails = (g: FlightGroup) => (gaps?.details ?? []).some((t) => g.ids.some((id) => t.key === `details:${id}`));
  // Under Only gaps, a to-do or proposed item that is done or settled is not a gap.
  const shownProposed = gapsOnly ? dayProposed.filter((t) => !t.done) : dayProposed;
  const shownActionItems = gapsOnly ? dayActionItems.filter((item) => !actionItemsDone[item.id]) : dayActionItems;
  // Items already written into the itinerary (an entry links back to them), with the first day each is on.
  const linkedOn = linkedItems(days ?? [d]);
  // Proposed items that cover this day are tiles on the timeline; a time only counts on the item's own first day.
  // Once an entry has been written from an item, the entry is the tile (its votes are the History
  // folded into it), so the item doesn't show a second time; it stays in the Proposed items
  // list, where it can be taken back out of the itinerary.
  const dayItems: DayItem[] = shownProposed
    .map((t) => ({ id: t.key.slice("item:".length), task: t, time: (t.scope.kind === "day" ? t.scope.date : t.scope.kind === "range" ? t.scope.start : undefined) === d.date ? t.time : undefined }))
    .filter((x) => !linkedOn.has(x.id));
  // To-dos are not part of the schedule: they sit in a block at the bottom of the day, done ones folded away.
  const dayTodos: DayItem[] = shownActionItems
    .filter((i) => !linkedOn.has(i.id))
    .map((i) => ({ id: i.id, todo: i, time: i.date === d.date ? i.time : undefined }));
  const openTodos = dayTodos.filter((x) => !actionItemsDone[x.id]);
  const doneTodos = dayTodos.filter((x) => actionItemsDone[x.id]);
  // An entry approved from an item: what was weighed and how the votes went, folded away at the end of the tile.
  const history = (fromItem?: string) => {
    const t = fromItem ? itemTasks?.[fromItem] : undefined;
    if (!fromItem || !t) return null;
    const { yes, no } = voteTally(t, pendingVotes[fromItem]);
    return (
      <details className="tl-history">
        <summary>History</summary>
        <div className="tl-history-body">
          <div className="cmeta"><b>{t.kind === "proposed" ? "Proposed as" : "From the to-do"}:</b> {plain(sanitizeHtml(t.title))}</div>
          {t.detail && <div className="cmeta" dangerouslySetInnerHTML={{ __html: sanitizeHtml(t.detail) }} />}
          {t.kind === "proposed" && (
            <div className="cmeta">
              {t.choice ? "Picks: " : "👍 "}{yes}{t.votes?.yes.length ? ` (${t.votes.yes.join(", ")})` : ""}
              {t.choice ? "" : ` · 👎 ${no}${t.votes?.no.length ? ` (${t.votes.no.join(", ")})` : ""}`}
              {t.outcome === "chosen" ? " · Chosen" : ""}
            </div>
          )}
          {t.kind === "proposed" && <CommentList comments={t.comments ?? []} />}
        </div>
      </details>
    );
  };
  const actChanges = old ? diffLines(old.acts ?? [], d.acts ?? [], actKey) : unchanged(d.acts ?? []);
  // Edit buttons, share links and ids use an activity's real index; a ghost has none.
  let actIndex = 0;
  const actRows: ActRow[] = pairRewrites(actChanges).map((c) => ({ ...c, ai: c.state === "gone" ? -1 : actIndex++ }));
  const summaryChanged = !!old && (old.highlight || old.note) !== (d.highlight || d.note);

  // The day as one ordered list of tiles (lib/timeline.ts). Under Only gaps the activities and the tour are left out.
  const entries = buildTimeline({
    date: d.date, hotels: hotelChanges, flights: flightChanges, acts: gapsOnly ? [] : actRows, gaps: transportGaps, tour: !gapsOnly && !!d.tourDetails, items: dayItems,
    // Nothing planned: the day's open plan task, in every view (the same rule as Action Items and
    // Only gaps), so dismissing it there hides the tile here too. A live proposal on the day (one
    // not dropped) stands in for it: the day is still a gap in Action Items, but the tile would
    // contradict the proposals right next to it.
    plan: !!gaps?.plan && !dayItems.some((x) => x.task?.outcome !== "dropped"),
    // A night ticked as needing no lodging is not a gap, so Only gaps leaves it out.
    lodging: gapsOnly && gaps?.lodging?.done ? undefined : gaps?.lodging,
  });
  // Proposals that clash with the plan, and what each clashing tile says it clashes with.
  // Only gaps hides the activities, but a proposal still clashes with them.
  const planned = gapsOnly ? buildTimeline({ date: d.date, hotels: [], flights: flightChanges, acts: actRows, gaps: [], tour: false, items: dayItems }) : entries;
  const conflicts = timelineConflicts(planned, d, groups);
  const clashName = (e: TimelineEntry) =>
    e.kind === "activity" ? `${e.time} ${plain(actParts(e.row.item).text)}`
    : e.kind === "transport" ? `${e.time} ${e.change.item.route}`
    : e.kind === "item" ? `proposal ${e.time} ${plain(sanitizeHtml(e.item.task!.title))}`
    : "";
  const clashText = (key: string) => {
    const others = conflicts.get(key);
    if (!others) return undefined;
    const names = (maybe: boolean) => others.filter((o) => o.maybe === maybe).map((o) => clashName(planned.find((e) => e.key === o.key)!)).join(", ");
    const sure = names(false);
    const maybe = names(true);
    // On a proposal, say why it is only a maybe; on the activity, the other tile is the proposal.
    const run = maybe && `may run into ${maybe}${key.startsWith("item:") ? " (no end time)" : ""}`;
    if (!sure) return run.charAt(0).toUpperCase() + run.slice(1);
    return `Clashes with ${sure}${run ? `; ${run}` : ""}`;
  };
  // A planned tile says it inside its body too: a phone has no hover for the ⚠'s tooltip.
  const clashNote = (key: string) => {
    const text = clashText(key);
    return text && <p className="tl-clash-note">⚠&#xFE0E; {text}.</p>;
  };
  // Where the current time falls among the timed tiles (activities and timed transport).
  const spans = isToday ? timelineSpans(entries, d) : [];
  const nowPos = isToday ? nowPosition(d, now, spans) : null;
  // Only gaps leaves the activities out, so distances between what is left would mislead.
  const distances = useDayDistances(entries, { shown: expanded && !gapsOnly, canLookUp: !!canLookUpPlaces, nowPos, spans });
  const distancePill = (key: string) => {
    const chip = distances.get(key);
    return chip ? <DistancePill chip={chip} /> : null;
  };
  // The tile under way right now: a "Now" pill and a progress line along its header.
  const nowBits = (key: string) =>
    nowPos?.kind === "during" && nowPos.key === key
      ? {
          pill: <span className="now-pill">Now</span>,
          progress: (
            <span className="now-progress" aria-hidden="true" style={{ ["--p" as string]: `${Math.round(nowPos.progress * 100)}%` }}><span className="now-progress-emoji">{NOW_EMOJI}</span></span>
          ),
        }
      : null;
  // The first activity a "now" line with no timed activity to sit beside goes above.
  const firstActKey = entries.find((e) => e.kind === "activity" && e.row.ai >= 0)?.key;

  // How one tile reads: its header, whether it starts open (unresolved ones do: not booked, missing
  // details, nothing entered), and what it shows when open. A removed ghost has no element id.
  type Described = { key: string; ghost: boolean; defaultOpen: boolean; tile: Omit<TimelineTileProps, "open" | "onToggle" | "onReveal"> };
  // The pieces of a card's "⋯" menu, which holds every action the card has.
  const copyItem = (param: Record<string, string>): TileMenuItem => ({ label: "Copy link", icon: "link", onSelect: () => copyShareLink(slug, param) });
  // "Add to Google Calendar" or "… Apple Calendar", as chosen in Settings; `what` names one hop.
  const calendarItem = (url: string | null, what = ""): TileMenuItem[] =>
    url ? [{ label: `Add ${what ? `${what} ` : ""}to ${CALENDAR_NAMES[calendarApp]}`, icon: "calendar", ...calendarLink(url, calendarApp) }] : [];
  const onMapItems = (places: Place[]): TileMenuItem[] =>
    places.flatMap((p) => (placeKey(p) ? [{ label: places.length > 1 ? `Show ${p.name} on the trip map` : "Show on the trip map", icon: "map" as const, onSelect: () => focusOnMap(p) }] : []));
  // Opens a place in Google Maps (what the row's pin button did).
  const mapsItem = (p: Place | undefined, label = "Open in Google Maps"): TileMenuItem[] => (p?.name ? [{ label, icon: "pin", href: googleMapsUrl(p) }] : []);
  // "Grab to …" / "Uber to …" for a place, for the apps that work in this day's country (both
  // countries on a travel day). Grab has no website, so it only shows on a touch device. The link
  // needs coordinates: the trip map has usually looked them up already (a plain link); if not, the
  // tap looks them up, and a second tap opens it if the browser blocked the new tab.
  const rideApps = rideAppsFor([d.country, d.toCountry]);
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  // The label says "to location"; a card with several places names each one (cut short) instead.
  // In China, where DiDi has no link that takes a destination, the item copies the name and opens DiDi.
  const rideItems = (p: Place | undefined, several = false): TileMenuItem[] => {
    if (!p?.name) return [];
    const short = several ? (p.name.length > 22 ? `${p.name.slice(0, 21).trimEnd()}…` : p.name) : "";
    return rideApps.filter((app) => app === "uber" || touch).flatMap((app): TileMenuItem[] => {
      // DiDi takes no destination in a link, so the name goes on the clipboard to paste into its destination box.
      if (app === "didi") {
        return [{
          label: `Copy ${short || "name"} & open DiDi`,
          icon: "didi",
          onSelect: async () => {
            try {
              await navigator.clipboard.writeText(p.name);
            } catch {
              return "Couldn't copy the name";
            }
            window.location.href = "diditaxi://";
          },
        }];
      }
      if (!placeKey(p)) return [];
      const label = `${RIDE_APPS[app].label} to ${short || "location"}`;
      const target = (at: { lat: number; lng: number }) => ({ ...at, name: p.name, address: p.address });
      const known = cachedLatLng(p);
      if (known) return [{ label, icon: app, href: rideUrl(app, target(known)), sameTab: app === "grab" }];
      return [{
        label,
        icon: app,
        onSelect: async () => {
          const at = await geocodePlace(p);
          if (!at) return "Couldn't find this place on the map";
          const url = rideUrl(app, target(at));
          if (app === "grab") window.location.href = url;
          else if (!window.open(url, "_blank", "noopener")) return "Tap again to open Uber";
        },
      }];
    });
  };
  // The booked toggle (the check that used to sit on the row).
  const bookedItem = (ids: string[], s: Status): TileMenuItem => ({
    label: s === "booked" ? "Mark as not booked" : "Mark as booked",
    icon: s === "booked" ? "uncheck" : "check",
    onSelect: () => onToggle(ids, s),
  });
  // Edit for a hotel or transport tile: one per booking, when it stands for more than one traveler's.
  const editEntry = (ids: string[], open?: (id: string) => void): TileMenuItem[] => {
    if (!open) return [];
    const bookings = new Map(ids.map((id) => [id.split("|").at(-1)!, id]));
    return [...bookings].map(([who, id]) => ({
      label: bookings.size === 1 ? "Edit" : `Edit (${who.split("+").map((w) => groups.find((g) => g.id === w)?.name ?? "everyone").join(", ")})`,
      icon: "edit" as const,
      onSelect: () => open(id),
    }));
  };
  const adding: { kind: EntryKind; label: string }[] = [
    { kind: "activity", label: "Activity" },
    { kind: "hotel", label: "Hotel" },
    { kind: "transport", label: "Transport" },
  ];
  const addButton = (kind: EntryKind, label: string, route?: string) =>
    entryEditor && (
      <button type="button" className="add-btn" onClick={() => entryEditor.add(kind, d.date, route)}>
        {label}
      </button>
    );
  // Each hop's "Add to … Calendar" (the buttons that used to sit on the hop rows).
  const transportCalendarItems = (g: FlightGroup, param: Record<string, string>): TileMenuItem[] => {
    const link = shareUrl(slug, param);
    const { legs, segments } = segmentsOf(g);
    const name = (from?: string, to?: string) => (segments.length + legs.length > 1 && from && to ? `${from} → ${to}` : "");
    return [
      ...segments.flatMap((seg, i) => calendarItem(segmentUrl(seg, g.mode, d, dayNumber, { first: i === 0, last: i === segments.length - 1, link }), name(seg.from, seg.to))),
      ...legs.flatMap((leg, i) => calendarItem(legUrl(leg, i, legs.length, g.mode, d, dayNumber, g.detail, link), legs.length > 1 ? leg.route : "")),
    ];
  };
  // Where to save or delete it, looked up in the live days (`d` may be held at an older version for Follow AI edits).
  const openedNow = () => findAct((days?.find((x) => x.date === d.date) ?? d).acts ?? [], editingAct!.act, editingAct!.row);
  const describe = (entry: Exclude<TimelineEntry, { kind: "tour" }>): Described => {
    if (entry.kind === "hotel") {
      const { item: g, state } = entry.change;
      const s: Status = g.statuses.includes("needed") ? "needed" : "booked";
      const stay = days ? stayInfo(days, dayNumber, g.name) : null;
      // Moving hotels today: how long between leaving the other one and getting into this one.
      const leaving = g.checkIn ? hotelGroups.find((o) => o !== g && o.checkOut && !o.checkIn && o.name !== g.name) : undefined;
      const wait = leaving ? gapMinutes(leaving.checkOutTime, g.checkInTime) : null;
      const gapAfter = leaving && wait !== null ? { name: leaving.name, minutes: wait, checkOutTime: leaving.checkOutTime } : undefined;
      const unresolved = s === "needed" && !g.tentative;
      const pill: TileState = g.tentative ? "maybe" : s;
      const { title, meta } = hotelHeader(g, stay);
      // A chosen hotel opens in Google Maps from the pin on its row; a placeholder has no place yet.
      const place = { name: g.name, address: g.address, placeId: g.placeId };
      const chosen = !isPlaceholderHotel(g);
      return {
        key: entry.key, ghost: state === "gone", defaultOpen: unresolved,
        tile: {
          domId: entry.domKey && tileDomId(rowId, entry.domKey), mapKey: chosen ? placeKey(place) : undefined, time: ALL_DAY, icon: "🏨", meta, change: state, warn: unresolved,
          participants: state !== "gone" && <ParticipantPill who={g.who} groups={groups} date={d.date} />,
          title,
          menu: [
            bookedItem(g.srcs, s),
            ...editEntry(g.srcs, entryEditor?.editHotel),
            ...(chosen ? [...mapsItem(place), ...rideItems(place)] : []),
            copyItem({ day: d.date, tile: g.srcs[0] }),
            ...(g.phone ? [{ label: `Call ${g.phone}`, icon: "phone" as const, href: phoneHref(g.phone), sameTab: true }] : []),
            ...calendarItem(days ? hotelUrl(g.name, g.address, days, dayNumber, shareUrl(slug, { day: d.date, tile: g.srcs[0] })) : null),
            ...(chosen ? onMapItems([place]) : []),
            ...(s === "needed" && !g.tentative && !chosen && g.area
              ? [{ label: "Search hotels here", icon: "search" as const, href: hotelSearchUrl(g.area, stay?.checkIn, stay?.checkOut) }]
              : []),
          ],
          className: `tl-hotel${unresolved ? " miss" : ""}`, nextUpLine: upText(g.srcs),
          photoPlaces: chosen ? photoPlacesOf([place]) : undefined,
          distance: distancePill(entry.key),
          headerEnd: <TileStatePill state={pill} label={pill === "needed" && !g.name ? "Not chosen" : undefined} />,
          children: (
            <>
              <HotelBody g={g} status={s} stay={stay} gapAfter={gapAfter} groups={groups} date={d.date} days={days} dayNumber={dayNumber} actions={false} showWho={false} />
              {history(g.fromItem)}
            </>
          ),
        },
      };
    }
    if (entry.kind === "transport") {
      const { item: g, state } = entry.change;
      const s: Status = g.statuses.includes("needed") ? "needed" : "booked";
      const detailsMissing = !g.tentative && missingDetails(g);
      const unresolved = !g.tentative && (s === "needed" || detailsMissing);
      const pill: TileState = g.tentative ? "maybe" : s === "needed" ? "needed" : detailsMissing ? "details" : "booked";
      const { icon, title, meta } = transportHeader(g);
      const live = nowBits(entry.key);
      const first = segmentsOf(g).segments[0];
      const ticket = g.ticketUrl?.startsWith("https://") ? g.ticketUrl : undefined;
      const ground = !!g.mode && g.mode !== "flight";
      const search = ground && s === "needed" && !g.tentative && first?.from && first.to ? routeSearchUrl(first.from, first.to) : undefined;
      return {
        key: entry.key, ghost: state === "gone", defaultOpen: unresolved,
        tile: {
          domId: entry.domKey && tileDomId(rowId, entry.domKey), time: entry.time, conflict: clashText(entry.key), icon, title, meta, change: state, warn: unresolved,
          participants: state !== "gone" && <ParticipantPill who={g.who} groups={groups} date={d.date} />,
          className: `tl-transport${s === "needed" && !g.tentative ? " miss" : ""}${g.tentative ? " maybe" : ""}`, nextUpLine: upText(g.ids),
          now: !!live, progress: live?.progress,
          menu: [
            bookedItem(g.ids, s),
            ...editEntry(g.ids, entryEditor ? (id: string) => entryEditor.editTransport(id, flightTileKey(g)) : undefined),
            copyItem({ day: d.date, tile: g.ids[0] }),
            ...(ticket ? [{ label: "Ticket", icon: "ticket" as const, href: ticket }] : []),
            ...(search ? [{ label: "Search this route", icon: "search" as const, href: search }] : []),
            ...transportCalendarItems(g, { day: d.date, tile: g.ids[0] }),
          ],
          headerEnd: (
            <>
              {live?.pill}
              <TileStatePill state={pill} />
            </>
          ),
          children: (
            <>
              {clashNote(entry.key)}
              <TransportBody group={g} groups={groups} day={d} dayNumber={dayNumber} actions={false} showWho={false} />
              {history(g.fromItem)}
            </>
          ),
        },
      };
    }
    if (entry.kind === "item") return describeItem(entry);
    if (entry.kind === "plan") {
      // A row like any other on the rail, so an empty day reads as a gap in the plan, not a stray note.
      return {
        key: entry.key, ghost: false, defaultOpen: false,
        tile: {
          // One line: the amber label is the title (a title saying the same thing again was redundant).
          icon: "🗓️", title: <TileStatePill state="needed" label="Not planned" />, label: "Not planned", expandable: false, warn: true, className: "tl-gap tl-plan miss",
          headerEnd: addButton("activity", "+ Add activity"),
          children: null,
        },
      };
    }
    if (entry.kind === "lodging") {
      return {
        key: entry.key, ghost: false, defaultOpen: !entry.done,
        tile: entry.done
          ? { time: ALL_DAY, icon: "🏨", title: "No lodging needed", expandable: false, className: "tl-gap tl-lodging", children: null }
          : {
              time: ALL_DAY, icon: "🏨", title: "Hotel to be decided", warn: true, className: "tl-gap tl-lodging miss", headerEnd: <TileStatePill state="needed" label="None entered" />,
              children: (
                <>
                  <div className="cmeta">Add a hotel to the itinerary, or tick it as not needed in Action Items.</div>
                  {addButton("hotel", "+ Add hotel")}
                </>
              ),
            },
      };
    }
    if (entry.kind === "gap") {
      return {
        key: entry.key, ghost: false, defaultOpen: true,
        tile: {
          icon: "↔️", title: entry.task.title, warn: true, className: "tl-gap miss", headerEnd: <TileStatePill state="needed" label="None entered" />,
          children: (
            <>
              <div className="cmeta">Add it to the itinerary, or dismiss it in Action Items.</div>
              {/* The task's key ends "|t|From → To". */}
              {addButton("transport", "+ Add transport", entry.task.key.split("|t|")[1])}
            </>
          ),
        },
      };
    }
    const { item: a, state, ai, prev } = entry.row;
    const { tag, text, description, places } = actParts(a);
    const gone = state === "gone";
    const live = nowBits(entry.key);
    // The sentence is the row's title; its places open from the menu.
    // With nothing more to open, the row has no chevron: it opens only for the editor, the
    // description, or the History of an approved suggestion.
    const fromItem = typeof a === "string" ? undefined : a.fromItem;
    const hist = history(fromItem);
    const title = plain(text);
    // The description is not on the card: it is what the card opens to, above any History.
    const sub = description ? plain(description) : "";
    const named = (places ?? []).filter((p) => p.name);
    const clash = clashNote(entry.key);
    return {
      key: entry.key, ghost: gone, defaultOpen: false,
      tile: {
        // An all-day activity reads All day, like a hotel.
        domId: entry.domKey && tileDomId(rowId, entry.domKey), time: typeof a !== "string" && a.allDay ? ALL_DAY : entry.time,
        conflict: clashText(entry.key),
        participants: !gone && <ParticipantPill who={typeof a === "string" ? undefined : a.who} groups={groups} date={d.date} />,
        mapKey: named.map(placeKey).find(Boolean),
        // The tag (Food, Sightsee…) is the icon; its name is the icon's tooltip, not a second line.
        icon: (tag && TAG_EMOJI[tag]) || "📍", iconLabel: tag, change: state, now: !!live,
        label: title,
        expandable: !!hist || !!sub || !!clash,
        title: prev ? <InlineDiff prev={sanitizeHtml(actParts(prev).text)} next={sanitizeHtml(text)} paused={changePaused} ms={changeMs}>{title}</InlineDiff> : title,
        menu: [
          ...(onEditActivity ? [{ label: "Edit", icon: "edit" as const, onSelect: () => setEditingAct({ act: a, row: ai }) }] : []),
          ...mapsItem(named[0], named.length > 1 ? `Open ${named[0]?.name} in Google Maps` : undefined),
          ...rideItems(named[0], named.length > 1),
          copyItem({ day: d.date, tile: `act:${ai}` }),
          ...calendarItem(actUrl(a, d, dayNumber, ai, shareUrl(slug, { day: d.date, tile: `act:${ai}` }))),
          ...named.slice(1).flatMap((p) => [...mapsItem(p, `Open ${p.name} in Google Maps`), ...rideItems(p, true)]),
          ...onMapItems(named),
        ],
        distance: distancePill(entry.key),
        headerEnd: live?.pill,
        progress: live?.progress,
        photoPlaces: photoPlacesOf(named),
        children: sub || clash ? (
          <>
            {clash}
            {sub && <p className="activity-desc">{sub}</p>}
            {hist}
          </>
        ) : hist,
      },
    };
  };
  // A proposed item on the timeline, or a to-do in the day's block (itemTile.tsx, shared with the Proposed items list).
  function describeItem(entry: Extract<TimelineEntry, { kind: "item" }>): Described {
    const { id, task, todo } = entry.item;
    const proposes = task?.proposes ?? todo?.proposes;
    // A proposed hotel's or transport's own links (its Maps page, each hop's calendar).
    const draftItems: TileMenuItem[] = !proposes
      ? []
      : proposes.type === "hotel"
        ? (() => {
            const place = { name: proposes.entry.name, address: proposes.entry.address, placeId: proposes.entry.placeId };
            return isPlaceholderHotel(proposes.entry) ? [] : [...mapsItem(place, `Open ${place.name} in Google Maps`), ...rideItems(place), ...onMapItems([place])];
          })()
        : proposes.type === "transport"
          ? transportCalendarItems({ ...proposes.entry, who: [proposes.entry.who].flat(), ids: [`item:${id}`], statuses: [proposes.entry.status] }, { task: `item:${id}` })
          : [];
    const places = task?.places ?? todo?.places;
    const stored = itemEditor;
    const x = describeItemTile({
      item: entry.item, domId: tileDomId(rowId, entry.domKey), time: entry.time, conflict: clashText(entry.key), day: { day: d, dayNumber }, onDay: d.date,
      groups, pendingVotes, onVote, done: !!actionItemsDone[id], linkedOn: linkedOn.get(id), promoteDays: [d.date],
      onToggleActionItem, onPromote, onUnpromote, onSetOutcome,
      menu: [
        ...mapsItem((places ?? [])[0]),
        ...rideItems((places ?? [])[0]),
        stored
          ? { label: "Edit", icon: "edit" as const, onSelect: () => stored.edit(id) }
          : { label: task ? "Edit in list" : "Open in list", icon: task ? "edit" as const : "list" as const, onSelect: () => { if (slug) showFocus({ slug, target: { kind: "task", key: `item:${id}` }, nonce: `${Date.now()}` }); } },
        // The way down to its row in the lists (the Tasks tab on a phone).
        // A task pointer, not an action item one: the AI's action item pointer at a proposal comes back here.
        ...(stored && slug ? [{ label: task ? "Show in proposed items" : "Show in action items", icon: "list" as const, onSelect: () => showFocus({ slug, target: { kind: "task", key: `item:${id}` }, nonce: `${Date.now()}` }) }] : []),
        copyItem({ task: `item:${id}` }),
        ...draftItems,
        ...(stored ? [{ label: "Delete", onSelect: () => stored.remove(id) }] : []),
      ],
    });
    return { key: entry.key, ghost: false, ...x, tile: { ...x.tile, photoPlaces: photoPlacesOf(places) } };
  }
  // The open activity editor. It is a sheet of its own, so what happens to the day underneath
  // (an activity added above, the row moving) can't carry the typing to another activity.
  function activityEditor() {
    if (!editingAct || !onEditActivity) return null;
    const { act } = editingAct;
    const { text, tag, description, places } = actParts(act);
    const fields = typeof act === "string" ? undefined : act;
    const openedFrom = fields?.fromItem;
    return (
      <ActivityEditor
        key={`${editingAct.row}:${JSON.stringify(act)}`}
        initial={text}
        initialDescription={description}
        initialPlaces={places}
        initialTime={fields?.time}
        initialEndTime={fields?.endTime}
        initialAllDay={!!fields?.allDay}
        initialWho={fields?.who}
        initialTag={tag}
        groups={groups}
        onCancel={() => setEditingAct(null)}
        onSave={async (next, nextPlaces, timing) => {
          const now = openedNow();
          if (!now.same) throw new ConvexError("This activity changed or was removed while you were editing, so nothing was saved. Cancel and open it again.");
          await onEditActivity(d.date, now.row, text, next, nextPlaces, timing);
          setEditingAct(null);
        }}
        openedAct={act}
        fromProposal={!!openedFrom}
        onDelete={
          openedFrom
            ? // Approved from an item: the server won't delete it outright (the item's votes are its history), so this takes it back out and reopens the item.
              onUnpromote && (async () => {
                await onUnpromote(openedFrom);
                setEditingAct(null);
              })
            : onRemoveActivity && (async (expected) => {
                // Not found as opened: send the old row, and the server refuses.
                const now = openedNow();
                await onRemoveActivity(d.date, now.same ? now.row : editingAct.row, expected);
                setEditingAct(null);
              })
        }
      />
    );
  }
  const described = entries.map((e) => (e.kind === "tour" ? null : describe(e)));
  // Open state is kept per trip, so an id carries the day's date.
  const idOf = (key: string) => `${d.date}#${key}`;
  const isOpenTile = (x: Described) => tiles.isOpen(idOf(x.key), x.defaultOpen);
  const liveTiles = described.filter((x): x is Described => !!x && !x.ghost && x.tile.expandable !== false);
  const anyClosed = liveTiles.some((x) => !isOpenTile(x));
  // What the day's schedule holds: every row but removed ghosts and the "nothing planned" placeholder.
  const scheduleCount = described.filter((x) => !!x && !x.ghost && x.key !== "plan").length + (entries.some((e) => e.kind === "tour") ? 1 : 0);
  // The day's summary line: inside the header on desktop, under it on a phone (CSS shows one).
  const summary = (where: string, onClick?: (e: MouseEvent) => void) => {
    const text = d.highlight || d.note;
    if (!text) return null;
    const prev = summaryChanged && old ? old.highlight || old.note : undefined;
    return (
      <span className={`day-summary ${where}${summaryChanged && !prev ? " chg-new" : ""}`} onClick={onClick}>
        {prev ? <InlineDiff prev={prev} next={text} paused={changePaused} ms={changeMs}>{text}</InlineDiff> : text}
      </span>
    );
  };

  return (
    <section
      className={`day-card${gapsOnly ? " gaps-only" : ""}${isToday ? " day-card--today" : ""}${old && changePaused ? " chg-paused" : ""}${aiReading ? " day-card--reading" : ""}`}
      id={rowId}
      // While an AI edit plays (DetailedView), the day shows steps of the edit, not the day as stored:
      // nothing in it can be focused or pressed until the playback ends (the reader's first tap or key ends it).
      inert={!!old}
      style={{ ["--leg-color" as string]: legColor.color, ["--leg-tint" as string]: legColor.tint, ...(old && changeMs ? { ["--chg-ms" as string]: `${changeMs}ms` } : {}), ...(aiReading ? { ["--read-order" as string]: Math.min(dayNumber, 5) } : {}) }}
    >
      {/* Like a tile, a tap anywhere on the header (the photo, the space under the ⋯) opens or closes
          the day, except on a control of its own; the button inside stays the keyboard toggle. */}
      <h2
        className="day-heading"
        ref={headRef}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest(OWN_CLICK)) return;
          if (window.getSelection?.()?.toString()) return;
          onExpandedChange();
        }}
      >
      {/* The city's photo, fading into the card; the leg's colour until it loads (or when there is none). */}
      <span className={`day-photo${photo ? " has-photo" : ""}`} style={photo ? { backgroundImage: `url("${photo.url.replace(/"/g, "%22")}")` } : undefined} />
      <button id={`${rowId}-trigger`} type="button" className="day-head day-head-btn" aria-expanded={expanded} aria-controls={`${rowId}-panel`} onClick={onExpandedChange}>
        <span className="day-title-group">
          <span className="day-num">
            Day {dayNumber}{days && days.length > 1 ? ` of ${days.length - 1}` : ""}
            {COUNTRY[d.country] ? ` · ${COUNTRY[d.country]}` : ""}
          </span>
          <span className="day-date">
            {DOW[d._d.getDay()]}, {MON[d._d.getMonth()]} {d._d.getDate()}
          </span>
          <span className="day-place">
            <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: MAPS_PIN_ICON }} />
            {d.city}{d.to ? ` → ${d.to}` : ""}
          </span>
        </span>
        <span className="day-head-right">
          {isToday && <span className="today-badge">Today{clock ? ` · ${clock}` : ""}</span>}
          <WeatherBlock weather={weather} />
        </span>
        {summary("day-summary--in-head")}
      </button>
      <span className="day-tools">
      {/* The day's one ⋯ menu: open or close all its cards, its link, and the photographer's credit (Google asks for it). */}
      <TileMenu
        label={`More for Day ${dayNumber}`}
        items={[
          ...(expanded && liveTiles.length > 1
            ? [{ label: anyClosed ? "Expand all" : "Collapse all", icon: anyClosed ? ("expand" as const) : ("collapse" as const), onSelect: () => tiles.setMany(liveTiles.map((x) => idOf(x.key)), anyClosed) }]
            : []),
          ...(entryEditor ? adding.map((a) => ({ label: `Add ${a.label.toLowerCase()}`, icon: "add" as const, onSelect: () => entryEditor.add(a.kind, d.date) })) : []),
          copyItem({ day: d.date }),
          ...(photo?.credit
            ? [photo.credit.uri
                ? { label: "See photo credit", icon: "photo" as const, href: photo.credit.uri }
                : { label: "See photo credit", icon: "photo" as const, onSelect: () => `Photo by ${photo.credit!.name}` }]
            : []),
        ]}
      />
      </span>
      </h2>
      {/* Phones: the summary sits under the header rather than in it, so it scrolls away while the
          header stays pinned under the date strip. A tap on it opens or closes the day, as before. */}
      {summary("day-summary--below", (e) => {
        if (window.getSelection?.()?.toString()) return;
        e.stopPropagation();
        onExpandedChange();
      })}

      <div ref={panelRef} id={`${rowId}-panel`} aria-labelledby={`${rowId}-trigger`}>
        <>
          {entries.length > 0 && (
            <div className="tl-heading-row">
              <h3>Schedule</h3>
              <span className="tl-count">{scheduleCount} {scheduleCount === 1 ? "item" : "items"}</span>
            </div>
          )}
          {(entries.length > 0 || (!gapsOnly && actRows.length === 0 && nowPos?.kind === "untimed")) && (
            <ol className="tl" onMouseOver={glanceSoon} onFocus={glanceSoon} onMouseLeave={stopGlance}>
              {entries.map((e, i) => {
                if (e.kind === "tour") {
                  return (
                    <li key="tour" className="tl-entry tl-entry--plain">
                      <div className="tl-plain"><TourBox tourDetails={d.tourDetails!} /></div>
                    </li>
                  );
                }
                const x = described[i]!;
                const id = idOf(x.key);
                const tile = e.kind === "item" ? { ...x.tile, distance: distancePill(e.key) } : x.tile;
                // A line at the current time sits between tiles; during a timed tile it is drawn inside that tile instead.
                const lineBefore = nowPos &&
                  ((nowPos.kind === "before" || nowPos.kind === "between") ? nowPos.beforeKey === e.key : nowPos.kind === "untimed" && e.key === firstActKey);
                const lineAfter = nowPos?.kind === "after" && nowPos.afterKey === e.key;
                return (
                  <Fragment key={e.key}>
                    {lineBefore && nowPos && nowPos.kind !== "during" && nowLine(nowPos, "now")}
                    <TimelineTile {...tile} placePhoto={placePhoto} open={isOpenTile(x)} onToggle={() => tiles.toggle(id, x.defaultOpen)} onReveal={() => tiles.reveal(id)} />
                    {lineAfter && nowLine(nowPos, "now")}
                  </Fragment>
                );
              })}
              {!gapsOnly && actRows.length === 0 && nowPos?.kind === "untimed" && nowLine(nowPos, "now")}
            </ol>
          )}



          {entryEditor && (
            <div className="day-add" role="group" aria-label="Add to this day">
              {adding.map((a) => (
                <Fragment key={a.kind}>{addButton(a.kind, `+ ${a.label}`)}</Fragment>
              ))}
            </div>
          )}

          {dayTodos.length > 0 && (
            <div className="day-todos">
              <div className="tl-heading-row">
                <h3>Action items</h3>
                <span className="tl-count">{openTodos.length} open</span>
              </div>
              {[openTodos, doneTodos].map((list, n) => {
                if (list.length === 0) return null;
                const rows = (
                  <ol className="tl">
                    {list.map((item) => {
                      const key = `item:${item.id}`;
                      const x = describeItem({ kind: "item", key, domKey: key, time: item.time, item });
                      return <TimelineTile key={key} {...x.tile} placePhoto={placePhoto} open={isOpenTile(x)} onToggle={() => tiles.toggle(idOf(x.key), x.defaultOpen)} onReveal={() => tiles.reveal(idOf(x.key))} />;
                    })}
                  </ol>
                );
                return n === 0 ? <Fragment key="open">{rows}</Fragment> : (
                  <details key="done" className="action-completed">
                    <summary>Completed ({list.length})</summary>
                    {rows}
                  </details>
                );
              })}
            </div>
          )}

          {!gapsOnly && d.callout && (
            <div className={`note${old && !old.callout && old.callout !== d.callout ? " chg-new" : ""}`}>
              {old?.callout && old.callout !== d.callout ? (
                <InlineDiff prev={sanitizeHtml(old.callout)} next={sanitizeHtml(d.callout)} paused={changePaused} ms={changeMs}>
                  <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(d.callout) }} />
                </InlineDiff>
              ) : (
                <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(d.callout) }} />
              )}
            </div>
          )}

        </>
      </div>
      {activityEditor()}
      {/* The day's chevron, in its bottom border: down closed, up open. A tap on it opens or closes the
          day like its header (the header is the keyboard and screen-reader control). */}
      <span className="day-notch" data-open={expanded || undefined} aria-hidden="true" onClick={onExpandedChange}>
        <svg className="day-chev" width="16" height="16" viewBox="0 0 14 14" fill="none">
          <path d="M3.5 5.25L7 8.75l3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </section>
  );
}
