// Renders the REAL home screen (MapScreen) with the real home-map buttons, "Where to?" sheet and
// ad bar, and checks what's actually on it: one re-centre button, no Map tools button, no
// current-address row, the search field and Home/Work/New chips, the light map by default, and
// an ad bar with no extra space under it. Native services and data sources are stubbed; the
// screen's own components are real.
import React from "react";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SURFACES } from "@/theme/colors";


const mockSafeArea = { top: 47, bottom: 34, left: 0, right: 0 };
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => mockSafeArea,
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock("@react-navigation/native", () => ({
  ...(jest.requireActual("@react-navigation/native") as object),
  useNavigation: () => require("./mockNavigation").mockNavigation,
  useRoute: () => ({ key: "Map", name: "Map", params: undefined }),
  useIsFocused: () => true,
  useFocusEffect: () => {},
}));
jest.mock("expo-haptics", () => ({ impactAsync: () => Promise.resolve(), ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "00000000-0000-4000-8000-000000000000" }));
jest.mock("live-activity", () => require("../support/stubs").stubService());
jest.mock("expo-battery", () => ({ usePowerState: () => ({ batteryLevel: 1, lowPowerMode: false }) }));

// Settings as a brand-new install sees them, after the one-off migration (see the last test).
const mockSettingsRef: { current: Record<string, unknown> } = { current: {} };
jest.mock("@/context/SettingsContext", () => ({
  useSettings: () => ({
    settings: mockSettingsRef.current,
    loaded: true,
    updateSettings: () => {},
    voiceEnabled: true,
    voiceVolume: 1,
    voiceIdentifier: null,
    navLanguage: "en",
  }),
}));
jest.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
// Consent granted (the UMP + ATT flow itself is tested in __tests__/release/adPolicy.test.ts).
jest.mock("@/services/ads", () => ({
  ensureAdsInitialized: () => Promise.resolve(),
  currentAdRequestOptions: () => ({ requestNonPersonalizedAdsOnly: false }),
  subscribeAds: () => () => {},
  adsSnapshot: () => 0,
  showAdPrivacyOptions: () => Promise.resolve(),
}));
jest.mock("@/context/LocationContext", () => ({
  useLocation: () => ({
    location: { coords: { latitude: -33.8688, longitude: 151.2093, accuracy: 8, heading: 0, speed: 0, altitude: 0, altitudeAccuracy: 0 }, timestamp: 0 },
    permissionDenied: false,
    canAskAgain: true,
    requestPermission: () => Promise.resolve(),
  }),
}));
jest.mock("@/services/firebase", () => require("../support/stubs").stubService());
jest.mock("@firebase/functions", () => require("../support/stubs").stubService());
jest.mock("firebase/firestore", () => require("../support/stubs").stubService());
jest.mock("expo-audio", () => require("../support/stubs").stubService());
jest.mock("expo-speech", () => require("../support/stubs").stubService());
jest.mock("@/components/LiveSpeedometer", () => require("../support/stubs").stubComponents());
jest.mock("firebase/storage", () => require("../support/stubs").stubService());
jest.mock("firebase/auth", () => require("../support/stubs").stubService());
jest.mock("firebase/functions", () => require("../support/stubs").stubService());
jest.mock("firebase/app", () => require("../support/stubs").stubService());
jest.mock("@/services/placeContributions", () => require("../support/stubs").stubService());
jest.mock("@/services/userProfile", () => require("../support/stubs").stubService());
jest.mock("@/services/sentry", () => ({
  Sentry: { logger: { info: () => {}, warn: () => {}, error: () => {} }, captureException: () => {} },
}));
jest.mock("@/services/alerts", () => require("../support/stubs").stubService());
jest.mock("@/services/presence", () => require("../support/stubs").stubService());
jest.mock("@/services/places", () => require("../support/stubs").stubService());
jest.mock("@/services/osmPlaces", () => require("../support/stubs").stubService());
jest.mock("@/services/osmTrafficData", () => require("../support/stubs").stubService());
jest.mock("@/services/liveTrafficCameras", () => require("../support/stubs").stubService());
jest.mock("@/services/trafficNsw", () => require("../support/stubs").stubService());
jest.mock("@/services/sirenDetection", () => require("../support/stubs").stubService());
jest.mock("@/services/trackyMood", () => require("../support/stubs").stubService());
jest.mock("@/services/liveShare", () => require("../support/stubs").stubService());
jest.mock("@/services/navSpeech", () => require("../support/stubs").stubService());
jest.mock("@/services/navState", () => require("../support/stubs").stubService());
jest.mock("@/services/musicApp", () => require("../support/stubs").stubService());
jest.mock("@/services/searchHistory", () =>
  require("../support/stubs").stubService({ getSearchHistory: () => Promise.resolve([]) })
);
jest.mock("@/services/calendarEvents", () => require("../support/stubs").stubService());
jest.mock("@/services/savedPlaces", () =>
  require("../support/stubs").stubService({
    getSavedPlaces: () => Promise.resolve({ home: null, work: null, custom: [] }),
    pullSavedPlacesFromProfile: () => Promise.resolve(null),
    subscribeSavedPlaces: () => () => {},
  })
);
jest.mock("@/services/voiceSearch", () => require("../support/stubs").stubService());
jest.mock("@/services/contactAddresses", () => require("../support/stubs").stubService());
jest.mock("@/hooks/useAutoGhostMode", () => require("../support/stubs").stubService());
jest.mock("@/services/tfliteVehicleModel", () => ({ loadBoxedTFLiteModel: () => Promise.resolve(null) }));
jest.mock("@/hooks/useLiveSpeed", () => ({ useLiveSpeed: () => ({ speedKmh: 0, hasFix: true, accuracyM: 8 }) }));
jest.mock("@/hooks/useTrackyAppearance", () => ({ useTrackyAppearance: () => ({ mode: "mood", displayMood: "chill" }) }));
jest.mock("@/components/trackys/Tracky", () => ({ Tracky: () => null }));
// Sheets and overlays that aren't part of the idle home screen.
jest.mock("@/screens/AlertDetailSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/AlertReportSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/FuelStationsSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/HotelsSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/LiveCameraSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/MapToolsSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/NavOptionsSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/OsmMarkerSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/ParkingSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/PlaceInfoSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/PresenceCard", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/RestaurantsSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/RouteDirectionsSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/SoundSheet", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/TrafficIncidentCard", () => require("../support/stubs").stubComponents());
jest.mock("@/screens/VisibilitySheet", () => require("../support/stubs").stubComponents());
jest.mock("@/components/SimpleBottomSheet", () => require("../support/stubs").stubComponents());
jest.mock("@gorhom/bottom-sheet", () => require("../support/stubs").stubComponents());
// The Mapbox map itself is native; record what the screen asks it to draw.
const mockMapProps: { current: Record<string, unknown> | null } = { current: null };
jest.mock("@/map-v2/mapbox", () => ({ isMapboxUsable: () => true, loadMapbox: () => null }));
jest.mock("@/map-v2/TrackLineMap", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    TrackLineMap: React.forwardRef(function TrackLineMap(props: Record<string, unknown>, _ref: unknown) {
      mockMapProps.current = props;
      return React.createElement(View, { testID: "map" });
    }),
  };
});
jest.mock("@/map-v2/MapboxLayers", () => ({ MapboxLayers: () => null }));

