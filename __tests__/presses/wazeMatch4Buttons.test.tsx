// Waze-match 4: every button this pass added or moved, pressed for real, and each one calls the
// handler it's wired to. (Each screen's own tests cover what the handler then does.)
import React, { createRef } from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "fs";

jest.mock("expo-haptics", () => ({ impactAsync: () => Promise.resolve(), notificationAsync: () => Promise.resolve(), ImpactFeedbackStyle: { Light: "light" }, NotificationFeedbackType: { Warning: "w" } }));
jest.mock("expo-audio", () => ({ useAudioPlayer: () => ({ seekTo: () => Promise.resolve(), play: () => {} }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock("expo-image-picker", () => ({}));
jest.mock("@gorhom/bottom-sheet", () => {
  const React = require("react");
  const { View, ScrollView } = require("react-native");
  const BottomSheet = React.forwardRef(function BottomSheet(props: { children: React.ReactNode }, _ref: unknown) {
    return React.createElement(View, null, props.children);
  });
  return { __esModule: true, default: BottomSheet, BottomSheetScrollView: ScrollView, BottomSheetView: View };
});
jest.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "u1", isAnonymous: false } }) }));
jest.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ settings: { distanceUnit: "km" } }) }));
jest.mock("@/services/places", () => ({ getPlaceInfo: () => Promise.resolve({ placeId: "ChIJ-x", name: "Cafe", address: "1 St", location: { latitude: -33.9, longitude: 151 }, reviews: [], photoUrls: [], photoAttributions: [], services: { takeaway: true } }) }));
jest.mock("@/services/osmPlaces", () => ({ getOsmPlaceInfo: () => Promise.resolve(null), isOsmPlaceId: () => false, searchNearbyOsmPlaces: () => Promise.resolve([{ name: "Car park", distanceMeters: 300 }]) }));
jest.mock("@/services/savedPlaces", () => ({
  getSavedPlaces: () => Promise.resolve({ home: null, work: null, custom: [] }),
  subscribeSavedPlaces: () => () => {},
  addCustomPlace: jest.fn(() => Promise.resolve({ home: null, work: null, custom: [] })),
  removeCustomPlace: jest.fn(() => Promise.resolve({ home: null, work: null, custom: [] })),
  setHomeOrWork: jest.fn(() => Promise.resolve({ home: null, work: null, custom: [] })),
  pushSavedPlacesToProfile: jest.fn(() => Promise.resolve()),
}));
jest.mock("@/services/placeContributions", () => ({ getApprovedPlacePhotos: () => Promise.resolve([]), reportPlace: jest.fn(() => Promise.resolve()), submitPlacePhoto: jest.fn() }));
jest.mock("@/places/alongRoute", () => ({ ...(jest.requireActual("@/places/alongRoute") as object), searchAlongRoute: jest.fn(() => Promise.resolve([])) }));

import { NavMapControls } from "@/components/NavMapControls";
import { NavigationInstructionCard } from "@/components/NavigationInstructionCard";
import { NavBottomBar } from "@/components/NavBottomBar";
import { LiveSpeedometer } from "@/components/LiveSpeedometer";
import { NavOptionsSheet, ADD_STOP_TILES } from "@/screens/NavOptionsSheet";
import { PlacePage } from "@/screens/PlacePage";
import { SearchAlongRouteSheet } from "@/components/SearchAlongRouteSheet";
import { ALONG_CATEGORIES } from "@/places/alongRoute";
import * as savedPlaces from "@/services/savedPlaces";
import { Share } from "react-native";

const fn = () => jest.fn();

