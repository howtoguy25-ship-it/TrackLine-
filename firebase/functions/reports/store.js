// Firestore side of reports/core.js. FieldValue/Timestamp are passed in so the tests can use
// their own firebase-admin copy (see vehicleCheck/store.js for why).
const { alertFromPending, applyVote, clampTrust, newReporterState, moderate } = require("./core");

const STATE = "reporterState";
const PENDING = "pendingReports";
const ALERTS = "alerts";
const SCORES_COL = "scores";
const { applyScore } = require("./scores");
const receipts = require("./receipts");
const strikes = require("./strikes");
const RECEIPTS = "reportReceipts";

const ms = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : typeof v === "number" ? v : 0);

function firestoreReportStore(db, { FieldValue, Timestamp }) {
  const ts = (m) => Timestamp.fromMillis(m);
  const receiptRef = (uid, id) => db.collection("users").doc(uid).collection(RECEIPTS).doc(id);
  // "My reports" (reports/receipts.js): the status only ever moves forward.
  const setReceipt = async (tx, uid, id, change, nowMs, currentSnap) => {
    if (!uid || !id) return;
    const ref = receiptRef(uid, id);
    const cur = currentSnap !== undefined ? currentSnap : await tx.get(ref);
    const status = receipts.nextReceiptStatus(cur.exists ? cur.data().status : null, change.status);
    tx.set(ref, { status, ...(change.reason !== undefined ? { reason: change.reason } : {}), updatedAt: ts(nowMs) }, { merge: true });
  };
  const reportingRef = (uid) => db.collection("users").doc(uid).collection("private").doc("reporting");
  return {
    /** The driver's own view of their strikes / suspension (fix pass 9 §3). */
    async writeReportingView(uid, strikeState, nowMs) {
      await reportingRef(uid).set({ ...strikes.publicView(strikeState, nowMs), updatedAt: ts(nowMs) });
    },
    async transact(uid, fn) {
      const ref = db.collection(STATE).doc(uid);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const result = fn(snap.exists ? snap.data() : newReporterState());
        tx.set(ref, result.state);
        return result;
      });
    },
    async nearby(at, type) {
      const { encodeGeohash } = require("./core");
      const prefix = encodeGeohash(at.lat, at.lng, 5);
      const snap = await db.collection(ALERTS).where("geohash", ">=", prefix).where("geohash", "<", `${prefix}~`).limit(300).get();
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((a) => a.type === type)
        .map((a) => ({ id: a.id, type: a.type, item: a.item, lat: a.lat, lng: a.lng, createdBy: a.createdBy, expiresAtMs: ms(a.expiresAt) }));
    },
    async createPending(p) {
      const ref = await db.collection(PENDING).add({ ...p, publishAt: ts(p.publishAtMs) });
      await receiptRef(p.uid, ref.id).set({
        source: "alert",
        type: p.type,
        item: p.item || null,
        lat: p.lat,
        lng: p.lng,
        status: "received",
        reason: null,
        createdAt: ts(p.createdAtMs),
        updatedAt: ts(p.createdAtMs),
      });
      return ref.id;
    },
    async getPending(id) {
      if (typeof id !== "string" || !id) return null;
      const snap = await db.collection(PENDING).doc(id).get();
      return snap.exists ? snap.data() : null;
    },
    async deletePending(id, uid) {
      await db.collection(PENDING).doc(id).delete();
      // Undone: it was never sent as far as the driver is concerned.
      if (uid) await receiptRef(uid, id).delete().catch(() => {});
    },
    /** A second report of the same thing counts as that driver saying "Still here". */
    async mergeInto(alertId, uid, nowMs) {
      const alertRef = db.collection(ALERTS).doc(alertId);
      const voteRef = alertRef.collection("votes").doc(uid);
      await db.runTransaction(async (tx) => {
        const v = await tx.get(voteRef);
        if (v.exists) return;
        tx.set(voteRef, { vote: "confirm", at: ts(nowMs) });
        tx.update(alertRef, { confirmCount: FieldValue.increment(1) });
      });
    },
    /** After the undo window: the pending report becomes a live alert (same id), unless undone. */
    async publish(pendingId) {
      const pendingRef = db.collection(PENDING).doc(pendingId);
      const alertRef = db.collection(ALERTS).doc(pendingId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(pendingRef);
        if (!snap.exists) return false;
        const p = snap.data();
        // Points for the reporter (reports/scores.js): read before any write, as transactions need.
        const scoreRef = db.collection(SCORES_COL).doc(p.uid);
        const scoreSnap = await tx.get(scoreRef);
        const a = alertFromPending(p);
        const { createdAtMs, expiresAtMs, lastConfirmedAtMs, ...rest } = a;
        tx.set(alertRef, { ...rest, createdAt: ts(createdAtMs), expiresAt: ts(expiresAtMs), lastConfirmedAt: ts(lastConfirmedAtMs) });
        tx.delete(pendingRef);
        tx.set(scoreRef, applyScore(scoreSnap.exists ? scoreSnap.data() : null, "reportPublished", p.publishAtMs || Date.now(), p.reporterName || null));
        return true;
      });
    },
    /** A vote doc was written: extend / count / remove, and adjust the reporter's trust. */
    async applyVote(alertId, voterUid, vote, nowMs) {
      const alertRef = db.collection(ALERTS).doc(alertId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(alertRef);
        if (!snap.exists) return "gone";
        const d = snap.data();
        if (d.createdBy === voterUid) return "own";
        const stateRef = db.collection(STATE).doc(d.createdBy);
        const stateSnap = await tx.get(stateRef);
        const reporterScoreRef = db.collection(SCORES_COL).doc(d.createdBy);
        const voterScoreRef = db.collection(SCORES_COL).doc(voterUid);
        const reporterReceiptRef = receiptRef(d.createdBy, alertId);
        const [reporterScore, voterScore, reporterReceipt] = await Promise.all([tx.get(reporterScoreRef), tx.get(voterScoreRef), tx.get(reporterReceiptRef)]);
        const alert = { type: d.type, item: d.item, permanent: !!d.permanent, confirmCount: d.confirmCount || 0, createdAtMs: ms(d.createdAt), expiresAtMs: ms(d.expiresAt), notThere: d.notThere || 0 };
        const r = applyVote(alert, vote, nowMs);
        if (r.action === "delete") tx.delete(alertRef);
        else if (r.action === "update") {
          const { expiresAtMs, lastConfirmedAtMs, approvedAtMs: _a, ...plain } = r.patch;
          tx.update(alertRef, {
            ...plain,
            ...(expiresAtMs ? { expiresAt: ts(expiresAtMs) } : {}),
            ...(lastConfirmedAtMs ? { lastConfirmedAt: ts(lastConfirmedAtMs) } : {}),
          });
        }
        const state = stateSnap.exists ? stateSnap.data() : newReporterState();
        // Removed by other drivers as not there: a strike for the reporter (fix pass 9 §3).
        let strikeState = state.strikeState;
        if (r.action === "delete") {
          strikeState = strikes.addStrike(state.strikeState, { kind: "false_report", reportId: alertId, atMs: nowMs }).state;
          tx.set(reportingRef(d.createdBy), { ...strikes.publicView(strikeState, nowMs), updatedAt: ts(nowMs) });
        }
        tx.set(stateRef, { ...state, ...(strikeState ? { strikeState } : {}), trust: clampTrust((state.trust ?? 50) + r.trustDelta) });
        // Points: the voter for helping, the reporter when confirmed (or less when it's removed).
        tx.set(voterScoreRef, applyScore(voterScore.exists ? voterScore.data() : null, "vote", nowMs));
        const reporterEvent = vote === "confirm" ? "confirmedByOther" : r.action === "delete" ? "reportRemoved" : null;
        if (reporterEvent) tx.set(reporterScoreRef, applyScore(reporterScore.exists ? reporterScore.data() : null, reporterEvent, nowMs));
        const change = receipts.receiptForVote(vote, r.action);
        if (change && reporterReceipt.exists) await setReceipt(tx, d.createdBy, alertId, change, nowMs, reporterReceipt);
        return r.action;
      });
    },
    /** Fixed cameras / road features still waiting for confirmations (the admin queue). */
    async moderationQueue(limit = 100) {
      const snap = await db.collection(ALERTS).where("awaitingApproval", "==", true).limit(limit).get();
      return snap.docs
        .map((d) => {
          const a = d.data();
          return { id: d.id, type: a.type, item: a.item, lat: a.lat, lng: a.lng, comment: a.comment || null, confirmCount: a.confirmCount || 0, denyCount: a.denyCount || 0, createdAtMs: ms(a.createdAt) };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
    },
    async moderate(alertId, approve, adminUid, nowMs) {
      const ref = db.collection(ALERTS).doc(alertId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return "gone";
        const d = snap.data();
        const receiptSnap = d.createdBy ? await tx.get(receiptRef(d.createdBy, alertId)) : null;
        const reporterStateRef = d.createdBy ? db.collection(STATE).doc(d.createdBy) : null;
        const reporterState = reporterStateRef ? await tx.get(reporterStateRef) : null;
        const r = moderate({ type: d.type, item: d.item }, approve, nowMs);
        if (r.action === "delete") tx.delete(ref);
        else if (r.action === "update") {
          tx.update(ref, { permanent: true, awaitingApproval: false, expiresAt: ts(r.patch.expiresAtMs), approvedAt: ts(nowMs), approvedBy: adminUid });
        }
        tx.set(db.collection("moderationLog").doc(), { alertId, item: d.item || null, approve: !!approve, by: adminUid, at: ts(nowMs) });
        if (receiptSnap && receiptSnap.exists) await setReceipt(tx, d.createdBy, alertId, receipts.receiptForModeration(!!approve), nowMs, receiptSnap);
        // Turned down by a moderator: a strike (fix pass 9 §3).
        if (!approve && reporterStateRef) {
          const st = reporterState && reporterState.exists ? reporterState.data() : newReporterState();
          const strikeState = strikes.addStrike(st.strikeState, { kind: "rejected", reportId: alertId, atMs: nowMs }).state;
          tx.set(reporterStateRef, { ...st, strikeState });
          tx.set(reportingRef(d.createdBy), { ...strikes.publicView(strikeState, nowMs), updatedAt: ts(nowMs) });
        }
        return r.action;
      });
    },
  };
}

module.exports = { firestoreReportStore };
