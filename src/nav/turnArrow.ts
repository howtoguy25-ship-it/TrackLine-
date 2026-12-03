// Waze-match 4 §7: the white turn arrow drawn on the road at the next turn -- a short shaft along
// the route into the turn and out of it, with an arrowhead pointing the way you go. Pure; drawn by
// MapboxLayers (TurnArrowLayer), tested in __tests__/wazeMatch4/navScreen.test.tsx.
import type { LatLng } from "@/utils/polyline";
import { bearingDegrees } from "@/utils/geo";

/** Metres of road shown before the turn point and after it. */
export const TURN_ARROW_BEFORE_M = 28;
export const TURN_ARROW_AFTER_M = 22;
/** Drawn while the turn is this close (and not on top of the arrow itself). */
export const TURN_ARROW_SHOW_WITHIN_M = 400;
export const TURN_ARROW_HIDE_WITHIN_M = 8;

export interface TurnArrow {
  shaft: LatLng[];
  head: LatLng;
  /** The way the arrowhead points (degrees clockwise from north). */
  bearing: number;
}

const M_PER_DEG = 111_320;
function metres(a: LatLng, b: LatLng): number {
  const k = Math.cos((((a.latitude + b.latitude) / 2) * Math.PI) / 180);
  return Math.hypot((b.latitude - a.latitude) * M_PER_DEG, (b.longitude - a.longitude) * M_PER_DEG * k);
}
function lerp(a: LatLng, b: LatLng, t: number): LatLng {
  return { latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t };
}

/** The vertex of `line` nearest the turn point. */
function nearestIndex(line: LatLng[], p: LatLng): number {
  let best = 0;
  let d = Infinity;
  for (let i = 0; i < line.length; i++) {
    const m = metres(line[i], p);
    if (m < d) {
      d = m;
      best = i;
    }
  }
  return best;
}

/**
 * The arrow for a turn at `turn` on the route `line` (the route drawn): `before` metres of route
 * leading in and `after` metres leading out. Null when the route doesn't pass near the turn, or
 * there's no road after it (the destination).
 */
export function turnArrowGeometry(line: LatLng[], turn: LatLng, before = TURN_ARROW_BEFORE_M, after = TURN_ARROW_AFTER_M): TurnArrow | null {
  if (line.length < 2) return null;
  const i = nearestIndex(line, turn);
  if (metres(line[i], turn) > 30 || i >= line.length - 1) return null;
  // Walk back from the turn.
  const back: LatLng[] = [line[i]];
  let left = before;
  for (let j = i; j > 0 && left > 0; j--) {
    const seg = metres(line[j - 1], line[j]);
    if (seg >= left) {
      back.unshift(lerp(line[j], line[j - 1], left / seg));
      left = 0;
    } else {
      back.unshift(line[j - 1]);
      left -= seg;
    }
  }
  // And forward out of it.
  const fwd: LatLng[] = [];
  left = after;
  for (let j = i; j < line.length - 1 && left > 0; j++) {
    const seg = metres(line[j], line[j + 1]);
    if (seg === 0) continue;
    if (seg >= left) {
      fwd.push(lerp(line[j], line[j + 1], left / seg));
      left = 0;
    } else {
      fwd.push(line[j + 1]);
      left -= seg;
    }
  }
  if (!fwd.length) return null;
  const shaft = [...back, ...fwd];
  const head = shaft[shaft.length - 1];
  const prev = shaft[shaft.length - 2];
  return { shaft, head, bearing: bearingDegrees(prev.latitude, prev.longitude, head.latitude, head.longitude) };
}

/** Whether to draw it: a real next turn, close, but not right under the driver's arrow. */
export function showTurnArrow(metersToManoeuvre: number | null, isFinalStep: boolean): boolean {
  return !isFinalStep && metersToManoeuvre != null && metersToManoeuvre <= TURN_ARROW_SHOW_WITHIN_M && metersToManoeuvre > TURN_ARROW_HIDE_WITHIN_M;
}

/** The purple street callouts: the next turns (up to three) that are still ahead. */
export const CALLOUT_TURNS = 3;

/**
 * Which steps get a callout: the next up-to-three turns from the active step, never the arrival
 * (the last step); the nearest one only while `nearestVisible` (it hides close to the arrow).
 */
export function calloutStepIndices(activeStepIndex: number, stepCount: number, nearestVisible: boolean): number[] {
  const out: number[] = [];
  for (let i = activeStepIndex; i < Math.min(stepCount - 1, activeStepIndex + CALLOUT_TURNS); i++) {
    if (i === activeStepIndex && !nearestVisible) continue;
    out.push(i);
  }
  return out;
}
