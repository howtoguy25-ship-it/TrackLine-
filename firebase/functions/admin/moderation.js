// Dashboard > Moderation: driver reports, map edits (school zones / speed limits), place photos,
// map chats / names, and the spam view. Every action is audited.
const { BadInput, requireReason, str } = require("./staff");
const strikes = require("../reports/strikes");
const { banPatch } = require("./users");
const { flagText } = require("./profanity");

const ms = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : typeof v === "number" ? v : null);
const HOUR = 60 * 60 * 1000;


/**
 * What a road report says, for the moderation lists. The app files a wrong limit as postedKmh
 * (+ shownKmh) and a missing zone as speed/unit/windows; the lists used to read a "speedLimit"
 * field nothing writes, so every wrong-limit report showed with no limit (fix pass 9 §1).
 */
function roadReportDetail(r) {
  const speedLimit = typeof r.postedKmh === "number" ? r.postedKmh : typeof r.speed === "number" ? r.speed : r.speedLimit ?? null;
  let detail = r.detail || r.note || null;
  if (!detail) {
    if (r.kind === "speed_limit_wrong") detail = `Posted ${r.postedKmh ?? "?"} km/h${typeof r.shownKmh === "number" ? `, app showed ${r.shownKmh}` : ""}`;
    else if (r.kind === "school_zone_missing") detail = `School zone ${r.speed ?? "?"} ${r.unit || "km/h"}${Array.isArray(r.windows) ? `, ${r.windows.join(", ")}` : ""}`;
    else if (r.kind === "school_zone_wrong") detail = r.reason === "not_here" ? "No school zone here" : r.reason === "wrong_hours" ? "Hours are wrong" : r.reason === "wrong_speed" ? "Speed is wrong" : null;
  }
  return { speedLimit, shownKmh: typeof r.shownKmh === "number" ? r.shownKmh : null, detail };
}

