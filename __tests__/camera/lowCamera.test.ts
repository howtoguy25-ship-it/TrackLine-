// Owner request 2026-12-01: "the height Waze-style low for both maps and navigation". The home map
// and the driving camera share one low camera: the same lean and, when you're stopped, the same
// zoom (~400 m of road ahead). Before, home sat at zoom 16.5 -- a camera showing ~2.3 km ahead.
import { describe, expect, it } from "@jest/globals";
import { HOME_FOLLOW_ZOOM } from "@/map/homeMapLogic";
import { DEFAULT_PITCH, HOME_ZOOM, homeDefaultPose } from "@/map/viewMode";
import { metresAheadVisible, NAV_FOLLOW_PITCH, navFollowPose, navZoomForSpeed } from "@/nav/navCamera";
import { tiltForZoom } from "@/map/tiltCurve";
import { homeCameraAfterDrive } from "@/nav/endDrive";

const HERE = { latitude: -33.8688, longitude: 151.2093 };

describe("one low camera for the home map and driving", () => {
  it("home zoom = the driving zoom when stopped; same 45° lean", () => {
    expect(HOME_FOLLOW_ZOOM).toBe(navZoomForSpeed(0, 844, HERE.latitude));
    expect(HOME_ZOOM).toBe(HOME_FOLLOW_ZOOM);
    expect(DEFAULT_PITCH).toBe(NAV_FOLLOW_PITCH);
    const home = homeDefaultPose(HERE, 90, "headingUp3d");
    const drive = navFollowPose(HERE, 90, 0);
    expect({ pitch: home.pitch, zoom: home.zoom }).toEqual({ pitch: drive.pitch, zoom: drive.zoom });
  });
  it("it is low: a few hundred metres of road ahead, not kilometres", () => {
    const ahead = metresAheadVisible(HOME_FOLLOW_ZOOM, DEFAULT_PITCH, 844, HERE.latitude);
    expect(ahead).toBeGreaterThan(300);
    expect(ahead).toBeLessThan(500);
    expect(metresAheadVisible(16.5, 45, 844, HERE.latitude)).toBeGreaterThan(2000); // the old home camera
  });
  it("a pinch near street level settles back to the same 45° (no flatter home view)", () => {
    for (const z of [16.5, 17.5, 18.5, 19, 20]) expect(tiltForZoom(z)).toBeCloseTo(45, 5);
  });
  it("ending a drive lands on the same low camera, no jump up", () => {
    const after = homeCameraAfterDrive(HERE, 90, "headingUp3d");
    expect(after).toMatchObject({ pitch: NAV_FOLLOW_PITCH, zoom: navZoomForSpeed(0, 844, HERE.latitude) });
  });
});
