// Every screen outside the map, rendered, then EVERY pressable on it pressed: nothing may throw,
// and no button may have an empty handler (a button that does nothing). The map screen, menu,
// settings, search, place page, route screen (mode row, Avoid, Leave later, Go now), alert cards
// and report pins have their own detailed press tests in this folder.
import React from "react";
import { afterAll, afterEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

// Route params for the screen being rendered (set per screen below).
let mockRouteParams: Record<string, unknown> = {};

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
  SafeAreaView: ({ children }: { children: unknown }) => children,
}));
jest.mock("@react-navigation/native", () => ({
  ...(jest.requireActual("@react-navigation/native") as object),
  useNavigation: () => require("./mockNavigation").mockNavigation,
  useRoute: () => ({ key: "X", name: "X", params: mockRouteParams }),
  useIsFocused: () => true,
  useFocusEffect: () => {},
}));
jest.mock("expo-haptics", () => ({ impactAsync: () => Promise.resolve(), notificationAsync: () => Promise.resolve(), ImpactFeedbackStyle: { Light: "light" }, NotificationFeedbackType: {} }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "00000000-0000-4000-8000-000000000000" }));
jest.mock("@/context/SettingsContext", () => ({
  // The app's real defaults (a fresh install), not a hand-made subset.
  useSettings: () => ({ settings: require("@/services/settings").DEFAULT_SETTINGS, loaded: true, updateSettings: () => {} }),
}));
// One signed-in user for the whole run (the real context hands out the same object each render).
const mockAuth = { user: { uid: "u1", isAnonymous: false, email: "a@b.c" }, authTick: 0 };
jest.mock("@/context/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("@/context/LocationContext", () => ({
  useLocation: () => ({
    location: { coords: { latitude: -33.8688, longitude: 151.2093, accuracy: 8, heading: 0, speed: 0 }, timestamp: 0 },
    permissionDenied: false,
    canAskAgain: true,
    requestPermission: () => Promise.resolve(),
  }),
}));
jest.mock("@/services/firebase", () => require("../support/stubs").stubService());
jest.mock("firebase/firestore", () => require("../support/stubs").stubService());
jest.mock("firebase/auth", () => require("../support/stubs").stubService());
jest.mock("firebase/functions", () => require("../support/stubs").stubService());
jest.mock("@firebase/functions", () => require("../support/stubs").stubService());
jest.mock("firebase/storage", () => require("../support/stubs").stubService());
jest.mock("react-native-iap", () => ({
  useIAP: () => ({ connected: false, products: [], availablePurchases: [], getAvailablePurchases: () => Promise.resolve(), fetchProducts: () => Promise.resolve(), requestPurchase: () => Promise.resolve(), finishTransaction: () => Promise.resolve() }),
  ErrorCode: { UserCancelled: "user-cancelled", SkuNotFound: "sku-not-found", ItemUnavailable: "item-unavailable" },
}));
jest.mock("expo-print", () => require("../support/stubs").stubService());
jest.mock("@react-native-google-signin/google-signin", () => {
  const { Pressable } = require("react-native");
  const GoogleSigninButton = (p: object) => require("react").createElement(Pressable, { ...p, testID: "google-button" });
  GoogleSigninButton.Size = { Wide: 1 };
  GoogleSigninButton.Color = { Light: 1 };
  return { GoogleSignin: { configure: () => {}, hasPlayServices: async () => true, signIn: async () => ({ type: "cancelled" }) }, GoogleSigninButton, isErrorWithCode: () => false, statusCodes: {} };
});
jest.mock("expo-audio", () => {
  const player = { play: () => {}, pause: () => {}, remove: () => {}, seekTo: async () => {}, replace: () => {}, addListener: () => ({ remove: () => {} }), playing: false };
  const recorder = { prepareToRecordAsync: async () => {}, record: () => {}, stop: async () => {}, uri: null };
  return {
    createAudioPlayer: () => player,
    useAudioPlayer: () => player,
    useAudioPlayerStatus: () => ({ playing: false, isLoaded: true, currentTime: 0, duration: 0 }),
    useAudioRecorder: () => recorder,
    useAudioRecorderState: () => ({ isRecording: false, durationMillis: 0, metering: -60 }),
    RecordingPresets: { HIGH_QUALITY: {} },
    AudioModule: { requestRecordingPermissionsAsync: async () => ({ granted: true, status: "granted" }) },
    requestRecordingPermissionsAsync: async () => ({ granted: true, status: "granted" }),
    setAudioModeAsync: async () => {},
  };
});
jest.mock("expo-sharing", () => require("../support/stubs").stubService());
jest.mock("expo-contacts", () => require("../support/stubs").stubService());
jest.mock("expo-calendar", () => require("../support/stubs").stubService());
jest.mock("@/services/sentry", () => ({ Sentry: { logger: { error: () => {}, warn: () => {}, info: () => {} }, captureException: () => {} } }));

