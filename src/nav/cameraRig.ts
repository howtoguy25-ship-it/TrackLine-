// M2-C exit camera rig: cruise -> approach -> onExit -> recover, driven by the road distance to the
// next close-up manoeuvre (exits, merges, splits, roundabouts, lane changes, complex turns -- the
// same set nav/approach.ts zooms for), never by a timer alone. Pure: MapScreen feeds it each matched
// fix and carries out its moves. Behind the `exitCameraRig` flag (off = the legacy approach zoom).
//
// What the map can and can't take. @rnmapbox/maps camera moves carry centre, zoom, pitch, heading and
// padding. They have NO field of view and NO camera height (Mapbox derives the camera's height from
// zoom + pitch, and its FOV is fixed). So `fov` and `height` are part of every rig pose -- tested,
// and ready for a renderer that accepts them -- but nothing sends them to the map today.
// `yaw` is applied as an offset on the camera heading; `lateral` as left/right padding.
import { motion } from "@/ui/motion-tokens";
import type { LatLng } from "@/utils/polyline";
import type { RouteStep } from "@/services/directions";
import { approachTriggerMeters, shouldZoomFor } from "@/nav/manoeuvre";
import { bearingBetween, kindOfStep, metersBetween, nextManoeuvre, roadAfterSplit } from "@/nav/approach";

export type RigState = "cruise" | "approach" | "onExit" | "recover";
export type TurnSide = "left" | "right";

export interface RigPose {
  pitch: number;
  /** Mapbox zoom (see RIG_ZOOM_TO_CAMERA for the app's camera scale). */
  zoom: number;
  /** Degrees added to the road bearing: + looks right, - looks left. */
  yaw: number;
  /** Vertical field of view, degrees. Not applied by the map (see above). */
  fov: number;
  /** Camera height. Not applied by the map (see above). */
  height: number;
  /** Share of the screen width padded on the turn side, so the arrow moves away from it. */
  lateral: number;
}

/** The targets exactly as specified (yaw as a magnitude; the sign comes from the turn side). */
export const RIG_TARGETS: Record<"cruise" | "approach" | "onExit", Omit<RigPose, "yaw"> & { yawMagnitude: number }> = {
  cruise: { pitch: 55, zoom: 17.5, yawMagnitude: 0, fov: 55, height: 2.4, lateral: 0 },
  approach: { pitch: 44, zoom: 16.8, yawMagnitude: 18, fov: 62, height: 2.8, lateral: 0.12 },
  onExit: { pitch: 40, zoom: 16.4, yawMagnitude: 22, fov: 64, height: 3.0, lateral: 0.15 },
};
/** Reduce Motion: pitch, zoom and yaw still move; the field of view stays at this. */
export const REDUCE_MOTION_FOV = 55;
/**
 * The spec's zooms are taken as Mapbox zooms. The app's camera calls use the Google scale, one
 * higher (map-v2/geo.ts), so a rig zoom is sent as zoom + this.
 */
export const RIG_ZOOM_TO_CAMERA = 1;

/** onExit starts this far before the split (the exit lane has opened by then)... */
export const ON_EXIT_BEFORE_M = 60;
/** ...and hands over to recover this far after it, once the car is on the exit road. */
export const ON_EXIT_AFTER_M = 120;

/** How long each move takes: existing motion tokens, plus the specified 3 s recover. */
export const RIG_MOVE_MS = {
  approach: motion.camera.long,
  onExit: motion.camera.recentre,
  recover: motion.camera.recover,
  cruise: motion.camera.recentre,
} as const;

export interface RigMemory {
  state: RigState;
  stepIndex: number | null;
  side: TurnSide | null;
  enteredAtMs: number;
}
export const INITIAL_RIG: RigMemory = { state: "cruise", stepIndex: null, side: null, enteredAtMs: 0 };

export interface RigTick {
  nowMs: number;
  speedKmh: number | null;
  /** The next close-up manoeuvre ahead (or just passed): its step, turn side, and road distance (negative once past). */
  next: { stepIndex: number; side: TurnSide | null; metersTo: number } | null;
}

export type RigEvent = ({ type: "tick" } & RigTick) | { type: "reset"; nowMs: number } | { type: "resumed"; nowMs: number };

export interface RigMove {
  state: RigState;
  pose: RigPose;
  durationMs: number;
}

