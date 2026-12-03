// Waze-match 4 §1: the "real life" view by default. Every path -- launch, resume, Go now,
// Re-centre, end of navigation, closing a sheet, picking a view -- goes through
// CameraController.default(), and lands on the same camera: heading-up, 50° lean, the arrow at
// 75% of the screen, 400-600 m of road ahead (speed-based while driving).
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { CameraController, type DefaultContext, type DefaultReason } from "@/map-v2/cameraController";
import type { CameraLike } from "@/map-v2/geo";
import { DEFAULT_ARROW_FRACTION, arrowScreenY, homeArrowTargetY, homeMapPadding } from "@/map/homeMapLogic";
import { NAV_ARROW_FRACTION, metresAheadVisible, navFollowPadding } from "@/nav/navCamera";

const HERE = { latitude: -33.91284, longitude: 151.0426 };

function rig(ctx: Partial<DefaultContext> = {}) {
  const moves: { camera: Partial<CameraLike>; duration?: number }[] = [];
  const target = {
    animateCamera: (camera: Partial<CameraLike>, o?: { duration?: number }) => moves.push({ camera, duration: o?.duration }),
    animateToRegion: () => {},
    fitToCoordinates: () => {},
  };
  const c = new CameraController({ current: target });
  const state: DefaultContext = { at: HERE, heading: 72, viewMode: "headingUp3d", speedKmh: 0, screenHeight: 844, ...ctx };
  c.setDefaultContext(() => state);
  return { c, moves, state };
}

const ahead = (p: CameraLike, h = 844) => metresAheadVisible(p.zoom, p.pitch, h, p.center.latitude, NAV_ARROW_FRACTION);

describe("one default view for every path", () => {
  const homePaths: DefaultReason[] = ["launch", "resume", "follow", "recentre", "sheetClose", "endNav"];
  it.each(homePaths)("home, after %s: heading-up, 50°, 400-600 m ahead", (reason) => {
    const { c, moves } = rig();
    const pose = c.default(reason);
    expect(pose).not.toBeNull();
    expect(moves).toHaveLength(1);
    expect(moves[0].camera).toEqual(pose);
    expect(pose).toMatchObject({ center: HERE, heading: 72, pitch: 50 });
    const m = ahead(pose!);
    expect(m).toBeGreaterThanOrEqual(400);
    expect(m).toBeLessThanOrEqual(600);
    expect(c.state).toBe("FOLLOW");
    expect(c.lastDefault?.reason).toBe(reason);
  });

  it.each([0, 30, 60, 90, 110])("driving at %i km/h (Go now / Re-centre / view change): 50°, speed-based 360-660 m ahead", (kmh) => {
    for (const reason of ["goNow", "recentre", "viewChange"] as DefaultReason[]) {
      const { c } = rig({ speedKmh: kmh, heading: 181 });
      c.setMode("NAV_FOLLOW", true);
      const pose = c.default(reason)!;
      expect(pose).toMatchObject({ heading: 181, pitch: 50 });
      const m = ahead(pose);
      // Quarter-zoom steps land within ~10% of the 400 / 500 / 600 m bands.
      expect(m).toBeGreaterThanOrEqual(360);
      expect(m).toBeLessThanOrEqual(660);
      expect(c.state).toBe("NAV_FOLLOW");
    }
  });

  it("faster driving shows more road ahead (400 → 500 → 600 m bands)", () => {
    const z = (kmh: number) => {
      const { c } = rig({ speedKmh: kmh });
      c.setMode("NAV_FOLLOW", true);
      return ahead(c.default("recentre")!);
    };
    expect(z(30)).toBeLessThan(z(60));
    expect(z(60)).toBeLessThan(z(100));
  });

  it("home and driving (stopped) are the same camera", () => {
    const home = rig().c.default("recentre")!;
    const d = rig({ speedKmh: 0 });
    d.c.setMode("NAV_FOLLOW", true);
    expect(d.c.default("goNow")).toEqual(home);
  });

  it("Re-centre / sheet close / end of drive leave FREE; launch / resume / follow never undo a pan", () => {
    for (const reason of ["recentre", "sheetClose", "endNav"] as DefaultReason[]) {
      const { c, moves } = rig();
      c.gesture();
      expect(c.default(reason)).not.toBeNull();
      expect(c.state).toBe("FOLLOW");
      expect(moves).toHaveLength(1);
    }
    for (const reason of ["launch", "resume", "follow"] as DefaultReason[]) {
      const { c, moves } = rig();
      c.gesture();
      expect(c.default(reason)).toBeNull();
      expect(c.state).toBe("FREE");
      expect(moves).toHaveLength(0);
    }
  });

  it("the driver's saved view mode is kept: north-up faces north flat, overhead 2D is flat", () => {
    expect(rig({ viewMode: "northUp" }).c.default("recentre")).toMatchObject({ heading: 0, pitch: 0 });
    expect(rig({ viewMode: "overhead2d" }).c.default("recentre")).toMatchObject({ heading: 72, pitch: 0 });
  });

  it("no fix: nothing moves (and the caller waits for one)", () => {
    const { c, moves } = rig({ at: null });
    expect(c.default("endNav")).toBeNull();
    expect(moves).toHaveLength(0);
  });
});

describe("the arrow at 75%", () => {
  it("driving: the padding puts the arrow at exactly 75% of the screen on every phone", () => {
    expect(NAV_ARROW_FRACTION).toBe(0.75);
    for (const h of [667, 844, 932]) expect(arrowScreenY(h, navFollowPadding(h)) / h).toBeCloseTo(0.75, 2);
  });
  it("home: 75%, or just above the street pill where 75% would sit on it", () => {
    expect(DEFAULT_ARROW_FRACTION).toBe(NAV_ARROW_FRACTION);
    // Real phones: map = screen minus the 50 pt banner and the bottom inset.
    for (const [h, mapH] of [[667, 617], [844, 760], [852, 768], [932, 848]]) {
      const target = homeArrowTargetY(mapH, 81, 1, h);
      const y = arrowScreenY(mapH, homeMapPadding(mapH, 81, h, target));
      expect(y / h).toBeGreaterThan(0.68);
      expect(y / h).toBeLessThanOrEqual(0.7501);
    }
    expect(homeArrowTargetY(1000, 81, 1, 1000)).toBe(750); // room below 75%: exactly 75%
  });
});

describe("wiring: MapScreen sends every path through default()", () => {
  const src = readFileSync("src/screens/MapScreen.tsx", "utf8");
  it.each(["launch", "resume", "follow", "goNow", "recentre", "sheetClose", "endNav", "viewChange"])("%s", (r) => {
    expect(src).toContain(`camera.default("${r}"`);
  });
  it("no hand-built default pose is left", () => {
    expect(src).not.toMatch(/homeDefaultPose\(|homeCameraAfterDrive\(/);
    expect(src).toMatch(/camera\.setDefaultContext\(/);
  });
});
