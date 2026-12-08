// Waze-match 4 §3: suburb labels -- no postcodes (map and preview), mixed case, semi-bold, softer
// blue-grey (#5A7A94), slightly smaller, white halo, at most two lines.
import { describe, expect, it } from "@jest/globals";
import { auSuburbFeatures, auSuburbs, mapSuburbName, SUBURB_LABEL_MAX_LINES, suburbLabel } from "@/map-v2/auSuburbs";
import { auSuburbLabelStyle, buildStyle, DARK_PALETTE, LIGHT_PALETTE, SUBURB_FONT } from "@/map-v2/styles/buildStyle";
import { contrastRatio } from "@/theme/colors";

type Layer = { id: string; layout?: Record<string, unknown>; paint?: Record<string, unknown> };
const style = (p = LIGHT_PALETTE) => (buildStyle(p) as { layers: Layer[] }).layers;
/** The size at a zoom from an ["interpolate", ["linear"], ["zoom"], z, v, ...] expression. */
const sizeAt = (expr: unknown[], z: number) => {
  const stops = expr.slice(3) as number[];
  for (let i = 0; i < stops.length - 2; i += 2) {
    const [z0, v0, z1, v1] = stops.slice(i, i + 4);
    if (z <= z0) return v0;
    if (z <= z1) return v0 + ((v1 - v0) * (z - z0)) / (z1 - z0);
  }
  return stops[stops.length - 1];
};

describe("no postcodes", () => {
  it("not one of the 15,000+ Australian suburb labels carries a postcode (or any 4-digit number)", () => {
    const fc = auSuburbFeatures();
    expect(fc.features.length).toBeGreaterThan(15000);
    for (const f of fc.features) {
      const name = String(f.properties!.name);
      expect([name, /\b\d{4}\b/.test(name)]).toEqual([name, false]);
      expect(f.properties).not.toHaveProperty("postcode");
    }
  });
  it("the label layer draws the name only; real examples", () => {
    expect(auSuburbLabelStyle(LIGHT_PALETTE).textField).toEqual(["get", "name"]);
    const punchbowl = auSuburbs().find((s) => s.name === "Punchbowl" && s.state === "NSW" && s.latitude < -33.8)!;
    expect(punchbowl.postcode).toBe("2196"); // still known as data
    expect(suburbLabel(punchbowl)).toBe("Punchbowl");
    expect(mapSuburbName("ACT Remainder - Belconnen")).toBe("Belconnen");
  });
});

describe("two lines at most", () => {
  it("every suburb fits on one or two lines; long names break evenly", () => {
    for (const s of auSuburbs()) expect([s.name, mapSuburbName(s.name).split("\n").length <= SUBURB_LABEL_MAX_LINES]).toEqual([s.name, true]);
    expect(mapSuburbName("Anangu Pitjantjatjara Yankunytjatjara")).toBe("Anangu Pitjantjatjara\nYankunytjatjara");
    expect(mapSuburbName("Fitzgerald River National Park")).toBe("Fitzgerald River\nNational Park");
    expect(mapSuburbName("Lakemba")).toBe("Lakemba");
  });
  it("Mapbox's own suburb labels (outside Australia / zoomed out) wrap at 10 ems", () => {
    for (const id of ["suburb-labels", "suburb-labels-intl"]) expect(style().find((l) => l.id === id)!.layout!["text-max-width"]).toBe(10);
  });
});

describe("the look", () => {
  it("mixed case, semi-bold, softer blue-grey, white halo -- on both suburb layers and the ABS layer", () => {
    expect(LIGHT_PALETTE.suburbLabel).toBe("#5A7A94");
    expect(SUBURB_FONT[0]).toBe("DIN Pro Medium");
    const abs = auSuburbLabelStyle(LIGHT_PALETTE);
    expect(abs).toMatchObject({ textTransform: "none", textFont: SUBURB_FONT, textColor: "#5A7A94", textHaloColor: "#FFFFFF" });
    for (const id of ["suburb-labels", "suburb-labels-intl"]) {
      const l = style().find((x) => x.id === id)!;
      expect(l.layout).toMatchObject({ "text-transform": "none", "text-font": SUBURB_FONT });
      expect(l.paint).toMatchObject({ "text-color": "#5A7A94", "text-halo-color": "#FFFFFF" });
    }
    // Still readable on its halo, and in dark mode.
    expect(contrastRatio("#5A7A94", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DARK_PALETTE.suburbLabel, DARK_PALETTE.labelHalo)).toBeGreaterThanOrEqual(4.5);
  });
  it("slightly smaller than before (was 14 / 18 / 20 pt at z11 / 13 / 16)", () => {
    const size = auSuburbLabelStyle(LIGHT_PALETTE).textSize as unknown[];
    expect(sizeAt(size, 11)).toBeLessThan(14);
    expect(sizeAt(size, 13)).toBeLessThan(18);
    expect(sizeAt(size, 16)).toBeLessThan(20);
    expect(sizeAt(size, 13)).toBeGreaterThanOrEqual(14); // still readable
  });
});
