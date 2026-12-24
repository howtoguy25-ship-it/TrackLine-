// Fix pass 9 §2: the report agent, wired up. index.js does Object.assign(exports,
// require("./agent").register(deps)). The decisions are in core.js (pure, unit-tested); this file
// reads and writes Firestore and calls Claude / GitHub.
//
// Firestore (server only; firestore.rules deny clients):
//   agentItems/{road_<reportId> | ticket_<ticketId>}  one per report: triage, action, history
//   agentOverlayVersions/{000001...}                   every map fix, before/after, reverted?
//   agentMeta/settings { enabled }                     the dashboard's on/off switch
//   agentMeta/overlay { next }                         the next overlay version number
"use strict";

const core = require("./core");
const { triage: runTriage } = require("./triage");
const gh = require("./github");
const { tileKey } = require("../roadReportsCore");
const { BadInput, requireReason, str } = require("../admin/staff");

const ITEMS = "agentItems";
const VERSIONS = "agentOverlayVersions";
const ms = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : typeof v === "number" ? v : 0);
const pad = (n) => String(n).padStart(6, "0");

function tilesAround(lat, lng) {
  const [y, x] = tileKey(lat, lng).split("_").map(Number);
  const out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.push(`${y + dy}_${x + dx}`);
  return out;
}

const roadItem = (id, d, nowMs = Date.now()) => ({ id, source: "road", kind: d.kind, lat: d.lat, lng: d.lng, postedKmh: d.postedKmh ?? null, shownKmh: d.shownKmh ?? null, speed: d.speed ?? null, unit: d.unit ?? null, windows: d.windows ?? null, reason: d.reason ?? null, reportedBy: d.reportedBy, confirmCount: d.confirmCount || 0, status: d.status, createdAtMs: ms(d.createdAt) || nowMs });

