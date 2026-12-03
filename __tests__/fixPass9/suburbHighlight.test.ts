// Fix pass 9 §4: a suburb picked from search is its official ABS area (light fill, 2 pt outline,
// glow, name centred, fitted once) -- not a red dot. Uses a real ABS answer for Punchbowl NSW.
import * as fs from "fs";
import * as path from "path";
import { describe, expect, it, jest } from "@jest/globals";
import fixture from "../fixtures/abs-sal-punchbowl.json";
import { areaBounds, cleanSuburbName, HIGHLIGHT_STYLE, isAreaPlace, labelPoint, pointInRing, suburbFitPadding } from "@/map/suburbHighlight";
import { fetchSuburbArea, parseSuburbAnswer, suburbQueryUrl } from "@/services/suburbBoundary";

describe("which places are areas", () => {
  it("suburbs, towns and postcodes are; shops and addresses aren't", () => {
    expect(isAreaPlace(["locality", "political"])).toBe(true);
    expect(isAreaPlace(["sublocality_level_1", "political"])).toBe(true);
    expect(isAreaPlace(["postal_code"])).toBe(true);
    expect(isAreaPlace(["cafe", "food", "establishment"])).toBe(false);
    expect(isAreaPlace(["street_address"])).toBe(false);
    expect(isAreaPlace(undefined)).toBe(false);
  });
  it("ABS names lose the council area", () => {
    expect(cleanSuburbName("Punchbowl (Canterbury-Bankstown - NSW)")).toBe("Punchbowl");
    expect(cleanSuburbName("Bondi")).toBe("Bondi");
  });
});

describe("the real Punchbowl boundary", () => {
  const area = parseSuburbAnswer(fixture)!;
  it("parses", () => {
    expect(area.name).toBe("Punchbowl");
    expect(area.code).toBe("13286");
    expect(area.feature.geometry.type).toBe("Polygon");
  });
  it("bounds contain the suburb (fit once to this box)", () => {
    const b = areaBounds(area.feature.geometry)!;
    expect(b.sw[0]).toBeLessThan(151.06);
    expect(b.ne[0]).toBeGreaterThan(151.04);
    expect(b.sw[1]).toBeLessThan(-33.92);
    expect(b.ne[1]).toBeGreaterThan(-33.94);
  });
  it("the name sits inside the area", () => {
    const ring = (area.feature.geometry as GeoJSON.Polygon).coordinates[0] as number[][];
    const lp = labelPoint(area.feature.geometry, [0, 0]);
    expect(pointInRing(lp, ring)).toBe(true);
  });
  it("an L-shaped area whose centre is outside uses the place's own point", () => {
    const L: GeoJSON.Polygon = { type: "Polygon", coordinates: [[[0, 0], [10, 0], [10, 1], [1, 1], [1, 10], [0, 10], [0, 0]]] };
    expect(labelPoint(L, [0.5, 5])).toEqual([0.5, 5]);
  });
  it("the fit uses its own padding: the sheet's 60% and the top buttons kept clear, real room left", () => {
    // iPhone 16 Plus (932 pt, 59 pt inset) and the smallest phone (SE: 667 pt, 20 pt inset).
    expect(suburbFitPadding(932, 59)).toEqual({ top: 131, right: 24, bottom: 583, left: 24 });
    for (const [h, inset] of [[932, 59], [844, 47], [667, 20]]) {
      const p = suburbFitPadding(h, inset);
      expect(h - p.top - p.bottom).toBeGreaterThanOrEqual(150);
    }
  });
  it("style: ~15% light-blue fill, 2 pt outline, glow", () => {
    expect(HIGHLIGHT_STYLE.fillOpacity).toBe(0.15);
    expect(HIGHLIGHT_STYLE.lineWidth).toBe(2);
    expect(HIGHLIGHT_STYLE.glowWidth).toBeGreaterThan(HIGHLIGHT_STYLE.lineWidth);
  });
});

