import { geocodePlace, cachedLatLng } from "../../hooks/useGeocodedPoints";
import { CALENDAR_NAMES, calendarLink, type CalendarApp } from "../../lib/calendarApp";
import { legUrl, segmentUrl } from "../../lib/calendar";
import { focusOnMap, googleMapsUrl, placeKey } from "../../lib/mapPoints";
import { RIDE_APPS, rideAppsFor, rideUrl } from "../../lib/rideHail";
import { copyShareLink, shareUrl } from "../../lib/shareLink";
import { segmentsOf } from "../../lib/tileHeaders";
import type { FlightGroup } from "../../lib/tripLogic";
import type { Group, Place, ResolvedDay, Status } from "../../lib/types";
import type { EntryEditing } from "./entryEditingContext";
import type { TileMenuItem } from "./TileMenu";

interface DayMenuContext {
  d: ResolvedDay;
  dayNumber: number;
  groups: Group[];
  slug: string | undefined;
  calendarApp: CalendarApp;
  entryEditor: EntryEditing | null;
  onToggle: (ids: string[], status: Status) => void;
}

// The builders of the "⋯" menus on a day's tiles.
export function dayMenuItems({ d, dayNumber, groups, slug, calendarApp, onToggle }: DayMenuContext) {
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
  return { copyItem, calendarItem, onMapItems, mapsItem, rideItems, bookedItem, editEntry, transportCalendarItems };
}
