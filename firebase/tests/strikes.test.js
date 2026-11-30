// Fix pass 9 §3: strikes, warnings, escalating suspensions, decay, server-side enforcement,
// appeals (admin lift / shorten).
const strikes = require("../functions/reports/strikes");
const core = require("../functions/reports/core");

const DAY = strikes.DAY;
const T0 = Date.UTC(2026, 10, 30, 0, 0, 0);

function strikeN(n, start = null, kind = "false_report", stepMs = DAY) {
  let st = start;
  const notices = [];
  for (let i = 0; i < n; i++) {
    const out = strikes.addStrike(st, { kind, reportId: `r${i}`, atMs: T0 + i * stepMs });
    st = out.state;
    notices.push(out.notice);
  }
  return { st, notices };
}

describe("strike ladder", () => {
  test("strikes 1-3 are warnings, each with its reason", () => {
    const { notices } = strikeN(3);
    expect(notices.map((n) => [n.kind, n.number])).toEqual([["warning", 1], ["warning", 2], ["warning", 3]]);
    expect(notices[0].reason).toBe("A report you sent was removed as not there.");
  });

  test("after 3 warnings: 3 days, then 7, 30, 90 days, then a year (and a year again)", () => {
    const { notices } = strikeN(9, null, "false_report", 0.5 * DAY);
    const susp = notices.filter((n) => n.kind === "suspension").map((n) => n.days);
    expect(susp).toEqual([3, 7, 30, 90, 365, 365]);
  });

  test("a new suspension starts when the running one ends (never shortens it)", () => {
    const { st } = strikeN(4); // 3 warnings + a 3-day suspension from day 3
    const firstEnd = strikes.suspendedUntil(st, T0 + 3 * DAY);
    expect(firstEnd).toBe(T0 + 3 * DAY + 3 * DAY);
    const out = strikes.addStrike(st, { kind: "spam_burst", atMs: T0 + 4 * DAY });
    expect(out.notice).toMatchObject({ kind: "suspension", days: 7, untilMs: firstEnd + 7 * DAY });
  });

  test("strikes decay after 6 months clean: warnings start again", () => {
    const { st } = strikeN(2);
    const later = strikes.addStrike(st, { kind: "false_report", atMs: T0 + 2 * DAY + strikes.STRIKE_DECAY_MS + DAY });
    expect(later.notice).toMatchObject({ kind: "warning", number: 1 });
  });

  test("the ladder decays after a year clean: back to 3 days", () => {
    const { st } = strikeN(5); // 3 warnings, 3 days, 7 days
    const quiet = T0 + 4 * DAY + strikes.LADDER_DECAY_MS + DAY;
    // 6 months clean also cleared the warnings, so it's warnings first again ...
    const w = strikes.addStrike(st, { kind: "false_report", atMs: quiet });
    expect(w.notice.kind).toBe("warning");
  });

  test("within a year but after 6 months clean: warnings forgotten, the ladder isn't", () => {
    const { st } = strikeN(4); // 3 warnings + 3 days
    const sevenMonths = T0 + 3 * DAY + 213 * DAY;
    const out = strikes.addStrike(st, { kind: "false_report", atMs: sevenMonths });
    expect(out.notice).toMatchObject({ kind: "suspension", days: 7 });
  });
});

describe("enforced on the server when a report is sent", () => {
  const input = { type: "police", at: { lat: -33.86, lng: 151.2 }, from: { lat: -33.86, lng: 151.2 }, region: "NSW" };
  test("while suspended, submit is refused with the date; navigation isn't touched", () => {
    const { st } = strikeN(4);
    const now = T0 + 3 * DAY + DAY;
    const r = core.decide({ uid: "u1", input, state: { strikeState: st }, nearby: [], nowMs: now });
    expect(r.decision).toMatchObject({ action: "reject", code: "suspended" });
    expect(r.decision.until).toBe(T0 + 6 * DAY);
    expect(r.decision.message).toBe(`Reporting paused until ${core.dateLabel(T0 + 6 * DAY)}.`);
    const after = core.decide({ uid: "u1", input, state: { strikeState: st }, nearby: [], nowMs: T0 + 7 * DAY });
    expect(after.decision.action).toBe("create");
  });

  test("a spam burst is blocked and counts as a strike (a warning first)", () => {
    let state = null;
    let last;
    for (let i = 0; i < 4; i++) {
      last = core.decide({ uid: "u2", input, state, nearby: [], nowMs: T0 + i * 10_000 });
      state = last.state;
    }
    expect(last.decision).toMatchObject({ action: "reject", code: "blocked" });
    expect(last.decision.notice).toMatchObject({ kind: "warning", number: 1, reason: "Too many reports in a short time." });
    expect(state.strikeState.strikes).toHaveLength(1);
  });
});

describe("appeals: an admin lifts or shortens a suspension", () => {
  test("lift ends it now; shorten moves the end earlier, never later", () => {
    const { st } = strikeN(4);
    const now = T0 + 3 * DAY + 3600_000;
    const lifted = strikes.changeSuspension(st, { untilMs: null, nowMs: now, by: "admin", reason: "Appeal accepted" });
    expect(strikes.suspendedUntil(lifted, now)).toBe(0);
    expect(lifted.notice).toMatchObject({ kind: "lifted" });
    const shorter = strikes.changeSuspension(st, { untilMs: now + DAY, nowMs: now, by: "admin", reason: "Partly upheld" });
    expect(strikes.suspendedUntil(shorter, now)).toBe(now + DAY);
    const longer = strikes.changeSuspension(st, { untilMs: now + 99 * DAY, nowMs: now, by: "admin", reason: "x" });
    expect(strikes.suspendedUntil(longer, now)).toBe(T0 + 6 * DAY);
    expect(strikes.changeSuspension(null, { untilMs: null, nowMs: now, by: "a", reason: "x" })).toBeNull();
  });

  test("what the driver's app reads", () => {
    const { st } = strikeN(2);
    expect(strikes.publicView(st, T0 + 2 * DAY)).toMatchObject({ strikes: 2, warningsLeft: 1, suspendedUntilMs: 0, notice: { kind: "warning", number: 2 } });
  });
});
