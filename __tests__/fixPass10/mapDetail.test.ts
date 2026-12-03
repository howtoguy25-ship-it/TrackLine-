// Fix pass 10 §2: map detail and palette. Mapbox zoom = the app's zoom - 1.
import { describe, expect, it } from "@jest/globals";
import { buildStyle, DARK_PALETTE, LABEL_MIN_ZOOM, LIGHT_PALETTE, PATH_LINE_MIN_ZOOM, roadColour, SERVICE_LINE_MIN_ZOOM } from "@/map-v2/styles/buildStyle";
import { checkPalette } from "@/map-v2/styles/styleContrast";
import { HOME_MAP_HIDDEN, homeRoadSigns, roadFeatureReportIcon } from "@/map/roadSignVisibility";

const APP = (z: number) => z - 1;

describe("detail", () => {
  it("residential, tertiary, service streets and laneways from the app's z15; paths from z17", () => {
    expect(SERVICE_LINE_MIN_ZOOM).toBe(APP(15));
    expect(PATH_LINE_MIN_ZOOM).toBe(APP(17));
    const style = buildStyle(LIGHT_PALETTE) as { layers: { id: string; minzoom?: number }[] };
    expect(style.layers.find((l) => l.id === "road-path")?.minzoom).toBe(APP(17));
    for (const id of ["road-residential", "road-tertiary"]) expect(style.layers.find((l) => l.id === id)!.minzoom!).toBeLessThanOrEqual(APP(15));
  });
  it("every named road is named from the app's z15", () => {
    for (const z of Object.values(LABEL_MIN_ZOOM)) expect(z).toBeLessThanOrEqual(APP(15));
  });
});

describe("palette", () => {
  it("light grey ground, white streets with a medium-grey edge, grey-blue arterials, green parks, blue water", () => {
    // Waze-match 4 §2 values (a little darker and richer than fix pass 10's).
    expect(LIGHT_PALETTE.land).toBe("#ECEEF1");
    expect(LIGHT_PALETTE.road).toBe("#FFFFFF");
    expect(LIGHT_PALETTE.roadCasing).toBe("#C9CDD3");
    expect(roadColour(LIGHT_PALETTE, "primary")).toBe(LIGHT_PALETTE.arterial);
    expect(roadColour(LIGHT_PALETTE, "residential")).toBe("#FFFFFF");
  });
  it("light and dark both pass every contrast rule", () => {
    for (const p of [LIGHT_PALETTE, DARK_PALETTE]) expect(checkPalette(p).filter((r) => !r.ok)).toEqual([]);
  });
});

describe("no crossing icons on the home map", () => {
  const view = { latitude: -33.88, longitude: 151.21, latitudeDelta: 0.01, zoom: 17 };
  it("pedestrian and raised crossings are left off (speed bumps still drawn)", () => {
    const pts = [
      { key: "a", item: "pedestrianCrossing" as const, lat: -33.88, lng: 151.21 },
      { key: "b", item: "raisedCrossing" as const, lat: -33.8801, lng: 151.2101 },
      { key: "c", item: "speedBump" as const, lat: -33.8802, lng: 151.2102 },
    ];
    expect(homeRoadSigns(pts, view, { navigating: false, shown: () => true }).map((p) => p.key)).toEqual(["c"]);
    expect(HOME_MAP_HIDDEN).toEqual(["pedestrianCrossing", "raisedCrossing"]);
    expect(roadFeatureReportIcon("pedestrianCrossing", 18)).toBe("hidden");
  });
});
