// Average-speed zones (point-to-point cameras): where they are on the route, and how you're doing
// inside one. Pure; the data side is services/averageSpeedZones.ts.
//
// Waze sweep Q: Waze users in Queensland miss the progress bar Waze took away from average-speed
// zones ("The progress bar has been removed from average speed zones in QLD aus."). TrackLine
// shows one: how far through the zone you are, your real average since its start, and the limit.
//
// Real data only. The zones are OpenStreetMap enforcement relations (wiki: Relation:enforcement)
// with enforcement=average_speed: the start is the `from` member, the end the `to` member (or a
// `device` member away from the start). The limit is the relation's own maxspeed / average_speed
// tag, or else the posted limit on the road where you entered. No zone in OSM -> nothing shown;
// no limit known -> the average is shown without a comparison.
import { projectOnPolyline } from "@/alerts/approachAlerts";
import type { LatLng } from "@/utils/polyline";

export interface AvgSpeedZone {
  id: number;
  name: string | null;
  start: LatLng;
  end: LatLng;
  /** From the relation's own tags; null if it has none. */
  limitKmh: number | null;
}

/** A zone matched to the route: where it starts and ends, in metres along the route. */
export interface ZoneOnRoute {
  zone: AvgSpeedZone;
  startAlongM: number;
  endAlongM: number;
}

export interface OverpassRelationElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  members?: { type: string; ref: number; role: string }[];
}

/** A zone's start or end further than this from the route: not on this route. */
export const ZONE_ON_ROUTE_M = 40;
/** Shorter than this along the route (or backwards: the other carriageway's zone): not ours. */
export const ZONE_MIN_LENGTH_M = 200;
/** A device this close to the start is the start camera, not the end. */
const DEVICE_AT_START_M = 200;
/** If you're first seen inside a zone more than this past its start, the average can't be known. */
export const LATE_ENTRY_M = 60;
/** The average is shown after this long and this far in the zone (GPS noise before then). */
export const AVG_MIN_SECONDS = 10;
export const AVG_MIN_METRES = 150;
/** After the end: the result stays up this long. */
export const FINISHED_SHOW_MS = 8000;

const R = 6_371_000;
function metres(a: LatLng, b: LatLng): number {
  const k = Math.cos((a.latitude * Math.PI) / 180);
  const dx = ((b.longitude - a.longitude) * Math.PI) / 180 * k;
  const dy = ((b.latitude - a.latitude) * Math.PI) / 180;
  return Math.hypot(dx, dy) * R;
}

/** "100", "100 km/h", "60 mph" -> km/h; anything else -> null. */
export function parseLimitKmh(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = /^\s*(\d{2,3})\s*(km\/h|kmh|mph)?\s*$/i.exec(raw);
  if (!m) return null;
  const n = Number(m[1]);
  const kmh = m[2] && m[2].toLowerCase() === "mph" ? Math.round(n * 1.609344) : n;
  return kmh >= 10 && kmh <= 160 ? kmh : null;
}

/** OSM enforcement relations (+ their member nodes) -> zones with a start and an end. */
export function parseAvgSpeedZones(elements: readonly OverpassRelationElement[]): AvgSpeedZone[] {
  const nodes = new Map<number, LatLng>();
  for (const e of elements) {
    if (e.type === "node" && typeof e.lat === "number" && typeof e.lon === "number") nodes.set(e.id, { latitude: e.lat, longitude: e.lon });
  }
  const zones: AvgSpeedZone[] = [];
  for (const r of elements) {
    if (r.type !== "relation" || r.tags?.type !== "enforcement") continue;
    const kinds = (r.tags.enforcement ?? "").split(";").map((v) => v.trim());
    if (!kinds.includes("average_speed")) continue;
    const pick = (role: string) =>
      (r.members ?? []).filter((m) => m.type === "node" && m.role === role).map((m) => nodes.get(m.ref)).filter((p): p is LatLng => !!p);
    const start = pick("from")[0];
    if (!start) continue;
    const end = pick("to")[0] ?? pick("device").find((d) => metres(start, d) > DEVICE_AT_START_M);
    if (!end) continue;
    zones.push({
      id: r.id,
      name: r.tags.name?.trim() || null,
      start,
      end,
      limitKmh: parseLimitKmh(r.tags.maxspeed) ?? parseLimitKmh(r.tags.average_speed),
    });
  }
  return zones;
}

