#!/usr/bin/env node
// Fix pass 9 §2: watches a staged EAS Update rollout and promotes or rolls it back.
// Used by .github/workflows/ota-release.yml after `eas update --rollout-percentage 10`.
//
//   node scripts/ota/rollout.mjs --group <new group id> --baseline <previous group id> \
//     [--minutes 60] [--every 5]
//
// Every few minutes it reads EAS's own numbers for both update groups (`eas update:insights
// --json`: installs, failed installs, crash rate) and asks rolloutDecision
// (firebase/functions/agent/core.js) what to do:
//   rollback -> `eas update:revert-update-rollout --group <new>`; exit 2
//   promote  -> `eas update:edit <new> --rollout-percentage 100`; exit 0
//   still too few installs at the end -> left at 10% (never promoted on no data); exit 3
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { appendFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { rolloutDecision } = require("../../firebase/functions/agent/core.js");

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}
const group = arg("group");
const baseline = arg("baseline");
const minutes = Number(arg("minutes", "60"));
const every = Number(arg("every", "5"));
if (!group) {
  console.error("--group is required");
  process.exit(1);
}

const eas = (...a) => execFileSync("npx", ["-y", "eas-cli@latest", ...a, "--non-interactive"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const insights = (g) => (g ? JSON.parse(eas("update:insights", g, "--days", "2", "--json")) : { platforms: [] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (k, v) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);

const deadline = Date.now() + minutes * 60_000;
for (;;) {
  const final = Date.now() + every * 60_000 > deadline;
  const d = rolloutDecision(insights(group), insights(baseline), { final });
  console.log(`[${new Date().toISOString()}] ${d.decision}: ${d.why}`);
  if (d.decision === "rollback") {
    eas("update:revert-update-rollout", "--group", group, "-m", `Rolled back automatically: ${d.why}`);
    out("result", "rolled_back");
    out("why", d.why);
    process.exit(2);
  }
  if (d.decision === "promote") {
    eas("update:edit", group, "--rollout-percentage", "100");
    out("result", "promoted");
    out("why", d.why);
    process.exit(0);
  }
  if (d.decision === "hold") {
    out("result", "held");
    out("why", d.why);
    process.exit(3);
  }
  await sleep(every * 60_000);
}
