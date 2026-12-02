// Fix pass 8 §1: every place the app lists comes from a provider (Google Places, OpenStreetMap).
// This fails CI if a hard-coded place list ever comes back into the places code.
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "@jest/globals";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

const PLACES_FILES = [
  ...walk("src/places"),
  ...walk("src/components/places"),
  "src/components/SearchAlongRouteSheet.tsx",
  "src/screens/WhereToSheet.tsx",
  "src/screens/RestaurantsSheet.tsx",
  "src/screens/HotelsSheet.tsx",
  "src/screens/FuelStationsSheet.tsx",
  "src/screens/ParkingSheet.tsx",
  "src/services/places.ts",
  "src/services/osmPlaces.ts",
];

/** Code lines only: comments are allowed to name examples. */
function code(file: string): string[] {
  return readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((l) => l.replace(/(^|[^:"'`])\/\/.*$/, "$1"));
}

const FAKE_SIGNS: [string, RegExp][] = [
  ["a literal rating", /\brating\s*:\s*\d/],
  ["a literal review count", /\b(userRatingCount|reviews?)\s*:\s*\d/],
  ["a literal place id", /\bplaceId\s*:\s*["'][^"']+["']/],
  ["a named place with an address", /\bname\s*:\s*["'][^"']+["']\s*,\s*(address|vicinity|formattedAddress)\s*:\s*["']/],
  ["a chain name in code", /["'`](McDonald'?s|KFC|Hungry Jack'?s|Domino'?s|Pizza Hut|Subway|Starbucks|Ampol|Caltex|Shell|BP|7-Eleven)["'`]/],
  ["a sample/demo/fake list", /\b(SAMPLE|DEMO|FAKE|MOCK|PLACEHOLDER)_(PLACES|RESULTS|RESTAURANTS|STATIONS|HOTELS)\b/i],
];

describe("no fake places", () => {
  it.each(PLACES_FILES)("%s has no hard-coded place data", (file) => {
    const hits: string[] = [];
    code(file).forEach((line, i) => {
      for (const [what, re] of FAKE_SIGNS) if (re.test(line)) hits.push(`${file}:${i + 1} ${what}: ${line.trim()}`);
    });
    expect(hits).toEqual([]);
  });

  it("the lists are filled from the provider calls", () => {
    const nearby = readFileSync("src/components/places/NearbyPlacesSheet.tsx", "utf8");
    expect(nearby).toMatch(/searchNearbyNew\(/);
    const along = readFileSync("src/components/SearchAlongRouteSheet.tsx", "utf8");
    expect(along).toMatch(/searchAlongRoute\(/);
    expect(readFileSync("src/places/alongRoute.ts", "utf8")).toMatch(/places\.googleapis\.com\/v1\/places:searchText/);
  });
});