/**
 * The zones this route drives through, in the direction they're enforced: start and end both on
 * the route, and the end after the start (a zone for the other direction comes out backwards).
 */
export function zonesOnRoute(zones: readonly AvgSpeedZone[], polyline: LatLng[]): ZoneOnRoute[] {
  if (polyline.length < 2) return [];
  const out: ZoneOnRoute[] = [];
  for (const zone of zones) {
    const s = projectOnPolyline(polyline, zone.start);
    const e = projectOnPolyline(polyline, zone.end);
    if (!s || !e || s.offM > ZONE_ON_ROUTE_M || e.offM > ZONE_ON_ROUTE_M) continue;
    if (e.alongM - s.alongM < ZONE_MIN_LENGTH_M) continue;
    out.push({ zone, startAlongM: s.alongM, endAlongM: e.alongM });
  }
  return out.sort((a, b) => a.startAlongM - b.startAlongM);
}

/** What the tracker remembers about the zone you're in. */
export interface AvgZoneMemory {
  zoneId: number;
  enteredAtMs: number;
  /** The limit for this run through the zone (the relation's, else the posted one at entry). */
  limitKmh: number | null;
  finishedAtMs: number | null;
  finalAvgKmh: number | null;
  /** The last thing shown (kept while the car is briefly off the route). */
  last: AvgZoneView | null;
}

export interface AvgZoneView {
  zoneId: number;
  name: string | null;
  lengthM: number;
  doneM: number;
  /** 0..1 */
  fraction: number;
  remainingM: number;
  /** Null until AVG_MIN_SECONDS and AVG_MIN_METRES in. */
  averageKmh: number | null;
  limitKmh: number | null;
  over: boolean;
  finished: boolean;
}

export interface AvgZoneInput {
  zones: readonly ZoneOnRoute[];
  /** The car's distance along the route (the route matcher's), or null when off the route. */
  alongM: number | null;
  /** Where the car was along the route on the previous step (to see a start being crossed). */
  prevAlongM: number | null;
  /** When prevAlongM was measured (to time the crossing of the start line between two fixes). */
  prevNowMs?: number | null;
  nowMs: number;
  /** The posted limit where you are (used when the zone has no limit of its own). */
  postedKmh: number | null;
}

