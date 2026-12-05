// Straight-line ("as the crow flies") distance between two points, and how it reads.
export interface LatLng {
  lat: number;
  lng: number;
}

export type DistanceUnit = "mi" | "km";

const EARTH_RADIUS_M = 6_371_000;
const M_PER_MILE = 1609.344;
const FT_PER_M = 3.28084;

export function distanceMeters(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// One decimal under 10, whole numbers above.
const long = (n: number) => (n < 9.95 ? n.toFixed(1) : Math.round(n).toLocaleString("en-US"));
const tens = (n: number) => Math.round(n / 10) * 10;

/** "350 ft" / "1.2 mi", or "90 m" / "3.4 km". */
export function formatDistance(meters: number, unit: DistanceUnit): string {
  if (unit === "mi") {
    const miles = meters / M_PER_MILE;
    return miles < 0.1 ? `${tens(meters * FT_PER_M)} ft` : `${long(miles)} mi`;
  }
  return meters < 995 ? `${tens(meters)} m` : `${long(meters / 1000)} km`;
}
