// Waze sweep (replica/fixes.md): each test pins one thing real Waze reviewers complained about,
// so it can't happen in TrackLine.
import React from "react";
import { readFileSync } from "fs";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { EARLY_WARN_KINDS, warnDistanceM } from "@/nav/ahead/aheadTiming";
import { aheadChime } from "@/nav/ahead/aheadSound";
import { arrivalClock, hhmmIn } from "@/nav/arrivalTime";
import { routeOfferAllowed } from "@/nav/routeOffer";
import { splitPinsByLayer, type MapPin } from "@/map-v2/pins";
import { alertsWhileDriving, prefPatch } from "@/settings/reportCatalog";
import { DEFAULT_SETTINGS } from "@/services/settings";

const read = (f: string) => readFileSync(f, "utf8");

describe("speed cameras and police are warned early (\"they appear as you get to them, 0.1 to 0.3 of a mile\")", () => {
  it("at least 500 m, or 20 s at speed: ~610 m at 110 km/h", () => {
    const camera = { critical: false, minor: false, kind: "camera" as const };
    const police = { critical: false, minor: false, kind: "police" as const };
    expect(warnDistanceM(camera, 50 / 3.6)).toBe(500);
    expect(warnDistanceM(camera, 110 / 3.6)).toBeCloseTo(611, 0);
    expect(warnDistanceM(police, 110 / 3.6)).toBeCloseTo(611, 0);
    // 0.3 mi = 483 m: never that late any more
    expect(warnDistanceM(camera, 0)).toBeGreaterThan(483);
    // other kinds unchanged
    expect(warnDistanceM({ critical: false, minor: false, kind: "roadwork" }, 30)).toBe(450);
  });
});

describe("a camera or police warning is never silent (\"shows on the phone but never beeps\")", () => {
  const camera = { critical: false, kind: "camera" as const };
  it("chimes when the voice won't say it: voice off, or Less chatty", () => {
    expect(aheadChime(camera, { enabled: false, mode: "normal" })).toBe(true);
    expect(aheadChime(camera, { enabled: true, mode: "off" })).toBe(true);
    expect(aheadChime(camera, { enabled: true, mode: "lessChatty" })).toBe(true);
  });
  it("no double sound when the voice already says it", () => {
    expect(aheadChime(camera, { enabled: true, mode: "normal" })).toBe(false);
    expect(aheadChime(camera, { enabled: true, mode: "onlyAlerts" })).toBe(false);
  });
  it("critical always chimes; minor road features never do", () => {
    expect(aheadChime({ critical: true, kind: "crash" }, { enabled: true, mode: "normal" })).toBe(true);
    expect(aheadChime({ critical: false, kind: "hump" }, { enabled: false, mode: "off" })).toBe(false);
  });
  it("MapScreen asks aheadChime, not just critical", () => {
    expect(read("src/screens/MapScreen.tsx")).toMatch(/if \(aheadChime\(a, \{ enabled: navVoiceRef\.current\.enabled, mode: navVoiceRef\.current\.mode \}\)\)/);
  });
});

