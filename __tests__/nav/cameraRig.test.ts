// M2-C exit camera rig: every value at each state, distance-driven transitions (never a timer
// alone), turn side from bearings, the exit road clear of the arrow in all four quadrants, and no
// snap anywhere (every move animates; recover takes 3 s).
import { describe, expect, it } from "@jest/globals";
import type { RouteStep } from "@/services/directions";
import type { LatLng } from "@/utils/polyline";
import {
  INITIAL_RIG,
  ON_EXIT_AFTER_M,
  ON_EXIT_BEFORE_M,
  REDUCE_MOTION_FOV,
  RIG_MOVE_MS,
  RIG_ZOOM_TO_CAMERA,
  bearingDelta,
  projectToScreen,
  reduceRig,
  rigCamera,
  rigLateralPadding,
  rigNext,
  rigPose,
  turnSideOf,
  type RigMemory,
  type RigMove,
  type TurnSide,
} from "@/nav/cameraRig";
import { navFollowPadding } from "@/nav/navCamera";
import { motion } from "@/ui/motion-tokens";

describe("rig values at each state (exact)", () => {
  it("cruise: pitch 55, zoom 17.5, yaw 0, fov 55, height 2.4", () => {
    for (const side of ["left", "right", null] as const) {
      expect(rigPose("cruise", side)).toEqual({ pitch: 55, zoom: 17.5, yaw: 0, fov: 55, height: 2.4, lateral: 0 });
    }
  });
  it("approach: pitch 44, zoom 16.8, yaw ±18 toward the turn, fov 62, height 2.8", () => {
    expect(rigPose("approach", "right")).toEqual({ pitch: 44, zoom: 16.8, yaw: 18, fov: 62, height: 2.8, lateral: 0.12 });
    expect(rigPose("approach", "left")).toEqual({ pitch: 44, zoom: 16.8, yaw: -18, fov: 62, height: 2.8, lateral: 0.12 });
  });
  it("onExit: pitch 40, zoom 16.4, yaw ±22, fov 64, height 3.0", () => {
    expect(rigPose("onExit", "right")).toEqual({ pitch: 40, zoom: 16.4, yaw: 22, fov: 64, height: 3.0, lateral: 0.15 });
    expect(rigPose("onExit", "left")).toEqual({ pitch: 40, zoom: 16.4, yaw: -22, fov: 64, height: 3.0, lateral: 0.15 });
  });
  it("recover aims back at cruise", () => {
    expect(rigPose("recover", "right")).toEqual(rigPose("cruise", null));
  });
  it("no known side: no yaw and no lateral shift (never a guess)", () => {
    expect(rigPose("onExit", null)).toMatchObject({ yaw: 0, lateral: 0, pitch: 40, zoom: 16.4 });
  });
  it("Reduce Motion: pitch, zoom and yaw still change; fov holds at 55", () => {
    for (const s of ["cruise", "approach", "onExit", "recover"] as const) {
      const rm = rigPose(s, "right", true);
      const normal = rigPose(s, "right");
      expect(rm.fov).toBe(REDUCE_MOTION_FOV);
      expect({ pitch: rm.pitch, zoom: rm.zoom, yaw: rm.yaw }).toEqual({ pitch: normal.pitch, zoom: normal.zoom, yaw: normal.yaw });
    }
    expect(REDUCE_MOTION_FOV).toBe(55);
  });
  it("camera call: heading = road bearing + yaw (wrapped), zoom on the app's camera scale", () => {
    expect(rigCamera(rigPose("onExit", "left"), { latitude: 0, longitude: 0 }, 10)).toMatchObject({ heading: 348, pitch: 40, zoom: 16.4 + RIG_ZOOM_TO_CAMERA });
    expect(rigCamera(rigPose("approach", "right"), { latitude: 0, longitude: 0 }, 350).heading).toBe(8);
  });
  it("moves use the shared motion tokens; recover is 3 s", () => {
    expect(RIG_MOVE_MS).toEqual({ approach: motion.camera.long, onExit: motion.camera.recentre, recover: 3000, cruise: motion.camera.recentre });
    expect(motion.camera.recover).toBe(3000);
  });
});

