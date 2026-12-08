// Release gate add-on B: every report type actually arrives. Driver A files one of each type the
// server accepts (policy.json items); the server runs its real checks and publishes it; driver B
// -- a different signed-in phone, through the security rules -- gets it with the exact query the
// app uses (alerts where region in the visible regions). The app side (map pin, ahead banner,
// voice line on B's phone) is __tests__/release/alertDelivery.test.ts.
const core = require("../functions/reports/core");
const { POLICY } = core;

const SYD = { lat: -33.8688, lng: 151.2093 };
// Spread the reports 150 m apart so none merges with another.
const spot = (i) => ({ lat: SYD.lat + (i * 150) / 111_320, lng: SYD.lng });

test("every reportable item has a base type the app knows", () => {
  const types = new Set(["police", "emergency_vehicle", "hazard", "camera", "crash", "traffic_light"]);
  const items = Object.entries(POLICY.items);
  expect(items.length).toBeGreaterThan(20);
  for (const [, it] of items) expect(types.has(it.type)).toBe(true);
});

const EMU = !!process.env.FIRESTORE_EMULATOR_HOST && !!process.env.FIREBASE_AUTH_EMULATOR_HOST;
const d = EMU ? describe : describe.skip;

d("on the emulators: A reports, the server publishes, B receives", () => {
  const PROJECT_ID = "demo-trackline-rules-test";
  const admin = require("firebase-admin");
  const { initializeApp, deleteApp } = require("firebase/app");
  const { getAuth, connectAuthEmulator, signInAnonymously } = require("firebase/auth");
  const { getFirestore, connectFirestoreEmulator, collection, query, where, getDocs, terminate } = require("firebase/firestore");
  const { firestoreReportStore } = require("../functions/reports/store");
  let adminApp, store, clientApp, cdb;

  beforeAll(async () => {
    adminApp = admin.initializeApp({ projectId: PROJECT_ID }, "alert-delivery-admin");
    store = firestoreReportStore(adminApp.firestore(), { FieldValue: admin.firestore.FieldValue, Timestamp: admin.firestore.Timestamp });
    clientApp = initializeApp({ projectId: PROJECT_ID, apiKey: "fake-api-key" }, "alert-delivery-driver-b");
    const auth = getAuth(clientApp);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    cdb = getFirestore(clientApp);
    connectFirestoreEmulator(cdb, "127.0.0.1", 8080);
    await signInAnonymously(auth);
  });
  afterAll(async () => {
    await terminate(cdb);
    await deleteApp(clientApp);
    await adminApp.delete();
  });

  test("every item type: published by the server, received by another driver", async () => {
    const items = Object.entries(POLICY.items);
    const now = Date.now();
    const sent = {};
    for (let i = 0; i < items.length; i++) {
      const [item, it] = items[i];
      const at = spot(i);
      const data = { type: it.type, item, at, from: at, region: "NSW", ...(it.needsComment ? { comment: "Big puddle on the left lane" } : {}) };
      const r = await core.submit(store, { uid: `delivery-${item}`, data, nowMs: now + i });
      expect(r.pendingId).toBeTruthy();
      expect(await store.publish(r.pendingId)).toBe(true);
      sent[item] = r.pendingId;
    }
    // Driver B's phone: the app's query (services/alerts.ts subscribeVisibleAlerts).
    const snap = await getDocs(query(collection(cdb, "alerts"), where("region", "in", ["NSW"])));
    const got = new Map(snap.docs.map((doc) => [doc.id, doc.data()]));
    const rows = [];
    for (const [item, id] of Object.entries(sent)) {
      const a = got.get(id);
      rows.push(`${item}: ${a ? `received (type ${a.type}, item ${a.item})` : "MISSING"}`);
      expect(a).toBeTruthy();
      expect(a.item).toBe(item);
      expect(a.expiresAt.toMillis()).toBeGreaterThan(Date.now());
    }
    console.log(`[alert-delivery] ${rows.length} item types, A -> server -> B:\n  ${rows.join("\n  ")}`);
  }, 120_000);
});
