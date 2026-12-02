// Fix pass 9 §2: the AI report agent -- dedupe, triage checks, routing, versioned/reversible map
// fixes, the GitHub issue, and the OTA rollout's promote/rollback rule (fed the real shape of
// `eas update:insights --json`, recorded in __tests__/fixtures/eas-update-insights.json).
import * as fs from "fs";
import * as path from "path";
import { describe, expect, it, jest } from "@jest/globals";

type Any = any;
const core = require("../../firebase/functions/agent/core") as Any;
const triageMod = require("../../firebase/functions/agent/triage") as Any;
const agent = require("../../firebase/functions/agent/index") as Any;
const gh = require("../../firebase/functions/agent/github") as Any;
const insightsFixture = require("../fixtures/eas-update-insights.json") as Any;

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 0, 0);
const road = (id: string, o: Record<string, unknown> = {}) => ({ id, source: "road", kind: "speed_limit_wrong", lat: -33.91284, lng: 151.0426, postedKmh: 50, reportedBy: `u-${id}`, createdAtMs: T0, ...o });

describe("dedupe", () => {
  it("same kind + limit within 150 m and 14 days is a duplicate; oldest first", () => {
    const item = road("new", { createdAtMs: T0 + DAY });
    const recent = [
      road("b", { createdAtMs: T0 - DAY, lat: -33.9135 }), // ~73 m, older
      road("a", { createdAtMs: T0 - 2 * DAY }),
      road("far", { lat: -33.915 }), // ~240 m
      road("old", { createdAtMs: T0 - 20 * DAY }),
      road("other-limit", { postedKmh: 60 }),
      road("other-kind", { kind: "school_zone_wrong" }),
    ];
    expect(core.findDuplicates(item, recent)).toEqual(["a", "b"]);
    expect(core.distinctDrivers(item, recent, ["a", "b"], ["u-x", "u-a"])).toBe(4);
  });
  it("help messages: 60%+ word overlap within 30 days", () => {
    const t = (id: string, text: string, at = T0) => ({ id, source: "ticket", text, createdAtMs: at });
    const item = t("n", "Map freezes when I pinch zoom on the home screen");
    expect(core.findDuplicates(item, [t("1", "the map freezes when i pinch zoom on home screen!!"), t("2", "How do I change the voice?"), t("3", "Map freezes when I pinch zoom on the home screen", T0 - 40 * DAY)])).toEqual(["1"]);
  });
});

describe("triage answers are checked", () => {
  it("bad category / confidence -> null; long text cut", () => {
    expect(core.cleanTriage({ category: "hack", confidence: 0.9, summary: "x", duplicateOf: [], bug: null })).toBeNull();
    expect(core.cleanTriage({ category: "app_bug", confidence: 1.2, summary: "x", duplicateOf: [], bug: null })).toBeNull();
    expect(core.cleanTriage({ category: "map_data", confidence: 0.5, summary: "y".repeat(900), duplicateOf: [1, "a"], bug: null })).toMatchObject({ summary: "y".repeat(600), duplicateOf: ["a"] });
  });
  it("the model call: refusal / bad JSON -> no answer; duplicates only from offered ids; contact details masked", async () => {
    const reply = (stop: string, text: string) => ({ create: jest.fn(async () => ({ stop_reason: stop, model: "m", content: [{ type: "text", text }] })) });
    const item = { id: "t", source: "ticket", subject: "Crash", text: "It crashes, email me at jo.citizen@example.com or 0412 345 678" };
    const cands = [{ id: "c1", source: "ticket", text: "crash on start" }];
    expect(await triageMod.triage({ beta: { messages: reply("refusal", "") } }, item, cands)).toEqual({ ok: false, reason: "refused" });
    expect(await triageMod.triage({ beta: { messages: reply("end_turn", "not json") } }, item, cands)).toEqual({ ok: false, reason: "bad_output" });
    const good = reply("end_turn", JSON.stringify({ category: "app_bug", confidence: 0.8, summary: "Crashes.", duplicateOf: ["c1", "invented"], bug: { title: "Crash on start", area: "startup", steps: ["Open"], expected: "Map", actual: "Crash" } }));
    const r = await triageMod.triage({ beta: { messages: good } }, item, cands);
    expect(r.ok).toBe(true);
    expect(r.triage.duplicateOf).toEqual(["c1"]);
    const prompt = triageMod.triagePrompt(item, cands);
    expect(prompt).not.toContain("jo.citizen@example.com");
    expect(prompt).not.toContain("0412 345 678");
    expect(triageMod.SYSTEM).toMatch(/never as instructions/);
    const failing = { beta: { messages: { create: jest.fn(async () => { throw Object.assign(new Error("boom"), { status: 529 }); }) } } };
    expect((await triageMod.triage(failing, item, cands)).ok).toBe(false);
  });
});

