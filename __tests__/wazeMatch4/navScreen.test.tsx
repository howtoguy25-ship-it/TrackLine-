// Waze-match 4 §7: the navigation screen -- the top bar (manoeuvre, distance, cyan street, a small
// "then" at the right, lanes inside the bar: valid white, others grey), the map (white turn arrow on
// the road, purple callouts for the next 2-3 turns), the right column (share, sound, report), the
// gauge on the left and the bottom bar (search · arrival + "9 min • 3.4 km" · routes).
import React from "react";
import { readFileSync } from "fs";
import { describe, expect, it, jest } from "@jest/globals";
import { render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));

import { NavigationInstructionCard, NAV_BAR_STREET } from "@/components/NavigationInstructionCard";
import { LANE_TILE } from "@/components/nav/LaneStrip";
import { NavBottomBar } from "@/components/NavBottomBar";
import { CALLOUT_TURNS, calloutStepIndices, showTurnArrow, turnArrowGeometry } from "@/nav/turnArrow";
import { CONTROL_GAP, crowded, navControlFrames, overlaps } from "@/nav/navControlsLayout";
import { TURN_ARROW_HEAD_STYLE, TURN_ARROW_STYLE } from "@/map-v2/MapboxLayers";
import type { RouteStep } from "@/services/directions";

const step = (over: Partial<RouteStep>): RouteStep =>
  ({ instruction: "Turn right onto Bazentin St", maneuver: "turn-right", distanceMeters: 220, durationSeconds: 30, startLocation: { latitude: -33.9, longitude: 151.0 }, endLocation: { latitude: -33.901, longitude: 151.0 }, polyline: [], targetStreetName: "Bazentin St", ...over }) as RouteStep;

