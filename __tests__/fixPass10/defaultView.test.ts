// Fix pass 10 §1 / fix pass 9 §7: ONE default view (heading-up, 45° lean, zoom 19, the driving camera when stopped) used by
// launch, resume, Re-centre, the compass, closing a place page and the end of a drive; saved view
// modes; no camera write during a pinch (fix pass 10 §4).
import * as fs from "fs";
import * as path from "path";
import { describe, expect, it } from "@jest/globals";
import {
  clampPitch,
  clampZoom,
  compassNextMode,
  DEFAULT_PITCH,
  HOME_ZOOM,
  homeDefaultPose,
  MAX_PITCH,
  MAX_ZOOM,
  MIN_ZOOM,
  settingsForViewMode,
  VIEW_MODE_LABEL,
  viewModeOf,
  type ViewMode,
} from "@/map/viewMode";
import { homeCameraAfterDrive } from "@/nav/endDrive";
import { tiltWritePolicy } from "@/map/tiltCurve";

const HERE = { latitude: -33.8688, longitude: 151.2093 };

describe("the default view", () => {
  it("is heading-up, leaning 50°, at zoom 19.5 (the low driving camera, Waze-match 4 §1)", () => {
    expect(homeDefaultPose(HERE, 72, "headingUp3d")).toEqual({ center: HERE, heading: 72, pitch: 50, zoom: 19.5 });
    expect(DEFAULT_PITCH).toBe(50);
    expect(HOME_ZOOM).toBe(19.5);
  });
  it("north-up faces north and lies flat; overhead 2D follows the heading flat", () => {
    expect(homeDefaultPose(HERE, 72, "northUp")).toMatchObject({ heading: 0, pitch: 0, zoom: 19.5 });
    expect(homeDefaultPose(HERE, 72, "overhead2d")).toMatchObject({ heading: 72, pitch: 0, zoom: 19.5 });
  });
  it("headings are normalised (the arrow always points along the heading)", () => {
    expect(homeDefaultPose(HERE, -90, "headingUp3d").heading).toBe(270);
    expect(homeDefaultPose(HERE, 450, "headingUp3d").heading).toBe(90);
  });
  it("the end of a drive lands on exactly the same view as launch / Re-centre", () => {
    for (const m of ["headingUp3d", "northUp", "overhead2d"] as ViewMode[]) {
      expect(homeCameraAfterDrive(HERE, 130, m)).toEqual(homeDefaultPose(HERE, 130, m));
    }
    expect(homeCameraAfterDrive(HERE, 130, false)).toEqual(homeDefaultPose(HERE, 130, "headingUp3d"));
    expect(homeCameraAfterDrive(null, 130, "headingUp3d")).toBeNull();
  });
});

describe("view modes are saved", () => {
  it("round-trip through settings", () => {
    for (const m of ["headingUp3d", "northUp", "overhead2d"] as ViewMode[]) {
      expect(viewModeOf({ ...settingsForViewMode(m) })).toBe(m);
    }
    // A satellite 3D style is still heading-up 3D.
    expect(viewModeOf({ defaultMapViewStyle: "satellite3d", keepNorthUp: false })).toBe("headingUp3d");
  });
  it("labels", () => {
    expect(Object.values(VIEW_MODE_LABEL)).toEqual(["Heading-up 3D", "North-up", "Overhead 2D"]);
  });
  it("the compass flips heading-up <-> north-up and returns to the 3D / 2D you had", () => {
    expect(compassNextMode("headingUp3d", "headingUp3d")).toBe("northUp");
    expect(compassNextMode("northUp", "overhead2d")).toBe("overhead2d");
    expect(compassNextMode("northUp", "headingUp3d")).toBe("headingUp3d");
    expect(compassNextMode("northUp", "northUp")).toBe("headingUp3d");
  });
});

describe("limits", () => {
  it("pitch never past 60° (no empty sky); zoom only z3–z20", () => {
    expect(MAX_PITCH).toBe(60);
    expect(clampPitch(85)).toBe(60);
    expect(clampPitch(-5)).toBe(0);
    expect(clampPitch(Number.NaN)).toBe(50);
    expect([MIN_ZOOM, MAX_ZOOM]).toEqual([3, 20]);
    expect(clampZoom(1)).toBe(3);
    expect(clampZoom(22)).toBe(20);
    expect(clampZoom(10.2)).toBe(10.2);
  });
});