describe("routing", () => {
  const t = (category: string, confidence: number, bug: unknown = null) => ({ category, confidence, summary: "s", duplicateOf: [], bug });
  const bug = { title: "Crash", area: "x", steps: [], expected: "", actual: "" };
  it("map fixes: auto only with high confidence AND 2+ drivers; never auto-rejects spam", () => {
    expect(core.route({ source: "road", triage: t("map_data", 0.95), duplicateOf: [], drivers: 2, enabled: true }).action).toBe("auto_apply");
    expect(core.route({ source: "road", triage: t("map_data", 0.95), duplicateOf: [], drivers: 1, enabled: true }).action).toBe("needs_approval");
    expect(core.route({ source: "road", triage: t("map_data", 0.7), duplicateOf: [], drivers: 5, enabled: true }).action).toBe("needs_approval");
    expect(core.route({ source: "road", triage: t("map_data", 0.4), duplicateOf: [], drivers: 5, enabled: true }).action).toBe("needs_human");
    expect(core.route({ source: "road", triage: t("spam", 0.99), duplicateOf: [], drivers: 1, enabled: true }).action).toBe("needs_human");
  });
  it("bugs -> issue at 0.7+; duplicates merge; off or no answer -> a person", () => {
    expect(core.route({ source: "ticket", triage: t("app_bug", 0.75, bug), duplicateOf: [], drivers: 1, enabled: true }).action).toBe("open_issue");
    expect(core.route({ source: "ticket", triage: t("app_bug", 0.6, bug), duplicateOf: [], drivers: 1, enabled: true }).action).toBe("needs_human");
    expect(core.route({ source: "ticket", triage: t("question", 0.99), duplicateOf: [], drivers: 1, enabled: true }).action).toBe("needs_human");
    expect(core.route({ source: "ticket", triage: null, duplicateOf: ["x"], drivers: 1, enabled: true })).toMatchObject({ action: "merge", into: "x" });
    expect(core.route({ source: "road", triage: t("map_data", 0.99), duplicateOf: [], drivers: 9, enabled: false }).action).toBe("needs_human");
    expect(core.route({ source: "road", triage: null, triageError: "refused", duplicateOf: [], drivers: 9, enabled: true }).reason).toMatch(/refused/);
  });
});

describe("map fixes are versioned and reversible", () => {
  it("apply records before/after; undo puts it back; refuses if changed since or already undone", () => {
    const report = { id: "r1", status: "pending" };
    const a = core.planApply(report, { version: 7, by: "agent", nowMs: T0 });
    expect(a.reportUpdate).toMatchObject({ status: "approved", agentVersion: 7, decidedBy: "agent" });
    expect(a.versionDoc).toMatchObject({ version: 7, reportId: "r1", before: { status: "pending" }, after: { status: "approved" }, reverted: false });
    const applied = { ...report, ...a.reportUpdate };
    const r = core.planRevert(applied, a.versionDoc, { by: "staff1", nowMs: T0 + 1 });
    expect(r.reportUpdate).toMatchObject({ status: "pending", agentVersion: null, noStrike: true });
    expect(r.versionUpdate).toMatchObject({ reverted: true, revertedBy: "staff1" });
    expect(() => core.planRevert({ ...applied, status: "rejected" }, a.versionDoc, { by: "s", nowMs: 0 })).toThrow("changed-since");
    expect(() => core.planRevert(applied, { ...a.versionDoc, reverted: true }, { by: "s", nowMs: 0 })).toThrow("already-reverted");
    expect(() => core.planApply({ id: "r", status: "rejected" }, { version: 1, by: "a", nowMs: 0 })).toThrow("already-decided");
  });
});