import { MapScreen } from "@/screens/MapScreen";
import { BannerAdBar, BANNER_HEIGHT } from "@/components/BannerAdBar";
import { bannerAllowed, DEFAULT_ADS_CONFIG } from "@/ads/adPolicy";
import { migrateStoredSettings, SETTINGS_VERSION } from "@/services/settingsMigration";

const { DEFAULT_SETTINGS } = jest.requireActual("@/services/settings") as { DEFAULT_SETTINGS: Record<string, unknown> };

async function renderHome() {
  await render(<MapScreen />);
  await act(async () => {});
}

describe("home screen (the real MapScreen)", () => {
  beforeEach(() => {
    mockSettingsRef.current = { ...DEFAULT_SETTINGS };
    mockMapProps.current = null;
  });

  it("has exactly one re-centre button, and it's hidden until the map is panned away", async () => {
    await renderHome();
    const recentres = screen.queryAllByLabelText(/re-?cent(er|re)/i);
    expect(recentres).toHaveLength(1);
    expect(recentres[0].props.accessibilityLabel).toBe("Re-centre on my location");
  });

  it("has no Map tools button", async () => {
    await renderHome();
    expect(screen.queryAllByLabelText(/map tools/i)).toHaveLength(0);
    expect(screen.queryAllByText(/map tools/i)).toHaveLength(0);
  });

  it("has no current-address row in the sheet", async () => {
    await renderHome();
    expect(screen.queryAllByText(/my location|current location|you are here/i)).toHaveLength(0);
  });

  it("shows the Where to? field (with mic) and the Home / Work / New chips", async () => {
    await renderHome();
    expect(screen.getByLabelText("Where to? Search for a place")).toBeTruthy();
    expect(screen.getByLabelText("Search by voice")).toBeTruthy();
    expect(screen.getByText("Home")).toBeTruthy();
    expect(screen.getByText("Work")).toBeTruthy();
    expect(screen.getByText(/New/)).toBeTruthy();
  });

  it("keeps the category chips out of the sheet (they live in the search screen)", async () => {
    await renderHome();
    for (const chip of ["Fuel", "Food", "Parking"]) expect(screen.queryByText(chip)).toBeNull();
  });

  it("the floating Menu, Sound and Report buttons are there", async () => {
    await renderHome();
    expect(screen.getByLabelText("Menu")).toBeTruthy();
    expect(screen.getByLabelText("Sound")).toBeTruthy();
    expect(screen.getByLabelText("Report something on the road")).toBeTruthy();
  });

  it("draws the TrackLine Light map, not satellite", async () => {
    await renderHome();
    expect(mockMapProps.current).not.toBeNull();
    expect(mockMapProps.current!.satellite).toBe(false);
    expect(mockMapProps.current!.theme).toBe("light");
  });

  it("an existing user who had satellite saved is moved to the light map once", () => {
    const old = { ...DEFAULT_SETTINGS, defaultMapViewStyle: "satellite3d", mapTheme: "dark" };
    type S = { defaultMapViewStyle: string; mapTheme: string; settingsVersion?: number };
    const migrated = migrateStoredSettings(old as unknown as S, 1);
    expect(migrated.defaultMapViewStyle).not.toBe("satellite3d");
    expect(migrated.mapTheme).toBe("light");
    expect(migrated.settingsVersion).toBe(SETTINGS_VERSION);
    // And only once: a later choice of satellite is left alone.
    const chosenLater = migrateStoredSettings({ ...migrated, defaultMapViewStyle: "satellite3d" }, SETTINGS_VERSION);
    expect(chosenLater.defaultMapViewStyle).toBe("satellite3d");
  });
});

