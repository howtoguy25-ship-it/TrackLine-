// M2-D surface materials on our own style: tiers, Low Power Mode, worn lane paint, wet roads that
// never cost the route line its contrast, no shadow pass, and nothing changed with the flag off.
import { describe, expect, it } from "@jest/globals";
import light from "@/map-v2/styles/trackline-light.json";
import dark from "@/map-v2/styles/trackline-dark.json";
import { buildStyle, THEME_PALETTES } from "@/map-v2/styles/buildStyle";
import {
  MARKING_OPACITY,
  ROUTE_COLOUR,
  ROUTE_MIN_CONTRAST,
  WET_DARKEN,
  WORN_LANE_DASH,
  applyMaterials,
  materialTier,
  roadFillColours,
  surfaceMaterials,
  wetRoadColour,
  worstContrast,
} from "@/map-v2/styles/materials";
import { contrastRatio, darken } from "@/theme/colors";

type S = { layers: { id: string; type: string; paint?: Record<string, unknown> }[] };
const styles: [string, S][] = [
  ["light (prebuilt)", light as unknown as S],
  ["dark (prebuilt)", dark as unknown as S],
  ...Object.entries(THEME_PALETTES).map(([k, p]) => [`${k} (built)`, buildStyle(p) as unknown as S] as [string, S]),
];
const full = surfaceMaterials({ on: true, tier: "full", lowPowerMode: false, raining: true })!;
const layer = (s: S, id: string) => s.layers.find((l) => l.id === id)!;

describe("device tiers and Low Power Mode", () => {
  it.each([
    ["iPhone14,2", "full"], // iPhone 13 Pro (A15)
    ["iPhone14,6", "full"], // SE 3 (A15)
    ["iPhone17,1", "full"],
    ["iPhone13,2", "reduced"], // iPhone 12 (A14)
    ["iPhone12,8", "reduced"], // SE 2
    ["iPad14,1", "full"], // mini 6 (A15)
    ["iPad13,4", "full"], // M1 iPad Pro
    ["iPad13,1", "reduced"], // Air 4 (A14)
    ["iPhone", "reduced"],
  ])("%s is %s", (model, tier) => {
    expect(materialTier(model, "ios")).toBe(tier);
  });
  it("Android and unknown devices are reduced", () => {
    expect(materialTier("SM-S918B", "android")).toBe("reduced");
    expect(materialTier(null, "ios")).toBe("reduced");
  });
  it("flag off: nothing", () => {
    expect(surfaceMaterials({ on: false, tier: "full", lowPowerMode: false, raining: true })).toBeNull();
  });
  it("Low Power Mode turns off wet roads and shadows", () => {
    expect(surfaceMaterials({ on: true, tier: "full", lowPowerMode: true, raining: true })).toEqual({ tier: "full", wornMarkings: true, wet: false, shadows: false });
  });
  it("older devices keep plain lane dashes (unlit markings)", () => {
    expect(surfaceMaterials({ on: true, tier: "reduced", lowPowerMode: false, raining: false })).toEqual({ tier: "reduced", wornMarkings: false, wet: false, shadows: false });
  });
});

describe("the style", () => {
  it.each(styles)("%s: flag off returns it untouched", (_n, s) => {
    expect(applyMaterials(s, null)).toBe(s);
  });
  it.each(styles)("%s: no lights and no shadow-casting layer are ever added (zero shadow passes)", (_n, s) => {
    const out = applyMaterials(s, full) as unknown as Record<string, unknown> & S;
    expect(out.lights).toBeUndefined();
    expect(JSON.stringify(out)).not.toMatch(/cast-shadows|shadow/);
    expect(out.layers.map((l) => l.id)).toEqual(s.layers.map((l) => l.id));
  });
  it.each(styles)("%s: worn lane dashes keep the 6-unit period and 0.9 opacity", (_n, s) => {
    const before = layer(s, "road-motorway-lanes");
    if (!before) return;
    const after = layer(applyMaterials(s, full), "road-motorway-lanes");
    expect(after.paint!["line-dasharray"]).toEqual(WORN_LANE_DASH);
    expect(WORN_LANE_DASH.reduce((a, b) => a + b, 0)).toBeCloseTo(6, 6);
    expect(after.paint!["line-color"]).toBe(before.paint!["line-color"]);
    const op = after.paint!["line-opacity"] as unknown[];
    expect(Math.max(...op.filter((v, i) => i >= 3 && i % 2 === 0 && typeof v === "number").map(Number))).toBe(MARKING_OPACITY);
    // Reduced tier: the plain dashes stay exactly as they were.
    const reduced = surfaceMaterials({ on: true, tier: "reduced", lowPowerMode: false, raining: true });
    expect(layer(applyMaterials(s, reduced), "road-motorway-lanes")).toEqual(before);
  });
  it.each(styles)("%s: wet changes the road fills only (not casings, lanes or anything else)", (_n, s) => {
    const out = applyMaterials(s, { tier: "reduced", wornMarkings: false, wet: true, shadows: false });
    for (let i = 0; i < s.layers.length; i++) {
      const a = s.layers[i];
      const b = out.layers[i];
      if (/^road-(motorway|trunk|primary|secondary|tertiary|residential|service)$/.test(a.id)) continue;
      expect(b).toEqual(a);
    }
  });
});

