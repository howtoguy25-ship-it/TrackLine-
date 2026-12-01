// Fix pass 9 §2: the AI report agent on the real emulators -- the versioned/reversible map fix
// transactions, the trigger on a new road report (no real key here, so it must hand the report
// to a person rather than guess), the dashboard section's role checks, and the rules.
const EMU = !!process.env.FIRESTORE_EMULATOR_HOST && !!process.env.FIREBASE_AUTH_EMULATOR_HOST;
const d = EMU ? describe : describe.skip;
jest.setTimeout(60000);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) return v;
    await wait(300);
  }
}

d("report agent on the emulators", () => {
  const PROJECT_ID = "demo-trackline-rules-test";
  const admin = require("firebase-admin");
  const { initializeApp, deleteApp } = require("firebase/app");
  const { getAuth, connectAuthEmulator, signInWithEmailAndPassword } = require("firebase/auth");
  const { getFunctions, connectFunctionsEmulator, httpsCallable } = require("firebase/functions");
  const { getFirestore: clientDb, connectFirestoreEmulator, doc, getDoc, terminate } = require("firebase/firestore");
  const { agentStore } = require("../functions/agent");
  let adminApp, db, store, app, auth, fns, cdb;

  beforeAll(async () => {
    process.env.GCLOUD_PROJECT = PROJECT_ID;
    adminApp = admin.initializeApp({ projectId: PROJECT_ID }, "agent-tests-admin");
    db = adminApp.firestore();
    store = agentStore(db, { FieldValue: admin.firestore.FieldValue });
    app = initializeApp({ projectId: PROJECT_ID, apiKey: "fake-api-key" }, "agent-tests");
    auth = getAuth(app);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    fns = getFunctions(app);
    connectFunctionsEmulator(fns, "127.0.0.1", 5001);
    cdb = clientDb(app);
    connectFirestoreEmulator(cdb, "127.0.0.1", 8080);
    const aauth = adminApp.auth();
    for (const [email, role] of [["agent-viewer@test.trackline", "viewer"], ["agent-mod@test.trackline", "moderator"]]) {
      try {
        await aauth.deleteUser((await aauth.getUserByEmail(email)).uid);
      } catch {
        /* not there */
      }
      const u = await aauth.createUser({ email, emailVerified: true, password: "agent-pass-1" });
      await aauth.setCustomUserClaims(u.uid, { role });
    }
  });
  afterAll(async () => {
    await terminate(cdb);
    await deleteApp(app);
    await adminApp.delete();
  });

  const report = (over = {}) => ({ kind: "speed_limit_wrong", reportedBy: "agent-driver-1", lat: -33.91284, lng: 151.0426, tile: "-340_1510", heading: 90, postedKmh: 50, shownKmh: 60, status: "pending", confirmCount: 0, createdAt: admin.firestore.Timestamp.now(), ...over });

  test("a map fix is one version: applied, put on the map, then undone exactly", async () => {
    const id = `agent-r-${Date.now()}`;
    await db.doc(`roadFeatureReports/${id}`).set(report());
    const version = await store.applyFix(id, "agent", Date.now());
    const v = (await db.collection("agentOverlayVersions").doc(String(version).padStart(6, "0")).get()).data();
    expect(v).toMatchObject({ reportId: id, before: { status: "pending" }, after: { status: "approved" }, by: "agent", reverted: false });
    expect((await db.doc(`roadFeatureReports/${id}`).get()).data()).toMatchObject({ status: "approved", agentVersion: version, decidedBy: "agent" });
    // syncRoadReport puts the approved limit on the map the app reads.
    const live = await until(async () => (await db.doc(`communityRoadFeatures/${id}`).get()).exists);
    expect(live).toBe(true);
    // Applying again: refused.
    await expect(store.applyFix(id, "agent", Date.now())).rejects.toThrow(/already decided/);
    // Undo.
    await store.revertFix(version, "staff-1", Date.now());
    expect((await db.doc(`roadFeatureReports/${id}`).get()).data()).toMatchObject({ status: "pending", agentVersion: null, noStrike: true });
    const gone = await until(async () => !(await db.doc(`communityRoadFeatures/${id}`).get()).exists);
    expect(gone).toBe(true);
    const receipt = await until(async () => {
      const r = await db.doc(`users/agent-driver-1/reportReceipts/${id}`).get();
      return r.exists && r.data().status === "received" ? r.data() : null;
    });
    expect(receipt).toMatchObject({ status: "received" });
    await expect(store.revertFix(version, "staff-1", Date.now())).rejects.toThrow(/Already undone/);
  });

  test("undo refuses when a moderator changed the report since", async () => {
    const id = `agent-r2-${Date.now()}`;
    await db.doc(`roadFeatureReports/${id}`).set(report({ reportedBy: "agent-driver-2" }));
    const version = await store.applyFix(id, "agent", Date.now());
    await db.doc(`roadFeatureReports/${id}`).update({ status: "rejected", noStrike: true });
    await expect(store.revertFix(version, "staff-1", Date.now())).rejects.toThrow(/changed after this fix/);
    expect((await db.doc(`roadFeatureReports/${id}`).get()).data().status).toBe("rejected");
  });

  test("a new road report is triaged by the trigger; with no AI key it goes to a person, never guessed", async () => {
    const id = `agent-r3-${Date.now()}`;
    await db.doc(`roadFeatureReports/${id}`).set(report({ reportedBy: "agent-driver-3", lat: -33.5, lng: 150.5, tile: "-336_1505" }));
    const item = await until(async () => {
      const s = await db.doc(`agentItems/road_${id}`).get();
      return s.exists ? s.data() : null;
    }, 30000);
    expect(item).toMatchObject({ source: "road", refId: id, status: "needs_human", triage: null });
    expect(item.reason).toMatch(/No AI answer \(no ANTHROPIC_API_KEY\)/);
    expect((await db.doc(`roadFeatureReports/${id}`).get()).data().status).toBe("pending");
  });

  test("dashboard: a viewer can read but not apply; a moderator can apply; clients can't read the records", async () => {
    await signInWithEmailAndPassword(auth, "agent-viewer@test.trackline", "agent-pass-1");
    const call = httpsCallable(fns, "adminAgent");
    const list = await call({ op: "list" });
    expect(Array.isArray(list.data.items)).toBe(true);
    expect(list.data.githubReady).toBe(false); // placeholder token
    const id = `agent-r4-${Date.now()}`;
    await db.doc(`roadFeatureReports/${id}`).set(report({ reportedBy: "agent-driver-4", lat: -33.2, lng: 150.2, tile: "-333_1502" }));
    await expect(call({ op: "applyFix", id: `road_${id}`, reason: "Checked on the sign" })).rejects.toMatchObject({ code: "functions/permission-denied" });
    await expect(getDoc(doc(cdb, `agentItems/road_${id}`))).rejects.toMatchObject({ code: "permission-denied" });
    await signInWithEmailAndPassword(auth, "agent-mod@test.trackline", "agent-pass-1");
    await expect(call({ op: "applyFix", id: `road_${id}` })).rejects.toMatchObject({ code: "functions/invalid-argument" }); // no reason
    const res = await call({ op: "applyFix", id: `road_${id}`, reason: "Checked on the sign" });
    expect(res.data.version).toBeGreaterThan(0);
    expect((await db.doc(`roadFeatureReports/${id}`).get()).data().status).toBe("approved");
    const audit = await db.collection("auditLog").where("action", "==", "agent.applyFix").where("target", "==", `road_${id}`).get();
    expect(audit.size).toBe(1);
  });
});