import { mockNavigation, resetMockNavigation } from "./mockNavigation";

// opts.params: the screen's route params. opts.noButtons: why this screen legitimately has
// nothing to press in the test (e.g. the map can't load under Jest).
type Screen = [name: string, load: () => React.ComponentType, opts?: { params?: Record<string, unknown>; noButtons?: string }];
const SCREENS: Screen[] = [
  ["Diagnostics", () => require("@/screens/DiagnosticsScreen").DiagnosticsScreen],
  ["Licences", () => require("@/screens/LicensesScreen").LicensesScreen],
  ["Inbox", () => require("@/screens/InboxScreen").InboxScreen],
  ["Plan a drive", () => require("@/screens/PlanADriveScreen").PlanADriveScreen],
  ["Help", () => require("@/screens/HelpScreen").HelpScreen],
  ["Contact support", () => require("@/screens/SupportRequestsScreen").SupportRequestsScreen],
  ["Tracky profile", () => require("@/screens/TrackyProfileScreen").TrackyProfileScreen],
  ["Vehicle check", () => require("@/screens/VehicleCheckScreen").VehicleCheckScreen],
  // Release gate §2: the rest of the navigator's screens.
  ["Sign in", () => require("@/screens/SignInScreen").SignInScreen],
  ["Account recovery", () => require("@/screens/AccountRecoveryScreen").AccountRecoveryScreen],
  ["Phone sign in", () => require("@/screens/PhoneSignInScreen").PhoneSignInScreen],
  ["Offline maps", () => require("@/screens/OfflineMapsScreen").OfflineMapsScreen, { noButtons: "no native Mapbox under Jest: the 'not available' note only" }],
  ["Points", () => require("@/screens/PointsScreen").PointsScreen],
  ["Trip history", () => require("@/screens/TripHistoryScreen").TripHistoryScreen],
  ["My reports", () => require("@/screens/MyReportsScreen").MyReportsScreen, { noButtons: "a new driver: no reports, no strikes, nothing queued" }],
  ["Settings choice", () => require("@/screens/SettingsChoiceScreen").SettingsChoiceScreen, { params: { list: "appearance" } }],
  ["Tracky customizer", () => require("@/screens/TrackyCustomizerScreen").TrackyCustomizerScreen],
  ["Vehicle history", () => require("@/screens/VehicleHistoryScreen").VehicleHistoryScreen],
  ["Reports settings", () => require("@/screens/ReportsSettingsScreen").ReportsSettingsScreen],
  ["Report item settings", () => require("@/screens/ReportsSettingsScreen").ReportItemSettingsScreen, { params: { id: "speedCamera" } }],
  ["REV check", () => require("@/screens/RevCheckScreen").RevCheckScreen],
  ["Voice picker", () => require("@/screens/VoicePickerScreen").VoicePickerScreen],
  ["Record voice", () => require("@/screens/RecordVoiceScreen").RecordVoiceScreen],
];

