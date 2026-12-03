// Waze-match 4 §8: the trip sheet (swipe up while driving) -- gear (the drive's settings with their
// values) · arrival + duration / distance · routes; "To ..." small grey, "Via ..." bold; the
// progress line (start arrow -> pin, you on it, the real events at their places, "No events on
// route" when empty); Add a stop (round gradient icons -> search along the route); Send ETA;
// Stop (red) / Continue (blue); and it never covers the instruction bar.
import React, { createRef } from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@gorhom/bottom-sheet", () => {
  const React = require("react");
  const { View, ScrollView } = require("react-native");
  const BottomSheet = React.forwardRef(function BottomSheet(props: { children: React.ReactNode; snapPoints?: number[] }, _ref: unknown) {
    return React.createElement(View, { testID: "sheet", snapPoints: props.snapPoints }, props.children);
  });
  return { __esModule: true, default: BottomSheet, BottomSheetScrollView: ScrollView, BottomSheetView: View };
});

// Search along the route: a search that's still going (the test checks what shows before any answer).
jest.mock("@/places/alongRoute", () => ({ ...(jest.requireActual("@/places/alongRoute") as object), searchAlongRoute: jest.fn(() => new Promise(() => {})) }));

import { ADD_STOP_TILES, NavOptionsSheet } from "@/screens/NavOptionsSheet";
import { SearchAlongRouteSheet } from "@/components/SearchAlongRouteSheet";
import { tripProgress } from "@/nav/tripProgress";
import { optionsSheetHeights } from "@/travel/etaSheet";
import { ALONG_CATEGORIES } from "@/places/alongRoute";
import { lighten } from "@/components/ui/DriveTile";
import { DRIVE_TILE } from "@/theme/colors";

function sheet(over: Partial<React.ComponentProps<typeof NavOptionsSheet>> = {}) {
  const props = {
    arrivalClockText: "7:24 am",
    etaText: "9 min",
    distanceText: "3.4 km",
    distanceUnit: "km" as const,
    destinationName: "Street Food Bazaar",
    destinationAddress: "22 Garema Cct, Kingsgrove",
    viaText: "Kingsgrove Rd",
    events: [],
    ahead: [
      { key: "police-1", kind: "police" as never, title: "Police", road: "Kingsgrove Rd", aheadM: 900, etaSeconds: 120 },
      { key: "closure-1", kind: "closure" as never, title: "Road closed", road: "Bexley Rd", aheadM: 2600, etaSeconds: 400 },
    ],
    progress: { travelledM: 1000, remainingM: 3400 },
    soundValue: "Alerts only",
    loadLeaveTimes: jest.fn(async () => []),
    onShowMoreTimes: jest.fn(),
    onOpenSettings: jest.fn(),
    onRoutes: jest.fn(),
    onShareDrive: jest.fn(),
    onReportAlert: jest.fn(),
    onAddStop: jest.fn(),
    onAddStopCategory: jest.fn(),
    onSoundVoice: jest.fn(),
    mapViewLabel: "3D",
    onMapView: jest.fn(),
    avoidSummary: "Tolls",
    onAvoid: jest.fn(),
    onHelp: jest.fn(),
    onOpenDetection: jest.fn(),
    onOpenMapTools: jest.fn(),
    onEndNavigation: jest.fn(),
    onClose: jest.fn(),
    topBarBottom: 47 + 120,
    ...over,
  };
  return { props, el: <NavOptionsSheet ref={createRef() as never} {...props} /> };
}

describe("header", () => {
  it("gear · arrival + \"9 min • 3.4 km\" · routes", async () => {
    await render(sheet().el);
    expect(screen.getByTestId("eta-sheet-settings")).toBeTruthy();
    expect(screen.getByTestId("eta-sheet-arrival")).toHaveTextContent("7:24 am");
    expect(screen.getByText("9 min • 3.4 km")).toBeTruthy();
    expect(screen.getByTestId("eta-sheet-routes")).toBeTruthy();
  });
  it("the gear shows the drive's settings with their current values: sound & voice, map view, avoid, dashcam, report", async () => {
    await render(sheet().el);
    expect(screen.queryByTestId("eta-sheet-options")).toBeNull();
    await fireEvent.press(screen.getByTestId("eta-sheet-settings"));
    expect(screen.getByTestId("eta-sheet-options")).toBeTruthy();
    for (const id of ["eta-sheet-sound", "eta-sheet-map-view", "eta-sheet-avoid", "eta-sheet-dashcam", "eta-sheet-report"]) expect(screen.getByTestId(id)).toBeTruthy();
    expect(screen.getByText("Alerts only")).toBeTruthy();
    expect(screen.getByText("3D")).toBeTruthy();
    expect(screen.getByText("Tolls")).toBeTruthy();
  });
});