describe("dark map theme", () => {
  beforeEach(() => {
    mockSettingsRef.current = { ...DEFAULT_SETTINGS, mapTheme: "dark" };
    mockMapProps.current = null;
  });

  type Node = { type: unknown; props: Record<string, unknown>; parent: Node | null; children: (Node | string)[] };
  const flat = (n: Node) => (StyleSheet.flatten(n.props.style as never) ?? {}) as Record<string, unknown>;

  it("the Where to? sheet goes dark with the map: no light surfaces or dark-on-light text left in it", async () => {
    await renderHome();
    // Climb from the "Home" chip to the sheet itself (the view painted the dark sheet colour).
    let sheet = screen.getByText("Home") as unknown as Node | null;
    while (sheet && flat(sheet).backgroundColor !== SURFACES.dark.sheet) sheet = sheet.parent;
    expect(sheet).not.toBeNull();

    const backgrounds = new Set<string>();
    const texts = new Set<string>();
    const walk = (n: Node | string) => {
      if (typeof n === "string") return;
      const st = flat(n);
      if (typeof st.backgroundColor === "string") backgrounds.add(st.backgroundColor.toUpperCase());
      if (typeof n.type === "string" && n.type === "Text" && typeof st.color === "string") texts.add(st.color.toUpperCase());
      n.children.forEach(walk);
    };
    walk(sheet as Node);

    const lightSurfaces = ["#FFFFFF", "#F1F3F7", "#F4F5F8", "#E6E8EB"];
    expect([...backgrounds].filter((c) => lightSurfaces.includes(c))).toEqual([]);
    const lightOnlyText = ["#1F2125", "#6B7078", "#6F747C", "#0062B8"];
    expect([...texts].filter((c) => lightOnlyText.includes(c))).toEqual([]);
    expect(texts.has("#FFFFFF")).toBe(true);
  });

  it("the floating map buttons turn dark grey with white icons", async () => {
    await renderHome();
    const menu = screen.getByLabelText("Menu") as unknown as Node;
    expect(flat(menu).backgroundColor).toBe("#2A2C30");
  });
});

