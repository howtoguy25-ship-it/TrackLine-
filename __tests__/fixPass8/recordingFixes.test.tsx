// Bugs the simulator recording showed (fix pass 8 proof run, EAS workflow 01a22a8a).
import React from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { bannerHiddenOffset, AlertBanner } from "@/components/AlertBanner";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));

describe("red strip across the top of every screen", () => {
  // The banner starts at safe-area top + 12 (59 pt on a 16 Plus) and is ~68 pt tall.
  const top = 59;
  const height = 68;
  it("the old fixed 120 pt slide left its bottom 7 pt on screen", () => {
    expect(top - 120 + height).toBe(7);
  });
  it("now it slides its own top + height (and the shadow) off screen", () => {
    expect(top + bannerHiddenOffset(top, height) + height).toBeLessThan(0);
    expect(top + bannerHiddenOffset(top, 140) + 140).toBeLessThan(0);
  });
  it("hidden = not drawn at all", async () => {
    await render(<AlertBanner visible={false} message="Emergency vehicle nearby" onDismiss={() => {}} />);
    expect(screen.queryByTestId("alert-banner")).toBeNull();
    await render(<AlertBanner visible message="Emergency vehicle nearby" onDismiss={() => {}} />);
    expect(screen.getByTestId("alert-banner")).toBeTruthy();
  });
});

describe("Food sheet: no empty gap under the area chips", () => {
  it("every horizontal chip row is told not to grow (a horizontal ScrollView in a column fills spare height)", () => {
    const src: string = require("fs").readFileSync("src/components/places/NearbyPlacesSheet.tsx", "utf8");
    const rows = src.match(/<ScrollView horizontal[^>]*>/g) ?? [];
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const r of rows) expect(r).toMatch(/style=\{styles\.chipRow\}/);
    expect(src).toMatch(/chipRow: \{ flexGrow: 0, flexShrink: 0 \}/);
  });
});

describe("adding a stop while driving: the preview shows the route through it", () => {
  // Seen in the recording: "Add this stop to your route?" over an empty street at close zoom. The
  // fit's own padding was added on top of the driving padding (~370 pt top + the bottom bar),
  // leaving ~100 pt for a 50 km route.
  const read = (f: string) => require("fs").readFileSync(f, "utf8") as string;
  it("fits over the drive use only their own padding", () => {
    const map = read("src/map-v2/TrackLineMap.tsx");
    expect(map).toMatch(/padding: options\?\.basePadding === false \? fitPadding\(options\.edgePadding\) : mapboxPadding\(options\?\.edgePadding\)/);
    const screen = read("src/screens/MapScreen.tsx");
    const fits = screen.match(/camera\.fit\("focus", detailedRoutePolyline\((preview|fresh)\), \{[\s\S]{0,260}basePadding: false,/g) ?? [];
    expect(fits.length).toBe(2);
  });
  it("the driving padding plus the old fit padding left almost nothing on a 932 pt screen", () => {
    const { navFollowPadding } = require("@/nav/navCamera") as typeof import("@/nav/navCamera");
    const base = navFollowPadding(932, 100);
    expect(932 - (base.top + 120) - (base.bottom + 220)).toBeLessThan(150);
  });
});

describe("search along the route: category labels not cut off", () => {
  it("the tile row never shrinks under the results list", () => {
    const src = require("fs").readFileSync("src/components/SearchAlongRouteSheet.tsx", "utf8") as string;
    expect(src).toMatch(/tilesScroll: \{ flexGrow: 0, flexShrink: 0 \}/);
  });
});