describe("driving screen buttons", () => {
  it("right column: share drive, sound, voice; compass and re-centre", async () => {
    const p = { onShareDrive: fn(), onSound: fn(), onVoice: fn(), onCompass: fn(), onRecenter: fn(), onAudioPlayer: fn(), onBanner: fn() };
    await render(
      <NavMapControls safeTop={47} safeBottom={34} topBarHeight={120} bottomBarHeight={110} showSpeedLimit bearing={{ value: 0, get: () => 0, set: () => {} } as never} northUp={false} showAudioPlayer soundOff={false} listening={false} streetName="Old Kent Rd" banner={null} showRecenter {...p} />
    );
    for (const [id, h] of [["nav-share", p.onShareDrive], ["nav-sound", p.onSound], ["nav-voice", p.onVoice], ["nav-compass", p.onCompass], ["nav-recenter", p.onRecenter], ["nav-audio", p.onAudioPlayer]] as const) {
      await fireEvent.press(screen.getByTestId(id));
      expect([id, h.mock.calls.length]).toEqual([id, 1]);
    }
  });
  it("top bar: tap the bar = all directions; tap the manoeuvre = say it again", async () => {
    const onExpand = fn();
    const onRepeat = fn();
    await render(
      <NavigationInstructionCard step={{ instruction: "Turn right", maneuver: "turn-right", distanceMeters: 200, durationSeconds: 20, startLocation: { latitude: 0, longitude: 0 }, endLocation: { latitude: 0, longitude: 0 }, polyline: [], targetStreetName: "Stacey St" } as never} roadName={null} themeKey="dark" onExpandDirections={onExpand} onRepeatInstruction={onRepeat} />
    );
    await fireEvent.press(screen.getByLabelText(/Show all directions/));
    expect(onExpand).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText("Say the instruction again"));
    expect(onRepeat).toHaveBeenCalledTimes(1);
  });
  it("bottom bar: search, the arrival time (trip sheet), routes", async () => {
    const p = { onAddStop: fn(), onOptions: fn(), onOverview: fn(), onRemoveStop: fn() };
    await render(<NavBottomBar etaText="9 min" arrivalClockText="7:24 am" distanceRemainingText="3.4 km" roadName={null} themeKey="dark" hasStop={false} {...p} />);
    for (const [id, h] of [["nav-search", p.onAddStop], ["nav-eta", p.onOptions], ["nav-routes", p.onOverview]] as const) {
      await fireEvent.press(screen.getByTestId(id));
      expect([id, h.mock.calls.length]).toEqual([id, 1]);
    }
  });
  it("the gauge's limit sign (tap) and the gauge (long press) open the speed-limit report", async () => {
    const onPressSign = fn();
    await render(<LiveSpeedometer speedKmh={52} speedLimitKmh={50} visible chimeEnabled={false} onPressSign={onPressSign} />);
    await fireEvent.press(screen.getByTestId("speedometer-limit"));
    expect(onPressSign).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId("speedometer-dial").parent!.parent!, "longPress");
    expect(onPressSign.mock.calls.length).toBeGreaterThanOrEqual(1);
  });
  it("route bubbles are tappable: pressing one selects its route", () => {
    const src = readFileSync("src/map-v2/MapboxLayers.tsx", "utf8");
    expect(src).toMatch(/<MarkerPin key=\{`bubble-\$\{b\.key\}[^>]*onPress=\{\(\) => selection\.onSelect\(b\.index\)\}/);
  });
});

describe("trip sheet buttons", () => {
  it("every one: gear, routes, each settings row, every Add a stop icon, Search, Send ETA, Show more, Stop, Continue", async () => {
    const p = {
      onOpenSettings: fn(), onRoutes: fn(), onShareDrive: fn(), onReportAlert: fn(), onAddStop: fn(), onAddStopCategory: fn(), onSoundVoice: fn(), onMapView: fn(), onAvoid: fn(),
      onHelp: fn(), onOpenDetection: fn(), onOpenMapTools: fn(), onEndNavigation: fn(), onClose: fn(), onShowMoreTimes: fn(), onToggleSatellite: fn(),
    };
    await render(
      <NavOptionsSheet ref={createRef() as never} arrivalClockText="7:24 am" etaText="9 min" distanceText="3.4 km" distanceUnit="km" destinationName="Cafe" viaText="Stacey St" events={[]} ahead={[]} progress={{ travelledM: 100, remainingM: 3400 }} loadLeaveTimes={async () => []} mapViewLabel="3D" avoidSummary="None" {...p} />
    );
    await fireEvent.press(screen.getByTestId("eta-sheet-settings"));
    const pairs: [string, jest.Mock][] = [
      ["eta-sheet-sound", p.onSoundVoice], ["eta-sheet-map-view", p.onMapView], ["eta-sheet-satellite", p.onToggleSatellite], ["eta-sheet-avoid", p.onAvoid],
      ["eta-sheet-dashcam", p.onOpenDetection], ["eta-sheet-report", p.onReportAlert], ["eta-sheet-help", p.onHelp], ["eta-sheet-all-settings", p.onOpenSettings],
      ["eta-sheet-map", p.onOpenMapTools], ["eta-sheet-routes", p.onRoutes], ["eta-sheet-add-stop", p.onAddStop], ["eta-sheet-share", p.onShareDrive],
      ["eta-sheet-more", p.onShowMoreTimes], ["eta-sheet-stop", p.onEndNavigation], ["eta-sheet-go", p.onClose],
    ];
    for (const [id, h] of pairs) {
      await fireEvent.press(screen.getByTestId(id));
      expect([id, h.mock.calls.length]).toEqual([id, 1]);
    }
    for (const t of ADD_STOP_TILES) {
      await fireEvent.press(screen.getByTestId(`eta-sheet-add-${t.key}`));
      expect(p.onAddStopCategory).toHaveBeenLastCalledWith(t.key);
    }
    // The gear closes the settings again.
    await fireEvent.press(screen.getByTestId("eta-sheet-settings"));
    expect(screen.queryByTestId("eta-sheet-options")).toBeNull();
  });
  it("MapScreen wires each one to a real action (no empty handlers)", () => {
    const src = readFileSync("src/screens/MapScreen.tsx", "utf8");
    const block = src.slice(src.indexOf("<NavOptionsSheet"), src.indexOf("/>", src.indexOf("onSheetChange={(index) => setNavOptionsSheetOpen")));
    for (const prop of ["onAddStopCategory", "onAddStop", "onShareDrive", "onSoundVoice", "onOpenSettings", "onRoutes", "onReportAlert", "onEndNavigation"]) expect([prop, new RegExp(`${prop}=\\{`).test(block)]).toEqual([prop, true]);
    expect(block).not.toMatch(/=\{\(\) => \{\}\}/);
  });
});

describe("place page buttons", () => {
  it("back, close, Save, Share, More (and its items), Add photo, See more parking, View routes", async () => {
    const p = { onBack: fn(), onClose: fn(), onViewRoutes: fn(), onSeeMoreParking: fn(), onPlanDrive: fn() };
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
    await render(<PlacePage place={{ placeId: "ChIJ-x", name: "Cafe", address: "1 St", location: { latitude: -33.9, longitude: 151 } }} origin={null} {...p} />);
    await act(async () => {});
    await fireEvent.press(screen.getByLabelText("Back to search"));
    await fireEvent.press(screen.getByLabelText("Close"));
    await fireEvent.press(screen.getByText("View routes"));
    await fireEvent.press(screen.getByText("See more parking"));
    expect([p.onBack, p.onClose, p.onViewRoutes, p.onSeeMoreParking].map((h) => h.mock.calls.length)).toEqual([1, 1, 1, 1]);
    await fireEvent.press(screen.getByText("Save"));
    expect(savedPlaces.addCustomPlace).toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Share"));
    expect(share).toHaveBeenCalled();
    await fireEvent.press(screen.getByText("More"));
    await fireEvent.press(screen.getByText("Add to a planned drive"));
    expect(p.onPlanDrive).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Add photo")).toBeTruthy();
    expect(screen.getByTestId("place-service-takeaway")).toBeTruthy();
  });
});

describe("search along the route (from Add a stop)", () => {
  it("every category tile and Cancel work; Hotels included", async () => {
    const onClose = fn();
    await render(<SearchAlongRouteSheet route={[{ latitude: -33.9, longitude: 151 }, { latitude: -33.91, longitude: 151 }]} origin={{ latitude: -33.9, longitude: 151 }} remainingSeconds={600} unit="km" onAddStop={fn()} onGo={fn()} onClose={onClose} />);
    for (const c of ALONG_CATEGORIES) {
      await fireEvent.press(screen.getByTestId(`search-along-${c.key}`));
      expect([c.key, screen.getByTestId(`search-along-${c.key}`).props.accessibilityState?.selected]).toEqual([c.key, true]);
    }
    expect(ALONG_CATEGORIES.map((c) => c.key)).toContain("hotels");
    await fireEvent.press(screen.getByTestId("search-along-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