/** The pose for a state. Recover aims at cruise. */
export function rigPose(state: RigState, side: TurnSide | null, reduceMotion = false): RigPose {
  const t = RIG_TARGETS[state === "recover" ? "cruise" : state];
  const sign = side === "right" ? 1 : side === "left" ? -1 : 0;
  return {
    pitch: t.pitch,
    zoom: t.zoom,
    yaw: sign * t.yawMagnitude || 0,
    fov: reduceMotion ? REDUCE_MOTION_FOV : t.fov,
    height: t.height,
    lateral: sign === 0 ? 0 : t.lateral,
  };
}

function enter(mem: RigMemory, state: RigState, nowMs: number, stepIndex: number | null, side: TurnSide | null, reduceMotion: boolean): { mem: RigMemory; move: RigMove } {
  const next: RigMemory = { state, stepIndex, side, enteredAtMs: nowMs };
  // Recover turns back towards the side it came from, so it animates from there (no snap).
  return { mem: next, move: { state, pose: rigPose(state, side, reduceMotion), durationMs: RIG_MOVE_MS[state] } };
}

/** The phase a manoeuvre at this road distance asks for. */
export function phaseFor(metersTo: number, speedKmh: number | null): "approach" | "onExit" | "past" | "far" {
  if (metersTo < -ON_EXIT_AFTER_M) return "past";
  if (metersTo <= ON_EXIT_BEFORE_M) return "onExit";
  if (metersTo <= approachTriggerMeters(speedKmh)) return "approach";
  return "far";
}

export function reduceRig(mem: RigMemory, event: RigEvent, reduceMotion = false): { mem: RigMemory; move: RigMove | null } {
  if (event.type === "reset") return { mem: { ...INITIAL_RIG, enteredAtMs: event.nowMs }, move: null };
  if (event.type === "resumed") {
    if (mem.state === "cruise") return { mem, move: null };
    return enter(mem, "recover", event.nowMs, mem.stepIndex, mem.side, reduceMotion);
  }
  const { nowMs, next, speedKmh } = event;
  const phase = next ? phaseFor(next.metersTo, speedKmh) : "far";
  const sameManoeuvre = next !== null && next.stepIndex === mem.stepIndex;

  switch (mem.state) {
    case "cruise":
    case "recover": {
      // A manoeuvre that's already been driven through never re-triggers.
      const fresh = next !== null && !(mem.state === "recover" && sameManoeuvre);
      if (fresh && phase === "approach") return enter(mem, "approach", nowMs, next!.stepIndex, next!.side, reduceMotion);
      if (fresh && phase === "onExit") return enter(mem, "onExit", nowMs, next!.stepIndex, next!.side, reduceMotion);
      // Recover hands back to cruise once its move has run AND nothing new is close.
      if (mem.state === "recover" && nowMs - mem.enteredAtMs >= RIG_MOVE_MS.recover && (phase === "far" || phase === "past" || sameManoeuvre)) {
        return { mem: { ...INITIAL_RIG, enteredAtMs: nowMs }, move: null };
      }
      return { mem, move: null };
    }
    case "approach": {
      if (!sameManoeuvre || phase === "past" || phase === "far") return enter(mem, "recover", nowMs, mem.stepIndex, mem.side, reduceMotion);
      if (phase === "onExit") return enter(mem, "onExit", nowMs, mem.stepIndex, next!.side ?? mem.side, reduceMotion);
      return { mem, move: null };
    }
    case "onExit": {
      if (!sameManoeuvre || phase === "past" || phase === "far") return enter(mem, "recover", nowMs, mem.stepIndex, mem.side, reduceMotion);
      return { mem, move: null };
    }
  }
}

// ---- turn side, from the manoeuvre's bearings ----

/** Signed change of bearing in (-180, 180]: positive turns right. */
export function bearingDelta(from: number, to: number): number {
  const d = (((to - from) % 360) + 540) % 360 - 180;
  return d === -180 ? 180 : d;
}

/** Bearing of the road coming into the split (its last ~40 m). */
function incomingBearing(line: LatLng[]): number | null {
  if (line.length < 2) return null;
  const end = line[line.length - 1];
  let i = line.length - 2;
  while (i > 0 && metersBetween(line[i], end) < 40) i--;
  return metersBetween(line[i], end) > 0.5 ? bearingBetween(line[i], end) : null;
}

