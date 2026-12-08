// Waze-match 4 §5: the speedometer gauge (our design, Waze-style layout), its limit sign above-right
// overlapping the gauge's edge, and the street pill clear of both and of Report on every width.
import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

jest.mock("expo-audio", () => ({ useAudioPlayer: () => ({ seekTo: () => Promise.resolve(), play: () => {} }) }));
jest.mock("expo-haptics", () => ({ notificationAsync: () => Promise.resolve(), NotificationFeedbackType: { Warning: "w" } }));

import { LiveSpeedometer } from "@/components/LiveSpeedometer";
import { GAUGE_COLOURS, GAUGE_MAX, GAUGE_SIZE, GAUGE_SWEEP_DEG, gaugeArcPath, gaugeFraction, gaugeTicks, gaugeTone } from "@/speed/gauge";
import { CONTROL_GAP, SPEED_SIGN_SIZE, SPEEDOMETER_SIZE, crowded, navControlFrames, overlaps, speedPairOverlap, type Frame } from "@/nav/navControlsLayout";
import { homeControlFrames, type HomeFrame } from "@/map/homeMapLogic";

const gapBetween = (a: Frame | HomeFrame, b: Frame | HomeFrame) =>
  Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width), b.y - (a.y + a.height), a.y - (b.y + b.height));
const PHONES = [
  { width: 320, height: 568, safeTop: 20, safeBottom: 0 },
  { width: 375, height: 667, safeTop: 20, safeBottom: 0 },
  { width: 390, height: 844, safeTop: 47, safeBottom: 34 },
  { width: 430, height: 932, safeTop: 59, safeBottom: 34 },
];

describe("the gauge", () => {
  it("72 pt, a tick every 5 km/h around 270°, a longer one every 20", () => {
    expect(GAUGE_SIZE).toBe(72);
    expect(SPEEDOMETER_SIZE).toBe(72);
    expect(GAUGE_SWEEP_DEG).toBe(270);
    const ticks = gaugeTicks();
    expect(ticks).toHaveLength(GAUGE_MAX["km/h"] / 5 + 1);
    expect(ticks.filter((t) => t.major).map((t) => t.value)).toEqual([0, 20, 40, 60, 80, 100, 120, 140]);
    expect(ticks[ticks.length - 1].deg - ticks[0].deg).toBe(270);
    // Long ticks are longer.
    const len = (t: (typeof ticks)[number]) => Math.hypot(t.x2 - t.x1, t.y2 - t.y1);
    expect(len(ticks[4])).toBeGreaterThan(len(ticks[1]));
  });
  it("the arc fills with the speed: teal, amber near the limit, red past the threshold", () => {
    expect(gaugeFraction(0)).toBe(0);
    expect(gaugeFraction(70)).toBeCloseTo(0.5);
    expect(gaugeFraction(200)).toBe(1);
    expect(gaugeArcPath(0)).toBe("");
    expect(gaugeArcPath(0.8)).toMatch(/A .* 1 1 /); // past 180°: the large arc
    expect(gaugeTone(40, 60, 6)).toBe("teal");
    expect(gaugeTone(56, 60, 6)).toBe("amber");
    expect(gaugeTone(63, 60, 6)).toBe("amber");
    expect(gaugeTone(66, 60, 6)).toBe("red");
    expect(gaugeTone(120, null, 6)).toBe("teal"); // no limit known: never a guess
  });
  it.each<[number, "teal" | "amber" | "red"]>([
    [40, "teal"],
    [58, "amber"],
    [70, "red"],
  ])("renders at %i km/h in a 60 zone: the %s arc, the number, km/h", async (kmh, tone) => {
    await render(<LiveSpeedometer speedKmh={kmh} speedLimitKmh={60} visible chimeEnabled={false} thresholdKmh={6} />);
    expect(screen.getByTestId("speedometer-gauge")).toBeTruthy();
    // The arc drawn is the tone's (svg turns the colour into its own number, so the id carries it).
    expect(screen.getByTestId(`speedometer-arc-${tone}`)).toBeTruthy();
    expect(GAUGE_COLOURS[tone]).toMatch(/^#/);
    expect(screen.getByTestId("speedometer-value")).toHaveTextContent(String(kmh));
    expect(screen.getByText("km/h")).toBeTruthy();
  });
});

describe("the sign above-right of the gauge, overlapping its edge", () => {
  it("44 pt, its centre on the gauge's top-right corner: ~7 pt of overlap", () => {
    expect(SPEED_SIGN_SIZE).toBe(44);
    const f = navControlFrames({ ...PHONES[2], bottomBarHeight: 72, topBarHeight: 120, showSpeedLimit: true, showRecenter: false, showStreetChip: true });
    const g = f.speedometer!;
    const s = f.speedLimit!;
    expect(s.x + s.width / 2).toBe(g.x + g.width);
    expect(s.y + s.height / 2).toBe(g.y);
    expect(speedPairOverlap()).toBeGreaterThan(4);
    expect(speedPairOverlap()).toBeLessThan(10);
  });
});

describe("the street pill clear of the gauge, the sign and Report (≥12 pt), every width", () => {
  it.each(PHONES)("driving, $width x $height", (p) => {
    for (const showSpeedLimit of [true, false]) {
      const f = navControlFrames({ ...p, bottomBarHeight: 72, topBarHeight: 120, showSpeedLimit, showRecenter: true, showStreetChip: true, showInfoBanner: false });
      expect(overlaps(f)).toEqual([]);
      expect(crowded(f)).toEqual([]);
      const chip = f.streetChip!;
      for (const k of ["speedometer", "speedLimit", "report"] as const) if (f[k]) expect([k, gapBetween(chip, f[k]!) >= CONTROL_GAP]).toEqual([k, true]);
    }
  });
  it.each(PHONES)("home (moving, sheet at its peek), $width x $height", (p) => {
    for (const scale of [0.85, 1, 1.15]) {
      const f = homeControlFrames({ width: p.width, height: p.height, topInset: p.safeTop, scale, sheetVisibleHeight: 81, bottomInset: 0, showCompass: true, showAudioPlayer: false, showSound: true, showRecenter: false, showStreetPill: true, showSpeedometer: true, showSpeedLimit: true });
      const pill = f.streetPill!;
      for (const k of ["speedometer", "speedLimit", "report"] as const) expect([scale, k, gapBetween(pill, f[k]!) >= CONTROL_GAP]).toEqual([scale, k, true]);
      // The sign never reaches the compass column either.
      expect(gapBetween(f.speedLimit!, f.compass!)).toBeGreaterThanOrEqual(CONTROL_GAP);
    }
  });
});
