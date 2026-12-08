// Waze-match 4 §2: the map a little darker and richer, clean not heavy -- in light and dark.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { buildStyle, DARK_PALETTE, LIGHT_PALETTE, MOTORWAY_LANE_MIN_ZOOM, ROAD_WIDTHS, type StylePalette } from "@/map-v2/styles/buildStyle";
import { checkPalette } from "@/map-v2/styles/styleContrast";
import { contrastRatio } from "@/theme/colors";

type Layer = { id: string; minzoom?: number; layout?: Record<string, unknown>; paint?: Record<string, unknown> };
const layers = (p: StylePalette) => (buildStyle(p) as { layers: Layer[] }).layers;
const L = (p: StylePalette, id: string) => layers(p).find((l) => l.id === id)!;
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114;
};

describe("light: the requested colours", () => {
  it("ground, parks, water", () => {
    expect(L(LIGHT_PALETTE, "land").paint!["background-color"]).toBe("#ECEEF1");
    expect(L(LIGHT_PALETTE, "parks").paint!["fill-color"]).toBe("#BFEFC6");
    expect(L(LIGHT_PALETTE, "water").paint!["fill-color"]).toBe("#9FD3F2");
  });
  it("local roads white with a #C9CDD3 edge", () => {
    for (const c of ["residential", "tertiary", "service"]) {
      expect(L(LIGHT_PALETTE, `road-${c}`).paint!["line-color"]).toBe("#FFFFFF");
      expect(L(LIGHT_PALETTE, `road-casing-${c}`).paint!["line-color"]).toBe("#C9CDD3");
    }
  });
  it("arterials slightly wider than local roads, with a darker grey edge", () => {
    for (const c of ["primary", "secondary"]) {
      expect(ROAD_WIDTHS[c as "primary"].z14).toBeGreaterThan(ROAD_WIDTHS.tertiary.z14);
      const edge = L(LIGHT_PALETTE, `road-casing-${c}`).paint!["line-color"] as string;
      expect(lum(edge)).toBeLessThan(lum("#C9CDD3"));
    }
    expect(ROAD_WIDTHS.primary).toEqual({ z14: 5.5, z18: 14 });
  });
  it("motorways grey-blue, with dashed lane lines from z16 (Mapbox 15)", () => {
    const m = L(LIGHT_PALETTE, "road-motorway").paint!["line-color"] as string;
    const n = parseInt(m.slice(1), 16);
    expect((n & 255) - ((n >> 16) & 255)).toBeGreaterThan(25); // bluer than red: grey-blue
    const lanes = L(LIGHT_PALETTE, "road-motorway-lanes");
    expect(lanes.minzoom).toBe(MOTORWAY_LANE_MIN_ZOOM);
    expect(MOTORWAY_LANE_MIN_ZOOM).toBe(15);
    expect(lanes.paint!["line-dasharray"]).toEqual([3, 3]);
    // Drawn over the motorway fill.
    const ids = layers(LIGHT_PALETTE).map((l) => l.id);
    expect(ids.indexOf("road-motorway-lanes")).toBeGreaterThan(ids.indexOf("road-motorway"));
  });
  it("labels bold dark grey with a white halo", () => {
    for (const c of ["primary", "residential"]) {
      const l = L(LIGHT_PALETTE, `road-label-${c}`);
      expect((l.layout!["text-font"] as string[])[0]).toMatch(/Bold/);
      expect(l.paint!["text-color"]).toBe("#2F3640");
      expect(l.paint!["text-halo-color"]).toBe("#FFFFFF");
    }
    expect(contrastRatio("#2F3640", "#FFFFFF")).toBeGreaterThan(7);
  });
});

describe("dark: the same structure, for night", () => {
  it("arterials lighter than local streets; motorway its own colour with lane dashes", () => {
    expect(lum(DARK_PALETTE.arterial)).toBeGreaterThan(lum(DARK_PALETTE.road));
    expect(lum(DARK_PALETTE.arterialCasing)).toBeLessThanOrEqual(lum(DARK_PALETTE.roadCasing));
    expect(L(DARK_PALETTE, "road-motorway-lanes").paint!["line-color"]).toBe(DARK_PALETTE.motorwayLane);
    expect(L(DARK_PALETTE, "road-label-residential").layout!["text-font"]).toEqual(L(LIGHT_PALETTE, "road-label-residential").layout!["text-font"]);
  });
  it("both pass every contrast rule (roads, labels, water, route)", () => {
    expect(checkPalette(LIGHT_PALETTE).filter((r) => !r.ok)).toEqual([]);
    expect(checkPalette(DARK_PALETTE).filter((r) => !r.ok)).toEqual([]);
  });
});

describe("the shipped style files are the built ones", () => {
  it.each<[string, StylePalette]>([["trackline-light.json", LIGHT_PALETTE], ["trackline-dark.json", DARK_PALETTE]])("%s", (file, p) => {
    const shipped = JSON.parse(readFileSync(`src/map-v2/styles/${file}`, "utf8"));
    expect(shipped.layers.find((l: Layer) => l.id === "land").paint["background-color"]).toBe(p.land);
    expect(shipped.layers.some((l: Layer) => l.id === "road-motorway-lanes")).toBe(true);
  });
});