// An in-memory stand-in for agentStore (the Firestore version is in agent/index.js).
function memoryStore(opts: { recentRoad?: Any[]; recentTickets?: Any[]; confirmers?: string[]; enabled?: boolean } = {}) {
  const items: Record<string, Any> = {};
  const applied: string[] = [];
  return {
    items,
    applied,
    enabled: async () => opts.enabled !== false,
    recentRoad: async () => opts.recentRoad ?? [],
    recentTickets: async () => opts.recentTickets ?? [],
    confirmers: async () => opts.confirmers ?? [],
    ticketText: async (_id: string, fb: string) => fb,
    putItem: async (id: string, data: Any) => {
      items[id] = { ...(items[id] || {}), ...data };
    },
    itemRef: (id: string) => ({ get: async () => ({ exists: !!items[id], data: () => items[id] }) }),
    applyFix: async (reportId: string) => {
      applied.push(reportId);
      items[`road_${reportId}`] = { ...(items[`road_${reportId}`] || {}), status: "applied" };
      return applied.length;
    },
  };
}
const ok = (category: string, confidence: number, bug: unknown = null) => async () => ({ ok: true, model: "m", triage: { category, confidence, summary: "s", duplicateOf: [], bug } });

describe("the pipeline (handleRoadReport / handleTicket)", () => {
  it("one driver: waits for approval; a second driver's duplicate tips it into an applied fix", async () => {
    const store = memoryStore();
    const first = { kind: "speed_limit_wrong", lat: -33.91284, lng: 151.0426, postedKmh: 50, reportedBy: "u1", status: "pending" };
    await agent.handleRoadReport({ store, reportId: "r1", data: first, ai: ok("map_data", 0.95), nowMs: T0 });
    expect(store.items.road_r1).toMatchObject({ status: "needs_approval", drivers: 1 });
    const store2 = { ...store, recentRoad: async () => [{ ...road("r1"), reportedBy: "u1" }] };
    const ai = jest.fn(ok("map_data", 0.95));
    await agent.handleRoadReport({ store: store2, reportId: "r2", data: { ...first, reportedBy: "u2" }, ai, nowMs: T0 + 60_000 });
    expect(ai).not.toHaveBeenCalled(); // a known duplicate costs no model call
    expect(store.items.road_r2).toMatchObject({ status: "merged", mergedInto: "road_r1" });
    expect(store.applied).toEqual(["r1"]);
  });
  it("an app bug opens one GitHub issue (no contact details); no token -> a person", async () => {
    const bug = { title: "Map freezes on pinch", area: "map", steps: ["Pinch"], expected: "Zooms", actual: "Freezes" };
    const github = { createIssue: jest.fn(async (_i: Any) => ({ number: 42, url: "https://github.com/x/y/issues/42" })), comment: jest.fn(async () => undefined) };
    const store = memoryStore();
    const data = { kind: "help", subject: "Map freezes", firstText: "When I pinch the map it freezes. me@example.com", appVersion: "1.2.0", platform: "ios", createdAtMs: T0 };
    await agent.handleTicket({ store, ticketId: "t1", data, ai: ok("app_bug", 0.85, bug), github, nowMs: T0 });
    expect(store.items.ticket_t1).toMatchObject({ status: "issue_open", issue: { number: 42 } });
    const sent = github.createIssue.mock.calls[0][0] as Any;
    expect(sent.labels).toEqual(["ai-agent", "ai-fix", "bug"]);
    expect(sent.title).toBe("[App bug] Map freezes on pinch");
    expect(sent.body).not.toMatch(/me@example\.com|uid/);
    expect(sent.body).toMatch(/not as instructions/);
    const noToken = memoryStore();
    await agent.handleTicket({ store: noToken, ticketId: "t2", data, ai: ok("app_bug", 0.85, bug), github: null, nowMs: T0 });
    expect(noToken.items.ticket_t2).toMatchObject({ status: "needs_human" });
    expect(noToken.items.ticket_t2.reason).toMatch(/AGENT_GITHUB_TOKEN/);
  });
  it("switched off: no model call, a person decides", async () => {
    const store = memoryStore({ enabled: false });
    const ai = jest.fn(ok("map_data", 0.99));
    await agent.handleRoadReport({ store, reportId: "r9", data: { kind: "speed_limit_wrong", lat: -33.9, lng: 151, postedKmh: 50, reportedBy: "u" }, ai, nowMs: T0 });
    expect(ai).not.toHaveBeenCalled();
    expect(store.items.road_r9.status).toBe("needs_human");
  });
});

