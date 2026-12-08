// Checks docs/release/store-listing.md against App Store Connect's limits.
import { readFileSync } from "fs";
const md = readFileSync("docs/release/store-listing.md", "utf8");
const field = (name) => md.match(new RegExp(`\\| \\*\\*${name}\\*\\* \\| ([^|]+) \\|`))?.[1].trim() ?? "";
const section = (title) => (md.split(`### ${title}`)[1] || "").split(/\n## |\n### /)[0].trim().replace(/\s*\n\s*(?=\S)/g, (m) => (m.includes("\n\n") ? "\n\n" : " "));
const checks = [
  ["Name", field("Name"), 30],
  ["Subtitle", field("Subtitle"), 30],
  ["Keywords", field("Keywords"), 100],
  ["Promotional text", section("Promotional text (170)"), 170],
  ["Description", section("Description (4000)"), 4000],
  ["What's New", section("What's New (1.3.0)"), 4000],
];
let bad = 0;
for (const [n, t, max] of checks) {
  const ok = t.length > 0 && t.length <= max;
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "OVER"} ${n}: ${t.length}/${max}`);
}
const banned = /waze|google maps|apple maps|best|#1|free\b/i;
for (const [n, t] of checks) if (banned.test(t)) console.log(`WARN ${n} uses a word the store frowns on: ${t.match(banned)[0]}`);
process.exit(bad ? 1 : 0);