function km(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Flagged / low-trust first, then newest. Pure. */
function priority(r) {
  let p = 0;
  if (r.profanity) p += 8;
  if (r.awaitingApproval) p += 4;
  if (r.needsConfirmation) p += 3;
  if ((r.notThere || 0) > 0) p += 2;
  if (r.reporterTrust != null && r.reporterTrust < 0) p += 2;
  return p;
}

function filterReports(rows, { type, area, maxAgeHours } = {}, nowMs = Date.now()) {
  return rows
    .filter((r) => !type || r.type === type || r.item === type)
    .filter((r) => !area || km(area, r) <= area.km)
    .filter((r) => !maxAgeHours || (r.createdAtMs && nowMs - r.createdAtMs <= maxAgeHours * HOUR))
    .sort((a, b) => priority(b) - priority(a) || (b.createdAtMs || 0) - (a.createdAtMs || 0));
}

/** The map editor's view box, checked. Pure. */
function parseBox(b) {
  const n = ["south", "west", "north", "east"].map((k) => Number(b && b[k]));
  if (n.some((v) => !Number.isFinite(v)) || n[0] >= n[2] || n[1] >= n[3] || n[0] < -90 || n[2] > 90) throw new BadInput("Pick an area on the map.");
  if (n[2] - n[0] > 0.5 || n[3] - n[1] > 0.5) throw new BadInput("Zoom in further (the editor works on up to about 50 km at a time).");
  return { south: n[0], west: n[1], north: n[2], east: n[3] };
}

function inBox(box, p) {
  return typeof p.lat === "number" && typeof p.lng === "number" && p.lat >= box.south && p.lat <= box.north && p.lng >= box.west && p.lng <= box.east;
}

/** How far a pin may be dragged in one edit (a typo guard, not a rule of the road). */
const MAX_MOVE_KM = 2;

/** A pin move, checked against where it is now. Pure. */
function checkMove(from, to) {
  const lat = Number(to.lat);
  const lng = Number(to.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new BadInput("That isn't a place on the map.");
  if (km(from, { lat, lng }) > MAX_MOVE_KM) throw new BadInput(`A pin can move at most ${MAX_MOVE_KM} km in one edit.`);
  return { lat, lng };
}

function moderationOps({ reportStore, POLICY, encodeGeohash }) {
  return {
    // Web map editor (gap item 16): every live report and pending map edit inside the view box.
    mapArea: {
      perm: "moderation.read",
      run: async (ctx) => {
        const box = parseBox(ctx.data.box);
        const [recent, fixed, road] = await Promise.all([
          ctx.db.collection("alerts").orderBy("createdAt", "desc").limit(600).get(),
          ctx.db.collection("alerts").where("permanent", "==", true).limit(600).get(),
          ctx.db.collection("roadFeatureReports").where("status", "==", "pending").limit(300).get(),
        ]);
        const seen = new Set();
        const reports = [];
        for (const d of [...fixed.docs, ...recent.docs]) {
          if (seen.has(d.id)) continue;
          seen.add(d.id);
          const a = d.data();
          if (!inBox(box, a)) continue;
          if (!a.permanent && ms(a.expiresAt) != null && ms(a.expiresAt) < ctx.nowMs) continue;
          reports.push({ id: d.id, type: a.type, item: a.item || null, lat: a.lat, lng: a.lng, comment: a.comment || null, permanent: !!a.permanent, awaitingApproval: !!a.awaitingApproval, confirmCount: a.confirmCount || 0, notThere: a.notThere || 0, createdAtMs: ms(a.createdAt) });
        }
        const mapEdits = road.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => inBox(box, r)).map((r) => ({ id: r.id, kind: r.kind, lat: r.lat, lng: r.lng, ...roadReportDetail(r), confirmCount: r.confirmCount || 0 }));
        return { reports: reports.slice(0, 400), mapEdits };
      },
    },
    moveReport: {
      perm: "moderation.act",
      run: async (ctx) => {
        const alertId = str(ctx.data, "alertId");
        const reason = requireReason(ctx.data);
        const ref = ctx.db.doc(`alerts/${alertId}`);
        const snap = await ref.get();
        if (!snap.exists) throw new BadInput("No such report.", "not-found");
        const a = snap.data();
        const to = checkMove({ lat: a.lat, lng: a.lng }, ctx.data.to || {});
        await ref.update({ lat: to.lat, lng: to.lng, geohash: encodeGeohash(to.lat, to.lng, 9), movedBy: ctx.actor.uid, movedAtMs: ctx.nowMs });
        await ctx.audit({ action: "moderation.moveReport", target: alertId, before: { lat: a.lat, lng: a.lng }, after: to, reason });
        return { ok: true, ...to };
      },
    },
    reports: {
      perm: "moderation.read",
      run: async (ctx) => {
        const snap = await ctx.db.collection("alerts").orderBy("createdAt", "desc").limit(400).get();
        const rows = snap.docs.map((d) => {
          const a = d.data();
          return { id: d.id, type: a.type, item: a.item || null, lat: a.lat, lng: a.lng, comment: a.comment || null, createdBy: a.createdBy || null, createdAtMs: ms(a.createdAt), expiresAtMs: ms(a.expiresAt), confirmCount: a.confirmCount || 0, notThere: a.notThere || 0, needsConfirmation: !!a.needsConfirmation, awaitingApproval: !!a.awaitingApproval, permanent: !!a.permanent, profanity: flagText(a.comment) };
        });
        const uids = [...new Set(rows.map((r) => r.createdBy).filter(Boolean))].slice(0, 300);
        const states = uids.length ? await ctx.db.getAll(...uids.map((u) => ctx.db.doc(`reporterState/${u}`))) : [];
        const trust = Object.fromEntries(states.filter((s) => s.exists).map((s) => [s.id, s.data().trust]));
        rows.forEach((r) => (r.reporterTrust = trust[r.createdBy] ?? null));
        return { reports: filterReports(rows, ctx.data.filter || {}, ctx.nowMs).slice(0, 200) };
      },
    },
    approve: {
      perm: "moderation.act",
      run: async (ctx) => {
        const alertId = str(ctx.data, "alertId");
        const reason = requireReason(ctx.data);
        const result = await reportStore().moderate(alertId, true, ctx.actor.uid, ctx.nowMs);
        await ctx.audit({ action: "moderation.approve", target: alertId, after: { result }, reason });
        return { ok: true, result };
      },
    },
    remove: {
      perm: "moderation.act",
      run: async (ctx) => {
        const alertId = str(ctx.data, "alertId");
        const reason = requireReason(ctx.data);
        const ref = ctx.db.doc(`alerts/${alertId}`);
        const snap = await ref.get();
        if (!snap.exists) throw new BadInput("That report is already gone.", "not-found");
        await ref.delete();
        await ctx.db.collection("moderationLog").add({ alertId, approve: false, by: ctx.actor.uid, atMs: ctx.nowMs });
        const a = snap.data();
        await ctx.audit({ action: "moderation.remove", target: alertId, before: { type: a.type, item: a.item || null, createdBy: a.createdBy || null, comment: a.comment || null }, after: { removed: true }, reason });
        return { ok: true };
      },
    },
    editType: {
      perm: "moderation.act",
      run: async (ctx) => {
        const alertId = str(ctx.data, "alertId");
        const reason = requireReason(ctx.data);
        const item = str(ctx.data, "item");
        const pol = POLICY.items[item];
        if (!pol) throw new BadInput("Unknown report type.");
        const ref = ctx.db.doc(`alerts/${alertId}`);
        const snap = await ref.get();
        if (!snap.exists) throw new BadInput("That report is gone.", "not-found");
        const before = { type: snap.data().type, item: snap.data().item || null };
        await ref.update({ type: pol.type, item });
        await ctx.audit({ action: "moderation.editType", target: alertId, before, after: { type: pol.type, item }, reason });
        return { ok: true };
      },
    },
    banReporter: {
      perm: "moderation.act",
      run: async (ctx) => {
        const uid = str(ctx.data, "uid");
        const reason = requireReason(ctx.data);
        const patch = banPatch(ctx.data.duration, ctx.nowMs);
        const ref = ctx.db.doc(`reporterState/${uid}`);
        const before = await ref.get();
        await ref.set(patch, { merge: true });
        const b = before.exists ? before.data() : {};
        await ctx.audit({ action: "moderation.banReporter", target: uid, before: { reportBanUntil: b.reportBanUntil || 0, reportBanPermanent: !!b.reportBanPermanent }, after: patch, reason });
        return { ok: true, ...patch };
      },
    },
    // Fix pass 9 §3: appeals drivers sent (also by email), newest first, with their standing.
    reportAppeals: {
      perm: "moderation.read",
      run: async (ctx) => {
        const snap = await ctx.db.collection("reportAppeals").orderBy("createdAtMs", "desc").limit(200).get();
        const rows = await Promise.all(
          snap.docs.map(async (d) => {
            const a = d.data();
            const st = await ctx.db.doc(`reporterState/${a.uid}`).get();
            const view = strikes.publicView(st.exists ? st.data().strikeState : null, ctx.nowMs);
            return { id: d.id, uid: a.uid, reason: a.reason || null, text: a.text || null, reportIds: a.reportIds || [], createdAtMs: a.createdAtMs || null, status: a.status || "open", strikes: view.strikes, suspendedUntilMs: view.suspendedUntilMs };
          })
        );
        return { appeals: rows };
      },
    },
    // Lift (untilMs null) or shorten a reporting suspension. Audit-logged with the reason.
    setReportSuspension: {
      perm: "moderation.act",
      run: async (ctx) => {
        const uid = str(ctx.data, "uid");
        const reason = requireReason(ctx.data);
        const untilMs = typeof ctx.data.untilMs === "number" ? ctx.data.untilMs : null;
        const ref = ctx.db.doc(`reporterState/${uid}`);
        const snap = await ref.get();
        const st = snap.exists ? snap.data() : {};
        const next = strikes.changeSuspension(st.strikeState, { untilMs, nowMs: ctx.nowMs, by: ctx.actor.uid, reason });
        if (!next) throw new BadInput("This driver isn't suspended.", "failed-precondition");
        await ref.set({ strikeState: next }, { merge: true });
        await ctx.db.doc(`users/${uid}/private/reporting`).set({ ...strikes.publicView(next, ctx.nowMs), updatedAtMs: ctx.nowMs });
        if (typeof ctx.data.appealId === "string" && ctx.data.appealId) await ctx.db.doc(`reportAppeals/${ctx.data.appealId}`).set({ status: untilMs ? "shortened" : "lifted", decidedBy: ctx.actor.uid, decidedAtMs: ctx.nowMs }, { merge: true });
        await ctx.audit({ action: "moderation.reportSuspension", target: uid, before: { suspendedUntilMs: strikes.suspendedUntil(st.strikeState, ctx.nowMs) }, after: { suspendedUntilMs: strikes.suspendedUntil(next, ctx.nowMs) }, reason });
        return { ok: true, suspendedUntilMs: strikes.suspendedUntil(next, ctx.nowMs) };
      },
    },
    // Confirmed abuse: a strike from a moderator (a warning, or the next suspension).
    strikeReporter: {
      perm: "moderation.act",
      run: async (ctx) => {
        const uid = str(ctx.data, "uid");
        const reason = requireReason(ctx.data);
        const ref = ctx.db.doc(`reporterState/${uid}`);
        const snap = await ref.get();
        const st = snap.exists ? snap.data() : {};
        const out = strikes.addStrike(st.strikeState, { kind: "abuse", reportId: typeof ctx.data.reportId === "string" ? ctx.data.reportId : null, atMs: ctx.nowMs });
        await ref.set({ strikeState: out.state }, { merge: true });
        await ctx.db.doc(`users/${uid}/private/reporting`).set({ ...strikes.publicView(out.state, ctx.nowMs), updatedAtMs: ctx.nowMs });
        await ctx.audit({ action: "moderation.strikeReporter", target: uid, before: null, after: out.notice, reason });
        return { ok: true, notice: out.notice };
      },
    },
    mapEdits: {
      perm: "moderation.read",
      run: async (ctx) => {
        const [road, place] = await Promise.all([
          ctx.db.collection("roadFeatureReports").where("status", "==", "pending").limit(200).get(),
          ctx.db.collection("placeReports").limit(200).get(),
        ]);
        return {
          roadReports: road.docs.map((d) => ({ id: d.id, kind: d.data().kind, lat: d.data().lat, lng: d.data().lng, confirmCount: d.data().confirmCount || 0, ...roadReportDetail(d.data()), reportedBy: d.data().reportedBy, createdAtMs: ms(d.data().createdAt) })),
          placeReports: place.docs.filter((d) => !d.data().resolution).map((d) => ({ id: d.id, placeId: d.data().placeId, reason: d.data().reason, note: d.data().note || null, reportedBy: d.data().reportedBy, createdAtMs: ms(d.data().createdAt) })),
        };
      },
    },
    // Smart exit gates (fix pass 7 §1): every exit drivers have answered for, newest first, with
    // its pattern by time of day; and setting / confirming an exit's opening hours.
    siteExits: {
      perm: "moderation.read",
      run: async (ctx) => {
        const snap = await ctx.db.collection("siteExits").orderBy("updatedAtMs", "desc").limit(200).get();
        return {
          exits: snap.docs.map((d) => {
            const x = d.data();
            return { gateId: d.id, siteId: x.siteId || null, label: x.label || null, lat: x.lat ?? null, lng: x.lng ?? null, answers: (x.answers || []).length, patterns: x.patterns || {}, summary: x.summary || null, hours: x.hours || null, hoursConfirmed: !!x.hoursConfirmed, updatedAtMs: x.updatedAtMs || null };
          }),
        };
      },
    },
    setSiteExitHours: {
      perm: "moderation.act",
      run: async (ctx) => {
        const h = require("../siteExitsCore").parseHours(ctx.data);
        if (h.error) throw new BadInput(h.error);
        const reason = requireReason(ctx.data);
        const ref = ctx.db.doc(`siteExits/${h.gateId}`);
        const before = await ref.get();
        const patch = { hours: h.hours, hoursConfirmed: h.confirmed, hoursSetBy: ctx.actor.uid, hoursSetAtMs: ctx.nowMs };
        await ref.set(patch, { merge: true });
        await ctx.audit({ action: "moderation.siteExitHours", target: h.gateId, before: before.exists ? { hours: before.data().hours || null, hoursConfirmed: !!before.data().hoursConfirmed } : null, after: { hours: h.hours, hoursConfirmed: h.confirmed }, reason });
        return { ok: true };
      },
    },
    decideMapEdit: {
      perm: "moderation.act",
      run: async (ctx) => {
        const id = str(ctx.data, "id");
        const reason = requireReason(ctx.data);
        const approve = !!ctx.data.approve;
        const ref = ctx.db.doc(`roadFeatureReports/${id}`);
        const snap = await ref.get();
        if (!snap.exists) throw new BadInput("No such map edit.", "not-found");
        const status = approve ? "approved" : "rejected";
        await ref.update({ status, decidedBy: ctx.actor.uid, decidedAtMs: ctx.nowMs, decisionReason: reason });
        await ctx.audit({ action: "moderation.mapEdit", target: id, before: { status: snap.data().status }, after: { status }, reason });
        return { ok: true, status };
      },
    },
    content: {
      perm: "moderation.read",
      run: async (ctx) => {
        const [photos, chats, names] = await Promise.all([
          ctx.db.collection("placePhotos").where("status", "==", "pending").limit(100).get(),
          ctx.db.collection("alerts").where("item", "==", "mapChats").limit(200).get(),
          ctx.db.collection("presence").limit(500).get(),
        ]);
        return {
          photos: photos.docs.map((d) => ({ id: d.id, placeId: d.data().placeId, storagePath: d.data().storagePath, uploaderUid: d.data().uploaderUid })),
          mapChats: chats.docs.map((d) => ({ id: d.id, comment: d.data().comment || "", createdBy: d.data().createdBy, flagged: flagText(d.data().comment) })).sort((a, b) => (b.flagged ? 1 : 0) - (a.flagged ? 1 : 0)),
          names: names.docs.filter((d) => d.data().displayName).map((d) => ({ uid: d.id, name: d.data().displayName, flagged: flagText(d.data().displayName) })).filter((n) => n.flagged),
        };
      },
    },
    decidePhoto: {
      perm: "moderation.act",
      run: async (ctx) => {
        const id = str(ctx.data, "id");
        const reason = requireReason(ctx.data);
        const status = ctx.data.approve ? "approved" : "rejected";
        const ref = ctx.db.doc(`placePhotos/${id}`);
        const snap = await ref.get();
        if (!snap.exists) throw new BadInput("No such photo.", "not-found");
        await ref.update({ status, decidedBy: ctx.actor.uid, decidedAtMs: ctx.nowMs });
        await ctx.audit({ action: "moderation.photo", target: id, before: { status: snap.data().status }, after: { status }, reason });
        return { ok: true, status };
      },
    },
    hideName: {
      perm: "moderation.act",
      run: async (ctx) => {
        const uid = str(ctx.data, "uid");
        const reason = requireReason(ctx.data);
        const ref = ctx.db.doc(`presence/${uid}`);
        const snap = await ref.get();
        const before = snap.exists ? snap.data().displayName || null : null;
        if (snap.exists) await ref.update({ displayName: null });
        await ctx.db.doc(`users/${uid}`).set({ nameHiddenByModeration: true }, { merge: true });
        await ctx.audit({ action: "moderation.hideName", target: uid, before: { name: before }, after: { name: null }, reason });
        return { ok: true };
      },
    },
    spam: {
      perm: "moderation.read",
      run: async (ctx) => {
        const snap = await ctx.db.collection("reporterState").limit(2000).get();
        const day = 24 * HOUR;
        const rows = snap.docs.map((d) => {
          const s = d.data();
          const log = (s.log || []).filter((t) => ctx.nowMs - t < day);
          return {
            uid: d.id,
            reportsToday: log.length,
            blockedUntil: s.blockUntil > ctx.nowMs ? s.blockUntil : null,
            trust: s.trust ?? null,
            shadowLimited: typeof s.trust === "number" && s.trust < POLICY.trust.needsConfirmationBelow,
            banned: !!s.reportBanPermanent || (s.reportBanUntil || 0) > ctx.nowMs,
          };
        });
        return {
          hittingLimits: rows.filter((r) => r.reportsToday >= POLICY.maxPerDay * 0.8 || r.blockedUntil).sort((a, b) => b.reportsToday - a.reportsToday).slice(0, 100),
          burstBlocked: rows.filter((r) => r.blockedUntil).length,
          shadowLimited: rows.filter((r) => r.shadowLimited).slice(0, 100),
          banned: rows.filter((r) => r.banned).length,
        };
      },
    },
  };
}

module.exports = {
  roadReportDetail, moderationOps, filterReports, priority, parseBox, inBox, checkMove, MAX_MOVE_KM };