describe("pinch replay: no camera writes during a gesture or for 1 s after", () => {
  // A 5 s pinch z17 -> z10 -> back, as camera-changed events every 16 ms, then the finger lifts.
  it("only one write, after the quiet second", () => {
    const quietMs = 1000;
    let lastGestureAtMs = 0;
    const writes: number[] = [];
    let t = 0;
    for (; t <= 5000; t += 16) {
      const p = tiltWritePolicy({ gesture: true, atRest: false, nowMs: t, lastGestureAtMs, quietMs });
      expect(p).toBe("watch");
      lastGestureAtMs = t;
    }
    // Momentum frames after the lift: not at rest -> nothing.
    for (let m = t; m < t + 400; m += 16) {
      expect(tiltWritePolicy({ gesture: false, atRest: false, nowMs: m, lastGestureAtMs, quietMs })).toBe("skip");
    }
    // At rest 500 ms after: still waiting.
    expect(tiltWritePolicy({ gesture: false, atRest: true, nowMs: lastGestureAtMs + 500, lastGestureAtMs, quietMs })).toBe("wait");
    // The timer fires a second after the lift: the one eased write.
    const p = tiltWritePolicy({ gesture: false, atRest: true, nowMs: lastGestureAtMs + 1000, lastGestureAtMs, quietMs });
    if (p === "apply") writes.push(lastGestureAtMs + 1000);
    expect(writes).toEqual([lastGestureAtMs + 1000]);
  });
});

describe("wiring", () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, "../..", p), "utf8");
  const map = read("src/screens/MapScreen.tsx");
  const tlm = read("src/map-v2/TrackLineMap.tsx");
  it("every camera reset goes through CameraController.default() (launch cache, first fix, Re-centre, resume, place page, end of drive, Go now)", () => {
    for (const r of ["launch", "resume", "follow", "recentre", "sheetClose", "endNav", "goNow", "viewChange"]) expect(map).toContain(`camera.default("${r}"`);
    // Nothing builds a home pose by hand any more.
    expect(map).not.toMatch(/homeDefaultPose\(|homeCameraAfterDrive\(/);
    // No hard-coded home pitch / zoom left behind.
    expect(map).not.toMatch(/DEFAULT_IDLE_PITCH/);
    expect(map).toMatch(/initialZoom=\{HOME_FOLLOW_ZOOM\}/);
    expect(map).toMatch(/initialPitch=\{viewPitch\(viewMode\)\}/);
  });
  it("resume puts the default view back while following", () => {
    expect(map).toMatch(/AppState\.addEventListener\("change"/);
  });
  it("the heading timer can't undo a compass tap (refs flip before the re-render)", () => {
    expect(map).toMatch(/if \(northUpRef\.current\) return;/);
    expect(map).toMatch(/viewModeRef\.current = m;\s*northUpRef\.current = m === "northUp";/);
  });
  it("the compass says what it did, and rings when north-up", () => {
    expect(map).toMatch(/setNavToast\(VIEW_MODE_LABEL\[next\]\)/);
    expect(map).toMatch(/compassNorthUp=\{northUp\}/);
    expect(read("src/components/HomeMapControls.tsx")).toMatch(/testID="home-compass-toast"/);
  });
  it("the driving Re-centre is a solid round button", () => {
    expect(read("src/components/NavMapControls.tsx")).toMatch(/<FloatingButton tone="recenter"[^>]*testID="nav-recenter"/);
  });
  it("the map never writes the lean mid-gesture, and zoom is clamped to z3–z20 by the app", () => {
    expect(tlm).toMatch(/tiltWritePolicy\(/);
    expect(tlm).toMatch(/GESTURE_QUIET_MS = 1000/);
    // Fix pass 10 §6 recording: Camera zoom bounds froze the iOS map; the app clamps instead.
    const at = tlm.indexOf("<Camera\n");
    expect(at).toBeGreaterThan(0);
    const cameraEl = tlm.slice(at, tlm.indexOf("/>", at));
    expect(cameraEl).toMatch(/defaultSettings=/);
    expect(cameraEl).not.toMatch(/minZoomLevel=|maxZoomLevel=/);
    expect(tlm).toMatch(/zoom: clampZoom\(camera\.zoom\)/);
  });
  it("tiles are prefetched and style changes fade", () => {
    const style = read("src/map-v2/styles/buildStyle.ts");
    expect(style).toMatch(/"prefetch-zoom-delta": 4/);
    expect(style).toMatch(/transition: \{ duration: 300/);
  });
});