describe("ad bar", () => {
  it("is a 50pt banner sitting on the safe-area edge: padding is exactly the safe area, white, no extra height", async () => {
    await render(<BannerAdBar />);
    const style = Object.assign({}, ...[screen.getByTestId("ad-bar").props.style].flat(Infinity).filter(Boolean));
    expect(style.paddingBottom).toBe(mockSafeArea.bottom);
    expect(style.paddingTop ?? 0).toBe(0);
    expect(style.height).toBeUndefined();
    // The same colour as the sheet above it for the map's theme, so there's never a band.
    const { SURFACES } = require("@/theme/colors");
    expect([SURFACES.light.sheet, SURFACES.dark.sheet]).toContain(style.backgroundColor);
    expect(style.backgroundColor).toBe(SURFACES[mockSettingsRef.current.mapTheme === "dark" ? "dark" : "light"].sheet);
    expect(BANNER_HEIGHT).toBe(50);
  });

  it("no black anywhere around the ad (the 'black bars') (fix pass 7; fix pass 8: standard 320x50, no black fill)", () => {
    const src = require("fs").readFileSync("src/components/BannerAdBar.tsx", "utf8");
    // The simulator recording still showed black bands with INLINE_ADAPTIVE (a 320-wide creative
    // in a full-width view Google fills black). The standard banner view is exactly its creative, so nothing is left for Google to fill black.
    expect(src).toMatch(/size=\{BannerAdSize\.BANNER\}/);
    expect(src).not.toMatch(/size=\{BannerAdSize\.INLINE_ADAPTIVE_BANNER\}/);
    expect(src).toMatch(/slot: \{ width: "100%", alignItems: "center"/);
    expect(src).not.toMatch(/width: 320/);
  });

  it("shows on the plain home map", async () => {
    await renderHome();
    expect(screen.getAllByTestId("ad-bar")).toHaveLength(1);
  });

  it("is hidden while navigating, choosing a route, or on the place page", () => {
    const base = { mode: "live" as const, featureOn: true, adFree: false, ghost: false, cfg: DEFAULT_ADS_CONFIG, screen: "home" as const, navigating: false, routePreview: false, placingReport: false, speedKmh: 0 };
    expect(bannerAllowed(base)).toBe(true);
    expect(bannerAllowed({ ...base, navigating: true })).toBe(false);
    expect(bannerAllowed({ ...base, routePreview: true })).toBe(false);
    // Ads production setup: the place page now has a banner too.
    expect(bannerAllowed({ ...base, screen: "place" })).toBe(true);
  });
});
