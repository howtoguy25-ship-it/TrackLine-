// Fix pass 9 §3: strikes, warnings and reporting suspensions. Pure; tested in
// firebase/tests/strikes.test.js. State lives on reporterState/{uid}.strikeState and a copy the
// driver can read is kept at users/{uid}/private/reporting (written by the server only).
//
// A strike = a report removed as false (other drivers' votes, a moderator, the report agent), a
// spam burst (too many reports in a short time), or abuse a moderator confirmed.
//   Strikes 1-3: a warning each time, with the reason.
//   The next strike after 3 warnings: reporting suspended for 3 days. Each strike after that
//   (while the history lasts) suspends for the next step: 7, 30, 90 days, then 1 year.
//   Six months with no strike: the strikes and warnings are forgotten. A year with no strike: the
//   suspension ladder starts again from 3 days.
// Suspended drivers can still navigate; only reporting is paused, until the date shown.
"use strict";

const DAY = 24 * 3600 * 1000;
const WARNINGS_BEFORE_SUSPENSION = 3;
const SUSPENSION_DAYS = [3, 7, 30, 90, 365];
const STRIKE_DECAY_MS = 182 * DAY;
const LADDER_DECAY_MS = 365 * DAY;

const STRIKE_REASONS = {
  false_report: "A report you sent was removed as not there.",
  rejected: "A report you sent was turned down after review.",
  spam_burst: "Too many reports in a short time.",
  abuse: "A moderator confirmed abuse of reporting.",
};

function emptyStrikeState() {
  return { strikes: [], suspensions: [], lastStrikeAtMs: 0, notice: null };
}

/** Forget what has decayed: strikes after 6 months clean, the ladder after a year clean. */
function decayed(state, nowMs) {
  const s = { ...emptyStrikeState(), ...(state || {}) };
  const clean = s.lastStrikeAtMs ? nowMs - s.lastStrikeAtMs : Infinity;
  return {
    ...s,
    strikes: clean >= STRIKE_DECAY_MS ? [] : [...(s.strikes || [])],
    suspensions: clean >= LADDER_DECAY_MS ? [] : [...(s.suspensions || [])],
  };
}

/** When reporting is paused until (ms), or 0. */
function suspendedUntil(state, nowMs) {
  const s = { ...emptyStrikeState(), ...(state || {}) };
  const live = (s.suspensions || []).filter((x) => x.untilMs > nowMs && !x.lifted);
  return live.length ? Math.max(...live.map((x) => x.untilMs)) : 0;
}

/**
 * Adds a strike. Returns the new state and the notice for the driver:
 *   { kind: "warning", number: 1..3, reason }
 *   { kind: "suspension", days, untilMs, reason }
 */
function addStrike(state, { kind, reportId = null, atMs }) {
  const s = decayed(state, atMs);
  const reason = STRIKE_REASONS[kind] || STRIKE_REASONS.rejected;
  const strike = { kind, reportId, atMs };
  s.strikes = [...s.strikes, strike];
  s.lastStrikeAtMs = atMs;
  let notice;
  if (s.suspensions.length === 0 && s.strikes.length <= WARNINGS_BEFORE_SUSPENSION) {
    notice = { kind: "warning", number: s.strikes.length, of: WARNINGS_BEFORE_SUSPENSION, reason, atMs };
  } else {
    const step = Math.min(s.suspensions.length, SUSPENSION_DAYS.length - 1);
    const days = SUSPENSION_DAYS[step];
    // A new suspension starts when any current one ends (never shortens one already running).
    const from = Math.max(atMs, suspendedUntil(s, atMs));
    const untilMs = from + days * DAY;
    s.suspensions = [...s.suspensions, { fromMs: from, untilMs, days, step, reason, atMs }];
    notice = { kind: "suspension", days, untilMs, reason, atMs };
  }
  s.notice = notice;
  return { state: s, notice };
}

/**
 * An admin lifts or shortens the current suspension (audit-logged by the caller). `untilMs` null
 * = lift now. Returns the new state, or null if nothing is running.
 */
function changeSuspension(state, { untilMs, nowMs, by, reason }) {
  const s = { ...emptyStrikeState(), ...(state || {}) };
  const i = (s.suspensions || []).findIndex((x) => x.untilMs > nowMs && !x.lifted);
  if (i < 0) return null;
  const cur = s.suspensions[i];
  const next = untilMs == null || untilMs <= nowMs ? { ...cur, lifted: true, liftedAtMs: nowMs, liftedBy: by, liftReason: reason } : { ...cur, untilMs: Math.min(cur.untilMs, untilMs), shortenedBy: by, shortenReason: reason };
  const suspensions = [...s.suspensions];
  suspensions[i] = next;
  return { ...s, suspensions, notice: { kind: next.lifted ? "lifted" : "shortened", untilMs: next.lifted ? 0 : next.untilMs, reason, atMs: nowMs } };
}

/** What the driver's app reads (users/{uid}/private/reporting): no internal ids beyond report ids. */
function publicView(state, nowMs) {
  const s = decayed(state, nowMs);
  return {
    strikes: s.strikes.length,
    warningsLeft: s.suspensions.length ? 0 : Math.max(0, WARNINGS_BEFORE_SUSPENSION - s.strikes.length),
    suspendedUntilMs: suspendedUntil(s, nowMs),
    notice: s.notice || null,
    history: s.strikes.map((x) => ({ kind: x.kind, reason: STRIKE_REASONS[x.kind] || "", reportId: x.reportId, atMs: x.atMs })),
  };
}

module.exports = { DAY, WARNINGS_BEFORE_SUSPENSION, SUSPENSION_DAYS, STRIKE_DECAY_MS, LADDER_DECAY_MS, STRIKE_REASONS, emptyStrikeState, decayed, suspendedUntil, addStrike, changeSuspension, publicView };