function agentStore(db, { FieldValue }) {
  const itemRef = (id) => db.collection(ITEMS).doc(id);
  const log = (entry) => FieldValue.arrayUnion({ ...entry, atMs: entry.atMs || Date.now() });
  return {
    itemRef,
    async enabled() {
      const s = await db.doc("agentMeta/settings").get();
      return !s.exists || s.data().enabled !== false;
    },
    async recentRoad(item) {
      const snap = await db.collection("roadFeatureReports").where("tile", "in", tilesAround(item.lat, item.lng)).limit(300).get();
      return snap.docs.filter((d) => d.id !== item.id).map((d) => roadItem(d.id, d.data()));
    },
    async recentTickets(sinceMs, exceptId) {
      const snap = await db.collection("supportTickets").where("kind", "==", "help").where("createdAtMs", ">", sinceMs).limit(200).get();
      return snap.docs.filter((d) => d.id !== exceptId).map((d) => ({ id: d.id, source: "ticket", text: `${d.data().subject || ""} ${d.data().firstText || ""}`, createdAtMs: d.data().createdAtMs || 0 }));
    },
    async confirmers(reportId) {
      const snap = await db.collection(`roadFeatureReports/${reportId}/confirmations`).get();
      return snap.docs.map((d) => d.id);
    },
    async ticketText(id, fallback) {
      const snap = await db.collection(`supportTickets/${id}/messages`).orderBy("atMs").limit(5).get();
      const first = snap.docs.map((d) => d.data()).find((m) => m.from === "user");
      return (first && first.text) || fallback || "";
    },
    async putItem(id, data, entry) {
      await itemRef(id).set({ ...data, updatedAtMs: Date.now(), history: log(entry) }, { merge: true });
    },
    /** A versioned, reversible map fix (core.planApply), in one transaction. */
    async applyFix(reportId, by, nowMs) {
      const reportRef = db.doc(`roadFeatureReports/${reportId}`);
      const counter = db.doc("agentMeta/overlay");
      return db.runTransaction(async (tx) => {
        const [r, c] = await Promise.all([tx.get(reportRef), tx.get(counter)]);
        if (!r.exists) throw new BadInput("That report no longer exists.", "not-found");
        const version = (c.exists ? c.data().next : 1) || 1;
        let plan;
        try {
          plan = core.planApply({ id: reportId, ...r.data() }, { version, by, nowMs });
        } catch (e) {
          throw new BadInput(e.message === "already-decided" ? "Someone already decided this report." : e.message, "failed-precondition");
        }
        tx.update(reportRef, plan.reportUpdate);
        tx.set(db.collection(VERSIONS).doc(pad(version)), plan.versionDoc);
        tx.set(counter, { next: version + 1 }, { merge: true });
        tx.set(itemRef(`road_${reportId}`), { status: "applied", overlayVersion: version, updatedAtMs: nowMs, history: log({ what: "applied", by, version, atMs: nowMs }) }, { merge: true });
        return version;
      });
    },
    async revertFix(version, by, nowMs) {
      const vRef = db.collection(VERSIONS).doc(pad(version));
      return db.runTransaction(async (tx) => {
        const v = await tx.get(vRef);
        if (!v.exists) throw new BadInput("No such change.", "not-found");
        const reportRef = db.doc(`roadFeatureReports/${v.data().reportId}`);
        const r = await tx.get(reportRef);
        const receiptRef = r.exists && r.data().reportedBy ? db.doc(`users/${r.data().reportedBy}/reportReceipts/${v.data().reportId}`) : null;
        let plan;
        try {
          plan = core.planRevert(r.exists ? { id: r.id, ...r.data() } : null, v.data(), { by, nowMs });
        } catch (e) {
          const msg = { "changed-since": "The report changed after this fix; nothing was undone.", "already-reverted": "Already undone.", "not-found": "That report no longer exists." }[e.message] || e.message;
          throw new BadInput(msg, "failed-precondition");
        }
        tx.update(reportRef, plan.reportUpdate);
        tx.update(vRef, plan.versionUpdate);
        // "My reports" moves forward only, so put it back here directly: it wasn't fixed after all.
        if (receiptRef) tx.set(receiptRef, { status: "received", reason: null, updatedAtMs: nowMs }, { merge: true });
        tx.set(itemRef(`road_${v.data().reportId}`), { status: "needs_approval", overlayVersion: null, updatedAtMs: nowMs, history: log({ what: "undone", by, version, atMs: nowMs }) }, { merge: true });
      });
    },
  };
}

/** Triage + route + act for one new road report. Exported for the emulator tests. */
async function handleRoadReport({ store, reportId, data, ai, nowMs }) {
  // A report not yet stamped by the server is "now" -- the pipeline's clock, not the wall clock.
  const item = roadItem(reportId, data, nowMs);
  const id = `road_${reportId}`;
  const enabled = await store.enabled();
  const recent = await store.recentRoad(item);
  const dupIds = core.findDuplicates(item, recent);
  const near = recent.filter((r) => r.kind === item.kind && core.haversineM(item, r) <= 1000);
  const t = enabled && !dupIds.length ? await ai(item, near) : { ok: false, reason: enabled ? "duplicate" : "off" };
  const duplicateOf = dupIds.length ? dupIds : t.ok ? t.triage.duplicateOf : [];
  const drivers = core.distinctDrivers(item, recent, duplicateOf, await store.confirmers(reportId));
  const decision = core.route({ source: "road", triage: t.ok ? t.triage : null, triageError: t.reason, duplicateOf, drivers, enabled });
  const base = { source: "road", refId: reportId, kind: item.kind, lat: item.lat, lng: item.lng, triage: t.ok ? t.triage : null, model: t.ok ? t.model : null, action: decision.action, reason: decision.reason, duplicateOf, drivers, createdAtMs: nowMs };
  if (decision.action === "merge") {
    const primary = `road_${decision.into}`;
    await store.putItem(id, { ...base, status: "merged", mergedInto: primary }, { what: "merged", into: primary });
    // The earlier report now has one more driver behind it: maybe enough to apply it.
    const p = await store.itemRef(primary).get();
    if (p.exists && p.data().status === "needs_approval" && p.data().triage) {
      const pd = p.data();
      const again = core.route({ source: "road", triage: pd.triage, duplicateOf: [], drivers: (pd.drivers || 1) + 1, enabled });
      await store.putItem(primary, { drivers: (pd.drivers || 1) + 1, action: again.action, reason: again.reason }, { what: "another driver", from: reportId });
      if (again.action === "auto_apply") await store.applyFix(decision.into, "agent", nowMs);
    }
    return { action: "merge", into: primary };
  }
  await store.putItem(id, { ...base, status: decision.action === "auto_apply" ? "applying" : decision.action }, { what: "triaged", action: decision.action });
  if (decision.action === "auto_apply") await store.applyFix(reportId, "agent", nowMs);
  return decision;
}

