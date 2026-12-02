// Fix pass 10 §3: the right street in the pill. Synthetic geometry (not real coordinates): "Old
// Kent Rd" runs east along y = 0 and is split into two OSM ways at the corner (as real streets
// are); "Stacey St" runs north from the corner at x = 0.
import { beforeEach, describe, expect, it } from "@jest/globals";
import { BEARING_GATE_DEG, matchRadiusM, pickStreet, roadHeadingDiff, StreetNameHold, SWITCH_AFTER_M } from "@/map/streetMatch";
import { nearestRoadName, type RoadFeature } from "@/map/roadNameFromMap";
import { pickRoadInScene, resetRoadScene, type SceneWay } from "@/services/osmTrafficData";

const LAT = -33.9;
const LNG = 151.0;
const M_LAT = 1 / 111_195;
const M_LNG = 1 / (111_195 * Math.cos((LAT * Math.PI) / 180));
/** x metres east, y metres north of the corner. */
const at = (x: number, y: number) => ({ latitude: LAT + y * M_LAT, longitude: LNG + x * M_LNG });

const oldKentWest: SceneWay = { id: 11, tags: { highway: "secondary", name: "Old Kent Rd", maxspeed: "60" }, geometry: [at(-400, 0), at(0, 0)].map((p) => ({ lat: p.latitude, lon: p.longitude })) };
const oldKentEast: SceneWay = { id: 12, tags: { highway: "secondary", name: "Old Kent Rd", maxspeed: "60" }, geometry: [at(0, 0), at(400, 0)].map((p) => ({ lat: p.latitude, lon: p.longitude })) };
const stacey: SceneWay = { id: 20, tags: { highway: "residential", name: "Stacey St", maxspeed: "50" }, geometry: [at(0, 0), at(0, 300)].map((p) => ({ lat: p.latitude, lon: p.longitude })) };
const scene = [oldKentWest, oldKentEast, stacey];

const feature = (w: SceneWay): RoadFeature => ({ geometry: { type: "LineString", coordinates: w.geometry.map((g) => [g.lon, g.lat]) }, properties: { name: w.tags.name, class: w.tags.highway } });
const features = scene.map(feature);

beforeEach(() => resetRoadScene());

describe("pickStreet: within GPS accuracy, running your way", () => {
  it("radius follows the fix accuracy, 25–40 m", () => {
    expect(matchRadiusM(null)).toBe(25);
    expect(matchRadiusM(5)).toBe(25);
    expect(matchRadiusM(32)).toBe(32);
    expect(matchRadiusM(120)).toBe(40);
  });
  it("a good fix 22 m from a wide road's centre line still names it (simulator run, King St)", () => {
    expect(pickStreet([{ name: "King St", distM: 22, bearingDeg: 95 }], { headingDeg: null, speedKmh: 0, accuracyM: 5 }, null)).toBe("King St");
  });
  it("road/heading angle ignores direction along the road", () => {
    expect(roadHeadingDiff(90, 270)).toBe(0);
    expect(roadHeadingDiff(0, 90)).toBe(90);
    expect(roadHeadingDiff(10, 350)).toBe(20);
    expect(BEARING_GATE_DEG).toBe(35);
  });
  it("a cross street that's nearer doesn't win while you drive along the main road", () => {
    const cands = [
      { name: "Old Kent Rd", distM: 9, bearingDeg: 90 },
      { name: "Stacey St", distM: 3, bearingDeg: 0 },
    ];
    expect(pickStreet(cands, { headingDeg: 92, speedKmh: 40, accuracyM: 10 }, null)).toBe("Old Kent Rd");
    // Parked: heading isn't trusted, nearest wins.
    expect(pickStreet(cands, { headingDeg: 92, speedKmh: 0, accuracyM: 10 }, null)).toBe("Stacey St");
  });
  it("keeps the current street while it still fits", () => {
    const cands = [
      { name: "Old Kent Rd", distM: 12, bearingDeg: 90 },
      { name: "Other Rd", distM: 2, bearingDeg: 88 },
    ];
    expect(pickStreet(cands, { headingDeg: 90, speedKmh: 40, accuracyM: 15 }, "Old Kent Rd")).toBe("Old Kent Rd");
    expect(pickStreet(cands, { headingDeg: 90, speedKmh: 40, accuracyM: 15 }, null)).toBe("Other Rd");
  });
});