describe("fetching", () => {
  it("asks the ABS for the suburb at the point, as GeoJSON in WGS84", () => {
    const u = new URL(suburbQueryUrl(-33.93, 151.05));
    expect(u.host).toBe("geo.abs.gov.au");
    expect(u.searchParams.get("geometry")).toBe("151.05,-33.93");
    expect(u.searchParams.get("outSR")).toBe("4326");
    expect(u.searchParams.get("f")).toBe("geojson");
  });
  it("returns the area, and remembers it", async () => {
    const f = jest.fn(async () => ({ ok: true, json: async () => fixture }) as unknown as Response);
    const a = await fetchSuburbArea(-33.9301, 151.0512, f as unknown as typeof fetch);
    expect(a?.name).toBe("Punchbowl");
    await fetchSuburbArea(-33.9301, 151.0512, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("no answer or a failure: no highlight, never a guessed shape", async () => {
    const empty = jest.fn(async () => ({ ok: true, json: async () => ({ type: "FeatureCollection", features: [] }) }) as unknown as Response);
    expect(await fetchSuburbArea(51.5, -0.12, empty as unknown as typeof fetch)).toBeNull();
    const bad = jest.fn(async () => ({ ok: false }) as unknown as Response);
    expect(await fetchSuburbArea(-33.0, 151.0, bad as unknown as typeof fetch)).toBeNull();
    const boom = jest.fn(async () => {
      throw new Error("offline");
    });
    expect(await fetchSuburbArea(-34.0, 151.0, boom as unknown as typeof fetch)).toBeNull();
  });
});

describe("wiring", () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, "../..", p), "utf8");
  const map = read("src/screens/MapScreen.tsx");
  it("an area place: fetch the boundary, fit once, no red dot; cleared on close", () => {
    expect(map).toMatch(/if \(!isAreaPlace\(place\.types\)\) \{/);
    expect(map).toMatch(/fetchSuburbArea\(place\.location\.latitude, place\.location\.longitude\)/);
    expect(map).toMatch(/camera\.fit\(\s*"focus",\s*\[\s*\{ latitude: b\.sw\[1\][\s\S]{0,160}edgePadding: suburbFitPadding\(windowHeight, insets\.top\), animated: true, basePadding: false \}/);
    // The camera moves after the page has rendered (with its sheet padding), not in the tap handler.
    const handler = map.slice(map.indexOf("const onPlaceChosen = useCallback("), map.indexOf("// Fix pass 9 §4 recording"));
    expect(handler).not.toMatch(/camera\.(move|fit)\(/);
    expect(map).toMatch(/useEffect\(\(\) => \{\s*if \(!placePage\) return;/);
    expect(map).toMatch(/placePin=\{placePage && !route && !pendingDestination && !isAreaPlace\(placePage\.types\) \? placePage\.location : null\}/);
    expect(map).toMatch(/setPlacePage\(null\);\s*setPlaceArea\(null\);/);
    expect(map).toMatch(/areaHighlight=\{/);
  });
  it("the fit's sheet share is the place page's own", () => {
    expect(read("src/screens/PlacePage.tsx")).toMatch(/export const PLACE_PAGE_SHEET_FRACTION = 0\.6;/);
    expect(read("src/map/suburbHighlight.ts")).toMatch(/const PLACE_SHEET_FRACTION = 0\.6;/);
  });
  it("place details ask Google for types", () => {
    expect(read("src/services/places.ts")).toMatch(/fields: "place_id,name,formatted_address,geometry,types"/);
  });
  it("the layer: fill, glow, outline, centred label", () => {
    const layer = read("src/map-v2/layers/AreaHighlightLayer.tsx");
    for (const id of ["area-highlight-fill", "area-highlight-glow", "area-highlight-edge", "area-highlight-label"]) expect(layer).toContain(`id="${id}"`);
    expect(read("src/map-v2/MapboxLayers.tsx")).toMatch(/<AreaHighlightLayer area=\{props\.areaHighlight \?\? null\} \/>/);
  });
});