/** One step of the tracker: the new memory, and what to show (null: nothing). */
export function stepAvgZone(memory: AvgZoneMemory | null, input: AvgZoneInput): { memory: AvgZoneMemory | null; view: AvgZoneView | null; entered: ZoneOnRoute | null } {
  const { zones, alongM, prevAlongM, nowMs } = input;
  // Showing a finished zone's result.
  if (memory?.finishedAtMs != null) {
    const z = zones.find((x) => x.zone.id === memory.zoneId);
    if (nowMs - memory.finishedAtMs >= FINISHED_SHOW_MS || !z) return { memory: null, view: null, entered: null };
    const lengthM = z.endAlongM - z.startAlongM;
    return {
      memory,
      view: { zoneId: z.zone.id, name: z.zone.name, lengthM, doneM: lengthM, fraction: 1, remainingM: 0, averageKmh: memory.finalAvgKmh, limitKmh: memory.limitKmh, over: isOver(memory.finalAvgKmh, memory.limitKmh), finished: true },
      entered: null,
    };
  }
  // Briefly off the route: progress can't be measured; keep showing the last reading.
  if (alongM == null) return { memory, view: memory?.last ?? null, entered: null };

  if (memory) {
    const z = zones.find((x) => x.zone.id === memory.zoneId);
    // The route changed and this zone isn't on it any more, or you've left it backwards.
    if (!z || alongM < z.startAlongM - LATE_ENTRY_M) return { memory: null, view: null, entered: null };
    if (alongM >= z.endAlongM) {
      const avg = averageKmh(z.endAlongM - z.startAlongM, nowMs - memory.enteredAtMs);
      const done = { ...memory, finishedAtMs: nowMs, finalAvgKmh: avg };
      return stepAvgZone(done, input);
    }
    const view = viewFor(memory, z, alongM, nowMs);
    return { memory: { ...memory, last: view }, view, entered: null };
  }

  // Entering: the start crossed since the last step, or only just behind you (first fix).
  const z = zones.find((x) => alongM >= x.startAlongM && alongM < x.endAlongM && (prevAlongM != null ? prevAlongM < x.startAlongM || alongM - x.startAlongM <= LATE_ENTRY_M : alongM - x.startAlongM <= LATE_ENTRY_M));
  if (!z) return { memory: null, view: null, entered: null };
  // The moment the start line was crossed, between the last fix and this one (else now).
  const crossedAt =
    prevAlongM != null && input.prevNowMs != null && prevAlongM < z.startAlongM && alongM > prevAlongM
      ? input.prevNowMs + ((z.startAlongM - prevAlongM) / (alongM - prevAlongM)) * (nowMs - input.prevNowMs)
      : nowMs;
  const fresh: AvgZoneMemory = { zoneId: z.zone.id, enteredAtMs: crossedAt, limitKmh: z.zone.limitKmh ?? input.postedKmh, finishedAtMs: null, finalAvgKmh: null, last: null };
  const view = viewFor(fresh, z, alongM, nowMs);
  return { memory: { ...fresh, last: view }, view, entered: z };
}

function averageKmh(doneM: number, elapsedMs: number): number | null {
  if (elapsedMs < AVG_MIN_SECONDS * 1000 || doneM < AVG_MIN_METRES) return null;
  return Math.round((doneM / (elapsedMs / 1000)) * 3.6);
}

function isOver(avg: number | null, limit: number | null): boolean {
  return avg != null && limit != null && avg > limit;
}

function viewFor(memory: AvgZoneMemory, z: ZoneOnRoute, alongM: number, nowMs: number): AvgZoneView {
  const lengthM = z.endAlongM - z.startAlongM;
  const doneM = Math.max(0, Math.min(lengthM, alongM - z.startAlongM));
  const avg = averageKmh(doneM, nowMs - memory.enteredAtMs);
  return {
    zoneId: z.zone.id,
    name: z.zone.name,
    lengthM,
    doneM,
    fraction: lengthM > 0 ? doneM / lengthM : 0,
    remainingM: lengthM - doneM,
    averageKmh: avg,
    limitKmh: memory.limitKmh,
    over: isOver(avg, memory.limitKmh),
    finished: false,
  };
}

/** Same thing on screen (so a once-a-second tick doesn't redraw when nothing changed). */
export function sameAvgZoneView(a: AvgZoneView | null, b: AvgZoneView | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.zoneId === b.zoneId &&
    a.averageKmh === b.averageKmh &&
    a.limitKmh === b.limitKmh &&
    a.finished === b.finished &&
    Math.round(a.doneM / 10) === Math.round(b.doneM / 10)
  );
}

/** The spoken line on entering: "Average speed zone, 8 kilometres". */
export function zoneEntryPhrase(z: ZoneOnRoute): string {
  const km = (z.endAlongM - z.startAlongM) / 1000;
  const len = km >= 10 ? `${Math.round(km)} kilometres` : km >= 1 ? `${Math.round(km * 10) / 10} kilometres` : `${Math.round((km * 1000) / 50) * 50} metres`;
  return `Average speed zone, ${len}`;
}

/** The Overpass query for average-speed zones in a box (south, west, north, east). */
export function avgZonesQuery(bbox: { south: number; west: number; north: number; east: number }): string {
  const b = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  return `[out:json][timeout:25];rel["type"="enforcement"]["enforcement"~"average_speed"](${b});out body;node(r);out skel;`;
}