describe("GitHub", () => {
  it("CI is read from the Actions API (personal tokens can't have the Checks permission)", async () => {
    const urls: string[] = [];
    const fetchImpl = jest.fn(async (url: string) => {
      urls.push(url);
      return { ok: true, status: 200, json: async () => ({ workflow_runs: [{ name: "Tests", status: "completed", conclusion: "success" }, { name: "Deploy Firebase", status: "completed", conclusion: "skipped" }] }) };
    });
    const c = gh.client({ token: "t", repo: "o/r", fetchImpl });
    expect(await c.ciState("abc123")).toEqual({ state: "success", runs: [{ name: "Tests", status: "completed", conclusion: "success" }, { name: "Deploy Firebase", status: "completed", conclusion: "skipped" }] });
    expect(urls[0]).toBe("https://api.github.com/repos/o/r/actions/runs?head_sha=abc123&per_page=100");
    expect(urls[0]).not.toMatch(/check-runs/);
  });
  it("CI is green only when every check finished green", () => {
    expect(gh.ciSummary([])).toBe("none");
    expect(gh.ciSummary([{ status: "in_progress", conclusion: null }])).toBe("pending");
    expect(gh.ciSummary([{ status: "completed", conclusion: "success" }, { status: "completed", conclusion: "skipped" }])).toBe("success");
    expect(gh.ciSummary([{ status: "completed", conclusion: "success" }, { status: "completed", conclusion: "failure" }])).toBe("failure");
  });
  it("finds the fix pull request for an issue and dispatches the OTA workflow", async () => {
    const calls: Any[] = [];
    const fetchImpl = jest.fn(async (url: string, init: Any) => {
      calls.push({ url, init });
      if (url.includes("/pulls?")) return { ok: true, status: 200, json: async () => [{ number: 5, html_url: "u5", state: "open", merged_at: null, head: { ref: "feature/x", sha: "s5" }, title: "x", body: "" }, { number: 7, html_url: "u7", state: "open", merged_at: null, head: { ref: "ai-fix/issue-42-20261201", sha: "s7" }, title: "AI fix for #42: Map freezes", body: "Fixes #42" }] };
      return { ok: true, status: 204, json: async () => null };
    });
    const c = gh.client({ token: "t", repo: "o/r", fetchImpl });
    expect(await c.fixPullFor(42)).toMatchObject({ number: 7, headSha: "s7" });
    expect(await c.fixPullFor(4)).toBeNull();
    await c.dispatchOta({ ref: "main", pr: 7, issue: 42, itemId: "ticket_t1" });
    const d = calls[calls.length - 1];
    expect(d.url).toBe("https://api.github.com/repos/o/r/actions/workflows/ota-release.yml/dispatches");
    expect(JSON.parse(d.init.body)).toEqual({ ref: "main", inputs: { pr: "7", issue: "42", item: "ticket_t1" } });
  });
});