describe("arrival time in the destination's own clock (\"didn't calculate time change on my eta\")", () => {
  // 1 Dec 2026 03:00 UTC = 2:00 pm in Sydney (daylight saving), 1:00 pm in Brisbane.
  const at = Date.UTC(2026, 11, 1, 3, 0);
  const brisbane = { latitude: -27.4698, longitude: 153.0251 };
  const parramatta = { latitude: -33.815, longitude: 151.001 };
  it("Sydney phone, Brisbane destination in summer: QLD time, labelled", () => {
    expect(hhmmIn(at, "Australia/Brisbane")).toBe("13:00");
    expect(arrivalClock(at, brisbane, { use24Hour: false, phoneTimeZone: "Australia/Sydney" })).toBe("1:00 pm (QLD)");
    expect(arrivalClock(at, brisbane, { use24Hour: true, phoneTimeZone: "Australia/Sydney" })).toBe("13:00 (QLD)");
  });
  it("same clock: plain phone time, no label", () => {
    expect(arrivalClock(at, parramatta, { use24Hour: false, phoneTimeZone: "Australia/Sydney" })).not.toMatch(/\(/);
    // in winter (no daylight saving) Sydney and Brisbane agree
    const july = Date.UTC(2026, 6, 1, 3, 0);
    expect(arrivalClock(july, brisbane, { use24Hour: false, phoneTimeZone: "Australia/Brisbane" })).not.toMatch(/\(/);
  });
  it("Perth from Sydney: WA", () => {
    expect(arrivalClock(at, { latitude: -31.9523, longitude: 115.8613 }, { use24Hour: false, phoneTimeZone: "Australia/Sydney" })).toBe("11:00 am (WA)");
  });
  it("no destination or outside Australia: phone time", () => {
    expect(arrivalClock(at, null, { use24Hour: false })).not.toMatch(/\(/);
    expect(arrivalClock(at, { latitude: 51.5, longitude: -0.12 }, { use24Hour: false, phoneTimeZone: "Australia/Sydney" })).not.toMatch(/\(/);
  });
  it("the driving bar, the faster-route card and Plan a drive all use it", () => {
    const map = read("src/screens/MapScreen.tsx");
    expect(map).toMatch(/arrivalClock\(clockNow \+ remainingDurationSeconds \* 1000, destinationLatLng\)/);
    expect(map).toMatch(/arrivalClock\(trafficSuggestionInfo\.arriveAtMs, destinationLatLng\)/);
    expect(read("src/screens/PlanADriveScreen.tsx")).toMatch(/Arrive about \$\{arrivalClock\(/);
  });
});

describe("no route offer while lining up for a turn or exit (\"changed my directions just before I was going to get over\")", () => {
  it("only in the normal phase", () => {
    expect(routeOfferAllowed("normal")).toBe(true);
    expect(routeOfferAllowed("approach")).toBe(false);
    expect(routeOfferAllowed("confirm")).toBe(false);
    expect(routeOfferAllowed("missed")).toBe(false);
  });
  it("checked before asking and again before showing", () => {
    const map = read("src/screens/MapScreen.tsx");
    expect(map).toMatch(/if \(!routeOfferAllowed\(approachPhaseRef\.current\)\) return;/);
    expect(map).toMatch(/if \(shortcut && routeOfferAllowed\(approachPhaseRef\.current\)\)/);
  });
  it("TrackLine never switches the chosen route by itself: the traffic suggestion only sets an offer", () => {
    const map = read("src/screens/MapScreen.tsx");
    const block = map.slice(map.indexOf("if (shortcut && routeOfferAllowed"), map.indexOf("if (shortcut && routeOfferAllowed") + 400);
    expect(block).toMatch(/setTrafficSuggestionRoute\(shortcut\.route\)/);
    expect(block).not.toMatch(/startRoute\(|setRoute\(/);
  });
});

describe("cameras and police drawn above other drivers (\"blocked by other road user icons\")", () => {
  it("split into a layer above the Trackys", () => {
    const pins: MapPin[] = [
      { id: "a", coordinate: { latitude: 0, longitude: 0 }, icon: "speed-camera", aboveTrackys: true },
      { id: "b", coordinate: { latitude: 0, longitude: 0 }, icon: "fuel" },
    ];
    const { base, top } = splitPinsByLayer(pins);
    expect(top.map((p) => p.id)).toEqual(["a"]);
    expect(base.map((p) => p.id)).toEqual(["b"]);
  });
  it("the top pin layer is mounted after the Trackys' layer", () => {
    const layers = read("src/map-v2/MapboxLayers.tsx");
    expect(layers.indexOf('<PinLayer id="pins-top"')).toBeGreaterThan(layers.indexOf("<PresenceLayerV2"));
  });
  it("camera signs, camera/police ahead pins and police/camera reports are marked", () => {
    const map = read("src/screens/MapScreen.tsx");
    expect(map).toMatch(/aboveTrackys: signKind\(f\.item\) === "camera"/);
    expect(map).toMatch(/aboveTrackys: EARLY_WARN_KINDS\.has\(a\.kind\)/);
    expect(map).toMatch(/aboveTrackys: alert\.type === "police" \|\| alert\.type === "camera"/);
    expect([...EARLY_WARN_KINDS].sort()).toEqual(["camera", "police"]);
  });
});

jest.mock("@react-navigation/native", () => ({
  ...(jest.requireActual("@react-navigation/native") as object),
  useNavigation: () => require("../presses/mockNavigation").mockNavigation,
  useRoute: () => ({ params: {} }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockUpdate = jest.fn();
let mockSettings: Record<string, unknown> = {};
jest.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ settings: mockSettings, updateSettings: mockUpdate }) }));

describe("alerts: one switch for all, and each alert's switch on its own row (\"you have to go layers deep\")", () => {
  it("the master switch silences every report alert, keeping each choice", () => {
    const s = { ...DEFAULT_SETTINGS, ...prefPatch(DEFAULT_SETTINGS, "speedBump", "alert", true) };
    expect(alertsWhileDriving(s, "speedBump")).toBe(true);
    expect(alertsWhileDriving(s, "speedCamera")).toBe(true);
    expect(alertsWhileDriving({ ...s, reportAlertsOff: true }, "speedBump")).toBe(false);
    expect(alertsWhileDriving({ ...s, reportAlertsOff: true }, "speedCamera")).toBe(false);
    // turning everything back on keeps each item's own choice
    const bumpOff = { ...s, ...prefPatch(s, "speedBump", "alert", false) };
    expect(alertsWhileDriving({ ...bumpOff, reportAlertsOff: false }, "speedBump")).toBe(false);
    expect(alertsWhileDriving({ ...bumpOff, reportAlertsOff: false }, "speedCamera")).toBe(true);
  });

  it("Settings > Reports: master switch on top, a switch per alert row, one tap each", async () => {
    const { ReportsSettingsScreen } = require("@/screens/ReportsSettingsScreen") as typeof import("@/screens/ReportsSettingsScreen");
    mockSettings = { ...DEFAULT_SETTINGS };
    mockUpdate.mockClear();
    await render(<ReportsSettingsScreen />);
    await fireEvent(screen.getByTestId("toggle-all-alerts"), "valueChange", false);
    expect(mockUpdate).toHaveBeenCalledWith({ reportAlertsOff: true });
    await fireEvent(screen.getByTestId("report-alert-speedCamera"), "valueChange", false);
    expect(mockUpdate).toHaveBeenLastCalledWith(prefPatch(DEFAULT_SETTINGS, "speedCamera", "alert", false));
  });

  it("with all alerts off, the row switches show off and can't be flipped", async () => {
    const { ReportsSettingsScreen } = require("@/screens/ReportsSettingsScreen") as typeof import("@/screens/ReportsSettingsScreen");
    mockSettings = { ...DEFAULT_SETTINGS, reportAlertsOff: true };
    await render(<ReportsSettingsScreen />);
    const sw = screen.getByTestId("report-alert-speedCamera");
    expect(sw.props.value).toBe(false);
    expect(sw.props.disabled).toBe(true);
  });
});

describe("already right in TrackLine (kept that way)", () => {
  it("no ads while driving, choosing a route or on a place page", () => {
    const { bannerAllowed, DEFAULT_ADS_CONFIG } = require("@/ads/adPolicy") as typeof import("@/ads/adPolicy");
    const base = { mode: "live" as const, featureOn: true, adFree: false, ghost: false, cfg: DEFAULT_ADS_CONFIG, screen: "home" as const, navigating: false, routePreview: false, placingReport: false, speedKmh: 0 };
    expect(bannerAllowed({ ...base, navigating: true })).toBe(false);
    expect(bannerAllowed({ ...base, routePreview: true })).toBe(false);
  });
  it("map dark mode On means dark, whatever the time or the phone (Waze's CarPlay map went white at night)", () => {
    const { effectiveMapTheme } = require("@/map-v2/styles/mapAppearance") as typeof import("@/map-v2/styles/mapAppearance");
    expect(effectiveMapTheme("light", "on", { systemDark: false, night: false })).toBe("dark");
  });
  it("an alert banner can be swiped away", () => {
    expect(read("src/components/AheadBanner.tsx")).toMatch(/Swipe up: away for good/);
  });
});