describe("transitions are driven by distance to the manoeuvre", () => {
  const drive = (points: { t: number; d: number | null; step?: number; side?: TurnSide | null; v?: number }[], start: RigMemory = INITIAL_RIG) => {
    let mem = start;
    const log: { t: number; state: string; move: RigMove | null }[] = [];
    for (const p of points) {
      const out = reduceRig(mem, { type: "tick", nowMs: p.t, speedKmh: p.v ?? 60, next: p.d === null ? null : { stepIndex: p.step ?? 4, side: p.side === undefined ? "right" : p.side, metersTo: p.d } });
      mem = out.mem;
      log.push({ t: p.t, state: mem.state, move: out.move });
    }
    return log;
  };

  it("cruise -> approach (trigger distance) -> onExit (60 m before) -> recover (120 m after) -> cruise", () => {
    const log = drive([
      { t: 0, d: 400 },
      { t: 1000, d: 199 },
      { t: 2000, d: 100 },
      { t: 3000, d: ON_EXIT_BEFORE_M },
      { t: 4000, d: 0 },
      { t: 5000, d: -ON_EXIT_AFTER_M },
      { t: 6000, d: -ON_EXIT_AFTER_M - 1 },
      { t: 8000, d: null },
      { t: 9000, d: null },
    ]);
    expect(log.map((l) => l.state)).toEqual(["cruise", "approach", "approach", "onExit", "onExit", "onExit", "recover", "recover", "cruise"]);
  });
  it("above 90 km/h the approach starts at 400 m", () => {
    expect(drive([{ t: 0, d: 399, v: 100 }])[0].state).toBe("approach");
    expect(drive([{ t: 0, d: 399, v: 60 }])[0].state).toBe("cruise");
  });
  it("time alone never moves it: parked 10 minutes 150 m before an exit stays in approach", () => {
    const log = drive(Array.from({ length: 60 }, (_, i) => ({ t: i * 10_000, d: 150 })));
    expect(new Set(log.map((l) => l.state))).toEqual(new Set(["approach"]));
  });
  it("recover hands back to cruise only after its 3 s move AND with nothing close", () => {
    const after = drive([{ t: 0, d: 30 }, { t: 1000, d: -200 }]);
    expect(after[1].state).toBe("recover");
    const mem: RigMemory = { state: "recover", stepIndex: 4, side: "right", enteredAtMs: 1000 };
    expect(drive([{ t: 3999, d: null }], mem)[0].state).toBe("recover");
    expect(drive([{ t: 4000, d: null }], mem)[0].state).toBe("cruise");
  });
  it("a new manoeuvre close by during recover goes straight to approach (city runs of turns)", () => {
    const mem: RigMemory = { state: "recover", stepIndex: 4, side: "right", enteredAtMs: 0 };
    expect(drive([{ t: 500, d: 150, step: 6, side: "left" }], mem)[0]).toMatchObject({ state: "approach" });
  });
  it("the manoeuvre just driven through never re-triggers during recover", () => {
    const mem: RigMemory = { state: "recover", stepIndex: 4, side: "right", enteredAtMs: 0 };
    expect(drive([{ t: 500, d: 50, step: 4 }], mem)[0].state).toBe("recover");
  });
  it("a reroute (the manoeuvre is gone) recovers instead of staying zoomed", () => {
    const log = drive([{ t: 0, d: 100 }, { t: 1000, d: 900, step: 9 }]);
    expect(log[1].state).toBe("recover");
  });
  it("no snap: every state change is an animated move; recover animates over 3 s from where it was", () => {
    const log = drive([{ t: 0, d: 150 }, { t: 1000, d: 30 }, { t: 2000, d: -200 }]);
    const moves = log.map((l) => l.move).filter((m): m is RigMove => !!m);
    expect(moves.map((m) => m.state)).toEqual(["approach", "onExit", "recover"]);
    for (const m of moves) expect(m.durationMs).toBeGreaterThan(0);
    expect(moves[2]).toMatchObject({ durationMs: 3000, pose: rigPose("cruise", null) });
  });
  it("coming back to the app mid-exit recovers (animated), and a pan resets without moving the camera", () => {
    const mem: RigMemory = { state: "onExit", stepIndex: 4, side: "left", enteredAtMs: 0 };
    expect(reduceRig(mem, { type: "resumed", nowMs: 10 }).move).toMatchObject({ state: "recover", durationMs: 3000 });
    expect(reduceRig(mem, { type: "reset", nowMs: 10 })).toEqual({ mem: { ...INITIAL_RIG, enteredAtMs: 10 }, move: null });
  });
});

// ---- geometry helpers for synthetic routes ----
const M = 111_320;
function offset(p: LatLng, bearingDeg: number, metres: number): LatLng {
  const b = (bearingDeg * Math.PI) / 180;
  return { latitude: p.latitude + (metres * Math.cos(b)) / M, longitude: p.longitude + (metres * Math.sin(b)) / (M * Math.cos((p.latitude * Math.PI) / 180)) };
}
function line(from: LatLng, bearing: number, metres: number, every = 10): LatLng[] {
  return Array.from({ length: Math.floor(metres / every) + 1 }, (_, i) => offset(from, bearing, i * every));
}
const step = (polyline: LatLng[], maneuverKind: RouteStep["maneuverKind"]): RouteStep =>
  ({ polyline, endLocation: polyline[polyline.length - 1], maneuverKind, maneuver: undefined, instructions: "", distanceMeters: 0, durationSeconds: 0 }) as unknown as RouteStep;

/** A road on `bearing` reaching a split, then an exit ramp leaving `side` at 25°. */
function exitRoute(bearing: number, side: TurnSide, start: LatLng = { latitude: -33.9, longitude: 151.0 }) {
  const approachRoad = line(start, bearing, 600);
  const split = approachRoad[approachRoad.length - 1];
  const rampBearing = bearing + (side === "right" ? 25 : -25);
  const ramp = line(split, rampBearing, 300);
  const steps = [step(approachRoad, "exit"), step(ramp, "continue"), step(line(ramp[ramp.length - 1], rampBearing, 200), "continue")];
  return { steps, split, rampBearing, approachRoad };
}

