// Fix pass 9 §1: every report really goes through. Offline reports are kept and sent later, the
// server's acknowledgement id is kept, "My reports" shows each report's status, and a refusal is
// never retried forever.
import * as fs from "fs";
import * as path from "path";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import {
  applySendResult,
  backoffMs,
  dueJobs,
  isRetryableError,
  mergeReceipts,
  newJob,
  OUTBOX_MAX_AGE_MS,
  sentMessage,
  STATUS_LABEL,
  type ReportJobPayload,
} from "@/reports/outbox";

const ALERT: ReportJobPayload = { kind: "alert", type: "police", at: { latitude: -33.86, longitude: 151.2 }, from: { latitude: -33.86, longitude: 151.2 }, options: {} };
const ROAD: ReportJobPayload = { kind: "road", at: { latitude: -33.86, longitude: 151.2 }, heading: 90, input: { kind: "speed_limit_wrong", postedKmh: 60, shownKmh: 50 } };

describe("outbox core", () => {
  it("knows a dropped connection from a refusal", () => {
    expect(isRetryableError({ code: "functions/unavailable" })).toBe(true);
    expect(isRetryableError({ code: "unavailable" })).toBe(true);
    expect(isRetryableError({ code: "deadline-exceeded" })).toBe(true);
    expect(isRetryableError(new Error("Network request failed"))).toBe(true);
    expect(isRetryableError({ code: "permission-denied" })).toBe(false);
    expect(isRetryableError({ code: "functions/resource-exhausted" })).toBe(false);
    const refused = Object.assign(new Error("10 reports an hour"), { name: "ReportRefused" });
    expect(isRetryableError(refused)).toBe(false);
  });

  it("backs off 10 s, 30 s, 90 s … up to 15 min", () => {
    expect([1, 2, 3, 4, 10].map(backoffMs)).toEqual([10_000, 30_000, 90_000, 270_000, 900_000]);
  });

  it("sent: leaves the outbox, kept in My reports as Received with the server's id", () => {
    const job = newJob("c1", "u1", "Police", ALERT, 1000);
    const s = applySendResult({ jobs: [job], reports: [] }, job, { ok: true, serverId: "srv9" }, 1200);
    expect(s.jobs).toEqual([]);
    expect(s.reports[0]).toEqual(expect.objectContaining({ id: "c1", serverId: "srv9", status: "received", label: "Police" }));
  });

  it("offline: stays in the outbox with a later retry time, shown as Waiting to send", () => {
    const job = newJob("c1", "u1", "Speed limit 60", ROAD, 1000);
    const s = applySendResult({ jobs: [job], reports: [] }, job, { ok: false, retry: true, error: "offline" }, 2000);
    expect(s.jobs).toHaveLength(1);
    expect(s.jobs[0].attempts).toBe(1);
    expect(s.jobs[0].nextAttemptAtMs).toBe(2000 + 10_000);
    expect(dueJobs(s.jobs, 5000)).toEqual([]);
    expect(dueJobs(s.jobs, 12_000)).toHaveLength(1);
    expect(s.reports[0].status).toBe("queued");
    expect(STATUS_LABEL[s.reports[0].status]).toBe("Waiting to send");
  });

  it("refused: not retried, shown as Not accepted with the reason", () => {
    const job = newJob("c1", "u1", "Police", ALERT, 1000);
    const s = applySendResult({ jobs: [job], reports: [] }, job, { ok: false, retry: false, reason: "You can send 10 reports an hour." }, 2000);
    expect(s.jobs).toEqual([]);
    expect(s.reports[0]).toEqual(expect.objectContaining({ status: "not_accepted", reason: "You can send 10 reports an hour." }));
  });

  it("gives up after a week offline, and says so", () => {
    const job = newJob("c1", "u1", "Police", ALERT, 0);
    const s = applySendResult({ jobs: [job], reports: [] }, job, { ok: false, retry: true, error: "offline" }, OUTBOX_MAX_AGE_MS + 1);
    expect(s.jobs).toEqual([]);
    expect(s.reports[0].status).toBe("not_accepted");
  });

  it("the server's receipts decide Confirmed / Fixed / Not accepted", () => {
    const base = { label: "Speed limit 60", kind: "road" as const, createdAtMs: 5, reason: null, updatedAtMs: 5 };
    const mine = [
      { ...base, id: "a", serverId: "s1", status: "received" as const },
      { ...base, id: "b", serverId: "s2", status: "received" as const },
      { ...base, id: "c", serverId: null, status: "queued" as const },
    ];
    const out = mergeReceipts(mine, [
      { id: "s1", status: "fixed" },
      { id: "s2", status: "not_accepted", reason: "Other drivers said it wasn't there." },
      { id: "s9", status: "confirmed", label: "Police", createdAtMs: 9 },
    ]);
    expect(out.find((r) => r.id === "a")?.status).toBe("fixed");
    expect(out.find((r) => r.id === "b")).toEqual(expect.objectContaining({ status: "not_accepted", reason: "Other drivers said it wasn't there." }));
    expect(out.find((r) => r.id === "c")?.status).toBe("queued");
    // A report sent from another phone still shows.
    expect(out.find((r) => r.id === "s9")).toEqual(expect.objectContaining({ label: "Police", status: "confirmed" }));
  });

  it("the wording", () => {
    expect(sentMessage("sent")).toBe("Report sent — thanks");
    expect(sentMessage("queued")).toMatch(/sent when you're back online/);
  });
});

// The runtime: real outbox module, the two senders mocked.
const mockSubmitReport = jest.fn<(...a: unknown[]) => Promise<unknown>>();
const mockSubmitRoad = jest.fn<(...a: unknown[]) => Promise<string>>();
jest.mock("@/services/alerts", () => {
  class ReportRefused extends Error {
    reason: string;
    constructor(reason: string, message: string) {
      super(message);
      this.reason = reason;
      this.name = "ReportRefused";
    }
  }
  return { ReportRefused, submitReport: (...a: unknown[]) => mockSubmitReport(...a) };
});
jest.mock("@/services/roadFeatureReports", () => ({ submitRoadReport: (...a: unknown[]) => mockSubmitRoad(...a) }));
jest.mock("@/services/firebase", () => ({ db: {} }));
jest.mock("firebase/firestore", () => ({ collection: jest.fn(), onSnapshot: jest.fn(() => () => {}) }));
const runtime = require("@/reports/reportOutbox") as typeof import("@/reports/reportOutbox");

describe("outbox runtime", () => {
  beforeEach(async () => {
    const AS = require("@react-native-async-storage/async-storage"); await (AS.default ?? AS).clear();
    runtime.__resetReportOutboxForTests();
    mockSubmitReport.mockReset();
    mockSubmitRoad.mockReset();
  });

  it("an alert sent straight away returns the server's result (for Undo) and its id", async () => {
    mockSubmitReport.mockResolvedValue({ kind: "pending", pendingId: "p123", publishAtMs: 9, needsConfirmation: false });
    const out = await runtime.sendReport("u1", "Police", ALERT);
    expect(out).toEqual(expect.objectContaining({ outcome: "sent", serverId: "p123" }));
    // The phone's id goes along, so a retry can't post it twice.
    expect((mockSubmitReport.mock.calls[0][4] as { clientId: string }).clientId).toMatch(/^[0-9a-f]{20}$/);
  });

  it("offline: kept, then sent by the next flush, and My reports shows the server id", async () => {
    mockSubmitRoad.mockRejectedValueOnce(Object.assign(new Error("offline"), { code: "unavailable" }));
    const first = await runtime.sendReport("u1", "Speed limit 60", ROAD);
    expect(first.outcome).toBe("queued");
    const seen: { status: string; serverId: string | null }[][] = [];
    const stop = runtime.subscribeMyReports(null, (r) => seen.push(r.map((x) => ({ status: x.status, serverId: x.serverId }))));
    await new Promise((r) => setTimeout(r, 0));
    expect(seen.at(-1)).toEqual([{ status: "queued", serverId: null }]);

    mockSubmitRoad.mockResolvedValueOnce("road-abc");
    // Not due yet: nothing is sent early.
    expect(await runtime.flushReportOutbox()).toBe(0);
    const realNow = Date.now;
    Date.now = () => realNow() + 60_000;
    try {
      expect(await runtime.flushReportOutbox()).toBe(1);
    } finally {
      Date.now = realNow;
    }
    expect(seen.at(-1)).toEqual([{ status: "received", serverId: "road-abc" }]);
    // The same phone-made id both times: retrying can't file it twice.
    expect(mockSubmitRoad.mock.calls[0][4]).toBe(mockSubmitRoad.mock.calls[1][4]);
    stop();
  });

  it("a refusal comes back to the caller with the server's own message", async () => {
    const { ReportRefused } = require("@/services/alerts");
    mockSubmitReport.mockRejectedValue(new ReportRefused("hourly-limit", "You can send 10 reports an hour."));
    const out = await runtime.sendReport("u1", "Police", ALERT);
    expect(out).toEqual(expect.objectContaining({ outcome: "refused", reason: "You can send 10 reports an hour." }));
  });
});

describe("wiring", () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, "../..", p), "utf8");
  it("every report path in the app goes through the outbox", () => {
    const map = read("src/screens/MapScreen.tsx");
    expect(map).not.toMatch(/\bsubmitReport\(/);
    expect((map.match(/sendReport\(/g) ?? []).length).toBeGreaterThanOrEqual(3);
    const road = read("src/components/RoadReportSheet.tsx");
    expect(road).not.toMatch(/submitRoadReport\(/);
    expect(road).toMatch(/sendReport\(uid, label, \{ kind: "road"/);
  });
  it("the outbox starts with the app, My reports is in the menu, and the undo bar says it's sent", () => {
    expect(read("App.tsx")).toMatch(/useEffect\(\(\) => startReportOutbox\(\), \[\]\)/);
    expect(read("src/screens/MainMenuScreen.tsx")).toMatch(/label="My reports"\s+onPress=\{\(\) => navigation.navigate\("MyReports"\)\}/);
    expect(read("src/components/ReportUndoBar.tsx")).toMatch(/Report sent — thanks/);
  });
  it("retries can't duplicate: road reports and direct alerts are written under the phone's id", () => {
    expect(read("src/services/roadFeatureReports.ts")).toMatch(/const ref = doc\(db, "roadFeatureReports", id\);\s*try \{\s*await setDoc\(ref/);
    expect(read("src/services/alerts.ts")).toMatch(/clientId \? doc\(db, ALERTS_COLLECTION, clientId\)/);
  });
  it("receipts are owner-readable, server-written", () => {
    expect(read("firebase/firestore.rules")).toMatch(/match \/reportReceipts\/\{reportId\} \{\s*allow read: if isSignedIn\(\) && request.auth.uid == uid;\s*allow write: if false;/);
  });
});
