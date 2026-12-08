// Release gate §3: real calls to every data provider with the production client keys. Prints
// only the HTTP status and how many real results came back -- never a key or a URL with one.
// Keys come from env: GOOGLE_PLACES_API_KEY, GOOGLE_DIRECTIONS_API_KEY, MAPBOX_PUBLIC_TOKEN,
// FIREBASE_API_KEY, FIREBASE_PROJECT_ID. Run: node scripts/release-live-check.mjs
const E = process.env;
const UA = { "User-Agent": "TrackLine-research/1.0" };
const IOS = { "X-Ios-Bundle-Identifier": "com.trackline.navigate" };
const BANKSTOWN = { lat: -33.9173, lng: 151.0346 };
const GREENACRE = { lat: -33.91284, lng: 151.0426 };

async function check(name, fn) {
  const t0 = Date.now();
  try {
    const { status, detail } = await fn();
    console.log(`${status >= 200 && status < 300 ? "PASS" : "FAIL"}  ${name}  HTTP ${status}  ${detail}  (${Date.now() - t0} ms)`);
  } catch (e) {
    console.log(`FAIL  ${name}  ${String(e.message || e).replace(/key=[^&\s]+/g, "key=<hidden>")}  (${Date.now() - t0} ms)`);
  }
}
const timed = (url, init = {}) => fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) }, signal: AbortSignal.timeout(15000) });

