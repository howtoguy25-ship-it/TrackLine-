// Release gate §4/§6: guidance keeps going with the screen locked. The background task starts
// with a drive and stops after it, and its fixes reach the location provider.
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";

const mockStarted = new Set<string>();
jest.mock("expo-task-manager", () => ({
  isTaskDefined: () => false,
  defineTask: jest.fn(),
  isAvailableAsync: async () => true,
}));
jest.mock("expo-location", () => ({
  Accuracy: { BestForNavigation: 6 },
  ActivityType: { AutomotiveNavigation: 2 },
  hasStartedLocationUpdatesAsync: async (t: string) => mockStarted.has(t),
  startLocationUpdatesAsync: jest.fn(async (t: string) => {
    mockStarted.add(t);
  }),
  stopLocationUpdatesAsync: jest.fn(async (t: string) => {
    mockStarted.delete(t);
  }),
}));

import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { NAV_LOCATION_OPTIONS, NAV_LOCATION_TASK, handleNavLocationTask, startNavBackgroundLocation, stopNavBackgroundLocation, subscribeNavBackgroundLocation } from "@/location/navBackgroundLocation";

const fix = (t: number) => ({ timestamp: t, coords: { latitude: -33.9, longitude: 151.04, altitude: null, accuracy: 5, altitudeAccuracy: null, heading: 90, speed: 16 } });

describe("background location for navigation", () => {
  beforeEach(() => mockStarted.clear());

  it("the task is defined at load", () => {
    expect(TaskManager.defineTask).toHaveBeenCalledWith(NAV_LOCATION_TASK, expect.any(Function));
  });

  it("starts once for a drive, with the blue indicator and car navigation, and stops after", async () => {
    expect(await startNavBackgroundLocation()).toBe(true);
    expect(await startNavBackgroundLocation()).toBe(true);
    expect(Location.startLocationUpdatesAsync).toHaveBeenCalledTimes(1);
    expect(NAV_LOCATION_OPTIONS).toMatchObject({ showsBackgroundLocationIndicator: true, pausesUpdatesAutomatically: false, activityType: 2 });
    await stopNavBackgroundLocation();
    expect(mockStarted.has(NAV_LOCATION_TASK)).toBe(false);
  });

  it("hands fixes to the provider, oldest first; errors are ignored", () => {
    const got: number[] = [];
    const off = subscribeNavBackgroundLocation((l) => got.push(l.timestamp));
    handleNavLocationTask({ data: { locations: [fix(3), fix(1), fix(2)] } });
    handleNavLocationTask({ error: new Error("denied"), data: { locations: [fix(9)] } });
    off();
    handleNavLocationTask({ data: { locations: [fix(4)] } });
    expect(got).toEqual([1, 2, 3]);
  });

  it("is wired: MapScreen starts/stops it with the route, the provider listens in the background, App defines it", () => {
    const map = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(map).toMatch(/const driving = !!route;[\s\S]{0,1500}startNavBackgroundLocation\(\)[\s\S]{0,600}stopNavBackgroundLocation\(\)/);
    expect(readFileSync("src/context/LocationContext.tsx", "utf8")).toMatch(/if \(foreground\) return;\s*return subscribeNavBackgroundLocation/);
    expect(readFileSync("App.tsx", "utf8")).toMatch(/import "@\/location\/navBackgroundLocation";/);
  });

  it("Info.plist background modes are exactly what's used", () => {
    const cfg = require("../../app.config.js");
    const expo = (typeof cfg === "function" ? cfg({ config: {} }) : cfg).expo;
    expect(expo.ios.infoPlist.UIBackgroundModes).toEqual(["audio", "location"]);
  });
});