describe("turn side comes from the manoeuvre's bearings", () => {
  it("bearingDelta is signed and wraps", () => {
    expect(bearingDelta(350, 10)).toBe(20);
    expect(bearingDelta(10, 350)).toBe(-20);
    expect(bearingDelta(0, 180)).toBe(180);
  });
  it.each([45, 135, 225, 315, 0, 90, 180, 270])("road bearing %p°: right and left exits are told apart", (b) => {
    expect(turnSideOf(exitRoute(b, "right").steps, 0)).toBe("right");
    expect(turnSideOf(exitRoute(b, "left").steps, 0)).toBe("left");
  });
  it("straight on is no side (no guess)", () => {
    const start = { latitude: -33.9, longitude: 151 };
    const road = line(start, 30, 400);
    const steps = [step(road, "exit"), step(line(road[road.length - 1], 30, 300), "continue")];
    expect(turnSideOf(steps, 0)).toBeNull();
  });
  it("rigNext finds the close-up manoeuvre, its side and road distance, and keeps it until 120 m past", () => {
    const { steps } = exitRoute(90, "left");
    const ends = [600, 900, 1100];
    expect(rigNext(steps, 0, 450, ends)).toEqual({ stepIndex: 0, side: "left", metersTo: 150 });
    // Just past the split the guidance is on step 1, but the rig stays on the exit.
    expect(rigNext(steps, 1, 650, ends)).toMatchObject({ stepIndex: 0, metersTo: -50 });
    expect(rigNext(steps, 1, 721, ends)).toBeNull();
  });
});

describe("the exit road stays clear of the arrow and in frame, all four quadrants", () => {
  const screen = { width: 390, height: 844 };
  /** The arrow is 44 pt; keep 4 pt of air around it. */
  const ARROW_HALF = 22 + 4;
  // Car positions in each state: approach from its 200 m trigger down to onExit's 60 m; onExit
  // from 60 m down to 30 m before the split. Closer than that see the next test.
  const OUT = { approach: [200, 150, 100, 61], onExit: [60, 45, 30] } as const;
  const cases = [45, 135, 225, 315].flatMap((b) =>
    (["left", "right"] as const).flatMap((side) => (["approach", "onExit"] as const).flatMap((state) => OUT[state].map((metersOut) => ({ b, side, state, metersOut }))))
  );

  it.each(cases)("bearing $b°, $side exit, $state, $metersOut m before the split", ({ b, side, state, metersOut }) => {
    const { split, rampBearing, approachRoad } = exitRoute(b, side);
    const car = offset(split, b + 180, metersOut);
    const pose = rigPose(state, side);
    const cam = rigCamera(pose, car, b);
    const lateral = rigLateralPadding(pose, screen.width);
    const padding = { ...navFollowPadding(screen.height), ...lateral };
    const arrow = projectToScreen(car, cam, { ...screen, padding })!;
    // The exit road ahead: the split and the first 150 m of the ramp.
    const exitRoad = line(split, rampBearing, 150);
    for (const p of exitRoad) {
      const s = projectToScreen(p, cam, { ...screen, padding })!;
      expect(s).not.toBeNull();
      // In frame...
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(screen.width);
      expect(s.y).toBeGreaterThanOrEqual(0);
      // ...and not under the arrow.
      const under = Math.abs(s.x - arrow.x) < ARROW_HALF && Math.abs(s.y - arrow.y) < ARROW_HALF;
      expect({ p: [Math.round(s.x), Math.round(s.y)], under }).toMatchObject({ under: false });
    }
    // The arrow moved away from the turn side, so the exit side of the screen has the room.
    const middle = screen.width / 2;
    if (side === "right") expect(arrow.x).toBeLessThan(middle);
    else expect(arrow.x).toBeGreaterThan(middle);
    // The approach road behind the car is ignored; the one ahead of it heads up the screen.
    const ahead = projectToScreen(approachRoad[approachRoad.length - 2], cam, { ...screen, padding })!;
    expect(ahead.y).toBeLessThan(arrow.y);
  });
});

describe("known limit: the last ~25 m before the split", () => {
  it("the split itself is under the arrow from 25 m out (0.75 m per point at zoom 16.4; padding moves car and road together)", () => {
    const { split, rampBearing } = exitRoute(45, "right");
    const car = offset(split, 225, 25);
    const pose = rigPose("onExit", "right");
    const cam = rigCamera(pose, car, 45);
    const padding = { ...navFollowPadding(844), ...rigLateralPadding(pose, 390) };
    const a = projectToScreen(car, cam, { width: 390, height: 844, padding })!;
    const s = projectToScreen(offset(split, rampBearing, 0), cam, { width: 390, height: 844, padding })!;
    expect(Math.abs(s.y - a.y)).toBeLessThan(26);
  });
});
