import { ConvexError } from "convex/values";
import { Fragment, type MouseEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Act, ActionItem, Group, LegColor, Outcome, Place, ResolvedDay, Status, Task, Vote, ActTiming } from "../../lib/types";
import { diffLines, pairRewrites, type Change } from "../../lib/changeDiff";
import { MAPS_PIN_ICON, glanceOnMap } from "../../lib/mapPoints";
import { COUNTRY, DOW, MON, actParts, mergeFlightsByRoute, mergeHotelsByName } from "../../lib/tripLogic";
import type { FlightGroup, HotelGroup } from "../../lib/tripLogic";
import { TileMenu } from "./TileMenu";
import { useDayDistances } from "../../hooks/useDayDistances";
import { DistancePill } from "./DistancePill";
import { OWN_CLICK, TimelineTile } from "./TimelineTile";
import { buildTimeline, timelineConflicts, timelineSpans, type ActRow, type DayItem, type TimelineEntry } from "../../lib/timeline";
import type { TileOpen } from "../../hooks/useTileOpen";
import { countdownText, nextUp } from "../../lib/nextUp";
import { useNow } from "../../lib/useNow";
import { TourBox } from "./TourBox";
import { WeatherBlock } from "./WeatherBadge";
import type { CityPhotoFetcher, PlacePhotoFetcher } from "../../lib/cityPhoto";
import { plain, zoneNow } from "../../lib/calendar";
import { NOW_EMOJI, dayZone, nowPosition, untilText, viewerHint, type NowPosition } from "../../lib/nowMarker";
import { sanitizeHtml } from "../../lib/sanitizeHtml";
import { flash, scrollBehavior } from "../../lib/flash";
import { tileDomId } from "../../lib/tileId";
import type { DayWeather } from "../../lib/weather";
import { useParams } from "react-router-dom";
import type { DayGaps } from "../../lib/tasks";
import { useShowAiFocus } from "../../hooks/useAiFocus";
import { useUntilFound } from "../../hooks/useUntilFound";
import { ActivityEditor } from "./ActivityEditor";
import { findAct } from "../../lib/findAct";
import { InlineDiff } from "./InlineDiff";
import { useCalendarApp } from "../../lib/calendarApp";
import { linkedItems } from "./itemTile";
import { useItemEditing } from "./itemEditingContext";
import { useEntryEditing, type EntryKind } from "./entryEditingContext";
import { useCityPhoto } from "../../hooks/useCityPhoto";
import { useStickyDayHeader } from "../../hooks/useStickyDayHeader";
import { dayMenuItems } from "./dayMenuItems";
import { dayTiles, type Described } from "./describeDayTile";

// What a line is, for telling an edited line from an untouched one (not its
// ids or ticks, which change without the content changing).
const actKey = (a: Act) => JSON.stringify(a);
const flightKey = (g: FlightGroup) => JSON.stringify([g.mode, g.route, g.title, g.price, g.detail, g.legs, g.layovers, g.segments]);
const hotelKey = (g: HotelGroup) => JSON.stringify([g.name, g.address, g.placeId, g.detail, g.checkIn, g.checkOut]);
const unchanged = <T,>(items: T[]): Change<T>[] => items.map((item) => ({ item, state: "same" }));

export interface Props {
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
  const headRef = useRef<HTMLHeadingElement>(null);
  const photo = useCityPhoto(headRef, cityPhoto, d.city, d.country);
  useStickyDayHeader(headRef);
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
  // What a tile clashes with, surely and maybe: each other tile's name, and its element id when
  // it is on the page to jump to (Only gaps leaves the activities out; a removed ghost has none).
  const clashParts = (key: string) => {
    const others = conflicts.get(key);
    if (!others) return undefined;
    const part = (maybe: boolean) => others.filter((o) => o.maybe === maybe).map((o) => {
      const e = planned.find((x) => x.key === o.key)!;
      const domKey = "domKey" in e ? e.domKey : undefined;
      return { name: clashName(e), domId: domKey && entries.some((x) => x.key === o.key) ? tileDomId(rowId, domKey) : undefined };
    });
    // On a proposal, say why it is only a maybe; on the activity, the other tile is the proposal.
    return { sure: part(false), maybe: part(true), why: key.startsWith("item:") ? " (no end time)" : "" };
  };
  const clashText = (key: string) => {
    const p = clashParts(key);
    if (!p) return undefined;
    const names = (list: typeof p.sure) => list.map((n) => n.name).join(", ");
    const run = p.maybe.length ? `may run into ${names(p.maybe)}${p.why}` : "";
    if (!p.sure.length) return run.charAt(0).toUpperCase() + run.slice(1);
    return `Clashes with ${names(p.sure)}${run ? `; ${run}` : ""}`;
  };
  // Tapping a name in the note scrolls to that tile and blinks it.
  const jumpTo = (domId: string) => {
    const el = document.getElementById(domId);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: scrollBehavior() });
    flash(el);
  };
  // A planned tile says it inside its body too: a phone has no hover for the ⚠'s tooltip.
  // `tail` is any sentence after it (a proposal's "Adding it keeps both.").
  const clashNote = (key: string, tail = "") => {
    const p = clashParts(key);
    if (!p) return undefined;
    const names = (list: typeof p.sure) =>
      list.map((n, i) => (
        <Fragment key={i}>
          {i > 0 && ", "}
          {n.domId ? <button type="button" className="tl-clash-link" onClick={() => jumpTo(n.domId!)}>{n.name}</button> : n.name}
        </Fragment>
      ));
    const run = p.maybe.length > 0 && <>{p.sure.length ? "may run into " : "May run into "}{names(p.maybe)}{p.why}</>;
    return (
      <p className="tl-clash-note">
        ⚠&#xFE0E; {p.sure.length ? <>Clashes with {names(p.sure)}{run && <>; {run}</>}</> : run}.{tail}
      </p>
    );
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

  const menu = dayMenuItems({ d, dayNumber, groups, slug, calendarApp, entryEditor, onToggle });
  const { copyItem } = menu;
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
  // A proposal for this day, which the group votes on before it is part of the plan.
  const propose = itemEditor && (() => itemEditor.compose("proposed", undefined, d.date));
  // Where to save or delete it, looked up in the live days (`d` may be held at an older version for Follow AI edits).
  const openedNow = () => findAct((days?.find((x) => x.date === d.date) ?? d).acts ?? [], editingAct!.act, editingAct!.row);
  const { describe, describeItem } = dayTiles({
    days, dayNumber, rowId, groups, changeMs, itemTasks, pendingVotes, onVote, actionItemsDone, onToggleActionItem, onEditActivity, onPromote, onUnpromote, onSetOutcome, d, changePaused, slug, menu, hotelGroups, missingDetails, linkedOn, entryEditor, itemEditor, showFocus, setEditingAct, upText, clashText, clashNote, nowBits, distancePill, addButton,
  });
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
          ...(propose ? [{ label: "Propose something", icon: "add" as const, onSelect: propose }] : []),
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



          {(entryEditor || propose) && (
            <div className="day-add" role="group" aria-label="Add to this day">
              {adding.map((a) => (
                <Fragment key={a.kind}>{addButton(a.kind, `+ ${a.label}`)}</Fragment>
              ))}
              {propose && (
                <button type="button" className="add-btn" onClick={propose}>
                  + Propose
                </button>
              )}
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