await check("Google Places autocomplete (search box)", async () => {
  const q = new URLSearchParams({ input: "Bunnings Bankstown", location: `${GREENACRE.lat},${GREENACRE.lng}`, radius: "50000", components: "country:au", key: E.GOOGLE_PLACES_API_KEY });
  const r = await timed(`https://maps.googleapis.com/maps/api/place/autocomplete/json?${q}`, { headers: IOS });
  const j = await r.json();
  return { status: r.status, detail: `status=${j.status} predictions=${(j.predictions || []).length} first="${j.predictions?.[0]?.description ?? ""}"` };
});
await check("Google Places (New) nearby fuel", async () => {
  const r = await timed("https://places.googleapis.com/v1/places:searchNearby", {
    method: "POST",
    headers: { ...IOS, "Content-Type": "application/json", "X-Goog-Api-Key": E.GOOGLE_PLACES_API_KEY, "X-Goog-FieldMask": "places.displayName,places.location" },
    body: JSON.stringify({ includedTypes: ["gas_station"], maxResultCount: 5, locationRestriction: { circle: { center: { latitude: GREENACRE.lat, longitude: GREENACRE.lng }, radius: 3000 } } }),
  });
  const j = await r.json();
  return { status: r.status, detail: `places=${(j.places || []).length} first="${j.places?.[0]?.displayName?.text ?? j.error?.status ?? ""}"` };
});
await check("Google Routes computeRoutes (traffic)", async () => {
  const r = await timed("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: { ...IOS, "Content-Type": "application/json", "X-Goog-Api-Key": E.GOOGLE_DIRECTIONS_API_KEY, "X-Goog-FieldMask": "routes.duration,routes.distanceMeters" },
    body: JSON.stringify({ origin: { location: { latLng: { latitude: GREENACRE.lat, longitude: GREENACRE.lng } } }, destination: { location: { latLng: { latitude: BANKSTOWN.lat, longitude: BANKSTOWN.lng } } }, travelMode: "DRIVE", routingPreference: "TRAFFIC_AWARE", computeAlternativeRoutes: true }),
  });
  const j = await r.json();
  return { status: r.status, detail: `routes=${(j.routes || []).length} first=${j.routes?.[0]?.duration ?? j.error?.status ?? ""} ${j.routes?.[0]?.distanceMeters ?? ""} m` };
});
await check("Google Directions (legacy, used for steps)", async () => {
  const q = new URLSearchParams({ origin: `${GREENACRE.lat},${GREENACRE.lng}`, destination: `${BANKSTOWN.lat},${BANKSTOWN.lng}`, departure_time: "now", key: E.GOOGLE_DIRECTIONS_API_KEY });
  const r = await timed(`https://maps.googleapis.com/maps/api/directions/json?${q}`, { headers: IOS });
  const j = await r.json();
  return { status: r.status, detail: `status=${j.status} routes=${(j.routes || []).length} steps=${j.routes?.[0]?.legs?.[0]?.steps?.length ?? 0}` };
});
await check("Mapbox style (the map)", async () => {
  const r = await timed(`https://api.mapbox.com/styles/v1/mapbox/streets-v12?access_token=${E.MAPBOX_PUBLIC_TOKEN}`);
  const j = await r.json();
  return { status: r.status, detail: `layers=${(j.layers || []).length}` };
});
await check("Mapbox vector tile (Greenacre z14)", async () => {
  const z = 14, n = 2 ** z, x = Math.floor(((GREENACRE.lng + 180) / 360) * n);
  const lr = (GREENACRE.lat * Math.PI) / 180, y = Math.floor(((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * n);
  const r = await timed(`https://api.mapbox.com/v4/mapbox.mapbox-streets-v8/${z}/${x}/${y}.vector.pbf?access_token=${E.MAPBOX_PUBLIC_TOKEN}`);
  return { status: r.status, detail: `bytes=${(await r.arrayBuffer()).byteLength}` };
});
await check("Mapbox directions (traffic)", async () => {
  const r = await timed(`https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${GREENACRE.lng},${GREENACRE.lat};${BANKSTOWN.lng},${BANKSTOWN.lat}?overview=false&access_token=${E.MAPBOX_PUBLIC_TOKEN}`);
  const j = await r.json();
  return { status: r.status, detail: `code=${j.code} routes=${(j.routes || []).length} first=${Math.round(j.routes?.[0]?.duration ?? 0)} s` };
});
for (const host of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
  await check(`OpenStreetMap Overpass ${new URL(host).host} (signals / cameras)`, async () => {
    const q = `[out:json][timeout:20];node(around:2000,${GREENACRE.lat},${GREENACRE.lng})[highway=traffic_signals];out 20;`;
    const r = await timed(host, { method: "POST", body: new URLSearchParams({ data: q }) });
    const text = await r.text();
    let n = "not JSON: " + text.slice(0, 40).replace(/\s+/g, " ");
    try {
      n = `traffic signals=${(JSON.parse(text).elements || []).length}`;
    } catch {}
    return { status: r.status, detail: n };
  });
}
await check("NSW live traffic cameras (open data)", async () => {
  const r = await timed("https://australiademo.opendatasoft.com/api/records/1.0/search/?dataset=live-traffic-cameras&rows=300");
  const j = await r.json();
  return { status: r.status, detail: `cameras=${(j.records || []).length}` };
});
await check("Firestore appConfig (feature flags, public read)", async () => {
  const r = await timed(`https://firestore.googleapis.com/v1/projects/${E.FIREBASE_PROJECT_ID}/databases/(default)/documents/appConfig?pageSize=5&key=${E.FIREBASE_API_KEY}`);
  const j = await r.json();
  return { status: r.status, detail: `docs=${(j.documents || []).map((d) => d.name.split("/").pop()).join(",")}` };
});
await check("Firestore legalDocs (privacy / terms text)", async () => {
  const r = await timed(`https://firestore.googleapis.com/v1/projects/${E.FIREBASE_PROJECT_ID}/databases/(default)/documents/legalDocs?pageSize=5&key=${E.FIREBASE_API_KEY}`);
  const j = await r.json();
  return { status: r.status, detail: `docs=${(j.documents || []).map((d) => d.name.split("/").pop()).join(",") || "none"}` };
});
// trafficNsw needs a signed-in driver (rules), so a 403 here without sign-in is expected.
await check("Firestore trafficNsw (signed-in only; 403 expected here)", async () => {
  const r = await timed(`https://firestore.googleapis.com/v1/projects/${E.FIREBASE_PROJECT_ID}/databases/(default)/documents/trafficNsw?pageSize=3&key=${E.FIREBASE_API_KEY}`);
  const j = await r.json();
  return { status: r.status, detail: `docs=${(j.documents || []).length} ${j.error?.status ?? ""}` };
});
