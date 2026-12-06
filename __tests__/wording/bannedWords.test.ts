// Release gate §2: CI fails if anything shown on screen uses a word that must never ship: a
// competitor's name, filler text, unfinished-work markers, or test/debug wording.
import { describe, expect, it } from "@jest/globals";
import { readdirSync, statSync } from "fs";
import path from "path";
import { uiStrings } from "../support/uiStrings";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(n) && !n.endsWith(".d.ts") ? [p] : [];
  });
}

export const BANNED: [string, RegExp][] = [
  ["competitor name", /\bwaze\b|\bwazer\b/i],
  ["filler text", /lorem ipsum|\bdolor sit\b/i],
  ["unfinished", /\bcoming soon\b|\bTODO\b|\bFIXME\b|\bTBD\b|\bWIP\b|not implemented/],
  ["placeholder data", /\bdummy\b|\bfoo\b|\bbar baz\b|example\.com|\bxxx\b|\btest ad\b|\bsample data\b/i],
  ["debug wording", /\bdebug(ging)? (menu|mode|build)\b|\bconsole\b|\bstack trace\b|\bundefined\b|\bnull\b|\bNaN\b/],
];

// Files whose strings are never shown to a store user (logs, map style JSON, dev-only screens).
// vehicleCheck/sample.ts is the labelled "Sample report" a buyer can open before paying.
const SKIP = [/src[\\/]services[\\/]sentry/, /mapStyle/, /styleJson/i, /src[\\/]debug[\\/]/, /DiagnosticsScreen/, /DeveloperSettings/, /vehicleCheck[\\/]sample\.ts$/];
// Strings that are data, not wording.
const NOT_WORDING = /^(https?:|data:|[a-z]+:\/\/|[\w.-]+\.(png|jpg|json|m4a|mp3)$|[\w.]+\(.*\)$)/;

describe("banned words (release gate §2)", () => {
  const all = files("src")
    .filter((f) => !SKIP.some((r) => r.test(f)))
    .flatMap(uiStrings)
    .filter((s) => !NOT_WORDING.test(s.text.trim()));

  it.each(BANNED)("nothing on screen has %s", (_kind, re) => {
    const bad = all.filter((s) => re.test(s.text)).map((s) => `${s.file}:${s.line} ${JSON.stringify(s.text.slice(0, 90))}`);
    expect(bad).toEqual([]);
  });

  it("the check really sees on-screen text", () => {
    expect(all.length).toBeGreaterThan(1000);
    expect(all.some((s) => s.text.includes("Where to?"))).toBe(true);
  });
});

describe("no competitor assets (release gate §6)", () => {
  it("no bundled file is named after another navigation app", () => {
    const all = [...files("assets"), ...readdirSync("assets", { recursive: true }).map(String)];
    expect(all.filter((f) => /waze/i.test(f))).toEqual([]);
  });
});
