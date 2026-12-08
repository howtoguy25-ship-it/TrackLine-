// Release gate add-on A: iPad / mounted tablets. Pages keep a readable width, search becomes a
// floating column, banners stay top-left beside the panel, Driving mode enlarges the driving
// text, the screen stays awake while navigating, and vehicle types are only what routing honours.
import React from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";
import { render } from "@testing-library/react-native";

let mockWindow = { width: 1376, height: 1032 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ ...mockWindow, scale: 2, fontScale: 1 }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 20, left: 0, right: 0 }) }));
jest.mock("@/components/settings/settingsScheme", () => ({ useSettingsColours: () => ({ page: "#F2F2F7" }) }));

import { Text, TextBoost } from "@/components/AppText";
import { ReadableColumn } from "@/layout/ReadableScreen";
import { ScreenLayoutProvider, useFloatingColumnStyle, useSheetPanelStyle, useTopBannerExtent } from "@/layout/LayoutContext";
import { PAGE_MAX_WIDTH } from "@/layout/screenLayout";
import { DEFAULT_SETTINGS } from "@/services/settings";
import { VEHICLE_OPTIONS } from "@/services/vehicle";

function Probe({ onValue }: { onValue: (v: unknown) => void }) {
  onValue({ column: useFloatingColumnStyle(), banner: useTopBannerExtent(), sheet: useSheetPanelStyle() });
  return null;
}
async function layoutAt(width: number, height: number) {
  mockWindow = { width, height };
  let v: { column: { left: number; width: number } | null; banner: { left: number; width: number } | null; sheet: { marginLeft: number; marginRight: number } } | null = null;
  await render(
    <ScreenLayoutProvider>
      <Probe onValue={(x) => (v = x as typeof v)} />
    </ScreenLayoutProvider>
  );
  return v!;
}

describe("tablet layout pieces", () => {
  it("iPad Pro 13 landscape (panel): search column = the panel, banners beside it, sheet on the panel", async () => {
    const v = await layoutAt(1376, 1032);
    expect(v.column).toMatchObject({ left: 12, width: 420 });
    expect(v.banner!.left).toBeGreaterThanOrEqual(12 + 420);
    expect(v.sheet.marginLeft).toBe(12);
    expect(v.sheet.marginLeft + 420 + v.sheet.marginRight).toBe(1376);
  });

  it("iPad mini portrait (card): a floating column up to 560, banners top-left", async () => {
    const v = await layoutAt(744, 1133);
    expect(v.column!.left).toBe(12);
    expect(v.column!.width).toBeLessThanOrEqual(560);
    expect(v.banner!.left).toBe(12);
  });

  it("phone / Slide Over: unchanged (full screen search, full-width banners and sheets)", async () => {
    const v = await layoutAt(320, 1032);
    expect(v.column).toBeNull();
    expect(v.banner).toBeNull();
    expect(v.sheet).toEqual({ marginLeft: 0, marginRight: 0 });
  });

  it("full-screen pages: a centred column of at most 720 on wide windows, untouched on phones", async () => {
    mockWindow = { width: 1376, height: 1032 };
    const wide = await render(
      <ReadableColumn>
        <Text>Settings</Text>
      </ReadableColumn>
    );
    const col = wide.getByTestId("readable-column");
    expect(col.props.style).toMatchObject({ alignItems: "center" });
    expect(col.children[0]).toBeTruthy();
    mockWindow = { width: 390, height: 844 };
    const phone = await render(
      <ReadableColumn>
        <Text>Settings</Text>
      </ReadableColumn>
    );
    expect(phone.queryByTestId("readable-column")).toBeNull();
    expect(PAGE_MAX_WIDTH).toBe(720);
    const nav = readFileSync("src/navigation/RootNavigator.tsx", "utf8");
    expect(nav).toMatch(/component=\{readable\(SettingsScreen\)\}/);
    expect(nav).toMatch(/component=\{readable\(MainMenuScreen\)\}/);
    expect(nav).toMatch(/name="Map" component=\{MapScreen\}/); // the map is never boxed in
  });

  it("Driving mode: text 1.3x bigger inside TextBoost (font size and line height)", async () => {
    const r = await render(
      <>
        <Text testID="normal" style={{ fontSize: 20, lineHeight: 24 }}>
          300 m
        </Text>
        <TextBoost factor={1.3}>
          <Text testID="big" style={{ fontSize: 20, lineHeight: 24 }}>
            300 m
          </Text>
        </TextBoost>
      </>
    );
    const flat = (id: string) => Object.assign({}, ...[r.getByTestId(id).props.style].flat(5).filter(Boolean));
    expect(flat("normal").fontSize).toBe(20);
    expect(flat("big").fontSize).toBeCloseTo(26);
    expect(flat("big").lineHeight).toBeCloseTo(31.2);
  });

  it("Driving mode is a real setting, off by default, wired to the instruction bar and ETA bar", () => {
    expect(DEFAULT_SETTINGS.largeDrivingMode).toBe(false);
    const map = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(map).toMatch(/const drivingTextBoost = settings\.largeDrivingMode \? LARGE_DRIVING_TEXT : 1;/);
    expect(map).toMatch(/<TextBoost factor=\{drivingTextBoost\}>\s*<NavigationInstructionCard/);
    expect(map).toMatch(/<TextBoost factor=\{drivingTextBoost\}>\s*<NavBottomBar/);
    expect(readFileSync("src/screens/SettingsScreen.tsx", "utf8")).toMatch(/title="Large driving mode"[\s\S]{0,300}updateSettings\(\{ largeDrivingMode: v \}\)/);
  });

  it("the screen stays awake while navigating, and stops when the drive ends", () => {
    const map = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(map).toMatch(/if \(!driving\) return;[\s\S]{0,120}activateKeepAwakeAsync\(NAV_KEEP_AWAKE_TAG\)[\s\S]{0,200}deactivateKeepAwake\(NAV_KEEP_AWAKE_TAG\)/);
  });

  it("the place page (sheet and View routes bar) and the route screen's top card sit on the card / panel", () => {
    const page = readFileSync("src/screens/PlacePage.tsx", "utf8");
    expect(page).toMatch(/styles\.sheet, \{ height: sheetHeight, left: panel\.marginLeft, right: panel\.marginRight/);
    expect(page).toMatch(/styles\.footer, \{[^}]*left: panel\.marginLeft, right: panel\.marginRight/);
    expect(readFileSync("src/components/RouteSelection.tsx", "utf8")).toMatch(/left: wide \? topPanel\.marginLeft : 12 \* k, right: wide \? topPanel\.marginRight : 12 \* k/);
  });

  it("vehicle types: only what routing honours (no truck, bus or van without their restrictions)", () => {
    expect(VEHICLE_OPTIONS.map((o) => o.key)).toEqual(["car", "motorcycle", "taxi"]);
  });
});
