// M1 framework: swap flags are off by default, the gate renders legacy unless a swap is live and
// its flag is on, the funnel records nothing unless both kill switches are on, the registry is
// well formed, and snapshot -> edit -> restore is lossless.
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { execFileSync } from "child_process";
import { createHash } from "crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join, resolve } from "path";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("@/remote/useAppConfig", () => ({ useAppConfig: () => ({}) }));
jest.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("@/schoolZones/regions", () => ({ deviceRegion: () => "AU" }));

import { EMPTY_CONFIG, type RemoteConfig } from "@/remote/appConfig";
import { isSwapOn, SWAP_FLAGS } from "@/remote/swapFlags";
import { SWAP_REGISTRY } from "@/ui/swap-registry";
import { swapSide } from "@/ui/SwapGate";
import { _queued, _resetFunnels, cleanProps, enqueue, flushFunnels, funnelStep, setFunnelFlagSource, setFunnelSink, type FunnelEvent } from "@/analytics/funnel";

const cfg = (flags: Record<string, unknown>): RemoteConfig => ({ ...EMPTY_CONFIG, flags: flags as RemoteConfig["flags"] });
const who = { uid: "u1", country: "AU" };

describe("swap flags are OFF by default", () => {
  it("a flag the dashboard never saved is off (unlike FeatureKey flags, which are on)", () => {
    for (const f of SWAP_FLAGS) expect(isSwapOn(EMPTY_CONFIG, f, who)).toBe(false);
    expect(isSwapOn(null, "roadQuality", who)).toBe(false);
  });
  it("needs enabled: true AND a rollout above 0%", () => {
    expect(isSwapOn(cfg({ roadQuality: { enabled: true } }), "roadQuality", who)).toBe(false);
    expect(isSwapOn(cfg({ roadQuality: { enabled: true, percent: 0 } }), "roadQuality", who)).toBe(false);
    expect(isSwapOn(cfg({ roadQuality: { percent: 100 } }), "roadQuality", who)).toBe(false);
    expect(isSwapOn(cfg({ roadQuality: { enabled: true, percent: 100 } }), "roadQuality", who)).toBe(true);
    expect(isSwapOn(cfg({ roadQuality: { enabled: true, percent: 100, countries: ["NZ"] } }), "roadQuality", who)).toBe(false);
  });
  it("the server's list matches the app's", () => {
    const server = readFileSync("firebase/functions/admin/appConfig.js", "utf8").match(/const SWAP_FLAGS = (\[[^\]]*\])/)?.[1];
    expect(JSON.parse(server ?? "[]")).toEqual([...SWAP_FLAGS]);
  });
});

describe("SwapGate picks legacy unless the swap is live and its flag is on", () => {
  const live = { ...SWAP_REGISTRY[0], status: "swapped" as const };
  it("every swap in the registry renders legacy today, flag on or off", () => {
    for (const s of SWAP_REGISTRY) {
      expect(swapSide({ swapId: s.id, flagOn: false })).toBe("legacy");
      expect(swapSide({ swapId: s.id, flagOn: true })).toBe(s.status === "swapped" ? "swapped" : "legacy");
    }
  });
  it("a restored swap stays legacy even with the flag on", () => {
    expect(swapSide({ swapId: live.id, flagOn: true, forced: [live.id] })).toBe("legacy");
  });
  it("an unknown swap id renders legacy", () => {
    expect(swapSide({ swapId: "nope", flagOn: true })).toBe("legacy");
  });
});

describe("the registry", () => {
  it("ids are unique, flags are real swap flags, and swapped files are *.swap.tsx", () => {
    const ids = SWAP_REGISTRY.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SWAP_REGISTRY) {
      expect(SWAP_FLAGS).toContain(s.flag);
      expect(s.flag).toBe(s.feature);
      if (s.swappedPath) expect(s.swappedPath).toMatch(/\.swap\.tsx$/);
      if (s.legacyPath) expect(s.legacyPath).toMatch(/\/legacy\/[A-Za-z0-9]+\.legacy\.tsx$/);
      if (s.currentPath) expect(existsSync(s.currentPath)).toBe(true);
      if (s.status !== "planned" && s.status !== "needs-decision") {
        expect(s.snapshotId).toBeTruthy();
        expect(existsSync(s.legacyPath!)).toBe(true);
      }
    }
  });
  it("every surface with no current component is waiting on a decision", () => {
    for (const s of SWAP_REGISTRY.filter((x) => !x.currentPath)) expect(s.status).toBe("needs-decision");
  });
});

