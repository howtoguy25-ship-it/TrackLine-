// Fix pass 9 §3: the check before a report is placed. Pure; tested in
// __tests__/fixPass9/antiSpam.test.tsx.
//
// "Is this a real report? False or spam reports can get you suspended." [Yes, report it] [Cancel]
// is asked -- once per report -- when it looks careless:
//   * driving fast and the type was tapped within moments of opening the grid (no time to read it);
//   * the pin is far from where the driver actually is;
//   * several reports in a row in a short time.
// The server still enforces the real limits and strikes (firebase/functions/reports/*); this only
// gives an honest driver a moment to cancel a mis-tap before it can count against them.

export const FAST_KMH = 70;
export const QUICK_TAP_MS = 1500;
export const FAR_FROM_ME_M = 600;
export const RAPID_WINDOW_MS = 3 * 60_000;
export const RAPID_COUNT = 2;

export type SpamReason = "fast_tap" | "far" | "rapid";

export interface SpamInput {
  speedKmh: number | null;
  /** When the report grid was opened, and when a type was tapped in it. */
  gridOpenedAtMs: number | null;
  itemTappedAtMs: number | null;
  /** Metres between the pin and the driver's own position. */
  distanceFromMeM: number | null;
  /** When this phone sent its recent reports. */
  recentSentAtMs: readonly number[];
  nowMs: number;
}

export function spamCheck(i: SpamInput): SpamReason | null {
  if (i.distanceFromMeM != null && i.distanceFromMeM > FAR_FROM_ME_M) return "far";
  const recent = i.recentSentAtMs.filter((t) => i.nowMs - t <= RAPID_WINDOW_MS).length;
  if (recent >= RAPID_COUNT) return "rapid";
  if (i.speedKmh != null && i.speedKmh >= FAST_KMH && i.gridOpenedAtMs != null && i.itemTappedAtMs != null && i.itemTappedAtMs - i.gridOpenedAtMs < QUICK_TAP_MS) return "fast_tap";
  return null;
}

export const SPAM_CARD = {
  title: "Is this a real report?",
  body: "False or spam reports can get you suspended.",
  yes: "Yes, report it",
  cancel: "Cancel",
};

export const SPAM_DETAIL: Record<SpamReason, string> = {
  fast_tap: "You picked it very quickly while driving.",
  far: "The pin is a long way from where you are.",
  rapid: "You've sent several reports in the last few minutes.",
};

/** "Reporting paused until Fri 5 Dec" */
export function pausedLabel(untilMs: number, nowMs: number): string {
  const d = new Date(untilMs);
  const sameYear = d.getFullYear() === new Date(nowMs).getFullYear();
  const date = d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  return `Reporting paused until ${date}`;
}

export interface AppealInput {
  uid: string;
  reportIds: readonly string[];
  suspendedUntilMs: number;
  strikeDates: readonly number[];
  reason: string;
  text: string;
  appVersion: string;
}

export const SUPPORT_EMAIL = "support@tracklinemaps.com";

export const APPEAL_REASONS = ["My reports were real", "Someone else used my phone", "I made a mistake and won't again", "Something else"] as const;

/** The mailto: link for an appeal: a pre-filled email to support with everything they need. */
export function appealMailto(a: AppealInput): string {
  const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const subject = `Reporting suspension appeal — ${a.uid.slice(0, 8)}`;
  const body = [
    "Hi TrackLine support,",
    "",
    "I'd like to appeal the pause on my reporting.",
    "",
    `User id: ${a.uid}`,
    `Paused until: ${a.suspendedUntilMs ? fmt(a.suspendedUntilMs) : "not paused"}`,
    `Reports concerned: ${a.reportIds.length ? a.reportIds.join(", ") : "—"}`,
    `Strike dates: ${a.strikeDates.length ? a.strikeDates.map(fmt).join("; ") : "—"}`,
    `Reason: ${a.reason}`,
    "",
    "What happened:",
    a.text.trim() || "(please describe)",
    "",
    `App version: ${a.appVersion}`,
  ].join("\n");
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
