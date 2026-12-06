// Release gate §3: what the production server can actually serve. Signs in as a temporary guest
// (Firebase anonymous auth, exactly what the app does on first launch), asks each server feature
// whether it's set up, reads the server-refreshed data, then deletes the guest (which also runs
// purgeDeletedUser). Prints statuses and counts only -- never keys or tokens.
// Env: FIREBASE_API_KEY, FIREBASE_PROJECT_ID. Run: node scripts/release-server-check.mjs
const { FIREBASE_API_KEY: KEY, FIREBASE_PROJECT_ID: PROJECT } = process.env;
const H = { "User-Agent": "TrackLine-research/1.0", "X-Ios-Bundle-Identifier": "com.trackline.navigate", "Content-Type": "application/json" };
const T = (ms = 25000) => AbortSignal.timeout(ms);
const GREENACRE = { lat: -33.91284, lng: 151.0426 };

const su = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, { method: "POST", headers: H, body: JSON.stringify({ returnSecureToken: true }), signal: T() });
const s = await su.json();
if (!s.idToken) {
  console.log(`FAIL  guest sign-in  HTTP ${su.status} ${s.error?.message ?? ""}`);
  process.exit(1);
}
console.log(`PASS  guest sign-in (anonymous, like first launch)  HTTP ${su.status}`);
const auth = { ...H, Authorization: `Bearer ${s.idToken}` };

async function call(name, data) {
  const r = await fetch(`https://us-central1-${PROJECT}.cloudfunctions.net/${name}`, { method: "POST", headers: auth, body: JSON.stringify({ data }), signal: T() });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, result: j.result, error: j.error };
}
const show = (label, ok, detail) => console.log(`${ok ? "PASS" : "INFO"}  ${label}  ${detail}`);

try {
  const v = await call("getVehicleCheckInfo", {});
  show("REV vehicle check on sale", v.result?.available === true, `HTTP ${v.status} available=${v.result?.available} ${v.error?.status ?? ""}`);

  const f = await call("fuelPricesNearby", { lat: GREENACRE.lat, lng: GREENACRE.lng, fuelType: "E10", radiusKm: 5 });
  show("NSW FuelCheck prices", f.result?.configured && (f.result?.stations || []).length > 0, `HTTP ${f.status} configured=${f.result?.configured} stations=${(f.result?.stations || []).length} ${f.result?.error ?? f.error?.status ?? ""}`);

  const t = await call("transitRealtime", { rides: [] });
  show("TfNSW public transport realtime", t.result?.configured === true, `HTTP ${t.status} configured=${t.result?.configured} ${t.error?.status ?? ""}`);

  for (const col of ["trafficNsw", "schoolZoneTiles", "schoolCalendars", "dataSources", "communityRoadFeatures"]) {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${col}?pageSize=50`, { headers: auth, signal: T() });
    const j = await r.json();
    const docs = j.documents || [];
    let extra = "";
    if (col === "dataSources") extra = docs.map((d) => `${d.name.split("/").pop()}:${Object.entries(d.fields || {}).filter(([k]) => /status|ok|configured|error|updated/i.test(k)).map(([k, v]) => `${k}=${Object.values(v)[0]}`).join("|")}`).join(" ; ");
    if (col === "trafficNsw")
      extra = docs
        .map((d) => {
          const f = d.fields || {};
          const n = f.incidents?.arrayValue?.values?.length ?? 0;
          const flat = Object.entries(f).filter(([k]) => k !== "incidents").map(([k, v]) => `${k}=${JSON.stringify(Object.values(v)[0]).slice(0, 40)}`);
          return `${d.name.split("/").pop()}: incidents=${n} ${flat.join(" ")}`;
        })
        .join(",");
    show(`Firestore ${col}`, r.ok && docs.length > 0, `HTTP ${r.status} docs=${docs.length}${docs.length === 50 ? "+" : ""} ${extra}`.trim());
  }
} finally {
  const d = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${KEY}`, { method: "POST", headers: H, body: JSON.stringify({ idToken: s.idToken }), signal: T() });
  console.log(`${d.ok ? "PASS" : "FAIL"}  temporary guest deleted  HTTP ${d.status}`);
}
