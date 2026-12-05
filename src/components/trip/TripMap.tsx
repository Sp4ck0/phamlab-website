import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useShowAiFocus } from "../../hooks/useAiFocus";
import type { MapPointData, Place, ResolvedDay, Task } from "../../lib/types";
import { CATEGORY_COLORS, CATEGORY_EMOJI, CATEGORY_LABELS, MAP_DAY_EVENT, deriveDayRoutes, MAP_FOCUS_EVENT, MAP_GLANCE_EVENT, deriveJumpTargets, markPulseLeft, marksToFit, googleMapsUrl, jumpTargetFor, placeKey, viewCorners, type JumpTarget, type MapMark, type ViewSpot, type WeatherStop } from "../../lib/mapPoints";
import { assignLegColors } from "../../lib/tripLogic";
import { markIconSvg } from "../../lib/markIcons";
import { CLUSTER_MAX_ZOOM, clusterCenter, clusterPoints } from "../../lib/mapClusters";
import { useGeocodedPoints } from "../../hooks/useGeocodedPoints";
import { useDistancesOn, useMyLocation } from "../../lib/myLocation";
import { useSettings } from "../../hooks/useSettings";
import { MAP_ID, loadGoogleMaps } from "../../lib/googleMaps";
import { mapsAuthFailed, onMapsAuthFailure } from "../../lib/mapsAuth";
import { MAP_MIN_H, MAP_MIN_W, maxMapHeight, maxMapWidth } from "../../lib/pinMap";
import { ARROW_SPACING_PX, flyTo, arrows, styleLine, cssColor, viewFor } from "./tripMap/camera";
import { emojiIcon, pinElement, type Pin, makePin, pinClicks } from "./tripMap/pins";
import { infoHtml, type InfoCard, createInfoCard } from "./tripMap/infoCard";
import { MapHeader } from "./tripMap/MapHeader";
import { MapLegend } from "./tripMap/MapLegend";
import { useGhostPins } from "./tripMap/useGhostPins";
import { useMapResize } from "./tripMap/useMapResize";
import { useWeatherPills } from "./tripMap/useWeatherPills";

// From this zoom in (about one city on screen) each day's own route shows and the city-to-city line fades.
const DAY_ROUTE_ZOOM = 11;

interface Props {
  points: MapPointData[];
  // For the popup's "See in Itinerary" / "See in Action Items" buttons.
  days: ResolvedDay[];
  route: MapPointData[];
  weatherStops: WeatherStop[];
  // Places not in the plan yet (action items' places and drafts): ghost pins, with a legend toggle.
  candidates: MapPointData[];
  // The proposed items behind them, for the vote tally in a pin's popup.
  proposedItems: Task[];
  // Desktop: the "Pin map" toggle. Pinned, the map follows the day and tile being looked at.
  // `side` (wide windows only): pinned at the side, itinerary on the left, instead of on top.
  pin?: { on: boolean; set: (on: boolean) => void; side?: { on: boolean; set: (side: boolean) => void } };
  // Places the AI marked for a while (not in the trip), and the call whose places to fit into
  // view once they are drawn (then onMarksFitted).
  marks?: MapMark[];
  fitMarks?: string | null;
  onMarksFitted?: () => void;
  // Places the AI asked the map to fit into view (show_on_map), adding no pins; then onViewed.
  view?: { nonce: string; places: Place[] } | null;
  onViewed?: () => void;
  // The "Clear marks" button: removes every mark (the trip's own pins stay).
  onClearMarks?: () => void;
}

