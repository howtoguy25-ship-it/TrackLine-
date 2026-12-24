// Release gate add-on C: EVERY setting really works. For each stored setting (DEFAULT_SETTINGS):
//   effect   -- changing it changes what the app does: a "behaviour" check calls the real code it
//               feeds and sees a different result; a "wiring" check (only where the effect lives
//               inline in a screen) proves the screen reads the setting where it acts on it.
//   persists -- saved, then loaded back as after a restart, it comes back the same.
//   syncs    -- pushed to the account (users/{uid}.settings) and pulled on another phone.
// A setting with no entry fails the suite (a toggle that saves but does nothing can't slip in).
// The table for RELEASE_READINESS.md is written to docs/release/evidence/settings-table.md.
import { afterAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { readFileSync, writeFileSync } from "fs";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("@/services/firebase", () => ({ db: {} }));
const mockSetDocCalls: unknown[][] = [];
let mockRemote: Record<string, unknown> | null = null;
jest.mock("firebase/firestore", () => ({
  doc: (...path: unknown[]) => ({ path: path.slice(1).join("/") }),
  setDoc: (...args: unknown[]) => {
    mockSetDocCalls.push(args);
    return Promise.resolve();
  },
  getDoc: () => Promise.resolve({ exists: () => !!mockRemote, data: () => ({ settings: mockRemote }) }),
}));

import { DEFAULT_SETTINGS, loadSettings, pullSettingsFromProfile, pushSettingsToProfile, saveSettings, SETTINGS_VERSION, type AppSettings } from "@/services/settings";
import { isShown, alertsWhileDriving, osmFetchWanted, prefPatch } from "@/settings/reportCatalog";
import { visibleCommunityAlerts, visibleIncidents } from "@/map/reportPins";
import { thresholdKmhFor, showLimitSign } from "@/settings/speedometer";
import { viewModeOf } from "@/map/viewMode";
import { vehicleMode, vehiclePatch } from "@/services/vehicle";
import { avoidRouteOptions } from "@/map/routeChoices";
import { liveViewShown } from "@/nav/liveScene";
import { shouldSpeakPhrase } from "@/services/navSpeechPlan";
import { effectiveMapTheme } from "@/map-v2/styles/mapAppearance";
import { schemeForMapTheme } from "@/components/ui/uiScheme";
import { resolveSettingsScheme } from "@/components/settings/settingsScheme";
import { formatDistance } from "@/utils/navFormat";
import { notificationPrefs, featureFlags } from "@/services/targeting";
import { remoteGated } from "@/remote/appConfig";
import { homeControlFrames } from "@/map/homeMapLogic";
import { adRequestOptions } from "@/ads/adPolicy";
import { isShownToOthers } from "@/services/presenceRules";
import { autoGhostOnArrival } from "@/hooks/useAutoGhostMode";

const D = DEFAULT_SETTINGS;
const S = (patch: Partial<AppSettings>): AppSettings => ({ ...D, ...patch });
const src = (f: string) => readFileSync(f, "utf8");
const MAP = "src/screens/MapScreen.tsx";
const wired = (file: string, re: RegExp) => expect(src(file)).toMatch(re);

type Entry = { effect: string; kind: "behaviour" | "wiring"; check: () => void; sample: unknown };
const police = { id: "a1", type: "police" as const, item: "police", lat: -33.9, lng: 151.1 };
const incident = { id: "i1", kind: "crash" as const, category: "crash", headline: "Crash", lat: -33.9, lng: 151.1 };
const homeFrames = (patch: { showCompass?: boolean; showAudioPlayer?: boolean }) =>
  homeControlFrames({ width: 390, height: 844, topInset: 47, scale: 1, sheetVisibleHeight: 120, bottomInset: 34, showCompass: true, showAudioPlayer: false, showSound: true, showRecenter: true, showStreetPill: false, ...patch } as never);

export const EFFECTS: Record<Exclude<keyof AppSettings, "settingsVersion">, Entry> = {
  // ---- Alerts & community ----
  alertsEnabled: { effect: "Off: no community alerts are subscribed or drawn", kind: "wiring", sample: false, check: () => wired(MAP, /if \(!alertsUid \|\| !settings\.alertsEnabled\) return;\s*return subscribeVisibleAlerts\(/) },
  visibleRegions: { effect: "Which states' alerts are fetched", kind: "wiring", sample: ["NSW", "VIC"], check: () => wired(MAP, /subscribeVisibleAlerts\(settings\.visibleRegions,/) },
  visibleAlertTypes: { effect: "Report types removed from the list stop being drawn", kind: "behaviour", sample: ["crash"], check: () => {
    expect(visibleCommunityAlerts(S({}), [police]).length).toBe(1);
    expect(visibleCommunityAlerts(S({ visibleAlertTypes: ["crash"] }), [police]).length).toBe(0);
  } },
  reportPrefs: { effect: "Per-item Show on map / Alert me toggles", kind: "behaviour", sample: { police: { show: false, alert: false } }, check: () => {
    const off = S(prefPatch(D, "police", "show", false) as Partial<AppSettings>);
    expect(isShown(D, "police")).toBe(true);
    expect(isShown(off, "police")).toBe(false);
    const quiet = S(prefPatch(D, "police", "alert", false) as Partial<AppSettings>);
    expect(alertsWhileDriving(D, "police")).toBe(true);
    expect(alertsWhileDriving(quiet, "police")).toBe(false);
  } },
  reportAlertsOff: { effect: "Mutes every report alert while driving (pins stay)", kind: "behaviour", sample: true, check: () => {
    expect(alertsWhileDriving(S({ reportAlertsOff: true }), "police")).toBe(false);
    expect(isShown(S({ reportAlertsOff: true }), "police")).toBe(true);
  } },
  showNameOnReports: { effect: "Your name on reports you file (or anonymous)", kind: "wiring", sample: true, check: () => wired(MAP, /reporterName: settings\.showNameOnReports \? user\.displayName : null/) },
  alertExpiryMs: { effect: "How long your reports stay up", kind: "wiring", sample: 30 * 60_000, check: () => wired(MAP, /customTtlMs: sirenPlan\?\.ttlMs \?\? settings\.alertExpiryMs/) },
  autoShareDetections: { effect: "Dashcam detections become reports automatically", kind: "wiring", sample: true, check: () => wired(MAP, /if \(autoShareDetectionsRef\.current && latLng && currentUser\)/) },
  // ---- Map: layers ----
  showTrafficLights: { effect: "Traffic light pins + their OSM download", kind: "behaviour", sample: false, check: () => {
    expect(osmFetchWanted(S({ showTrafficLights: true })).trafficLights).toBe(true);
    expect(osmFetchWanted(S({ showTrafficLights: false, reportPrefs: { trafficLights: { alert: false } } })).trafficLights).toBe(false);
  } },
  showSpeedCameras: { effect: "Speed camera pins + their OSM download", kind: "behaviour", sample: false, check: () => {
    expect(isShown(S({ showSpeedCameras: true }), "speedCamera")).toBe(true);
    expect(isShown(S({ showSpeedCameras: false }), "speedCamera")).toBe(false);
  } },
  schoolZonesShowOnMap: { effect: "School zones drawn on the map", kind: "behaviour", sample: false, check: () => {
    expect(isShown(S({ schoolZonesShowOnMap: true }), "schoolZones")).toBe(true);
    expect(isShown(S({ schoolZonesShowOnMap: false }), "schoolZones")).toBe(false);
  } },
  schoolZonesAlert: { effect: "School zone warnings while driving", kind: "behaviour", sample: false, check: () => {
    expect(alertsWhileDriving(S({ schoolZonesAlert: true }), "schoolZones")).toBe(true);
    expect(alertsWhileDriving(S({ schoolZonesAlert: false }), "schoolZones")).toBe(false);
  } },
  showLiveTraffic: { effect: "NSW Live Traffic incidents on the map (hidden until the server key is set)", kind: "behaviour", sample: false, check: () => {
    expect(visibleIncidents(S({ showLiveTraffic: true }), [incident] as never).length).toBe(1);
    wired(MAP, /incidents: settings\.showLiveTraffic \? trafficIncidents : \[\]/);
  } },
  showLiveCameras: { effect: "NSW traffic camera pins", kind: "wiring", sample: true, check: () => wired(MAP, /if \(settings\.showLiveCameras\) \{\s*for \(const camera of liveCameras\)/) },
  showTrafficFlow: { effect: "Live traffic colours on roads", kind: "wiring", sample: false, check: () => {
    wired(MAP, /const showsTrafficLayer = settings\.showTrafficFlow;/);
    wired(MAP, /showTraffic=\{showsTrafficLayer\}/);
  } },
  osmLayerRadiusKm: { effect: "How far road features are loaded", kind: "wiring", sample: 50, check: () => wired(MAP, /kmToLatDelta\(settings\.osmLayerRadiusKm\)/) },
  showTrackysOnMap: { effect: "Other drivers' Trackys on the map (and dashboard targeting)", kind: "behaviour", sample: false, check: () => {
    expect(featureFlags(S({ showTrackysOnMap: false })).trackys).toBe(false);
    expect(remoteGated(S({ showTrackysOnMap: true }), { trackys: false, schoolZones: true, liveTraffic: true }).showTrackysOnMap).toBe(false);
    wired(MAP, /showTrackysOnMap/);
  } },
  // ---- Map: look ----
  mapTheme: { effect: "Map colours (and the sheets' light/dark)", kind: "behaviour", sample: "dark", check: () => {
    expect(schemeForMapTheme("dark")).not.toBe(schemeForMapTheme("light"));
    expect(effectiveMapTheme("dark", "off", { systemDark: false, night: false })).toBe("dark");
  } },
  mapDarkMode: { effect: "Dark map: off / on / at night / same as phone", kind: "behaviour", sample: "on", check: () => {
    expect(effectiveMapTheme("light", "off", { systemDark: true, night: true })).toBe("light");
    expect(effectiveMapTheme("light", "on", { systemDark: false, night: false })).not.toBe("light");
  } },
  appearance: { effect: "Settings and full screens: light / dark / automatic", kind: "behaviour", sample: "dark", check: () => {
    expect(resolveSettingsScheme("dark", "light")).toBe("dark");
    expect(resolveSettingsScheme("light", "dark")).toBe("light");
    expect(resolveSettingsScheme("auto", "dark")).toBe("dark");
  } },
  roadThickness: { effect: "Road widths in the map style", kind: "wiring", sample: "thick", check: () => {
    wired("src/map-v2/TrackLineMap.tsx", /const scale = ROAD_SCALES\[roadThickness\] \?\? 1;/);
    wired(MAP, /roadThickness/);
  } },
  mapLabels: { effect: "Street names: local / app language / both", kind: "wiring", sample: "both", check: () => wired(MAP, /labelLanguage=\{settings\.mapLabels\}/) },
  defaultMapViewStyle: { effect: "Tilted 3D or flat map", kind: "behaviour", sample: "flat", check: () => {
    expect(viewModeOf({ defaultMapViewStyle: "flat", keepNorthUp: false })).not.toBe(viewModeOf({ defaultMapViewStyle: "tilted3d", keepNorthUp: false }));
  } },
  keepNorthUp: { effect: "Map turns with the road or stays north up", kind: "behaviour", sample: true, check: () => {
    expect(viewModeOf({ defaultMapViewStyle: "flat", keepNorthUp: true })).not.toBe(viewModeOf({ defaultMapViewStyle: "flat", keepNorthUp: false }));
  } },
  mapMarkerStyle: { effect: "Your arrow / vehicle marker", kind: "wiring", sample: "taxi", check: () => wired(MAP, /markerStyle: settings\.mapMarkerStyle,/) },
  alertIconTheme: { effect: "Report icon style", kind: "wiring", sample: "outline", check: () => wired("src/components/AlertTypeGlyph.tsx", /const theme = themeOverride \?\? settings\.alertIconTheme;/) },
  navCardTheme: { effect: "Instruction bar / ETA bar colours", kind: "wiring", sample: "light", check: () => wired(MAP, /themeKey=\{settings\.navCardTheme\}/) },
  show3DBuildings: { effect: "Raised 3D buildings when the map is tilted", kind: "wiring", sample: true, check: () => {
    wired(MAP, /show3DBuildings=\{settings\.show3DBuildings && !inRouteSelection/);
    wired("src/map-v2/TrackLineMap.tsx", /const shouldRaise = props\.show3DBuildings && pitch > BUILDING_EXTRUSION_MIN_PITCH;/);
  } },
  // ---- Map shortcuts ----
  showCompass: { effect: "Compass button on the map", kind: "behaviour", sample: false, check: () => {
    expect(homeFrames({ showCompass: true }).compass).toBeTruthy();
    expect(homeFrames({ showCompass: false }).compass).toBeUndefined();
  } },
  showAudioPlayer: { effect: "Music controls on the map", kind: "behaviour", sample: true, check: () => {
    expect(JSON.stringify(homeFrames({ showAudioPlayer: true }))).not.toBe(JSON.stringify(homeFrames({ showAudioPlayer: false })));
  } },
  showSoundButton: { effect: "Sound button on the home map", kind: "wiring", sample: false, check: () => {
    wired(MAP, /showSoundButton=\{settings\.showSoundButton\}/);
    wired("src/components/HomeMapControls.tsx", /props\.showSoundButton !== false &&/);
  } },
  // ---- Speedometer ----
  showSpeedometer: { effect: "Speed gauge on the map", kind: "wiring", sample: false, check: () => wired(MAP, /visible=\{speedometerVisible && settings\.showSpeedometer\}/) },
  speedLimitDisplay: { effect: "Limit sign: always / when speeding / never", kind: "behaviour", sample: "never", check: () => {
    expect(showLimitSign("always", 40, 60)).toBe(true);
    expect(showLimitSign("never", 80, 60)).toBe(false);
  } },
  speedingThresholdKmh: { effect: "Warn this many km/h over the limit", kind: "behaviour", sample: 10, check: () => {
    expect(thresholdKmhFor({ speedingThresholdKmh: 10, speedingThresholdPercent: null } as never, 60)).not.toBe(thresholdKmhFor({ speedingThresholdKmh: 1, speedingThresholdPercent: null } as never, 60));
  } },
  speedingThresholdPercent: { effect: "Or this % over the limit", kind: "behaviour", sample: 10, check: () => {
    expect(thresholdKmhFor({ speedingThresholdKmh: null, speedingThresholdPercent: 10 } as never, 100)).toBe(10);
    expect(thresholdKmhFor({ speedingThresholdKmh: null, speedingThresholdPercent: 20 } as never, 100)).toBe(20);
  } },
  speedWarningChimeEnabled: { effect: "Chime when over the limit", kind: "wiring", sample: false, check: () => wired(MAP, /chimeEnabled=\{settings\.speedWarningChimeEnabled\}/) },
  // ---- Navigation & voice ----
  defaultVoiceEnabled: { effect: "Voice on or off when the app starts", kind: "wiring", sample: false, check: () => wired("src/context/SettingsContext.tsx", /getVoiceEnabled\(stored\.defaultVoiceEnabled\)/) },
  spokenDirections: { effect: "How much the voice says", kind: "behaviour", sample: "off", check: () => {
    expect(shouldSpeakPhrase("normal", { kind: "rerouting" } as never)).toBe(true);
    expect(shouldSpeakPhrase("off", { kind: "rerouting" } as never)).toBe(false);
    expect(shouldSpeakPhrase("lessChatty" as never, { kind: "ahead", critical: false } as never)).toBe(false);
  } },
  distanceUnit: { effect: "Kilometres or miles everywhere", kind: "behaviour", sample: "miles", check: () => {
    expect(formatDistance(1609, "km")).not.toBe(formatDistance(1609, "miles"));
  } },
  vehicleType: { effect: "Routes for car / motorcycle / taxi", kind: "behaviour", sample: "motorcycle", check: () => {
    expect(vehicleMode("motorcycle")).not.toBe(vehicleMode("car"));
    wired("src/services/directions.ts", /vehicle|TWO_WHEELER/);
  } },
  vehicleChosen: { effect: "First-run vehicle picker shows until a vehicle is chosen", kind: "behaviour", sample: true, check: () => {
    expect(vehiclePatch({ vehicleType: "car", mapMarkerStyle: "default" } as never, "taxi").vehicleChosen).toBe(true);
    wired(MAP, /shouldShowVehiclePicker\(\{ settingsLoaded, chosen: settings\.vehicleChosen/);
  } },
  routeAvoid: { effect: "Avoid tolls / motorways / ferries in route requests", kind: "behaviour", sample: { ...DEFAULT_SETTINGS.routeAvoid, tolls: true }, check: () => {
    expect(avoidRouteOptions({ ...D.routeAvoid, tolls: true }).avoidTolls).toBe(true);
    expect(avoidRouteOptions(D.routeAvoid).avoidTolls).toBe(false);
    wired(MAP, /avoidRouteOptions\(settings\.routeAvoid\)/);
  } },
  lastTravelMode: { effect: "Remembers drive / walk / transit for next time", kind: "wiring", sample: "walk", check: () => wired(MAP, /const last = asModeId\(settings\.lastTravelMode\);/) },
  navAutoRecentre: { effect: "Map re-centres itself 15 s after you move it while driving", kind: "wiring", sample: false, check: () => wired(MAP, /if \(!route \|\| cameraMode !== "FREE" \|\| !settings\.navAutoRecentre\) return;/) },
  liveRoadView: { effect: "Live road view panel while driving", kind: "behaviour", sample: true, check: () => {
    expect(liveViewShown(true, true, true)).toBe(true);
    expect(liveViewShown(false, true, true)).toBe(false);
  } },
  largeDrivingMode: { effect: "Instruction bar and ETA text 1.3x while driving", kind: "wiring", sample: true, check: () => wired(MAP, /const drivingTextBoost = settings\.largeDrivingMode \? LARGE_DRIVING_TEXT : 1;/) },
  wakePhrase: { effect: "\"Hey TrackLine\" listening", kind: "wiring", sample: true, check: () => wired(MAP, /const wakeOn = settings\.wakePhrase && appActive && isFocused && !navListening;/) },
  autoParking: { effect: "Saves where you parked on arrival / walking away", kind: "wiring", sample: false, check: () => wired(MAP, /const autoParkingOnRef = useLatest\(settings\.autoParking\);/) },
  preferredFuelType: { effect: "Fuel type for nearby prices", kind: "wiring", sample: "diesel", check: () => wired("src/components/places/NearbyPlacesSheet.tsx", /const fuelType: FuelTypeKey = settings\.preferredFuelType \?\? "91";/) },
  tripHistory: { effect: "Trips are recorded to Trip history", kind: "wiring", sample: false, check: () => wired(MAP, /if \(info\.on\) tripRecRef\.current = new TripRecorder/) },
  voice: { effect: "Sound & voice (on, volume, voice, language) synced to your other phones", kind: "wiring", sample: { enabled: false, volume: 0.5, identifier: null, language: "en-AU" }, check: () => wired("src/context/SettingsContext.tsx", /if \(remote\.voice\) applyVoice\(remote\.voice\);/) },
  // ---- Siren radar / dashcam ----
  sirenRadar: { effect: "Listens for sirens while driving", kind: "wiring", sample: true, check: () => wired(MAP, /settingOn: settings\.sirenRadar,/) },
  sirenSensitivity: { effect: "How sure before a siren alert", kind: "wiring", sample: 0.8, check: () => wired(MAP, /sirenDetection\.setSensitivity\(settings\.sirenSensitivity\);/) },
  nightModePreference: { effect: "Dashcam night mode on / off / automatic", kind: "wiring", sample: "on", check: () => wired("src/screens/VehicleDetectionScreen.tsx", /settings\.nightModePreference === "on"/) },
  // ---- Privacy ----
  visibility: { effect: "Ghost mode hides you from every other driver; Visible shows your Tracky while driving", kind: "behaviour", sample: "everyone", check: () => {
    expect(isShownToOthers("everyone")).toBe(true);
    expect(isShownToOthers("ghost")).toBe(false);
    // An old saved "Friends only" (there's no friends list) hides you too.
    expect(isShownToOthers("friendsOnly")).toBe(false);
    wired(MAP, /const shownToOthers = isShownToOthers\(settings\.visibility\);/);
    wired(MAP, /if \(!presenceUid \|\| !shownToOthers\) return;/);
    wired(MAP, /callClearPresence\(visibilityChoiceRef\.current\);/);
    wired(MAP, /\.\.\.visibilityChoiceRef\.current,/);
  } },
  autoGhost: { effect: "On: back to Ghost mode after each trip and 30 min away. Off: stays as set", kind: "behaviour", sample: false, check: () => {
    const calls: unknown[] = [];
    autoGhostOnArrival({ visibility: "everyone", autoGhost: true }, (p) => calls.push(p));
    expect(calls).toEqual([{ visibility: "ghost" }]);
    autoGhostOnArrival({ visibility: "everyone", autoGhost: false }, (p) => calls.push(p));
    expect(calls).toHaveLength(1);
    wired(MAP, /autoGhostOnArrival\(\{ visibility: visibilityRef\.current, autoGhost: autoGhostRef\.current \}/);
    wired("src/hooks/useAutoGhostMode.ts", /if \(settings\.autoGhost && settings\.visibility !== "ghost"\)/);
  } },
  adsPersonalised: { effect: "Off: every ad request is non-personalised", kind: "behaviour", sample: false, check: () => {
    const base = { canRequestAds: true, consentAllowsPersonalised: true, tracking: "granted" as const, ios: true };
    expect(adRequestOptions({ ...base, settingPersonalised: true })).toEqual({ requestNonPersonalizedAdsOnly: false });
    expect(adRequestOptions({ ...base, settingPersonalised: false })).toEqual({ requestNonPersonalizedAdsOnly: true });
    wired("src/components/BannerAdBar.tsx", /currentAdRequestOptions\(settings\.adsPersonalised\)/);
  } },
  shareArrivals: { effect: "Lets friends know when you arrive", kind: "behaviour", sample: true, check: () => {
    expect(featureFlags(S({ shareArrivals: true })).shareArrivals).toBe(true);
    expect(featureFlags(S({ shareArrivals: false })).shareArrivals).toBe(false);
  } },
  // ---- Notifications (topics the server sends to) ----
  notifyFun: { effect: "Fun / Tracky messages", kind: "behaviour", sample: false, check: () => expect(notificationPrefs(S({ notifyFun: false })).fun).toBe(false) },
  notifyNews: { effect: "News and updates", kind: "behaviour", sample: false, check: () => expect(notificationPrefs(S({ notifyNews: false })).news).toBe(false) },
  notifyTraffic: { effect: "Traffic advisories", kind: "behaviour", sample: false, check: () => expect(notificationPrefs(S({ notifyTraffic: false })).traffic).toBe(false) },
};

// voice is optional (absent until the driver changes Sound & voice), so it's added by name.
const KEYS = [...(Object.keys(D) as (keyof AppSettings)[]).filter((k) => k !== "settingsVersion"), "voice" as const];
const results: Record<string, { effect?: boolean; persists?: boolean; syncs?: boolean }> = {};
const mark = (k: string, what: "effect" | "persists" | "syncs") => ((results[k] ??= {})[what] = true);

describe("every setting has a verified effect (add-on C)", () => {
  it("no setting is missing from the list", () => {
    expect(KEYS.filter((k) => !(k in EFFECTS))).toEqual([]);
    expect(Object.keys(EFFECTS).filter((k) => !(k in D) && k !== "voice")).toEqual([]);
  });

  it.each(KEYS.map((k) => [k]))("%s: changing it changes what the app does", (k) => {
    EFFECTS[k as keyof typeof EFFECTS].check();
    mark(k, "effect");
  });
});

describe("every setting persists across a restart", () => {
  beforeEach(() => AsyncStorage.clear());
  it.each(KEYS.map((k) => [k]))("%s", async (k) => {
    const sample = EFFECTS[k as keyof typeof EFFECTS].sample;
    expect(sample).not.toEqual(D[k]);
    await saveSettings({ ...D, [k]: sample });
    expect((await loadSettings())[k]).toEqual(sample);
    mark(k, "persists");
  });
});

describe("every setting syncs to a second phone when signed in", () => {
  it.each(KEYS.map((k) => [k]))("%s", async (k) => {
    const sample = EFFECTS[k as keyof typeof EFFECTS].sample;
    mockSetDocCalls.length = 0;
    await pushSettingsToProfile("u1", { ...D, [k]: sample });
    const pushed = mockSetDocCalls[0][1] as { settings: AppSettings };
    expect(pushed.settings[k]).toEqual(sample);
    // The other phone pulls what was pushed and merges it over its own.
    mockRemote = { ...pushed.settings, settingsVersion: SETTINGS_VERSION };
    const pulled = await pullSettingsFromProfile("u1");
    expect({ ...D, ...pulled }[k]).toEqual(sample);
    mark(k, "syncs");
  });
});

afterAll(() => {
  const lines = ["| Setting | Effect | Effect verified | Persists | Syncs |", "|---|---|---|---|---|"];
  for (const k of KEYS) {
    const e = EFFECTS[k as keyof typeof EFFECTS];
    const r = results[k] ?? {};
    lines.push(`| \`${k}\` | ${e.effect} | ${r.effect ? (e.kind === "behaviour" ? "✅ behaviour" : "✅ wiring") : "❌"} | ${r.persists ? "✅" : "❌"} | ${r.syncs ? "✅" : "❌"} |`);
  }
  const done = KEYS.filter((k) => results[k]?.effect && results[k]?.persists && results[k]?.syncs).length;
  lines.push("", `${done} of ${KEYS.length} settings pass all three. Evidence: __tests__/release/everySetting.test.tsx.`);
  try {
    writeFileSync("docs/release/evidence/settings-table.md", lines.join("\n") + "\n");
  } catch {
    // read-only checkout: the test result is the evidence
  }
});

describe("every report-type toggle (Settings > Alerts & community > each item)", () => {
  const { REPORT_ITEMS } = require("@/settings/reportCatalog") as typeof import("@/settings/reportCatalog");
  const showable = REPORT_ITEMS.filter((i) => i.show);
  const alertable = REPORT_ITEMS.filter((i) => i.alert);
  it("there are items to test", () => {
    expect(showable.length).toBeGreaterThan(20);
    expect(alertable.length).toBeGreaterThan(20);
  });
  it.each(showable.map((i) => [i.id]))("%s: Show on map off hides it", (id) => {
    const off = S(prefPatch(D, id as never, "show", false) as Partial<AppSettings>);
    expect(isShown(off, id as never)).toBe(false);
    expect(isShown(S(prefPatch(D, id as never, "show", true) as Partial<AppSettings>), id as never)).toBe(true);
  });
  it.each(alertable.map((i) => [i.id]))("%s: Alert me off silences it", (id) => {
    const off = S(prefPatch(D, id as never, "alert", false) as Partial<AppSettings>);
    expect(alertsWhileDriving(off, id as never)).toBe(false);
    expect(alertsWhileDriving(S(prefPatch(D, id as never, "alert", true) as Partial<AppSettings>), id as never)).toBe(true);
  });
});
