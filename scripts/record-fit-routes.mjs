// Records real driving routes (Mapbox Directions, with alternatives) for the route-preview fit
// tests (fix pass 8 §3): ~2 km, ~45 km and ~150 km across Sydney / NSW. Geometry only, thinned
// to at most 1500 points per route (the fit only needs the shape).
// Run: MAPBOX_TOKEN_FILE=<file with a pk. token> node scripts/record-fit-routes.mjs
// The token is read from the file and never printed.
import { readFileSync, writeFileSync } from "fs";
const token = readFileSync(process.env.MAPBOX_TOKEN_FILE, "utf8").trim();
const cases = [
  { name: "2km", from: [151.2066, -33.884], to: [151.2108, -33.8614], label: "Central to Circular Quay" },
  { name: "45km", from: [151.0345, -33.9175], to: [150.6942, -33.7506], label: "Bankstown to Penrith" },
  { name: "150km", from: [151.2093, -33.8688], to: [151.7817, -32.9283], label: "Sydney CBD to Newcastle" },
];
const thin = (pts, max = 1500) => (pts.length <= max ? pts : Array.from({ length: max }, (_, i) => pts[Math.round((i * (pts.length - 1)) / (max - 1))]));
const out = { source: "Mapbox Directions driving, alternatives=true, recorded " + new Date().toISOString().slice(0, 10), cases: {} };
for (const c of cases) {
  const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${c.from.join(",")};${c.to.join(",")}?alternatives=true&geometries=geojson&overview=full&access_token=${token}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${c.name}: HTTP ${res.status}`);
  const json = await res.json();
  out.cases[c.name] = {
    label: c.label,
    start: { latitude: c.from[1], longitude: c.from[0] },
    destination: { latitude: c.to[1], longitude: c.to[0] },
    routes: json.routes.map((r) => ({ km: Math.round(r.distance / 100) / 10, points: thin(r.geometry.coordinates).map(([lng, lat]) => [+lat.toFixed(6), +lng.toFixed(6)]) })),
  };
  console.log(c.name, json.routes.map((r) => (r.distance / 1000).toFixed(1) + " km").join(", "));
}
writeFileSync("__tests__/fixtures/travel/fit-routes.json", JSON.stringify(out));