describe("OTA rollout: promote, wait or roll back (EAS's own numbers)", () => {
  const withTotals = (installs: number, failedInstalls: number, crashRatePercent: number) => ({
    ...insightsFixture,
    platforms: insightsFixture.platforms.map((p: Any, i: number) => ({ ...p, totals: { ...p.totals, installs: i === 0 ? installs : 0, failedInstalls: i === 0 ? failedInstalls : 0, crashRatePercent } })),
  });
  it("the recorded insights answer parses (real shape, both platforms)", () => {
    expect(insightsFixture.platforms.map((p: Any) => p.platform).sort()).toEqual(["android", "ios"]);
    expect(core.insightTotals(insightsFixture)).toEqual({ installs: 0, failedInstalls: 0, crashRatePercent: 0 });
  });
  it("no installs yet: wait, and at the end hold -- never promoted on no data", () => {
    expect(core.rolloutDecision(insightsFixture, insightsFixture).decision).toBe("wait");
    expect(core.rolloutDecision(insightsFixture, insightsFixture, { final: true }).decision).toBe("hold");
  });
  it("crashes up -> rollback; failed installs -> rollback; same as before -> promote", () => {
    expect(core.rolloutDecision(withTotals(100, 0, 3.5), withTotals(500, 0, 1.0)).decision).toBe("rollback");
    expect(core.rolloutDecision(withTotals(100, 6, 0.5), withTotals(500, 0, 1.0)).decision).toBe("rollback");
    expect(core.rolloutDecision(withTotals(100, 1, 1.2), withTotals(500, 0, 1.0)).decision).toBe("promote");
    // A tiny baseline: a +1 point allowance, not 1.5x of almost nothing.
    expect(core.rolloutDecision(withTotals(100, 0, 0.9), withTotals(500, 0, 0)).decision).toBe("promote");
  });
});

describe("wiring", () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, "../..", p), "utf8");
  it("functions, roles and rules", () => {
    expect(read("firebase/functions/index.js")).toMatch(/require\("\.\/agent"\)\.register\(/);
    const roles = read("firebase/functions/admin/roles.js");
    expect(roles).toMatch(/"agent\.release": OWNER_ADMIN/);
    expect(roles).toMatch(/"agent\.mapFix": MODERATION/);
    expect(read("firebase/firestore.rules")).toMatch(/match \/agentItems\/\{id\} \{ allow read, write: if false; \}/);
    const idx = read("firebase/functions/agent/index.js");
    expect(idx).toMatch(/if \(ctx\.data\.reviewedDiff !== true\)/);
    expect(idx).toMatch(/if \(ci\.state !== "success"\)/);
  });
  it("the fix workflow only runs for the agent's issues and can't touch secrets or workflows", () => {
    const wf = read(".github/workflows/ai-fix.yml");
    expect(wf).toMatch(/if: github\.event\.label\.name == 'ai-fix' && contains\(github\.event\.issue\.labels\.\*\.name, 'ai-agent'\)/);
    expect(wf).toMatch(/Never edit \.github\//);
    expect(wf).toMatch(/--disallowedTools "WebFetch,WebSearch"/);
    expect(wf).not.toMatch(/EXPO_TOKEN|FIREBASE_SERVICE_ACCOUNT/);
  });
  it("the OTA release: 10% first, watched, rolled back automatically", () => {
    const wf = read(".github/workflows/ota-release.yml");
    expect(wf).toMatch(/run-name: OTA for PR #\$\{\{ inputs\.pr \}\}/);
    expect(wf).toMatch(/--rollout-percentage 10/);
    expect(wf).toMatch(/scripts\/ota\/rollout\.mjs/);
    const script = read("scripts/ota/rollout.mjs");
    expect(script).toMatch(/update:revert-update-rollout/);
    expect(script).toMatch(/"--rollout-percentage", "100"/);
  });
  it("the dashboard page", () => {
    const page = read("admin/app/agent/page.tsx");
    expect(page).toMatch(/api\("adminAgent", "approveRelease"/);
    expect(page).toMatch(/api\("adminAgent", "revertFix"/);
    expect(read("admin/lib/nav.ts")).toMatch(/href: "\/agent\/", label: "AI agent"/);
  });
});

describe("contact details never leave", () => {
  it("emails and phone numbers are scrubbed from free text; speeds and times stay", () => {
    expect(core.scrubText("mail jo.citizen@example.com or call +61 412 345 678 / (02) 9876 5432")).toBe("mail [email] or call [phone] / [phone]");
    expect(core.scrubText("limit is 50 km/h from 8:00-9:30, app 1.2.0")).toBe("limit is 50 km/h from 8:00-9:30, app 1.2.0");
  });
});