/** Triage + route + act for one new Help ticket. */
async function handleTicket({ store, ticketId, data, ai, github, nowMs }) {
  const id = `ticket_${ticketId}`;
  const text = await store.ticketText(ticketId, data.firstText);
  const item = { id: ticketId, source: "ticket", subject: data.subject, text: `${data.subject || ""} ${text}`, platform: data.platform, appVersion: data.appVersion, createdAtMs: data.createdAtMs || nowMs };
  const enabled = await store.enabled();
  const recent = await store.recentTickets(nowMs - 30 * 86_400_000, ticketId);
  const dupIds = core.findDuplicates(item, recent);
  const t = enabled && !dupIds.length ? await ai(item, recent.slice(-15)) : { ok: false, reason: enabled ? "duplicate" : "off" };
  const duplicateOf = dupIds.length ? dupIds : t.ok ? t.triage.duplicateOf : [];
  const decision = core.route({ source: "ticket", triage: t.ok ? t.triage : null, triageError: t.reason, duplicateOf, drivers: 1, enabled });
  const base = { source: "ticket", refId: ticketId, subject: String(data.subject || "").slice(0, 120), triage: t.ok ? t.triage : null, model: t.ok ? t.model : null, action: decision.action, reason: decision.reason, duplicateOf, createdAtMs: nowMs };
  if (decision.action === "merge") {
    const primary = `ticket_${decision.into}`;
    await store.putItem(id, { ...base, status: "merged", mergedInto: primary }, { what: "merged", into: primary });
    const p = await store.itemRef(primary).get();
    if (p.exists && p.data().issue && github) {
      await github.comment(p.data().issue.number, "Another person reported the same problem in the app.").catch(() => {});
      await store.putItem(primary, { reports: (p.data().reports || 1) + 1 }, { what: "another report", from: ticketId });
    }
    return { action: "merge", into: primary };
  }
  if (decision.action === "open_issue") {
    if (!github) {
      await store.putItem(id, { ...base, status: "needs_human", reason: "App bug, but AGENT_GITHUB_TOKEN isn't set, so no issue was opened." }, { what: "triaged", action: "needs_human" });
      return { action: "needs_human" };
    }
    const issue = await github.createIssue(core.issueFor(id, t.triage, { appVersion: data.appVersion, platform: data.platform }));
    await store.putItem(id, { ...base, status: "issue_open", issue, reports: 1 }, { what: "issue opened", issue: issue.number });
    return { action: "open_issue", issue };
  }
  await store.putItem(id, { ...base, status: decision.action }, { what: "triaged", action: decision.action });
  return decision;
}