describe("funnel analytics", () => {
  afterEach(async () => {
    _resetFunnels();
    await require("@react-native-async-storage/async-storage").clear();
  });
  it("records nothing while either kill switch is off (both default off)", () => {
    funnelStep("roadQuality", "layerShown");
    setFunnelFlagSource((f) => f === "roadQuality");
    funnelStep("roadQuality", "layerShown");
    setFunnelFlagSource((f) => f === "funnels");
    funnelStep("roadQuality", "layerShown");
    expect(_queued()).toEqual([]);
  });
  it("records when both are on, with only short plain properties", () => {
    setFunnelFlagSource(() => true);
    funnelStep("roadQuality", "segmentOpened", { score: 72, cls: "pothole", lat: -33.9, note: "x".repeat(80), obj: {} }, 1000);
    expect(_queued()).toEqual([{ feature: "roadQuality", step: "segmentOpened", atMs: 1000, props: { score: 72, cls: "pothole", lat: -33.9 } }]);
    funnelStep("roadQuality", "Bad Step Name");
    expect(_queued()).toHaveLength(1);
  });
  it("steps saved by an earlier session are kept once, not duplicated (regression)", async () => {
    const AsyncStorage = require("@react-native-async-storage/async-storage");
    await AsyncStorage.setItem("@trackline/funnelQueue", JSON.stringify([{ feature: "convoyMode", step: "earlier", atMs: 1 }]));
    setFunnelFlagSource(() => true);
    funnelStep("convoyMode", "now", undefined, 2);
    setFunnelSink(async () => {});
    await flushFunnels();
    expect(JSON.parse(await AsyncStorage.getItem("@trackline/funnelQueue"))).toEqual([]);
    funnelStep("convoyMode", "again", undefined, 3);
    expect(_queued().map((e) => e.step)).toEqual(["again"]);
  });
  it("the queue is capped, oldest dropped", () => {
    let q: FunnelEvent[] = [];
    for (let i = 0; i < 5; i++) q = enqueue(q, { feature: "convoyMode", step: "s", atMs: i }, 3);
    expect(q.map((e) => e.atMs)).toEqual([2, 3, 4]);
  });
  it("cleanProps drops keys it can't vouch for", () => {
    expect(cleanProps({ "bad key": 1, ok: true })).toEqual({ ok: true });
    expect(cleanProps({ n: Number.NaN })).toBeUndefined();
  });
  it("flushing sends a batch only when a sink is set, and keeps the queue if sending fails", async () => {
    setFunnelFlagSource(() => true);
    funnelStep("commercialMode", "profileSaved");
    expect(await flushFunnels()).toBe(0);
    setFunnelSink(async () => {
      throw new Error("offline");
    });
    expect(await flushFunnels()).toBe(0);
    expect(_queued()).toHaveLength(1);
    const sent: FunnelEvent[][] = [];
    setFunnelSink(async (b) => {
      sent.push(b);
    });
    expect(await flushFunnels()).toBe(1);
    expect(sent[0][0].step).toBe("profileSaved");
    expect(_queued()).toHaveLength(0);
  });
});

describe("ui:snapshot / ui:restore round trip (in a scratch copy)", () => {
  const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
  it("restores a swap's file and the whole snapshot exactly, and forces legacy", () => {
    const root = mkdtempSync(join(tmpdir(), "ui-snap-"));
    try {
      const put = (p: string, s: string) => {
        mkdirSync(join(root, p, ".."), { recursive: true });
        writeFileSync(join(root, p), s);
      };
      put("src/components/Card.tsx", "export const Card = 1;\n");
      put("src/screens/Home.tsx", "export const Home = 1;\n");
      put("src/ui/swap-overrides.json", '{ "forcedLegacy": [] }\n');
      const before = { card: sha(join(root, "src/components/Card.tsx")), home: sha(join(root, "src/screens/Home.tsx")) };
      const driver = join(root, "driver.mjs");
      const scripts = resolve("scripts");
      writeFileSync(
        driver,
        `import { snapshot } from ${JSON.stringify(join(scripts, "ui-snapshot.mjs"))};
import { restore } from ${JSON.stringify(join(scripts, "ui-restore.mjs"))};
import { writeFileSync } from "node:fs";
const root = ${JSON.stringify(root)};
const { id } = snapshot(root, "m-test", new Date("2027-01-01T00:00:00Z"));
const registry = [{ id: "x.card", currentPath: "src/components/Card.tsx", snapshotId: id, flag: "roadQuality", status: "swapped" }];
writeFileSync(root + "/src/components/Card.tsx", "export const Card = 2; // swapped\\n");
writeFileSync(root + "/src/screens/Home.tsx", "export const Home = 2;\\n");
writeFileSync(root + "/src/screens/Added.tsx", "new\\n");
const a = await restore(root, "x.card", { registry });
const b = await restore(root, id, { registry, prune: true });
console.log(JSON.stringify({ id, a, b }));`
      );
      const out = JSON.parse(execFileSync("node", [driver], { encoding: "utf8" }).trim().split("\n").pop()!);
      expect(out.id).toBe("20270101T000000Z-m-test");
      expect(out.a).toMatchObject({ kind: "swap", restored: ["src/components/Card.tsx"], forced: ["x.card"], flag: "roadQuality" });
      expect(out.b.removed).toEqual(["src/screens/Added.tsx"]);
      expect(sha(join(root, "src/components/Card.tsx"))).toBe(before.card);
      expect(sha(join(root, "src/screens/Home.tsx"))).toBe(before.home);
      expect(existsSync(join(root, "src/screens/Added.tsx"))).toBe(false);
      expect(JSON.parse(readFileSync(join(root, "src/ui/swap-overrides.json"), "utf8")).forcedLegacy).toEqual(["x.card"]);
      const manifest = JSON.parse(readFileSync(join(root, "ui_snapshots", out.id, "manifest.json"), "utf8"));
      expect(manifest.files.map((f: { path: string }) => f.path)).toEqual(["src/ui/swap-overrides.json", "src/screens/Home.tsx", "src/components/Card.tsx"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
