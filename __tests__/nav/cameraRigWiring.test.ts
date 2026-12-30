// M2-C wiring: the exit camera rig is behind `exitCameraRig` (off by default); with it off every
// legacy camera path (approach zoom-in / restore, speed zoom, chase pose) runs exactly as before.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { CameraController, type DefaultContext } from "@/map-v2/cameraController";
import { EMPTY_CONFIG } from "@/remote/appConfig";
import { isSwapOn } from "@/remote/swapFlags";
import { navFollowPose } from "@/nav/navCamera";

const MAP = readFileSync("src/screens/MapScreen.tsx", "utf8");

describe("exit camera rig wiring", () => {
  it("is off by default", () => {
    expect(isSwapOn(EMPTY_CONFIG, "exitCameraRig", { uid: "u", country: "AU" })).toBe(false);
    expect(MAP).toMatch(/const rigOn = useSwapFlag\("exitCameraRig"\);/);
  });
  it("legacy approach camera moves run only with the rig off", () => {
    expect(MAP).toMatch(/if \(cam\.followTilt && zoomAllowed && !rigOnRef\.current\) \{/);
    expect(MAP).toMatch(/if \(cam\.followTilt && cam\.currentLatLng && !rigOnRef\.current\) \{/);
    expect(MAP).toMatch(/\/\/ The exit camera rig sets its own zoom per state\.\s*rigOn\s*\) \{\s*appliedSpeedZoomRef\.current = null;/);
  });
  it("the rig steps on the approach machine's own events and moves only through camera.move", () => {
    expect(MAP).toMatch(/next: rigNext\(event\.steps, event\.activeStepIndex, event\.alongMeters, event\.stepEndsAlong\)/);
    expect(MAP).toMatch(/camera\.move\("navFollow", rigCamera\(out\.move\.pose, cam\.currentLatLng, navBearingRef\.current\), \{ duration: out\.move\.durationMs \}\)/);
    expect(MAP).toMatch(/funnelStep\("exitCameraRig", "camera_state_changed", \{ from, to: out\.mem\.state \}\)/);
  });
  it("lateral padding is added to the driving padding only with the rig on", () => {
    expect(MAP).toMatch(/\{ \.\.\.navFollowPadding\(windowHeight, liveViewReserved\), \.\.\.\(rigOn \? rigLateral : \{\}\) \}/);
  });

  it("CameraController: the driving default uses the override while navigating, and falls back when it returns null", () => {
    const moves: unknown[] = [];
    const target = { current: { animateCamera: (c: unknown) => moves.push(c), animateToRegion: () => {}, fitToCoordinates: () => {} } };
    const c = new CameraController(target);
    const ctx: DefaultContext = { at: { latitude: -33.9, longitude: 151 }, heading: 90, viewMode: "headingUp3d", speedKmh: 60, screenHeight: 844 };
    c.setDefaultContext(() => ctx);
    c.setMode("NAV_FOLLOW", true);
    const rigPose = { center: ctx.at!, heading: 108, pitch: 44, zoom: 17.8 };
    c.setNavPoseOverride(() => rigPose);
    expect(c.default("recentre")).toEqual(rigPose);
    c.setNavPoseOverride(() => null);
    expect(c.default("recentre")).toEqual(navFollowPose(ctx.at!, 90, 60, false, 844));
    c.setNavPoseOverride(null);
    expect(c.default("recentre")).toEqual(navFollowPose(ctx.at!, 90, 60, false, 844));
  });
});
