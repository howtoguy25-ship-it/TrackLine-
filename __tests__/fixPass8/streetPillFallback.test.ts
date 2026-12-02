// The street pill showed in only two of five simulator recordings: its name came only from a live
// OpenStreetMap lookup. Root cause and fix: when that lookup has no name, the pill reads the
// nearest named road from the map's own tiles (map/roadNameFromMap.ts, TrackLineMap.roadNameAt).
import * as fs from "fs";
import * as path from "path";
import { describe, expect, it } from "@jest/globals";
import { MAP_ROAD_NAME_EVERY_MS, nearestRoadName, ROAD_NAME_MAX_M, type RoadFeature } from "@/map/roadNameFromMap";

const at = { latitude: -33.8688, longitude: 151.2093 };
// ~1 m of latitude in degrees.
const M = 1 / 111_195;

function road(name: string | null, offsetM: number, cls = "street", lengthM = 200): RoadFeature {
  const lat = at.latitude + offsetM * M;
  const halfLon = (lengthM / 2) * M / Math.cos((at.latitude * Math.PI) / 180);
  return {
    geometry: { type: "LineString", coordinates: [[at.longitude - halfLon, lat], [at.longitude + halfLon, lat]] },
    properties: name === null ? { class: cls } : { name, class: cls },
  };
}

describe("nearestRoadName", () => {
  it("names the road under the arrow", () => {
    expect(nearestRoadName([road("George Street", 3)], at)).toBe("George Street");
  });

  it("picks the nearer of two roads", () => {
    expect(nearestRoadName([road("Park Street", 20), road("George Street", 4)], at)).toBe("George Street");
  });

  it("says nothing when no named road is within reach (no guessed street)", () => {
    expect(nearestRoadName([road("Far Road", ROAD_NAME_MAX_M + 10)], at)).toBeNull();
    expect(nearestRoadName([], at)).toBeNull();
  });

  it("skips unnamed roads", () => {
    expect(nearestRoadName([road(null, 1), road("Market Street", 12)], at)).toBe("Market Street");
  });

  it("prefers a real road over a nearer service lane", () => {
    expect(nearestRoadName([road("Car park lane", 2, "service"), road("Kent Street", 10)], at)).toBe("Kent Street");
  });

  it("uses the localized name field when the map shows one", () => {
    const f = road("Rue", 2);
    f.properties = { name: "Rue", name_en: "Street", class: "street" };
    expect(nearestRoadName([f], at, "name_en")).toBe("Street");
  });

  it("reads MultiLineString roads and measures to the segment, not just its ends", () => {
    const long = road("York Street", 5, "street", 2000);
    long.geometry = { type: "MultiLineString", coordinates: [long.geometry.coordinates] };
    expect(nearestRoadName([long], at)).toBe("York Street");
  });
});

describe("street pill wiring", () => {
  const screen = fs.readFileSync(path.join(__dirname, "../../src/screens/MapScreen.tsx"), "utf8");
  const map = fs.readFileSync(path.join(__dirname, "../../src/map-v2/TrackLineMap.tsx"), "utf8");

  it("the map reads road names from its own rendered road layers", () => {
    expect(map).toMatch(/roadNameAt\(coordinate: LatLng, fix\?: StreetFixInfo, currentName\?: string \| null\): Promise<string \| null>/);
    expect(map).toMatch(/queryRenderedFeaturesInRect\([\s\S]*?ROAD_DRAW_ORDER\.map\(\(cls\) => `road-\$\{cls\}`\)/);
    expect(map).toMatch(/nearestRoadName\(/);
  });

  it("the pill falls back to the map's name only while OpenStreetMap has none", () => {
    // Fix pass 10 §3: OSM's pick, else the map's, through the 15 m / 2-fix hold.
    expect(screen).toMatch(/streetHoldRef\.current\.update\(road\?\.roadName \?\? mapRoadNameRef\.current, fix\)/);
    expect(screen).toMatch(/const streetName = hasPosition \? heldStreetName : null;/);
    expect(screen).toMatch(/if \(currentRoadName !== null \|\| !hasPosition\) return;/);
    expect(screen).toMatch(/setInterval\(read, MAP_ROAD_NAME_EVERY_MS\)/);
    expect(screen).toMatch(/streetPill=\{[^}]*\{ streetName, reportsAround, stationary \}/);
    expect(MAP_ROAD_NAME_EVERY_MS).toBeLessThanOrEqual(2000);
  });

  it("the driving road row and Live Activity use the same fallback", () => {
    expect(screen).toMatch(/roadFromRouteSteps\(route\.steps, activeStepIndex\) \?\? streetName : streetName/);
    expect(screen).toMatch(/roadName: streetName \?\? ""/);
  });
});
