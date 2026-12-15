import type { ReactNode } from "react";
import type { useShowAiFocus } from "../../hooks/useAiFocus";
import type { TilePlace } from "../../hooks/usePlacePhotos";
import { TAG_EMOJI, actUrl, hotelUrl, plain } from "../../lib/calendar";
import { placeKey } from "../../lib/mapPoints";
import { sanitizeHtml } from "../../lib/sanitizeHtml";
import { routeSearchUrl } from "../../lib/segments";
import { shareUrl } from "../../lib/shareLink";
import { gapMinutes, hotelSearchUrl, phoneHref, stayInfo } from "../../lib/stay";
import { voteTally } from "../../lib/tasks";
import { tileDomId } from "../../lib/tileId";
import { hotelHeader, isPlaceholderHotel, segmentsOf, transportHeader } from "../../lib/tileHeaders";
import type { TimelineEntry } from "../../lib/timeline";
import { actParts, flightTileKey, type FlightGroup, type HotelGroup } from "../../lib/tripLogic";
import type { Act, Place, ResolvedDay, Status } from "../../lib/types";
import type { Props as DayCardProps } from "./DayCard";
import type { dayMenuItems } from "./dayMenuItems";
import type { EntryEditing, EntryKind } from "./entryEditingContext";
import { HotelBody } from "./HotelCard";
import { InlineDiff } from "./InlineDiff";
import { CommentList } from "./ItemComments";
import type { ItemEditing } from "./itemEditingContext";
import { describeItemTile, type linkedItems } from "./itemTile";
import { ParticipantPill } from "./ParticipantPill";
import type { TileMenuItem } from "./TileMenu";
import { ALL_DAY, TileStatePill, type TimelineTileProps, type TileState } from "./TimelineTile";
import { TransportBody } from "./TransportBody";
import { bookingSite } from "../../lib/bookingSite";

// A hotel's "Open <site>" menu entry; none without a valid https booking link.
const hotelBookingItem = (url: string | undefined): TileMenuItem[] => {
  const site = bookingSite(url);
  return site ? [{ label: `Open ${site.name}`, icon: "ticket" as const, href: site.href }] : [];
};

interface DayTileContext extends Pick<DayCardProps, "days" | "dayNumber" | "rowId" | "groups" | "changeMs" | "itemTasks" | "pendingVotes" | "onVote" | "actionItemsDone" | "onToggleActionItem" | "onEditActivity" | "onPromote" | "onUnpromote" | "onSetOutcome"> {
  d: ResolvedDay;
  changePaused: boolean;
  slug: string | undefined;
  menu: ReturnType<typeof dayMenuItems>;
  hotelGroups: HotelGroup[];
  missingDetails: (g: FlightGroup) => boolean;
  linkedOn: ReturnType<typeof linkedItems>;
  entryEditor: EntryEditing | null;
  itemEditor: ItemEditing | null;
  showFocus: ReturnType<typeof useShowAiFocus>;
  setEditingAct: (editing: { act: Act; row: number }) => void;
  upText: (ids: string[]) => string | undefined;
  clashText: (key: string) => string | undefined;
  clashNote: (key: string, tail?: string) => ReactNode;
  nowBits: (key: string) => { pill: ReactNode; progress: ReactNode } | null;
  distancePill: (key: string) => ReactNode;
  addButton: (kind: EntryKind, label: string, route?: string) => ReactNode;
}

// A tile's places that can show a photo (those with a Google Place ID), each once.
const photoPlacesOf = (places: Place[] | undefined): TilePlace[] => {
  const seen = new Set<string>();
  return (places ?? []).flatMap((p) => (p.placeId && !seen.has(p.placeId) && seen.add(p.placeId) ? [{ name: p.name, placeId: p.placeId }] : []));
};

// How one tile reads: its header, whether it starts open (unresolved ones do: not booked, missing
// details, nothing entered), and what it shows when open. A removed ghost has no element id.
export type Described = { key: string; ghost: boolean; defaultOpen: boolean; tile: Omit<TimelineTileProps, "open" | "onToggle" | "onReveal"> };

// How each entry of a day's timeline reads as a tile.
export function dayTiles(context: DayTileContext) {
  const { days, dayNumber, rowId, groups, changeMs, itemTasks, pendingVotes, onVote, actionItemsDone, onToggleActionItem, onEditActivity, onPromote, onUnpromote, onSetOutcome, d, changePaused, slug, hotelGroups, missingDetails, linkedOn, entryEditor, itemEditor, showFocus, setEditingAct, upText, clashText, clashNote, nowBits, distancePill, addButton } = context;
  const { copyItem, calendarItem, onMapItems, mapsItem, rideItems, bookedItem, editEntry, transportCalendarItems } = context.menu;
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
            ...hotelBookingItem(g.bookingUrl),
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
            ...(ticket ? [{ label: `Open ${bookingSite(ticket)?.name ?? "booking"}`, icon: "ticket" as const, href: ticket }] : []),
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
      item: entry.item, domId: tileDomId(rowId, entry.domKey), time: entry.time, conflict: clashText(entry.key), clashNote: clashNote(entry.key, " Adding it keeps both."), day: { day: d, dayNumber }, onDay: d.date,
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
  return { describe, describeItem };
}
