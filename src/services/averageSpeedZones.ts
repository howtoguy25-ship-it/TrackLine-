// The data side of average-speed zones (nav/averageSpeedZone.ts): the OpenStreetMap enforcement
// relations inside a route's bounding box, through our Overpass pipeline (services/osmPlaces.ts:
// three mirrors, retries, timeout). Cached for the session per box. Real data only: a failed
// lookup gives no zones (nothing shown), never a guess.
import { runOverpassQuery } from "@/services/osmPlaces";
import { avgZonesQuery, parseAvgSpeedZones, type AvgSpeedZone, type OverpassRelationElement } from "@/nav/averageSpeedZone";
import type { LatLng } from "@/utils/polyline";

const cache = new Map<string, AvgSpeedZone[]>();
/** ~1 km around the route, so a zone starting right at its edge is still found. */
const MARGIN_DEG = 0.01;

export function routeBox(polyline: readonly LatLng[]): { south: number; west: number; north: number; east: number } | null {
  if (polyline.length === 0) return null;
  let south = 90, north = -90, west = 180, east = -180;
  for (const p of polyline) {
    south = Math.min(south, p.latitude);
    north = Math.max(north, p.latitude);
    west = Math.min(west, p.longitude);
    east = Math.max(east, p.longitude);
  }
  return { south: south - MARGIN_DEG, west: west - MARGIN_DEG, north: north + MARGIN_DEG, east: east + MARGIN_DEG };
}

/** Every average-speed zone in the route's box (not yet matched to the route). */
export async function fetchAvgSpeedZones(polyline: readonly LatLng[]): Promise<AvgSpeedZone[]> {
  const box = routeBox(polyline);
  if (!box) return [];
  const key = [box.south, box.west, box.north, box.east].map((n) => n.toFixed(2)).join(",");
  const hit = cache.get(key);
  if (hit) return hit;
  const res = await runOverpassQuery(avgZonesQuery(box));
  const zones = parseAvgSpeedZones(res.elements as unknown as OverpassRelationElement[]);
  cache.set(key, zones);
  return zones;
}
