
// A category's pin: its emoji on a white-rimmed disc in the category color.
// Drawn on a canvas and centered from the glyph's measured bounds: SVG text
// baselines (dominant-baseline) are not honored consistently on iOS Safari.
const emojiIcons = new Map<string, string>();
export function emojiIcon(emoji: string, color: string): string {
  const key = emoji + color;
  const cached = emojiIcons.get(key);
  if (cached) return cached;
  const size = 30;
  const scale = 3;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 13, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#fff";
  ctx.stroke();
  ctx.font = "15px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(emoji);
  const y = size / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.fillText(emoji, size / 2, y);
  const icon = canvas.toDataURL("image/png");
  emojiIcons.set(key, icon);
  return icon;
}

// A place not in the plan yet: its category's pin, faded, in a dashed rim of the category
// color, with a badge: "?" while open, "✓" once chosen or done (but not yet added).
export const GHOST_SIZE = 34;
const ghostIcons = new Map<string, string>();
export function ghostIcon(emoji: string, color: string, chosen: boolean): string {
  const key = `${emoji}${color}${chosen}`;
  const cached = ghostIcons.get(key);
  if (cached) return cached;
  const size = GHOST_SIZE;
  const scale = 3;
  const c = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(c, c, 12, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.font = "15px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(emoji);
  ctx.fillText(emoji, c, c + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(c, c, 13.5, 0, Math.PI * 2);
  ctx.setLineDash([3.5, 2.5]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.setLineDash([]);
  const b = size - 7;
  ctx.beginPath();
  ctx.arc(b, b, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = chosen ? "#1baf7a" : "#fff";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = chosen ? "#fff" : color;
  ctx.stroke();
  ctx.fillStyle = chosen ? "#fff" : color;
  ctx.font = "bold 9px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(chosen ? "✓" : "?", b, b + 0.5);
  const icon = canvas.toDataURL("image/png");
  ghostIcons.set(key, icon);
  return icon;
}

// A pin's look as an element for an advanced marker: an image, or (no image) a
// white-rimmed dot in `color`.
export function pinElement(size: number, url?: string, color?: string): HTMLElement {
  const el = url ? Object.assign(document.createElement("img"), { src: url, alt: "" }) : document.createElement("div");
  el.className = url ? "map-pin" : "map-pin map-pin-dot";
  el.style.width = el.style.height = `${size}px`;
  if (color) el.style.background = color;
  return el;
}

export type Pin = google.maps.marker.AdvancedMarkerElement;
// Centered on its point, like the old icons (an advanced marker's default is bottom-center).
export function makePin(map: google.maps.Map, position: google.maps.LatLngLiteral, title: string, content: HTMLElement, onClick: () => void, zIndex?: number): Pin {
  const pin = new google.maps.marker.AdvancedMarkerElement({ map, position, title, content, zIndex, anchorTop: "-50%", gmpClickable: true });
  pin.addEventListener("gmp-click", onClick);
  pinClicks.set(pin, onClick);
  return pin;
}
// What a tap on each pin does, so "show on map" can do the same.
export const pinClicks = new WeakMap<Pin, () => void>();
