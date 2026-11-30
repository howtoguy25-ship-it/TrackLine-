// The street you're on, read from the map itself. Pure.
//
// Fix pass 8 (simulator recordings): the street pill under the arrow showed in only two of five
// runs. Its name came only from a live OpenStreetMap (Overpass) lookup, which doesn't always answer
// in time. The map's own vector tiles already carry every road's name, so when that lookup has no
// answer the pill reads the nearest named road drawn under the arrow -- instant, no network.
import type { LatLng } from "@/utils/polyline";

export interface RoadFeature {
  geometry: { type: string; coordinates: unknown };
  properties?: Record<string, unknown> | null;
}

/** Further than this from every named road: no name (better nothing than a wrong street). */
export const ROAD_NAME_MAX_M = 30;

/** How often the pill re-reads the map while OpenStreetMap has no name. */
export const MAP_ROAD_NAME_EVERY_MS = 2_000;

const M_PER_DEG = 111_195;

function segmentDistanceM(p: LatLng, a: number[], b: number[]): number {
  const k = Math.cos((p.latitude * Math.PI) / 180);
  const ax = (a[0] - p.longitude) * k;
  const ay = a[1] - p.latitude;
  const bx = (b[0] - p.longitude) * k;
  const by = b[1] - p.latitude;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
  return Math.hypot(ax + t * dx, ay + t * dy) * M_PER_DEG;
}

function lines(geometry: RoadFeature["geometry"]): number[][][] {
  if (geometry.type === "LineString") return [geometry.coordinates as number[][]];
  if (geometry.type === "MultiLineString") return geometry.coordinates as number[][][];
  return [];
}

/** The nearest named road within ROAD_NAME_MAX_M; service lanes only if nothing else is near. */
export function nearestRoadName(features: readonly RoadFeature[], at: LatLng, nameField = "name"): string | null {
  let best: { name: string; d: number; service: boolean } | null = null;
  for (const f of features) {
    const raw = f.properties?.[nameField] ?? f.properties?.name;
    const name = typeof raw === "string" ? raw.trim() : "";
    if (!name) continue;
    const service = f.properties?.class === "service" || f.properties?.class === "path";
    for (const line of lines(f.geometry)) {
      for (let i = 1; i < line.length; i++) {
        const d = segmentDistanceM(at, line[i - 1], line[i]);
        if (d > ROAD_NAME_MAX_M) continue;
        // A real road beats a service lane; then the nearer one.
        if (!best || (best.service && !service) || (best.service === service && d < best.d)) best = { name, d, service };
      }
    }
  }
  return best?.name ?? null;
}