export function TripMap({ points, days, route, weatherStops, candidates, proposedItems, pin, marks = [], fitMarks, onMarksFitted, view, onViewed, onClearMarks }: Props) {
  const { points: geocoded, status: geoStatus } = useGeocodedPoints(points);
  // Google refusing the key can come after the pins are found (they're cached); it then
  // draws its own error box over the map, so drop the map and show our note instead.
  const [authFailed, setAuthFailed] = useState(mapsAuthFailed);
  useEffect(() => onMapsAuthFailure(() => setAuthFailed(true)), []);
  const status = authFailed ? "error" : geoStatus;
  const { points: geocodedMarks } = useGeocodedPoints(marks);
  const { points: geocodedRoute } = useGeocodedPoints(route);
  const { points: geocodedWeather } = useGeocodedPoints(weatherStops);
  const { points: geocodedCandidates } = useGeocodedPoints(candidates);
  const [showCandidates, setShowCandidates] = useState(true);
  const candidateMarkers = useRef<Pin[]>([]);
  // Read at click time, so a vote that lands later shows in the popup without rebuilding the pins.
  const proposedById = useRef(new Map<string, Task>());
  proposedById.current = new Map(proposedItems.map((t) => [t.key.slice("item:".length), t]));
  const mapRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  // Pins by place key, so a "show on map" button elsewhere on the page can find its pin.
  const planPins = useRef(new Map<string, Pin>());
  const candidatePins = useRef(new Map<string, Pin>());
  const candidateKeys = useRef(new Set<string>());
  candidateKeys.current = new Set(geocodedCandidates.map(placeKey).filter((k): k is string => !!k));
  // A focus request for a ring whose layer is switched off: served once the rings are drawn.
  const pendingFocus = useRef<string | null>(null);
  const focusHandler = useRef<(key: string) => void>(() => {});
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef<number | undefined>(undefined);
  const flight = useRef<(() => void) | null>(null); // stops the camera flight in progress
  const mapInstance = useRef<google.maps.Map | null>(null);
  // One info window shared by every pin and pill, so opening one closes the last.
  const infoWindow = useRef<InfoCard | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const markers = useRef<Pin[]>([]);
  // "You are here", while Distances is on. It never moves or refits the map.
  const { pos: myPos } = useMyLocation(useDistancesOn());
  useEffect(() => {
    const map = mapInstance.current;
    if (!mapReady || !map || !myPos) return;
    const content = Object.assign(document.createElement("div"), { className: "map-you" });
    const you = new google.maps.marker.AdvancedMarkerElement({ map, position: myPos, title: "You are here", content, anchorTop: "-50%", zIndex: 1000 });
    return () => {
      you.map = null;
    };
  }, [mapReady, myPos]);
  // Pinned (desktop): the day being looked at (from the itinerary, kept even while unpinned so
  // pinning shows it at once), each plan pin's days, and the whole-trip view to go back to.
  const pinned = !!pin?.on;
  const side = pinned && !!pin?.side?.on;
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  const lookingAt = useRef<string | undefined>(undefined);
  const pinDates = useRef(new Map<Pin, string[] | undefined>());
  const tripBounds = useRef<google.maps.LatLngBounds | null>(null);
  const showDay = useRef<() => void>(() => {});
  const dimOtherDays = useRef<() => void>(() => {});
  const styleCityLine = useRef<() => void>(() => {});
  const styleDayLines = useRef<() => void>(() => {});
  const glance = useRef<(key: string) => void>(() => {});
  const polyline = useRef<google.maps.Polyline | null>(null);
  // Zoomed in to about one city: each day's own route (in its leg color) instead of the city line.
  const [zoomedIn, setZoomedIn] = useState(false);
  const zoomedInRef = useRef(zoomedIn);
  zoomedInRef.current = zoomedIn;
  // The whole zoom, which decides which pins share a bubble; and the bubbles drawn for it.
  const [zoomLevel, setZoomLevel] = useState(0);
  const clusters = useRef<{ bubble: Pin; members: Pin[] }[]>([]);
  const [pinsDrawn, setPinsDrawn] = useState(0); // bumped once the plan pins exist, which day routes join up
  const dayLines = useRef(new Map<string, google.maps.Polyline>());
  const dayRoutes = useMemo(() => {
    const legs = assignLegColors(days);
    const color = new Map(days.map((d, i) => [d.date, legs[i]?.color]));
    return deriveDayRoutes(days).map((r) => ({ ...r, color: color.get(r.date) }));
  }, [days]);
  const frame = useRef<number | null>(null);
  // Read at click time so a city pin shows weather that arrived after the pin was built.
  const stopsByAddress = useRef(new Map<string, WeatherStop>());
  stopsByAddress.current = new Map(weatherStops.map((s) => [s.address ?? "", s]));
  const { tempUnit } = useSettings();
  const { slug } = useParams();
  const showFocus = useShowAiFocus();
  // The popup's "See in Itinerary" / "See in Action Items" buttons are plain HTML inside
  // the Maps info window, so one capture-phase listener on the map wrapper answers them
  // and hands off to the same focus signal the AI and shared links use.
  // Read at click time, so a task added later still gets its button without rebuilding pins.
  const jumpTargets = useRef(new Map<string, JumpTarget>());
  jumpTargets.current = deriveJumpTargets(days, proposedItems);
  const jumpRef = useRef<(day?: string, item?: string) => void>(() => {});
  jumpRef.current = (day, item) => {
    if (!slug) return;
    const target = day ? ({ kind: "day", date: day } as const) : item ? ({ kind: "task", key: `item:${item}` } as const) : null;
    if (target) showFocus({ slug, target, nonce: `map-${Date.now()}` });
  };
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest<HTMLElement>("[data-jump-day],[data-jump-item]");
      if (!btn) return;
      infoWindow.current?.close();
      jumpRef.current(btn.dataset.jumpDay, btn.dataset.jumpItem);
    };
    wrap.addEventListener("click", onClick, true);
    return () => wrap.removeEventListener("click", onClick, true);
  }, [status, geocoded.length > 0]);
  // Same click-time read for the unit, so toggling it doesn't rebuild every pin.
  const tempUnitRef = useRef(tempUnit);
  tempUnitRef.current = tempUnit;

  // "Show on map" buttons anywhere on the page announce a place key; the latest handler answers.
  useEffect(() => {
    const onFocus = (e: Event) => focusHandler.current((e as CustomEvent<string>).detail);
    const onDay = (e: Event) => {
      lookingAt.current = (e as CustomEvent<string | undefined>).detail;
      showDay.current();
    };
    const onGlance = (e: Event) => glance.current((e as CustomEvent<string>).detail);
    window.addEventListener(MAP_FOCUS_EVENT, onFocus);
    window.addEventListener(MAP_DAY_EVENT, onDay);
    window.addEventListener(MAP_GLANCE_EVENT, onGlance);
    return () => {
      window.removeEventListener(MAP_FOCUS_EVENT, onFocus);
      window.removeEventListener(MAP_DAY_EVENT, onDay);
      window.removeEventListener(MAP_GLANCE_EVENT, onGlance);
      window.clearTimeout(flashTimer.current);
      flight.current?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") infoWindow.current?.close();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, []);

  useEffect(() => {
    if (status !== "ready" || geocoded.length === 0) {
      // The map's <div> is unmounted while loading; drop the map built on it so
      // the next render builds a fresh one on the new <div> instead of reusing
      // an instance attached to a detached element (a blank map).
      mapInstance.current = null;
      setMapReady(false);
      return;
    }
    if (!mapRef.current) return;
    let cancelled = false;

    (async () => {
      const google = await loadGoogleMaps();
      if (cancelled || !mapRef.current) return;

      if (!mapInstance.current) {
        mapInstance.current = new google.maps.Map(mapRef.current, {
          zoom: 13,
          mapId: MAP_ID,
          // Raster whatever the Map ID says: a vector map needs WebAssembly and data:
          // fetches that the site's Content Security Policy doesn't allow, and then draws
          // only the pins on a blank grey map.
          renderingType: google.maps.RenderingType.RASTER,
        });
        const info = createInfoCard();
        mapInstance.current.controls[google.maps.ControlPosition.LEFT_BOTTOM].push(info.el);
        infoWindow.current = info;
        mapInstance.current.addListener("click", () => info.close());
        setMapReady(true);
      }
      const map = mapInstance.current;

      markers.current.forEach((m) => {
        m.map = null;
        pinDates.current.delete(m);
      });
      markers.current = [];
      planPins.current.clear();

      const bounds = new google.maps.LatLngBounds();
      geocoded.forEach((p) => {
        const position = { lat: p.lat, lng: p.lng };
        const emoji = CATEGORY_EMOJI[p.category];
        const look = emoji ? pinElement(30, emojiIcon(emoji, CATEGORY_COLORS[p.category])) : pinElement(18, undefined, CATEGORY_COLORS[p.category]);
        const marker = makePin(map, position, p.name, look, () => {
          const stop = p.category === "city" ? stopsByAddress.current.get(p.address ?? "") : undefined;
          // City dots are just a place on the route; every other pin is a real place worth opening in Google Maps.
          const link = p.category === "city" ? undefined : googleMapsUrl(p);
          openInfo(map, infoHtml(p.name, CATEGORY_LABELS[p.category] + (p.note ? " · " + p.note : ""), tempUnitRef.current, stop, link, jumpTargetFor(jumpTargets.current, p)), marker);
        });
        markers.current.push(marker);
        pinDates.current.set(marker, p.dates);
        const key = placeKey(p);
        if (key) planPins.current.set(key, marker);
        bounds.extend(position);
      });
      if (pendingFocus.current && planPins.current.has(pendingFocus.current)) {
        const key = pendingFocus.current;
        pendingFocus.current = null;
        // After this effect has finished setting up the map (bounds, route) so the focus isn't undone.
        window.setTimeout(() => focusHandler.current(key), 0);
      }

      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      polyline.current?.setMap(null);
      polyline.current = null;
      if (geocodedRoute.length >= 2) {
        const path = geocodedRoute.map((p) => ({ lat: p.lat, lng: p.lng }));
        polyline.current = new google.maps.Polyline({
          map,
          path,
          geodesic: true,
          strokeColor: CATEGORY_COLORS.city,
          strokeOpacity: 0.35,
          strokeWeight: 3,
          icons: [
            {
              icon: {
                path: google.maps.SymbolPath.FORWARD_OPEN_ARROW,
                scale: 2.5,
                strokeColor: CATEGORY_COLORS.city,
                strokeOpacity: 1,
                strokeWeight: 2,
              },
              offset: "0px",
              repeat: ARROW_SPACING_PX + "px",
            },
          ],
        });
        // Drift the chevrons forward along the line; with reduced motion they
        // stay put but still point in the direction of travel.
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          const line = polyline.current;
          const start = performance.now();
          const tick = (now: number) => {
            const icons = line.get("icons");
            icons[0].offset = ((now - start) / 40) % ARROW_SPACING_PX + "px";
            line.set("icons", icons);
            frame.current = requestAnimationFrame(tick);
          };
          frame.current = requestAnimationFrame(tick);
        }
        path.forEach((pt) => bounds.extend(pt));
        styleCityLine.current();
      }

      tripBounds.current = bounds;
      setPinsDrawn((n) => n + 1);
      if (geocoded.length === 1 && geocodedRoute.length < 2) {
        map.setCenter({ lat: geocoded[0].lat, lng: geocoded[0].lng });
        map.setZoom(14);
      } else {
        map.fitBounds(bounds, 48);
      }
      // Pinned: back to the day being looked at, now that its pins are drawn.
      if (pinnedRef.current) showDay.current();
    })();

    return () => {
      cancelled = true;
    };
  }, [geocoded, geocodedRoute, status]);

  // Which route shows: the city line zoomed out, day routes zoomed in. During a flight the zoom
  // changes every frame, but the state only changes when it crosses the line.
  useEffect(() => {
    const map = mapInstance.current;
    if (!mapReady || !map) return;
    const update = () => {
      setZoomedIn((map.getZoom() ?? 0) >= DAY_ROUTE_ZOOM);
      setZoomLevel(Math.floor(map.getZoom() ?? 0));
    };
    update();
    const listener = map.addListener("zoom_changed", update);
    return () => listener.remove();
  }, [mapReady]);
  useEffect(() => styleCityLine.current(), [zoomedIn]);

  // Day routes: one line per day through its stops (the hotel, the activities in the timeline's
  // order, that night's hotel), drawn only while zoomed in. Stops are found among the plan pins,
  // so a place that didn't geocode is simply left out. Their own layer: never refits the map.
  useEffect(() => {
    const map = mapInstance.current;
    if (!mapReady || !map || !zoomedIn) return;
    const el = map.getDiv();
    const drawn = dayLines.current;
    dayRoutes.forEach((r) => {
      const path = r.keys.flatMap((k) => {
        const pin = planPins.current.get(k);
        return pin?.position ? [positionOf(pin)] : [];
      });
      if (path.length < 2) return;
      const color = cssColor(r.color, el);
      drawn.set(r.date, new google.maps.Polyline({ map, path, strokeColor: color, strokeOpacity: 0.4, strokeWeight: 3, icons: arrows(color, 0.7) }));
    });
    styleDayLines.current();
    const lines = [...drawn.values()];
    // The arrows drift forward like the city line's; with reduced motion they stay put.
    let raf = 0;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const start = performance.now();
      const tick = (now: number) => {
        const offset = (((now - start) / 40) % ARROW_SPACING_PX) + "px";
        lines.forEach((line) => {
          const icons = line.get("icons");
          icons[0].offset = offset;
          line.set("icons", icons);
        });
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(raf);
      lines.forEach((line) => line.setMap(null));
      drawn.clear();
    };
    // positionOf/styleDayLines are read fresh; the pins are tracked by pinsDrawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, zoomedIn, dayRoutes, pinsDrawn]);

  useWeatherPills({ mapInstance, mapReady, geocodedWeather, weatherStops, tempUnit, openInfo });

  useGhostPins({
    mapInstance, mapReady, geocodedCandidates, showCandidates, candidateMarkers, candidatePins,
    pinDates, proposedById, jumpTargets, tempUnitRef, pendingFocus, focusHandler, dimOtherDays, openInfo,
  });

  // Zoomed out, plan and ghost pins that would overlap hide behind one bubble with their count;
  // zooming in splits it into smaller bubbles and then the pins (lib/mapClusters.ts). Tapping a
  // bubble flies in until its pins fit. The AI's marks are never bubbled. After the ghost pins'
  // effect, so their pins exist; rebuilt only when the whole zoom changes, not every frame.
  useEffect(() => {
    const map = mapInstance.current;
    if (!mapReady || !map) return;
    const pins = [...markers.current, ...candidateMarkers.current];
    const groups = clusterPoints(pins.map(positionOf), zoomLevel);
    const made: { bubble: Pin; members: Pin[] }[] = [];
    groups.forEach((g) => {
      const members = g.map((i) => pins[i]);
      members.forEach((m) => (m.map = members.length === 1 ? map : null));
      if (members.length === 1) return;
      const points = members.map(positionOf);
      const look = document.createElement("div");
      look.className = "map-cluster";
      look.textContent = String(members.length);
      // A bit bigger for more places: 32px for two, about 44px for twenty.
      look.style.setProperty("--size", `${Math.round(28 + 5 * Math.log2(members.length))}px`);
      const bubble = makePin(map, clusterCenter(points), `${members.length} places: tap to zoom in`, look, () => {
        const { center, zoom } = viewFor(map, points, 48, CLUSTER_MAX_ZOOM);
        moveTo(map, center, Math.max(zoom, zoomLevel + 1));
      }, 2);
      made.push({ bubble, members });
    });
    clusters.current = made;
    dimOtherDays.current();
    return () => {
      made.forEach((c) => (c.bubble.map = null));
      clusters.current = [];
    };
    // positionOf/moveTo are read fresh; the pins are tracked by pinsDrawn and the ghost pins' inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, pinsDrawn, geocodedCandidates, showCandidates, zoomLevel]);

  // The AI's marks: a dot above every other pin that pulses for its first minute (MARK_PULSE_MS),
  // or a round pin with the emoji the AI gave it; a new call's marks are fitted into view once drawn.
  useEffect(() => {
    const map = mapInstance.current;
    if (!mapReady || !map) return;
    const byId = new Map(marks.map((m) => [m.id, m]));
    const timers: number[] = [];
    const made = geocodedMarks.map((p) => {
      const look = document.createElement("div");
      look.className = "map-mark";
      // A named icon is drawn white in the dot; any other icon is an emoji (the backend sends
      // nothing else), shown on a white disc.
      const icon = byId.get(p.id)?.icon;
      const color = byId.get(p.id)?.color;
      if (color) look.style.setProperty("--mark-color", color);
      const svg = markIconSvg(icon);
      if (svg) {
        look.classList.add("has-icon");
        look.innerHTML = svg;
      } else if (icon) {
        look.classList.add("has-emoji");
        look.textContent = icon;
      }
      const left = markPulseLeft(byId.get(p.id), Date.now());
      if (left > 0) {
        look.classList.add("is-pulsing");
        timers.push(window.setTimeout(() => look.classList.remove("is-pulsing"), left));
      }
      const marker: Pin = makePin(map, { lat: p.lat, lng: p.lng }, `${p.name} (marked, not in the trip)`, look, () => {
        openInfo(map, infoHtml(p.name, `Marked by the AI · not in the trip${p.address ? ` · ${p.address}` : ""}`, tempUnitRef.current, undefined, googleMapsUrl(p)), marker);
      }, 3);
      return marker;
    });
    const batch = marksToFit(geocodedMarks, marks, fitMarks);
    if (batch.length > 0) {
      const { center, zoom } = viewFor(map, batch.map((p) => ({ lat: p.lat, lng: p.lng })));
      moveTo(map, center, zoom);
      onMarksFitted?.();
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      made.forEach((m) => (m.map = null));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- marks only add `at`/`batch` to geocodedMarks; redraw when those land
  }, [mapReady, geocodedMarks, fitMarks]);

  // show_on_map: fly to fit the places, a country or city by its whole area, adding no pins.
  useEffect(() => {
    const map = mapInstance.current;
    if (!mapReady || !map || !view) return;
    let cancelled = false;
    (async () => {
      const geocoder = new google.maps.Geocoder();
      const spots: ViewSpot[] = [];
      for (const p of view.places) {
        if (!p.placeId && !p.address) continue;
        try {
          const res = await geocoder.geocode(p.placeId ? { placeId: p.placeId } : { address: p.address });
          const g = res.results[0]?.geometry;
          if (g) spots.push({ ...g.location.toJSON(), ...(g.viewport ? { viewport: g.viewport.toJSON() } : {}) });
        } catch {
          // a place that can't be found is left out of the view
        }
      }
      if (cancelled) return;
      const corners = viewCorners(spots);
      if (corners.length > 0) {
        const { center, zoom } = viewFor(map, corners);
        moveTo(map, center, zoom);
      }
      onViewed?.();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new call is a new `view`; moveTo/onViewed are read fresh
  }, [mapReady, view]);

  // Scroll to the map, zoom in on the pin and open its popup, as if it had been tapped.
  focusHandler.current = (key) => {
    const wrap = wrapRef.current;
    const map = mapInstance.current;
    if (!wrap) return;
    // Asked before the map has drawn its pins (it was just opened in its tab): finish once they are.
    if (!map || planPins.current.size === 0) {
      pendingFocus.current = key;
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pin = planPins.current.get(key) ?? candidatePins.current.get(key);
    // A ring on a hidden layer: turn the layer on, and finish when its pins are drawn.
    if (!pin && candidateKeys.current.has(key) && !showCandidates) {
      pendingFocus.current = key;
      setShowCandidates(true);
    }

    const reveal = () => {
      if (!map || !pin) return;
      if (!pin.position) return;
      const open = () => {
        pinClicks.get(pin)?.();
        setFlash(true);
        window.clearTimeout(flashTimer.current);
        flashTimer.current = window.setTimeout(() => setFlash(false), 1200);
        const look = pin.content as HTMLElement | null;
        if (!reduced && look) {
          look.classList.add("is-bouncing");
          window.setTimeout(() => look.classList.remove("is-bouncing"), 1400);
        }
      };
      const target = new google.maps.LatLng(pin.position as google.maps.LatLngLiteral).toJSON();
      const targetZoom = Math.max(map.getZoom() ?? 0, 16);
      flight.current?.();
      if (reduced) {
        map.moveCamera({ center: target, zoom: targetZoom });
        open();
        return;
      }
      // The popup opens when the flight lands; if you grab the map mid-flight, it stays closed.
      flight.current = flyTo(map, target, targetZoom, (completed) => {
        flight.current = null;
        if (completed) open();
      });
    };

    const rect = wrap.getBoundingClientRect();
    if (rect.top >= 0 && rect.bottom <= window.innerHeight) {
      reveal(); // already fully on screen: no scroll needed
      return;
    }
    wrap.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    // Zoom once the scroll settles so the movement on the map is actually seen.
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      window.removeEventListener("scrollend", go);
      reveal();
    };
    window.addEventListener("scrollend", go);
    window.setTimeout(go, reduced ? 0 : 800);
  };

  // Camera moves while pinned: a flight, or a jump with reduced motion. A newer one replaces it.
  const moveTo = (map: google.maps.Map, center: google.maps.LatLngLiteral, zoom: number) => {
    flight.current?.();
    flight.current = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      map.moveCamera({ center, zoom });
      return;
    }
    flight.current = flyTo(map, center, zoom, () => (flight.current = null));
  };
  const positionOf = (p: Pin) => new google.maps.LatLng(p.position as google.maps.LatLngLiteral).toJSON();

  // The city line: as before zoomed out; zoomed in, a faint trace with no arrows under the day routes.
  styleCityLine.current = () => {
    if (polyline.current) styleLine(polyline.current, zoomedInRef.current ? 0.12 : 0.35, zoomedInRef.current ? 0 : 1);
  };
  // Day routes: pinned to a day, that day's stands out and the rest step back.
  styleDayLines.current = () => {
    const date = pinnedRef.current ? lookingAt.current : undefined;
    dayLines.current.forEach((line, d) => {
      const strength = !date ? 0.6 : d === date ? 1 : 0.2;
      styleLine(line, 0.6 * strength, strength);
      line.setOptions({ zIndex: d === date ? 2 : 1 });
    });
  };

  // Pinned: fit the day being looked at and fade the other days' pins. A day with no pins of its
  // own leaves the map as it is; points not tied to a day never fade.
  showDay.current = () => {
    styleDayLines.current();
    const map = mapInstance.current;
    const date = pinnedRef.current ? lookingAt.current : undefined;
    if (!map || !date || markers.current.length === 0) return;
    const inDay = markers.current.filter((m) => pinDates.current.get(m)?.includes(date));
    if (inDay.length === 0) return;
    dimOtherDays.current();
    const { center, zoom } = viewFor(map, inDay.map(positionOf));
    moveTo(map, center, zoom);
  };
  // Fades every pin (planned and ghost) that belongs to other days than the one looked at
  // while pinned; unpinned, or with no day, nothing is faded.
  dimOtherDays.current = () => {
    const date = pinnedRef.current ? lookingAt.current : undefined;
    [...markers.current, ...candidateMarkers.current].forEach((m) => {
      const dates = pinDates.current.get(m);
      (m.content as HTMLElement | null)?.classList.toggle("is-dimmed", !!date && !!dates && !dates.includes(date));
    });
    // A bubble fades only when every pin in it does.
    clusters.current.forEach(({ bubble, members }) => {
      const dimmed = members.every((m) => (m.content as HTMLElement | null)?.classList.contains("is-dimmed"));
      (bubble.content as HTMLElement | null)?.classList.toggle("is-dimmed", dimmed);
    });
  };

  // Pinned: a tile under the pointer flies the map to its place and makes the pin pulse.
  glance.current = (key) => {
    const map = mapInstance.current;
    const target = planPins.current.get(key) ?? candidatePins.current.get(key);
    if (!pinnedRef.current || !map || !target?.position) return;
    moveTo(map, positionOf(target), Math.max(map.getZoom() ?? 0, 15));
    const look = target.content as HTMLElement | null;
    if (!look) return;
    look.classList.add("is-glanced");
    window.setTimeout(() => look.classList.remove("is-glanced"), 1200);
  };

  // Pinning shows the day being looked at; unpinning goes back to the whole trip, nothing faded.
  const wasPinned = useRef(pinned);
  useEffect(() => {
    if (wasPinned.current === pinned) return;
    wasPinned.current = pinned;
    if (pinned) {
      showDay.current();
      return;
    }
    const map = mapInstance.current;
    dimOtherDays.current();
    styleDayLines.current();
    flight.current?.();
    flight.current = null;
    if (map && tripBounds.current && markers.current.length > 1) map.fitBounds(tripBounds.current, 48);
  }, [pinned]);

  // Shared by pins and pills: show this one's card in the map's bottom-left corner.
  function openInfo(
    _map: google.maps.Map,
    { header, body }: { header: HTMLElement; body: string },
    _at?: Pin | google.maps.LatLngLiteral,
    _liftPx = 0,
  ) {
    infoWindow.current?.show(header, body);
  }

  const { mapHeight, mapWidth, sizeMap, widenMap, startResize, resizeByKey } = useMapResize(mapRef, side);

  if (points.length === 0) return null;

  return (
    <>
      <MapHeader pinned={pinned} side={side} pin={pin} geocodedMarks={geocodedMarks} onClearMarks={onClearMarks} />
      {status === "error" && (
        <div className="note">
          The map isn't available right now. Every place is still listed in its day below.
        </div>
      )}
      {status === "loading" && (
        <div className="note" role="status" aria-label="Loading map">
          <div className="boot-spinner" style={{ margin: "0 auto" }} />
        </div>
      )}

      {status === "ready" && geocoded.length > 0 && (
        <div ref={wrapRef} className={`trip-map-wrap${flash ? " is-focused" : ""}`}>
          <div
            ref={mapRef}
            className={`trip-map${pinned && !side && mapHeight ? " is-sized" : ""}`}
            style={pinned && !side && mapHeight ? { height: mapHeight } : undefined}
          />
          {pinned && (
            <div
              className="map-divider"
              role="separator"
              aria-orientation={side ? "vertical" : "horizontal"}
              aria-label="Map size"
              aria-valuemin={side ? MAP_MIN_W : MAP_MIN_H}
              aria-valuemax={side ? maxMapWidth(window.innerWidth) : maxMapHeight(window.innerHeight)}
              aria-valuenow={(side ? mapWidth : mapHeight) ?? undefined}
              tabIndex={0}
              title={side ? "Drag to make the map wider or narrower; double-click to reset" : "Drag to make the map bigger or smaller; double-click to reset"}
              onPointerDown={startResize}
              onKeyDown={resizeByKey}
              onDoubleClick={() => (side ? widenMap(null) : sizeMap(null))}
            />
          )}
          <MapLegend
            geocoded={geocoded}
            geocodedMarks={geocodedMarks}
            geocodedCandidates={geocodedCandidates}
            showCandidates={showCandidates}
            setShowCandidates={setShowCandidates}
          />
        </div>
      )}
    </>
  );
}
