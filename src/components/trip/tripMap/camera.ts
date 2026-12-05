import { CATEGORY_COLORS } from "../../../lib/mapPoints";

export const ARROW_SPACING_PX = 28;
// Web Mercator in 0..1 world units, so a camera flight can interpolate between places.
function toWorld(p: google.maps.LatLngLiteral) {
  const sin = Math.sin((Math.max(-85, Math.min(85, p.lat)) * Math.PI) / 180);
  return { x: (p.lng + 180) / 360, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) };
}
function fromWorld(x: number, y: number): google.maps.LatLngLiteral {
  const lat = ((2 * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - Math.PI / 2) * 180) / Math.PI;
  return { lat, lng: ((((x * 360 - 180 + 180) % 360) + 360) % 360) - 180 };
}

// Smoothly flies the camera to a place, instead of the pan-then-snap-zoom the
// Maps API does on its own (panTo only animates short hops, setZoom never does).
// A nearby place gets a gentle glide and zoom; a far one zooms out part-way and
// back in, so you see where it is relative to where you were (van Wijk & Nuij's
// "smooth and efficient zooming and panning", as in Mapbox's flyTo). Dragging or
// scrolling the map takes over; `onDone(false)` then. The returned function
// stops the flight silently (a newer one is starting).
export function flyTo(
  map: google.maps.Map,
  to: google.maps.LatLngLiteral,
  toZoom: number,
  onDone: (completed: boolean) => void,
): () => void {
  const div = map.getDiv();
  const z0 = map.getZoom() ?? toZoom;
  const a = toWorld(map.getCenter()?.toJSON() ?? to);
  const b = toWorld(to);
  let dx = b.x - a.x;
  dx -= Math.round(dx); // the short way round the globe
  const dy = b.y - a.y;
  const u1 = Math.hypot(dx, dy) * 256 * 2 ** z0; // distance in pixels at the start zoom
  const w0 = Math.max(div.clientWidth, div.clientHeight, 1);
  const w1 = w0 / 2 ** (toZoom - z0);
  const rho = 1.42;
  const rho2 = rho * rho;

  // frac: how far along the line to the target; zoomAt: the zoom, both for flight progress s (0..S).
  let S = Math.abs(toZoom - z0) / 1.2;
  let frac = (s: number) => (S > 0 ? s / S : 1);
  let zoomAt = (s: number) => z0 + (toZoom - z0) * frac(s);
  if (u1 >= 1) {
    const bb = (i: 0 | 1) => (w1 * w1 - w0 * w0 + (i ? -1 : 1) * rho2 * rho2 * u1 * u1) / (2 * (i ? w1 : w0) * rho2 * u1);
    const r = (i: 0 | 1) => Math.log(Math.sqrt(bb(i) ** 2 + 1) - bb(i));
    const r0 = r(0);
    const total = (r(1) - r0) / rho;
    if (Number.isFinite(total) && total > 0) {
      S = total;
      frac = (s) => (w0 * (Math.cosh(r0) * Math.tanh(r0 + rho * s) - Math.sinh(r0))) / rho2 / u1;
      zoomAt = (s) => z0 + Math.log2(Math.cosh(r0 + rho * s) / Math.cosh(r0));
    }
  }
  if (u1 < 1 && Math.abs(toZoom - z0) < 0.01) {
    onDone(true);
    return () => {};
  }

  // Raster maps only show in-between zooms when asked to; back to whole zooms afterwards.
  map.setOptions({ isFractionalZoomEnabled: true });
  const duration = Math.min(1800, Math.max(700, S * 400));
  const start = performance.now();
  let raf = 0;
  let stopped = false;
  const listeners: google.maps.MapsEventListener[] = [];
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(raf);
    listeners.forEach((l) => l.remove());
    div.removeEventListener("wheel", interrupt);
    map.setOptions({ isFractionalZoomEnabled: false });
  };
  const interrupt = () => {
    if (stopped) return;
    stop();
    onDone(false);
  };
  listeners.push(map.addListener("dragstart", interrupt));
  div.addEventListener("wheel", interrupt, { passive: true });

  const tick = (now: number) => {
    if (stopped) return;
    const t = Math.min(1, (now - start) / duration);
    if (t >= 1) {
      map.moveCamera({ center: to, zoom: toZoom });
      stop();
      onDone(true);
      return;
    }
    const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; // ease in-out
    const s = k * S;
    const f = frac(s);
    map.moveCamera({ center: fromWorld(a.x + dx * f, a.y + dy * f), zoom: Math.max(2, zoomAt(s)) });
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    if (!stopped) stop();
  };
}

// A route line's arrowheads: open chevrons every ARROW_SPACING_PX.
export function arrows(color: string, opacity: number): google.maps.IconSequence[] {
  return [{ icon: { path: google.maps.SymbolPath.FORWARD_OPEN_ARROW, scale: 2.5, strokeColor: color, strokeOpacity: opacity, strokeWeight: 2 }, offset: "0px", repeat: ARROW_SPACING_PX + "px" }];
}
// A line's look, keeping where its arrows have drifted to.
export function styleLine(line: google.maps.Polyline, lineOpacity: number, arrowOpacity: number) {
  const icons = line.get("icons") as google.maps.IconSequence[] | undefined;
  const icon = icons?.[0]?.icon;
  line.setOptions({ strokeOpacity: lineOpacity, icons: icons && icon ? [{ ...icons[0], icon: { ...icon, strokeOpacity: arrowOpacity } }] : icons });
}
// A leg color is a CSS variable (it follows the theme); the map needs the color itself.
export function cssColor(color: string | undefined, el: Element): string {
  const v = color ? /^var\((--[\w-]+)\)$/.exec(color) : null;
  return (v ? getComputedStyle(el).getPropertyValue(v[1]).trim() : color) || CATEGORY_COLORS.city;
}

// The center and whole zoom that fit `points` in the map with `pad` pixels to spare, no closer than
// `maxZoom` (one point, or several on one street, would otherwise zoom all the way in).
export function viewFor(map: google.maps.Map, points: google.maps.LatLngLiteral[], pad = 48, maxZoom = 15) {
  const w = points.map(toWorld);
  const xs = w.map((p) => p.x), ys = w.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const div = map.getDiv();
  const fit = (room: number, span: number) => (span > 0 ? Math.max(room - 2 * pad, 64) / (span * 256) : Infinity);
  const zoom = Math.log2(Math.min(fit(div.clientWidth, x1 - x0), fit(div.clientHeight, y1 - y0)));
  return { center: fromWorld((x0 + x1) / 2, (y0 + y1) / 2), zoom: Math.max(2, Math.min(maxZoom, Math.floor(zoom))) };
}