describe("where to", () => {
  it("\"To Street Food Bazaar, 22 Garema Cct, Kingsgrove\" small and grey, then \"Via ...\" bold", async () => {
    await render(sheet().el);
    expect(screen.getByTestId("eta-sheet-to")).toHaveTextContent("To Street Food Bazaar, 22 Garema Cct, Kingsgrove");
    const to = StyleSheet.flatten(screen.getByTestId("eta-sheet-to").props.style);
    const via = StyleSheet.flatten(screen.getByTestId("eta-sheet-via").props.style);
    expect(to.fontSize).toBeLessThan(via.fontSize as number);
    expect(via.fontWeight).toBe("800");
    expect(screen.getByTestId("eta-sheet-via")).toHaveTextContent("Via Kingsgrove Rd");
  });
});

describe("progress line", () => {
  it("you and each real event at their places along the whole trip", () => {
    const p = tripProgress(1000, 3400, [
      { key: "a", kind: "police", aheadM: 900 },
      { key: "b", kind: "closure", aheadM: 2600 },
      { key: "past-end", kind: "crash", aheadM: 5000 },
      { key: "behind", kind: "crash", aheadM: -10 },
    ]);
    expect(p.position).toBeCloseTo(1000 / 4400);
    expect(p.marks.map((m) => [m.key, Math.round(m.fraction * 100)])).toEqual([
      ["a", 43],
      ["b", 82],
    ]);
    expect(tripProgress(0, 0, [])).toEqual({ position: 0, marks: [] });
  });
  it("drawn: start arrow -> pin, you moving along it, the events on it", async () => {
    await render(sheet().el);
    expect(StyleSheet.flatten(screen.getByTestId("eta-sheet-progress-you").props.style).left).toBe(`${(1000 / 4400) * 100}%`);
    expect(screen.getByTestId("eta-sheet-progress-mark-police-1")).toBeTruthy();
    expect(screen.getByTestId("eta-sheet-progress-mark-closure-1")).toBeTruthy();
    expect(screen.queryByText("No events on route")).toBeNull();
  });
  it("\"No events on route\" when there are none", async () => {
    await render(sheet({ ahead: [] }).el);
    expect(screen.getByText("No events on route")).toBeTruthy();
  });
});

describe("Add a stop, Send ETA, Stop / Continue", () => {
  it("round gradient icons for Parking, Fuel, Food, Hotels, Coffee, EV + Search; each searches along the route", async () => {
    const { props, el } = sheet();
    await render(el);
    expect(ADD_STOP_TILES.map((t) => t.label)).toEqual(["Parking", "Fuel", "Food", "Hotels", "Coffee", "EV"]);
    for (const t of ADD_STOP_TILES) {
      expect(ALONG_CATEGORIES.some((c) => c.key === t.key)).toBe(true); // a real search-along category
      expect(screen.getByTestId(`eta-sheet-add-${t.key}-gradient`)).toBeTruthy();
      await fireEvent.press(screen.getByTestId(`eta-sheet-add-${t.key}`));
      expect(props.onAddStopCategory).toHaveBeenLastCalledWith(t.key);
    }
    await fireEvent.press(screen.getByTestId("eta-sheet-add-stop"));
    expect(props.onAddStop).toHaveBeenCalledTimes(1);
    expect(lighten(DRIVE_TILE.hotels.fill)).not.toBe(DRIVE_TILE.hotels.fill);
  });
  it("\"Send ETA\" row, then [Stop] red and [Continue] blue at the bottom", async () => {
    const { props, el } = sheet();
    await render(el);
    await fireEvent.press(screen.getByTestId("eta-sheet-share"));
    expect(props.onShareDrive).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Send ETA")).toBeTruthy();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf("Send ETA")).toBeLessThan(tree.indexOf('"Stop"'));
    expect(tree.indexOf('"Stop"')).toBeLessThan(tree.indexOf('"Continue"'));
    const src = require("fs").readFileSync("src/screens/NavOptionsSheet.tsx", "utf8");
    expect(src).toMatch(/variant="destructiveConfirm" label="Stop"/);
    expect(src).toMatch(/variant="primary" label="Continue"/);
  });
  it("never covers the instruction bar: the full height stops 120 pt under it", () => {
    for (const [h, bar] of [[844, 47 + 120], [667, 20 + 110], [932, 59 + 140]]) {
      const { full } = optionsSheetHeights(h, bar);
      expect(h - full).toBeGreaterThanOrEqual(bar + 120);
    }
  });
});

describe("search along the route, opened from the trip sheet", () => {
  it("opens on the tapped category; opened on Search it prompts (never a spinner with nothing asked)", async () => {
    const common = { route: [{ latitude: -33.9, longitude: 151.1 }, { latitude: -33.91, longitude: 151.1 }], origin: { latitude: -33.9, longitude: 151.1 }, remainingSeconds: 600, unit: "km" as const, onAddStop: jest.fn(), onGo: jest.fn(), onClose: jest.fn() };
    const r = await render(<SearchAlongRouteSheet {...common} initialCategory={null} />);
    expect(screen.getByTestId("search-along-prompt")).toBeTruthy();
    expect(screen.queryByTestId("search-along-loading")).toBeNull();
    r.unmount();
    await render(<SearchAlongRouteSheet {...common} initialCategory="hotels" />);
    expect(screen.getByTestId("search-along-hotels").props.accessibilityState).toMatchObject({ selected: true });
  });
});