/**
 * Which side the manoeuvre at the end of step j leaves to: the bearing from the split to a point
 * ~80 m down the road after it, against the bearing coming in. Not the manoeuvre's left/right label.
 */
export function turnSideOf(steps: RouteStep[], j: number, minDegrees = 1): TurnSide | null {
  const step = steps[j];
  if (!step) return null;
  const inB = incomingBearing(step.polyline);
  const after = roadAfterSplit(steps, j, 80);
  if (inB === null || after.length < 2) return null;
  const split = step.polyline[step.polyline.length - 1] ?? after[0];
  const target = after[after.length - 1];
  if (metersBetween(split, target) < 5) return null;
  const d = bearingDelta(inB, bearingBetween(split, target));
  if (Math.abs(d) < minDegrees) return null;
  return d > 0 ? "right" : "left";
}

/** The rig's view of the route: the next close-up manoeuvre, its side and road distance. */
export function rigNext(steps: RouteStep[], activeStep: number, alongMeters: number, stepEndsAlong: number[]): RigTick["next"] {
  // From the step before the active one: just past a split the guidance has already moved on to the
  // next step, but the camera stays on the exit until ON_EXIT_AFTER_M past it.
  for (let j = nextManoeuvre(steps, activeStep - 2); j !== null; j = nextManoeuvre(steps, j)) {
    if (!shouldZoomFor(kindOfStep(steps[j]))) continue;
    const metersTo = (stepEndsAlong[j] ?? Infinity) - alongMeters;
    if (metersTo < -ON_EXIT_AFTER_M) continue;
    return { stepIndex: j, side: turnSideOf(steps, j), metersTo };
  }
  return null;
}

// ---- what MapScreen sends ----

/** Left/right padding (px) for a pose: on the turn side, so the arrow moves away from it. */
export function rigLateralPadding(pose: RigPose, windowWidth: number): { left: number; right: number } {
  const px = Math.round(pose.lateral * windowWidth);
  return pose.yaw > 0 ? { left: 0, right: px } : pose.yaw < 0 ? { left: px, right: 0 } : { left: 0, right: 0 };
}

/** The camera move for a pose: heading = road bearing + yaw, zoom on the app's camera scale. */
export function rigCamera(pose: RigPose, center: LatLng, roadBearing: number): { center: LatLng; heading: number; pitch: number; zoom: number } {
  return { center, heading: (((roadBearing + pose.yaw) % 360) + 360) % 360, pitch: pose.pitch, zoom: pose.zoom + RIG_ZOOM_TO_CAMERA };
}

// ---- screen geometry, for checking the exit lane stays clear of the arrow ----

/** Mapbox's vertical field of view (radians): fixed, which is why the rig's fov isn't applied. */
export const MAPBOX_FOV_RAD = 0.6435011087932844;

/**
 * Where a ground point lands on screen for a pitched, rotated camera centred on `center` (the arrow),
 * with padding moving that centre. Same geometry as nav/navCamera's metresAheadVisible.
 */
export function projectToScreen(
  point: LatLng,
  cam: { center: LatLng; heading: number; pitch: number; zoom: number },
  screen: { width: number; height: number; padding: { top: number; right: number; bottom: number; left: number } }
): { x: number; y: number } | null {
  const k = 111_320;
  const cosLat = Math.cos((cam.center.latitude * Math.PI) / 180);
  const east = (point.longitude - cam.center.longitude) * k * cosLat;
  const north = (point.latitude - cam.center.latitude) * k;
  const h = (cam.heading * Math.PI) / 180;
  const forward = north * Math.cos(h) + east * Math.sin(h);
  const right = east * Math.cos(h) - north * Math.sin(h);
  const mapboxZoom = cam.zoom - RIG_ZOOM_TO_CAMERA;
  const mPerPx = (40075016.686 * cosLat) / (512 * 2 ** mapboxZoom);
  const F = forward / mPerPx;
  const R = right / mPerPx;
  const p = (cam.pitch * Math.PI) / 180;
  const d = (0.5 * screen.height) / Math.tan(MAPBOX_FOV_RAD / 2);
  const depth = d + F * Math.sin(p);
  if (depth <= 1) return null;
  const cx = (screen.padding.left + screen.width - screen.padding.right) / 2;
  const cy = (screen.padding.top + screen.height - screen.padding.bottom) / 2;
  return { x: cx + (R * d) / depth, y: cy - (F * Math.cos(p) * d) / depth };
}
