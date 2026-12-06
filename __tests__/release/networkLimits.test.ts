// Release gate §3: no endless spinners. Every request to a provider goes through netFetch (10 s
// budget, one retry) and every server call has a time limit, so a dead connection always ends in
// a message the screen can show.
import { describe, expect, it } from "@jest/globals";
import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
const src = files("src").map((f) => ({ f, s: readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "") }));

describe("network limits (release gate §3)", () => {
  it("no direct fetch() to an http(s) provider outside netFetch", () => {
    const bad = src.filter(({ f, s }) => !f.endsWith("netFetch.ts") && /[^.\w]fetch\(\s*[`"']https?:/.test(s)).map(({ f }) => f);
    expect(bad).toEqual([]);
  });

  it("every httpsCallable sets a timeout", () => {
    const bad = src.flatMap(({ f, s }) => [...s.matchAll(/httpsCallable\(functions, [^)]*\)/g)].filter((m) => !/timeout/.test(m[0])).map((m) => `${f}: ${m[0]}`));
    expect(bad).toEqual([]);
  });

  it("the shared limits", () => {
    expect(require("@/services/netFetch").REQUEST_BUDGET_MS).toBe(10_000);
    expect(require("@/services/callable").CALL_TIMEOUT_MS).toBe(20_000);
  });
});

describe("features waiting on a server key are hidden, not shown as 'not set up' (release gate §3)", () => {
  const settings = readFileSync("src/screens/SettingsScreen.tsx", "utf8");
  it("Traffic incidents appears only once trafficNsw/current says configured", () => {
    expect(settings).toMatch(/\{trafficStatus\.configured \? \(\s*<SettingsRow[\s\S]{0,80}title="Traffic incidents"/);
  });
  it("no on-screen text tells drivers about server keys", () => {
    const all = src.filter(({ f }) => !/Diagnostics|diagnostics|places[\\/]fuelPrices|netFetch/.test(f));
    const bad = all.filter(({ s }) => /["'`][^"'`\n]*\bkey on the server\b[^"'`\n]*["'`]/.test(s)).map(({ f }) => f);
    expect(bad).toEqual([]);
  });
});