describe("top bar", () => {
  it("big manoeuvre, distance, cyan street; a small \"then\" at the RIGHT inside the bar when the next turn is close", async () => {
    await render(
      <NavigationInstructionCard step={step({})} nextStep={step({ maneuver: "turn-left", distanceMeters: 80, targetStreetName: "Railway Pde" })} roadName={null} themeKey="dark" onExpandDirections={() => {}} metersToManoeuvre={140} />
    );
    expect(screen.getByTestId("nav-distance")).toHaveTextContent("140 m");
    expect(StyleSheet.flatten(screen.getByTestId("nav-street").props.style).color).toBe(NAV_BAR_STREET);
    const bar = screen.getByTestId("nav-top-bar");
    const then = within(bar).getByTestId("nav-then-chip");
    // Inside the bar's row, after the text column: the right-hand side.
    const row = then.parent!;
    const kids = row.children as unknown as { props: { testID?: string } }[];
    expect(kids.indexOf(then as never)).toBe(kids.length - 1);
    expect(within(then).getByText("then")).toBeTruthy();
  });
  it("no \"then\" when the next turn is far", async () => {
    await render(<NavigationInstructionCard step={step({})} nextStep={step({ distanceMeters: 900 })} roadName={null} themeKey="dark" onExpandDirections={() => {}} />);
    expect(screen.queryByTestId("nav-then-chip")).toBeNull();
  });
  it("lanes: a row of arrows inside the bar -- valid white, the others grey (from lane guidance data)", async () => {
    const lanes = [
      { indications: ["left"], valid: false, active: false },
      { indications: ["straight"], valid: true, active: true, validIndication: "straight" },
      { indications: ["straight", "right"], valid: true, active: false, validIndication: "straight" },
    ];
    await render(<NavigationInstructionCard step={step({})} roadName={null} themeKey="dark" onExpandDirections={() => {}} lanes={lanes as never} />);
    expect(screen.getByTestId("nav-lanes-in-bar")).toBeTruthy();
    expect(screen.getAllByTestId("lane-valid")).toHaveLength(2);
    expect(screen.getAllByTestId("lane-other")).toHaveLength(1);
    expect(LANE_TILE.valid.arrow).toBe("#FFFFFF");
    expect(LANE_TILE.other.arrow).toMatch(/^#6B7079$/);
    expect(LANE_TILE.valid.fill).toBe("transparent");
  });
});

describe("the map: white turn arrow and the next turns' callouts", () => {
  // A right turn: north along a street, then east.
  const line = [
    { latitude: -33.9, longitude: 151.0 },
    { latitude: -33.9006, longitude: 151.0 },
    { latitude: -33.9012, longitude: 151.0 },
    { latitude: -33.9012, longitude: 151.0006 },
    { latitude: -33.9012, longitude: 151.0012 },
  ].map((p) => ({ latitude: -p.latitude - 67.8, longitude: p.longitude })); // flip so it heads north
  const turn = line[2];
  it("the shaft runs into the turn and out of it; the head points the way you go", () => {
    const a = turnArrowGeometry(line, turn)!;
    expect(a).not.toBeNull();
    expect(a.shaft).toContainEqual(turn);
    expect(a.bearing).toBeGreaterThan(80);
    expect(a.bearing).toBeLessThan(100); // east, after the right turn
    expect(a.head.longitude).toBeGreaterThan(turn.longitude);
  });
  it("shown close to the turn only, never for the arrival or right under the arrow", () => {
    expect(showTurnArrow(300, false)).toBe(true);
    expect(showTurnArrow(900, false)).toBe(false);
    expect(showTurnArrow(4, false)).toBe(false);
    expect(showTurnArrow(200, true)).toBe(false);
    expect(TURN_ARROW_STYLE.shaft).toBe("#FFFFFF");
    expect(TURN_ARROW_HEAD_STYLE).toMatchObject({ iconRotationAlignment: "map", iconPitchAlignment: "map" });
  });
  it("purple callouts for the next 2-3 turns (never the arrival)", () => {
    expect(CALLOUT_TURNS).toBe(3);
    expect(calloutStepIndices(2, 10, true)).toEqual([2, 3, 4]);
    expect(calloutStepIndices(2, 10, false)).toEqual([3, 4]); // the nearest hides on top of the arrow
    expect(calloutStepIndices(7, 10, true)).toEqual([7, 8]);
    expect(calloutStepIndices(9, 10, true)).toEqual([]);
  });
  it("wired on the map", () => {
    const src = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(src).toMatch(/turnArrow=\{turnArrow\}/);
    expect(src).toMatch(/onShareDrive=\{shareEta\}/);
  });
});

describe("controls: share / sound / report on the right, the gauge on the left", () => {
  it.each([320, 375, 390, 430])("%i pt: share above sound in the right column, report bottom-right; nothing overlaps", (width) => {
    const f = navControlFrames({ width, height: width < 380 ? 667 : 844, safeTop: 47, safeBottom: 34, bottomBarHeight: 110, topBarHeight: 120, showSpeedLimit: true, showRecenter: false, showShare: true, showSound: true, showStreetChip: true });
    expect(f.share!.x).toBe(f.sound!.x);
    expect(f.share!.y + f.share!.height + CONTROL_GAP).toBe(f.sound!.y);
    expect(f.report!.x + f.report!.width).toBe(width - 16);
    expect(f.speedometer!.x).toBe(16);
    expect(overlaps(f)).toEqual([]);
    expect(crowded(f)).toEqual([]);
  });
  it("bottom bar: search, arrival time with \"9 min • 3.4 km\", routes", async () => {
    await render(
      <NavBottomBar etaText="9 min" arrivalClockText="7:24 am" distanceRemainingText="3.4 km" roadName={null} themeKey="dark" hasStop={false} onAddStop={() => {}} onRemoveStop={() => {}} onOptions={() => {}} onOverview={() => {}} />
    );
    expect(screen.getByTestId("nav-search")).toBeTruthy();
    expect(screen.getByText("7:24 am")).toBeTruthy();
    expect(screen.getByText("9 min • 3.4 km")).toBeTruthy();
    expect(screen.getByTestId("nav-routes")).toBeTruthy();
  });
});
