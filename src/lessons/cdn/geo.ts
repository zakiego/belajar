// A small made-up CDN: one origin in Virginia and a ring of edge servers.
// Round trips come from distance, the same rough rule the code samples show.
import { formatNumber } from "../../kit/lang";

export type Place = { name: string; lat: number; lon: number };

export const ORIGIN: Place = { name: "Virginia", lat: 39.04, lon: -77.49 };

export const EDGES: Place[] = [
  { name: "Singapore", lat: 1.35, lon: 103.82 },
  { name: "Tokyo", lat: 35.68, lon: 139.69 },
  { name: "Hong Kong", lat: 22.32, lon: 114.17 },
  { name: "Mumbai", lat: 19.08, lon: 72.88 },
  { name: "Dubai", lat: 25.2, lon: 55.27 },
  { name: "Frankfurt", lat: 50.11, lon: 8.68 },
  { name: "London", lat: 51.51, lon: -0.13 },
  { name: "Johannesburg", lat: -26.2, lon: 28.05 },
  { name: "Sydney", lat: -33.87, lon: 151.21 },
  { name: "São Paulo", lat: -23.55, lon: -46.63 },
  { name: "New York", lat: 40.71, lon: -74.01 },
  { name: "Chicago", lat: 41.88, lon: -87.63 },
  { name: "Los Angeles", lat: 34.05, lon: -118.24 },
];

export const CITIES: Record<string, Place> = {
  jakarta: { name: "Jakarta", lat: -6.21, lon: 106.85 },
  berlin: { name: "Berlin", lat: 52.52, lon: 13.4 },
  seoul: { name: "Seoul", lat: 37.57, lon: 126.98 },
  capetown: { name: "Cape Town", lat: -33.92, lon: 18.42 },
};

const rad = (d: number) => (d * Math.PI) / 180;

// Great-circle distance in km
export function km(a: Place, b: Place) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// Light in fiber covers about 200 km per ms. Routes zigzag and the answer comes back,
// so a round trip is roughly km / 70, plus a few ms for the last mile.
export const rtt = (a: Place, b: Place) => Math.round(5 + km(a, b) / 70);

export const nearest = (you: Place) => EDGES.reduce((best, e) => (km(you, e) < km(you, best) ? e : best));

export const fmt = (n: number) => formatNumber(Math.round(n));