/** Dashboard section "adminAgent" (staff only; role-checked per op; audited). */
function agentOps({ store, githubClient }) {
  const listFields = (d) => ({ id: d.id, source: d.source, refId: d.refId, status: d.status, action: d.action, reason: d.reason, kind: d.kind || null, subject: d.subject || null, category: d.triage ? d.triage.category : null, confidence: d.triage ? d.triage.confidence : null, summary: d.triage ? d.triage.summary : null, drivers: d.drivers || null, reports: d.reports || null, issue: d.issue || null, overlayVersion: d.overlayVersion || null, updatedAtMs: d.updatedAtMs, createdAtMs: d.createdAtMs });
  return {
    list: {
      perm: "agent.read",
      async run(ctx) {
        let q = ctx.db.collection(ITEMS).orderBy("updatedAtMs", "desc").limit(200);
        const status = str(ctx.data, "status", { max: 30, required: false });
        if (status) q = ctx.db.collection(ITEMS).where("status", "==", status).limit(200);
        const [snap, versions] = await Promise.all([q.get(), ctx.db.collection(VERSIONS).orderBy("version", "desc").limit(50).get()]);
        return {
          enabled: await store.enabled(),
          items: snap.docs.map((d) => listFields({ id: d.id, ...d.data() })),
          versions: versions.docs.map((d) => d.data()),
          githubReady: !!githubClient(),
        };
      },
    },
    get: {
      perm: "agent.read",
      async run(ctx) {
        const id = str(ctx.data, "id", { max: 80 });
        const snap = await store.itemRef(id).get();
        if (!snap.exists) throw new BadInput("No such item.", "not-found");
        const d = { id, ...snap.data() };
        let fix = null;
        const g = githubClient();
        if (d.issue && g) {
          try {
            const pr = await g.fixPullFor(d.issue.number);
            const ci = pr ? await g.ciState(pr.headSha) : null;
            const ota = pr ? await g.otaRunFor(pr.number) : null;
            fix = { pr, ci, ota };
            // The release workflow's outcome, kept on the item.
            if (d.status === "releasing" && ota && ota.status === "completed") {
              const status = ota.conclusion === "success" ? "released" : "release_failed";
              await store.putItem(id, { status }, { what: status === "released" ? "shipped" : "release stopped", run: ota.url });
              d.status = status;
            }
          } catch (e) {
            fix = { error: String(e.message || e).slice(0, 200) };
          }
        }
        return { item: d, fix };
      },
    },
    applyFix: {
      perm: "agent.mapFix",
      async run(ctx) {
        const reason = requireReason(ctx.data);
        const id = str(ctx.data, "id", { max: 80 });
        if (!id.startsWith("road_")) throw new BadInput("Only map reports can be applied.");
        const version = await store.applyFix(id.slice(5), ctx.actor.uid, ctx.nowMs);
        await ctx.audit({ action: "agent.applyFix", target: id, reason, after: { version } });
        return { version };
      },
    },
    revertFix: {
      perm: "agent.mapFix",
      async run(ctx) {
        const reason = requireReason(ctx.data);
        const version = Number(ctx.data.version);
        if (!Number.isInteger(version) || version < 1) throw new BadInput("version is required.");
        await store.revertFix(version, ctx.actor.uid, ctx.nowMs);
        await ctx.audit({ action: "agent.revertFix", target: `overlay:${version}`, reason });
        return { ok: true };
      },
    },
    dismiss: {
      perm: "agent.mapFix",
      async run(ctx) {
        const reason = requireReason(ctx.data);
        const id = str(ctx.data, "id", { max: 80 });
        await store.putItem(id, { status: "dismissed" }, { what: "dismissed", by: ctx.actor.uid, reason });
        await ctx.audit({ action: "agent.dismiss", target: id, reason });
        return { ok: true };
      },
    },
    /** The human approval: CI must be green on the fix's pull request; then the OTA release runs. */
    approveRelease: {
      perm: "agent.release",
      async run(ctx) {
        const reason = requireReason(ctx.data);
        if (ctx.data.reviewedDiff !== true) throw new BadInput("Read the pull request's changes first, then tick the box.");
        const id = str(ctx.data, "id", { max: 80 });
        const g = githubClient();
        if (!g) throw new BadInput("AGENT_GITHUB_TOKEN isn't set.", "failed-precondition");
        const snap = await store.itemRef(id).get();
        if (!snap.exists || !snap.data().issue) throw new BadInput("No GitHub issue for this item.", "failed-precondition");
        const pr = await g.fixPullFor(snap.data().issue.number);
        if (!pr || pr.state !== "open") throw new BadInput("There's no open fix pull request yet.", "failed-precondition");
        const ci = await g.ciState(pr.headSha);
        if (ci.state !== "success") throw new BadInput(`CI isn't green (${ci.state}).`, "failed-precondition");
        await g.dispatchOta({ ref: str(ctx.data, "workflowRef", { max: 100, required: false }) || "main", pr: pr.number, issue: snap.data().issue.number, itemId: id });
        await store.putItem(id, { status: "releasing", release: { pr: pr.number, sha: pr.headSha, approvedBy: ctx.actor.uid, atMs: ctx.nowMs } }, { what: "release approved", by: ctx.actor.uid, pr: pr.number, sha: pr.headSha });
        await ctx.audit({ action: "agent.approveRelease", target: id, reason, after: { pr: pr.number, sha: pr.headSha } });
        return { pr: pr.number };
      },
    },
    settings: {
      perm: "agent.settings",
      async run(ctx) {
        const reason = requireReason(ctx.data);
        const enabled = ctx.data.enabled === true;
        await ctx.db.doc("agentMeta/settings").set({ enabled, updatedAtMs: ctx.nowMs, by: ctx.actor.uid }, { merge: true });
        await ctx.audit({ action: "agent.settings", target: "agentMeta/settings", reason, after: { enabled } });
        return { enabled };
      },
    },
  };
}

