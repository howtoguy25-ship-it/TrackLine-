// Fix pass 9 §3: the "Is this a real report?" check, warnings / suspension cards, the paused
// report button, and the appeal email.
import * as fs from "fs";
import * as path from "path";
import React from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { appealMailto, FAR_FROM_ME_M, pausedLabel, spamCheck, SPAM_CARD, SUPPORT_EMAIL } from "@/reports/spamCheck";
import { noticeText, ReportCheckCard, ReportingPausedCard } from "@/components/ReportingCards";

const NOW = Date.UTC(2026, 11, 1, 1, 0, 0);
const base = { speedKmh: 30, gridOpenedAtMs: NOW - 5000, itemTappedAtMs: NOW - 2000, distanceFromMeM: 40, recentSentAtMs: [] as number[], nowMs: NOW };

describe("the pre-send check", () => {
  it("a calm, nearby, single report goes straight through", () => {
    expect(spamCheck(base)).toBeNull();
  });
  it("driving fast and tapping straight through the grid", () => {
    expect(spamCheck({ ...base, speedKmh: 90, gridOpenedAtMs: NOW - 900, itemTappedAtMs: NOW - 500 })).toBe("fast_tap");
    // Fast but took time to choose: fine.
    expect(spamCheck({ ...base, speedKmh: 90, gridOpenedAtMs: NOW - 4000, itemTappedAtMs: NOW - 500 })).toBeNull();
  });
  it("placed far from where you are", () => {
    expect(spamCheck({ ...base, distanceFromMeM: FAR_FROM_ME_M + 50 })).toBe("far");
  });
  it("several reports in a short time", () => {
    expect(spamCheck({ ...base, recentSentAtMs: [NOW - 60_000, NOW - 30_000] })).toBe("rapid");
    expect(spamCheck({ ...base, recentSentAtMs: [NOW - 30 * 60_000, NOW - 30_000] })).toBeNull();
  });
});

describe("the cards", () => {
  it("the check card asks plainly, with Yes / Cancel", async () => {
    const yes = jest.fn();
    const cancel = jest.fn();
    await render(<ReportCheckCard reason="fast_tap" onYes={yes} onCancel={cancel} />);
    expect(screen.getByText(SPAM_CARD.title)).toBeTruthy();
    expect(screen.getByText("False or spam reports can get you suspended.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("spam-yes"));
    expect(yes).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("spam-cancel"));
    expect(cancel).toHaveBeenCalled();
  });
  it("warnings count up with the reason; a suspension gives the date and says you can still navigate", () => {
    const w = noticeText({ kind: "warning", number: 2, of: 3, reason: "A report you sent was removed as not there.", atMs: NOW }, NOW);
    expect(w.title).toBe("Warning 2 of 3");
    expect(w.body).toMatch(/removed as not there.*still navigate/);
    const s = noticeText({ kind: "suspension", days: 3, untilMs: NOW + 3 * 86_400_000, reason: "Too many reports in a short time.", atMs: NOW }, NOW);
    expect(s.title).toBe(pausedLabel(NOW + 3 * 86_400_000, NOW));
    expect(s.title).toMatch(/^Reporting paused until /);
    expect(s.body).toMatch(/still navigate.*appeal/);
  });
  it("tapping Report while paused explains, with Appeal", async () => {
    const appeal = jest.fn();
    await render(<ReportingPausedCard untilMs={NOW + 86_400_000} nowMs={NOW} onOk={() => {}} onAppeal={appeal} />);
    expect(screen.getByText(/^Reporting paused until /)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("paused-appeal"));
    expect(appeal).toHaveBeenCalled();
  });
});

describe("appeal email", () => {
  it("goes to support, pre-filled with the user id, report ids, dates, reason and the driver's words", () => {
    const url = appealMailto({ uid: "abc123xyz", reportIds: ["r1", "r2"], suspendedUntilMs: NOW + 86_400_000, strikeDates: [NOW - 1000], reason: "My reports were real", text: "There was a car on the shoulder.", appVersion: "1.3.0" });
    expect(url.startsWith(`mailto:${SUPPORT_EMAIL}?subject=`)).toBe(true);
    const body = decodeURIComponent(url.split("&body=")[1]);
    expect(body).toMatch(/User id: abc123xyz/);
    expect(body).toMatch(/Reports concerned: r1, r2/);
    expect(body).toMatch(/Paused until: 2026-12-02 01:00 UTC/);
    expect(body).toMatch(/Reason: My reports were real/);
    expect(body).toMatch(/There was a car on the shoulder\./);
  });
});

describe("wiring", () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, "../..", p), "utf8");
  const map = read("src/screens/MapScreen.tsx");
  it("the check runs before sending (once; Yes sends it), and tapping Report while paused shows the card", () => {
    expect(map).toMatch(/if \(!spamConfirmedRef\.current && !sirenPlan\) \{\s*const reason = spamCheck\(/);
    expect(map).toMatch(/spamConfirmedRef\.current = true;\s*void confirmAlertPlacement\(at\);/);
    expect(map).toMatch(/if \(reportingRef\.current\.suspendedUntilMs > Date\.now\(\)\) \{\s*setPausedCardOpen\(true\);\s*return;/);
  });
  it("both report buttons say when reporting is back", () => {
    expect(map).toMatch(/reportPausedLabel=\{reportingPaused \? pausedLabel\(reporting\.suspendedUntilMs, reportingNow\) : null\}/);
    expect(read("src/components/HomeMapControls.tsx")).toMatch(/testID="reporting-paused-chip"/);
  });
  it("My reports shows the standing with Appeal", () => {
    const s = read("src/screens/MyReportsScreen.tsx");
    expect(s).toMatch(/testID="reporting-standing"/);
    expect(s).toMatch(/testID="my-reports-appeal"/);
  });
});