describe("exit-lane contrast holds wet and dry", () => {
  it.each(styles)("%s: wet never takes the route below 3:1 (or below its dry contrast where that's already lower)", (_n, s) => {
    const dryColours = roadFillColours(s);
    const wetColours = roadFillColours(applyMaterials(s, full));
    dryColours.forEach((dry, i) => {
      const floor = Math.min(ROUTE_MIN_CONTRAST, contrastRatio(ROUTE_COLOUR, dry));
      expect(contrastRatio(ROUTE_COLOUR, wetColours[i])).toBeGreaterThanOrEqual(floor - 1e-9);
    });
    expect(worstContrast(ROUTE_COLOUR, wetColours)).toBeGreaterThanOrEqual(Math.min(ROUTE_MIN_CONTRAST, worstContrast(ROUTE_COLOUR, dryColours)) - 1e-9);
  });
  it.each(styles)("%s: lane paint stays at least as visible on a wet motorway", (_n, s) => {
    const lanes = layer(s, "road-motorway-lanes");
    if (!lanes) return;
    const lane = lanes.paint!["line-color"] as string;
    const dry = layer(s, "road-motorway").paint!["line-color"] as string;
    const wet = layer(applyMaterials(s, full), "road-motorway").paint!["line-color"] as string;
    expect(contrastRatio(lane, wet)).toBeGreaterThanOrEqual(contrastRatio(lane, dry) - 1e-9);
  });
  it("regression: a flat 14% darkening would have dropped the light theme's route under 3:1", () => {
    const flat = roadFillColours(light as unknown as S).map((c) => darken(c, WET_DARKEN));
    expect(worstContrast(ROUTE_COLOUR, flat)).toBeLessThan(3);
  });
  it("wet roads really do change where they can (not a silent no-op)", () => {
    const changed = styles.filter(([, s]) => roadFillColours(s).some((c) => wetRoadColour(c) !== c));
    expect(changed.length).toBeGreaterThan(0);
  });
});

describe("wiring", () => {
  const fs = require("fs") as typeof import("fs");
  const MAP = fs.readFileSync("src/screens/MapScreen.tsx", "utf8");
  const TLM = fs.readFileSync("src/map-v2/TrackLineMap.tsx", "utf8");
  it("off by default, and the map applies materials last (null = untouched)", () => {
    const { isSwapOn } = require("@/remote/swapFlags");
    const { EMPTY_CONFIG } = require("@/remote/appConfig");
    expect(isSwapOn(EMPTY_CONFIG, "surfaceMaterials", { uid: "u", country: "AU" })).toBe(false);
    expect(MAP).toMatch(/const materialsOn = useSwapFlag\("surfaceMaterials"\);/);
    expect(MAP).toMatch(/materials=\{surfaceMaterialsNow\}/);
    expect(TLM).toMatch(/withRankedBadges\(applyMaterials\(style as \{ layers: \{ id: string; type: string \}\[\] \}, materials\)\)/);
  });
  it("Low Power Mode comes from the battery state; rain from the weather check, only while on", () => {
    // Regression: the inputs must be defined before the memo reads them (it once read currentLatLng too early).
    expect(MAP.indexOf("const hasFixForRain = !!currentLatLng;")).toBeGreaterThan(MAP.indexOf("const currentLatLng = useMemo("));
    expect(MAP.indexOf("const surfaceMaterialsNow = useMemo(")).toBeGreaterThan(MAP.indexOf("const hasFixForRain = !!currentLatLng;"));
    expect(MAP).toMatch(/lowPowerMode: !!lowPowerMode, raining: rainingHere && hasFixForRain/);
    expect(MAP).toMatch(/if \(!materialsOn \|\| !hasFixForRain\) return;/);
  });
});
