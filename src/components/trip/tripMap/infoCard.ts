import type { WeatherStop } from "../../../lib/mapPoints";
import { fmtShort } from "../../../lib/tripLogic";
import { weatherIcon, weatherText } from "../../../lib/weather";
import type { TempUnit } from "../../../hooks/useSettings";

// Title, optional subtitle, and (for a city with weather) one line per day.
export function infoHtml(title: string, subtitle: string, unit: TempUnit, stop?: WeatherStop, mapsUrl?: string, jump?: { day?: string; item?: string }) {
  const rows = (stop?.days ?? [])
    .map(
      (d) =>
        `<div style="font:400 12px system-ui;color:#52514e">${escapeHtml(fmtShort(d.date))} ${weatherIcon(d.weather.code).emoji} ${escapeHtml(weatherText(d.weather, unit))}</div>`,
    )
    .join("");
  // setHeaderContent takes a DOM node (a string is shown as literal text),
  // unlike setContent, which accepts an HTML string.
  const header = document.createElement("div");
  header.style.cssText = "font:600 13px system-ui;color:#0b0b0b";
  header.textContent = title;
  return {
    header,
    body:
      (subtitle ? `<div style="font:400 12px system-ui;color:#52514e">${escapeHtml(subtitle)}</div>` : "") +
      (rows ? `<div style="margin-top:${subtitle ? 4 : 0}px">${rows}</div>` : "") +
      (mapsUrl
        ? `<div style="margin-top:6px;font:500 12px system-ui"><a style="color:#1a55c8;text-decoration:underline" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a></div>`
        : "") +
      jumpButton("data-jump-day", jump?.day, "See in Itinerary") +
      jumpButton("data-jump-item", jump?.item, "See in Action Items"),
  };
}

// The details card for a clicked pin: a map control pinned bottom-left, so it
// never covers the pins themselves.
export type InfoCard = { el: HTMLElement; show: (header: HTMLElement, body: string) => void; close: () => void };
export function createInfoCard(): InfoCard {
  const el = document.createElement("div");
  el.style.cssText =
    "display:none;margin:0 0 10px 10px;max-width:min(260px,calc(100% - 80px));padding:10px 12px;background:#fff;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.3);position:relative";
  const head = document.createElement("div");
  head.style.cssText = "padding-right:22px";
  const content = document.createElement("div");
  const x = document.createElement("button");
  x.type = "button";
  x.textContent = "×";
  x.setAttribute("aria-label", "Close");
  x.style.cssText = "all:unset;cursor:pointer;position:absolute;top:6px;right:10px;font:400 18px/1 system-ui;color:#52514e";
  x.addEventListener("click", () => close());
  el.append(head, content, x);
  google.maps.OverlayView.preventMapHitsAndGesturesFrom(el);
  function close() {
    el.style.display = "none";
  }
  return {
    el,
    close,
    show(header, body) {
      head.replaceChildren(header);
      content.innerHTML = body;
      el.style.display = "block";
    },
  };
}

function jumpButton(attr: string, value: string | undefined, label: string) {
  return value
    ? `<div style="margin-top:6px"><button type="button" ${attr}="${escapeHtml(value)}" style="all:unset;cursor:pointer;font:500 12px system-ui;color:#1a55c8;text-decoration:underline">${label}</button></div>`
    : "";
}

// A real DOM element on the map (not a marker label), so it can receive clicks
// and keyboard focus. Positioned above its lat/lng by CSS.
export function createPillOverlay(
  position: google.maps.LatLngLiteral,
  el: HTMLElement,
  onDraw: () => void,
): google.maps.OverlayView {
  class PillOverlay extends google.maps.OverlayView {
    onAdd() {
      google.maps.OverlayView.preventMapHitsAndGesturesFrom(el);
      this.getPanes()?.overlayMouseTarget.appendChild(el);
    }
    draw() {
      const p = this.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(position));
      if (!p) return;
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      onDraw();
    }
    onRemove() {
      el.remove();
    }
  }
  return new PillOverlay();
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