describe("on Old Kent Rd, 20–40 m from the Stacey St corner", () => {
  // Driving east towards the corner; GPS drifts 6 m north of the centre line (towards Stacey St).
  for (const x of [-40, -30, -20, 20, 30, 40]) {
    it(`map tiles: ${x} m from the corner -> Old Kent Rd`, () => {
      expect(nearestRoadName(features, at(x, 6), "name", { headingDeg: 90, speedKmh: 45, accuracyM: 12 })).toBe("Old Kent Rd");
    });
    it(`OpenStreetMap: ${x} m from the corner -> Old Kent Rd`, () => {
      expect(pickRoadInScene(scene, at(x, 6).latitude, at(x, 6).longitude, 90)?.roadName).toBe("Old Kent Rd");
    });
  }
  it("right at the corner (Stacey St nearer than the main road's centre line) it stays Old Kent Rd", () => {
    // 3 m past the corner, 8 m north: Stacey St is 3 m away, Old Kent Rd 8 m.
    const p = at(3, 8);
    expect(nearestRoadName(features, p, "name", { headingDeg: 90, speedKmh: 30, accuracyM: 15 }, "Old Kent Rd")).toBe("Old Kent Rd");
    expect(pickRoadInScene(scene, p.latitude, p.longitude, 90, 11, "Old Kent Rd")?.roadName).toBe("Old Kent Rd");
  });
  it("the hold survives the way split at the corner (kept by name, not OSM way id)", () => {
    // Current way is the west half (11); now on the east half (12): still Old Kent Rd, no flick.
    expect(pickRoadInScene(scene, at(10, 4).latitude, at(10, 4).longitude, 90, 11, "Old Kent Rd")?.roadName).toBe("Old Kent Rd");
  });
});

describe("the pill switches only after 15 m and 2 fixes", () => {
  it("turning into Stacey St", () => {
    const hold = new StreetNameHold();
    // Along Old Kent Rd.
    for (const x of [-60, -45, -30, -15]) {
      const p = at(x, 2);
      expect(hold.update(nearestRoadName(features, p, "name", { headingDeg: 90, speedKmh: 40, accuracyM: 10 }, hold.value), p)).toBe("Old Kent Rd");
    }
    // Turned left (heading north) onto Stacey St: 5 m, 12 m, 22 m up it.
    const seen: (string | null)[] = [];
    for (const y of [5, 12, 22]) {
      const p = at(1, y);
      seen.push(hold.update(nearestRoadName(features, p, "name", { headingDeg: 0, speedKmh: 25, accuracyM: 10 }, hold.value), p));
    }
    // First fix on Stacey St: still the old name; 7 m later (2 fixes but < 15 m): still; 17 m: switched.
    expect(seen).toEqual(["Old Kent Rd", "Old Kent Rd", "Stacey St"]);
    expect(22 - 5).toBeGreaterThanOrEqual(SWITCH_AFTER_M);
  });
  it("a single stray fix never changes the name", () => {
    const hold = new StreetNameHold();
    hold.update("Old Kent Rd", at(0, 0));
    expect(hold.update("Stacey St", at(30, 0))).toBe("Old Kent Rd");
    expect(hold.update("Old Kent Rd", at(45, 0))).toBe("Old Kent Rd");
    expect(hold.update("Stacey St", at(60, 0))).toBe("Old Kent Rd");
  });
  it("the same fix fed again (the 1 s timer) doesn't count as a second fix", () => {
    const hold = new StreetNameHold();
    hold.update("A St", at(0, 0));
    hold.update("B St", at(0, 20));
    expect(hold.update("B St", at(0, 20))).toBe("A St");
    expect(hold.update("B St", at(0, 40))).toBe("B St");
  });
});
