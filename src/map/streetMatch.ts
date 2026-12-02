// Fix pass 10 §3: the street you're on. Pure; tested in __tests__/fixPass10/streetMatch.test.ts.
//
// Root cause of the wrong street in the pill ("Stacey St" while driving along Old Kent Rd near the
// corner):
//   1. The map-tile fallback (roadNameFromMap.nearestRoadName) took the nearest named road with no
//      look at which way you were going, so the cross street won as soon as GPS drifted towards it.
//   2. The OpenStreetMap pick (osmTrafficData.pickRoadInScene) only added a soft penalty for a road
//      running the wrong way, and "keep the current road" went by OSM way id -- one street is
//      split into many ways, so at every split (often right at a junction) the hold was lost.
//   3. Nothing held the name: whichever source answered last set it, fix by fix.
// Now both sources use pickStreet() (within GPS accuracy, running within ±35° of your heading,
// the current street kept while it still fits), and the pill goes through StreetNameHold: a new
// name must win on 2 fixes in a row AND over 15 m of driving before it replaces the old one.

/** A road running more than this off your heading isn't the one you're driving on. */
export const BEARING_GATE_DEG = 35;
/** Search radius: the fix's own accuracy, kept between these (m). */
// 25 m floor: a wide road's centre line is often 15-25 m from a good GPS fix (a 15 m floor hid
// the pill in the fix pass 10 simulator run, at King St / Pitt St).
export const MATCH_MIN_M = 25;
export const MATCH_MAX_M = 40;
/** Below this speed the GPS course is noise: heading isn't used. */
export const HEADING_MIN_KMH = 5;
/** A new street must win this far (m) and on this many fixes in a row before it shows. */
export const SWITCH_AFTER_M = 15;
export const SWITCH_AFTER_FIXES = 2;

export interface StreetCandidate {
  name: string;
  /** Distance from the fix to the road's nearest segment (m). */
  distM: number;
  /** Bearing of that segment (deg; either direction of travel). */
  bearingDeg: number;
  /** Service lanes / paths: only if no real road fits. */
  minor?: boolean;
}

export interface StreetFixInfo {
  headingDeg: number | null;
  speedKmh: number | null;
  accuracyM: number | null;
}

export function matchRadiusM(accuracyM: number | null): number {
  const a = accuracyM != null && Number.isFinite(accuracyM) ? accuracyM : MATCH_MIN_M;
  return Math.max(MATCH_MIN_M, Math.min(MATCH_MAX_M, a));
}

/** Angle between a road and a heading, ignoring which way along the road (0..90). */
export function roadHeadingDiff(roadBearing: number, heading: number): number {
  const d = Math.abs((((roadBearing - heading) % 360) + 360) % 360);
  const u = d > 180 ? 360 - d : d;
  return u > 90 ? 180 - u : u;
}

function headingUsable(fix: StreetFixInfo): boolean {
  return fix.headingDeg != null && Number.isFinite(fix.headingDeg) && (fix.speedKmh ?? 0) >= HEADING_MIN_KMH;
}

/**
 * The street from the roads around a fix: within GPS accuracy, running your way (when moving),
 * real roads before service lanes, nearest first -- but the current street is kept while it still
 * fits (near a junction the cross street is often nearer for a moment). Null when nothing fits.
 */
export function pickStreet(cands: readonly StreetCandidate[], fix: StreetFixInfo, currentName: string | null): string | null {
  const radius = matchRadiusM(fix.accuracyM);
  const useHeading = headingUsable(fix);
  const fits = cands.filter((c) => c.name && c.distM <= radius && (!useHeading || roadHeadingDiff(c.bearingDeg, fix.headingDeg as number) <= BEARING_GATE_DEG));
  if (fits.length === 0) return null;
  if (currentName && fits.some((c) => c.name === currentName)) return currentName;
  const major = fits.filter((c) => !c.minor);
  const pool = major.length ? major : fits;
  return pool.reduce((a, b) => (b.distM < a.distM ? b : a)).name;
}

function metersBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const k = Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot((b.latitude - a.latitude) * 111_195, (b.longitude - a.longitude) * 111_195 * k);
}

/**
 * Hysteresis on the shown name: the first name shows at once; after that a different name (or
 * none) needs SWITCH_AFTER_FIXES fixes in a row and SWITCH_AFTER_M of travel before it replaces
 * it. The same fix fed twice (a timer tick) doesn't count as a new fix.
 */
export class StreetNameHold {
  private shown: string | null = null;
  private pending: { name: string | null; fixes: number; from: { latitude: number; longitude: number } } | null = null;
  private lastFix: { latitude: number; longitude: number } | null = null;

  get value(): string | null {
    return this.shown;
  }

  update(candidate: string | null, at: { latitude: number; longitude: number }): string | null {
    const newFix = !this.lastFix || this.lastFix.latitude !== at.latitude || this.lastFix.longitude !== at.longitude;
    this.lastFix = at;
    if (this.shown === null) {
      this.shown = candidate;
      this.pending = null;
      return this.shown;
    }
    if (candidate === this.shown) {
      this.pending = null;
      return this.shown;
    }
    if (!this.pending || this.pending.name !== candidate) {
      this.pending = { name: candidate, fixes: 1, from: at };
      return this.shown;
    }
    if (newFix) this.pending.fixes++;
    if (this.pending.fixes >= SWITCH_AFTER_FIXES && metersBetween(this.pending.from, at) >= SWITCH_AFTER_M) {
      this.shown = this.pending.name;
      this.pending = null;
    }
    return this.shown;
  }

  reset(): void {
    this.shown = null;
    this.pending = null;
    this.lastFix = null;
  }
}