/** The press handler the app wrote for a touchable host element (on its Pressable/Button). */
function handlerOf(n: { unstable_fiber: unknown }): ((...a: unknown[]) => unknown) | null {
  let f = n.unstable_fiber as { memoizedProps?: Record<string, unknown>; return?: unknown } | null;
  for (let i = 0; f && i < 8; i++, f = f.return as typeof f) {
    const onPress = f.memoizedProps?.onPress;
    if (typeof onPress === "function") return onPress as (...a: unknown[]) => unknown;
  }
  return null;
}

/** Every touchable element on screen, once per handler. */
function pressables() {
  const root = screen.root;
  if (!root) return [];
  const seen = new Set<unknown>();
  return root
    .queryAll((n) => typeof n.props.onResponderRelease === "function" || typeof n.props.onClick === "function")
    .map((n) => ({ node: n, onPress: handlerOf(n) }))
    .filter((p): p is { node: typeof p.node; onPress: (...a: unknown[]) => unknown } => !!p.onPress && !seen.has(p.onPress) && !!seen.add(p.onPress));
}

/** A handler whose body is empty does nothing when pressed. */
function isEmptyHandler(fn: (...a: unknown[]) => unknown): boolean {
  const src = Function.prototype.toString.call(fn).replace(/\s+/g, "");
  return /^(\(\)|function\w*\(\))=>?\{\}$/.test(src) || src === "()=>{}" || src === "()=>undefined" || src === "()=>null";
}

/** What a screen reader announces for a touchable: its label, or the text inside it. */
function accessibleName(n: { props: Record<string, unknown>; children: unknown[] }): string {
  const label = n.props.accessibilityLabel ?? n.props["aria-label"];
  if (typeof label === "string" && label.trim()) return label;
  const texts: string[] = [];
  const walk = (c: unknown) => {
    if (typeof c === "string") texts.push(c);
    else if (c && typeof c === "object" && "children" in c) (c as { children: unknown[] }).children.forEach(walk);
  };
  n.children.forEach(walk);
  return texts.join(" ").trim();
}

let pressedCount = 0;
const unnamedTotal: string[] = [];
afterEach(() => resetMockNavigation());
afterAll(() => {
  console.log(`[press-through] pressed ${pressedCount} buttons across ${SCREENS.length} screens`);
  console.log(`[a11y] buttons with no accessible name: ${unnamedTotal.length}${unnamedTotal.length ? "\n  " + unnamedTotal.join("\n  ") : ""}`);
});

describe("every screen: renders, and every button does something", () => {
  // Object rows: a 3-parameter callback with 2-item rows makes Jest wait for a done() callback.
  it.each(SCREENS.map(([name, load, opts]) => ({ name, load, opts })))("$name", async ({ name: _name, load, opts }) => {
    mockRouteParams = opts?.params ?? {};
    const Component = load();
    await render(<Component />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    const all = pressables();
    if (opts?.noButtons) expect(all.length).toBe(0);
    else expect(all.length).toBeGreaterThan(0);
    // Accessibility: every button has a name VoiceOver can read (its label, or its own text).
    const unnamed = all.filter((p) => !accessibleName(p.node)).map((p) => p.node.props.testID ?? "?");
    unnamedTotal.push(...unnamed.map((u) => `${_name}: ${u}`));
    // google-button is this file's stand-in for Google's native button, which has its own label.
    expect(unnamed.filter((u) => u !== "google-button")).toEqual([]);
    const empty = all.filter((p) => isEmptyHandler(p.onPress)).map((p) => p.node.props.testID ?? p.node.props.accessibilityLabel ?? "?");
    expect(empty).toEqual([]);
    for (const p of all) {
      if (p.node.props.accessibilityState?.disabled || p.node.props["aria-disabled"]) continue;
      // Pressing must never throw (an async failure is the handler's own business to show).
      await act(async () => {
        fireEvent.press(p.node);
      });
    }
    pressedCount += all.length;
    void mockNavigation;
  });
});
