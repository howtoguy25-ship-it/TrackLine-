// Driver-reported school zones that have gone live (3 confirmations from other drivers, or owner
// approval -- firebase/functions/roadReportsCore.js). They have no official geometry, so a report
// covers only the road it was made on: within 75 m of where it was reported AND travelling along
// the reported direction (either way, 40 degrees). Lowest-priority zone source: used only where
// neither the official data nor OpenStreetMap has a zone.

import type { LatLng } from "@/utils/polyline";
import type { SchoolZone } from "@/schoolZones/zoneStatus";

export type CommunityFeature = CommunityZoneFeature | CommunityLimitFeature;

/** A corrected speed limit drivers confirmed (or the owner approved) on one stretch of road. */
export interface CommunityLimitFeature {
  id: string;
  kind: "speed_limit";
  lat: number;
  lng: number;
  tile: string;
  /** The direction it was reported in; null = either way. */
  heading: number | null;
  speedKmh: number;
  status: "live" | "approved";
}

export interface CommunityZoneFeature {
  id: string;
  kind: "school_zone";
  lat: number;
  lng: number;
  tile: string;
  heading: number;
  speed: number;
  unit: "km/h" | "mph";
  windows: [string, string][];
  status: "live" | "approved";
}

export const COMMUNITY_RADIUS_METERS = 75;
export const COMMUNITY_ALONG_DEG = 40;

function meters(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const x = rad(b.longitude - a.longitude) * Math.cos(rad((a.latitude + b.latitude) / 2));
  const y = rad(b.latitude - a.latitude);
  return Math.hypot(x, y) * 6_371_000;
}

function alongEitherWay(heading: number, bearing: number): boolean {
  const diff = Math.abs(((heading - bearing + 540) % 360) - 180);
  return diff <= COMMUNITY_ALONG_DEG || diff >= 180 - COMMUNITY_ALONG_DEG;
}

/** Shape-checks a Firestore record; anything off is dropped, never guessed. */
export function asCommunityFeature(id: string, d: unknown): CommunityFeature | null {
  const l = d as Partial<CommunityLimitFeature> | null;
  if (l && l.kind === "speed_limit") {
    if (l.status !== "live" && l.status !== "approved") return null;
    if (typeof l.lat !== "number" || typeof l.lng !== "number" || typeof l.speedKmh !== "number" || l.speedKmh < 5 || l.speedKmh > 140) return null;
    if (l.heading != null && typeof l.heading !== "number") return null;
    return { id: typeof l.id === "string" ? l.id : `community-${id}`, kind: "speed_limit", lat: l.lat, lng: l.lng, tile: typeof l.tile === "string" ? l.tile : "", heading: l.heading ?? null, speedKmh: l.speedKmh, status: l.status };
  }
  const r = d as Partial<CommunityZoneFeature> | null;
  if (!r || r.kind !== "school_zone" || (r.status !== "live" && r.status !== "approved")) return null;
  if (typeof r.lat !== "number" || typeof r.lng !== "number" || typeof r.heading !== "number" || typeof r.speed !== "number") return null;
  if (r.unit !== "km/h" && r.unit !== "mph") return null;
  // Stored as "08:00-09:30" strings (Firestore has no nested arrays).
  const raw = (d as { windows?: unknown }).windows;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 3) return null;
  const windows: [string, string][] = [];
  for (const w of raw) {
    const m = typeof w === "string" ? /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(w) : null;
    if (!m) return null;
    windows.push([`${m[1]}:${m[2]}`, `${m[3]}:${m[4]}`]);
  }
  return { ...(r as CommunityZoneFeature), windows, id: typeof r.id === "string" ? r.id : `community-${id}` };
}

/** The driver-reported zone the car is in, as a SchoolZone (judged by zoneStatus like any other). */
export function communityZoneAt(
  position: LatLng,
  heading: number | null,
  features: CommunityFeature[],
  where: { region: string | null; timezone: string }
): SchoolZone | null {
  let best: { f: CommunityZoneFeature; d: number } | null = null;
  for (const f of features) {
    if (f.kind !== "school_zone") continue;
    const d = meters(position, { latitude: f.lat, longitude: f.lng });
    if (d > COMMUNITY_RADIUS_METERS) continue;
    if (heading !== null && !alongEitherWay(heading, f.heading)) continue;
    if (!best || d < best.d) best = { f, d };
  }
  if (!best) return null;
  const f = best.f;
  return {
    id: f.id,
    source: "community",
    region: where.region ?? "",
    timezone: where.timezone,
    limit: { value: f.speed, unit: f.unit },
    windows: f.windows,
    name: "Reported by drivers",
  };
}

/** A corrected limit applies this far either side of where it was reported. */
export const COMMUNITY_LIMIT_RADIUS_METERS = 120;

/** The driver-corrected speed limit here (km/h), or null. Same road test as zones: near + along. */
export function communityLimitAt(position: LatLng, heading: number | null, features: CommunityFeature[]): number | null {
  let best: { f: CommunityLimitFeature; d: number } | null = null;
  for (const f of features) {
    if (f.kind !== "speed_limit") continue;
    const d = meters(position, { latitude: f.lat, longitude: f.lng });
    if (d > COMMUNITY_LIMIT_RADIUS_METERS) continue;
    if (heading !== null && f.heading !== null && !alongEitherWay(heading, f.heading)) continue;
    if (!best || d < best.d) best = { f, d };
  }
  return best ? best.f.speedKmh : null;
}