function register(deps) {
  const { onCall, onDocumentCreated, HttpsError, getFirestore, getAuth, FieldValue, defineSecret } = deps;
  const { makeStaffSection } = require("../admin/staff");
  const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY");
  const AGENT_GITHUB_TOKEN = defineSecret("AGENT_GITHUB_TOKEN");
  const usable = (v) => typeof v === "string" && v.length > 10 && !/placeholder|^unset$/.test(v);
  const ai = () => {
    const key = ANTHROPIC_API_KEY.value();
    if (!usable(key)) return async () => ({ ok: false, reason: "no ANTHROPIC_API_KEY" });
    const Anthropic = require("@anthropic-ai/sdk").default;
    const client = new Anthropic({ apiKey: key });
    return (item, candidates) => runTriage(client, item, candidates);
  };
  const githubClient = () => {
    const token = AGENT_GITHUB_TOKEN.value();
    return usable(token) ? gh.client({ token, repo: process.env.AGENT_GITHUB_REPO || gh.DEFAULT_REPO }) : null;
  };
  const store = () => agentStore(getFirestore(), { FieldValue });
  const out = {};

  out.agentOnRoadReport = onDocumentCreated({ document: "roadFeatureReports/{id}", secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 120 }, async (event) => {
    const data = event.data && event.data.data();
    if (!data) return;
    await handleRoadReport({ store: store(), reportId: event.params.id, data, ai: ai(), nowMs: Date.now() });
  });

  out.agentOnHelpTicket = onDocumentCreated({ document: "supportTickets/{id}", secrets: [ANTHROPIC_API_KEY, AGENT_GITHUB_TOKEN], timeoutSeconds: 120 }, async (event) => {
    const data = event.data && event.data.data();
    if (!data || data.kind !== "help") return;
    await handleTicket({ store: store(), ticketId: event.params.id, data, ai: ai(), github: githubClient(), nowMs: Date.now() });
  });

  const section = makeStaffSection({ onCall, HttpsError, getFirestore, getAuth });
  // Firestore is only touched when a call comes in (not at deploy-time load).
  const lazyStore = new Proxy({}, { get: (_t, k) => store()[k] });
  out.adminAgent = section(agentOps({ store: lazyStore, githubClient }), { secrets: [AGENT_GITHUB_TOKEN], timeoutSeconds: 60 });
  return out;
}

module.exports = { register, agentStore, handleRoadReport, handleTicket, agentOps, tilesAround };
