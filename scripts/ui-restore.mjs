#!/usr/bin/env node
// npm run ui:restore -- <snapshotId|swapId> [--prune]
//
// <snapshotId>: puts every file in that snapshot back exactly (checked against its sha256) and
//   forces every swap to legacy. With --prune it also deletes files under the snapshot's folders
//   that didn't exist when it was taken, so the folders match the snapshot byte for byte.
// <swapId> (from src/ui/swap-registry.ts): puts that surface's original file back from the
//   snapshot the swap was started from, and forces that swap to legacy.
//
// "Forced to legacy" is written to src/ui/swap-overrides.json, which SwapGate reads: it renders the
// legacy component whatever the remote flag says. The remote flag itself lives on the dashboard
// (App control › Feature switches) -- this prints which one to switch off there too.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const sha256 = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const OVERRIDES = "src/ui/swap-overrides.json";

function readOverrides(root) {
  const p = join(root, OVERRIDES);
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : { forcedLegacy: [] };
}
function forceLegacy(root, ids) {
  const o = readOverrides(root);
  o.forcedLegacy = [...new Set([...(o.forcedLegacy || []), ...ids])].sort();
  writeFileSync(join(root, OVERRIDES), JSON.stringify(o, null, 2) + "\n");
}
function loadManifest(root, id) {
  const p = join(root, "ui_snapshots", id, "manifest.json");
  if (!existsSync(p)) throw new Error(`No snapshot ${id} (ui_snapshots/${id}/manifest.json).`);
  return JSON.parse(readFileSync(p, "utf8"));
}
function restoreFile(root, snapId, entry) {
  const from = join(root, "ui_snapshots", snapId, "files", entry.path);
  if (sha256(from) !== entry.sha256) throw new Error(`Snapshot copy of ${entry.path} doesn't match its manifest -- refusing to restore it.`);
  const to = join(root, entry.path);
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  if (sha256(to) !== entry.sha256) throw new Error(`Restored ${entry.path} doesn't match.`);
}
function listFiles(root, dir) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).flatMap((n) => (statSync(join(abs, n)).isDirectory() ? listFiles(root, relative(root, join(abs, n))) : [relative(root, join(abs, n))]));
}

export async function restore(root, target, { prune = false, registry } = {}) {
  if (!target) throw new Error("Usage: npm run ui:restore -- <snapshotId|swapId> [--prune]");
  const reg = registry ?? (await import(pathToFileURL(join(root, "src/ui/swap-registry.ts")).href)).SWAP_REGISTRY;
  const swap = reg.find((s) => s.id === target);
  if (swap) {
    if (!swap.snapshotId) throw new Error(`${swap.id} has no snapshot yet (status ${swap.status}); nothing to restore.`);
    const m = loadManifest(root, swap.snapshotId);
    const entry = m.files.find((f) => f.path === swap.currentPath);
    if (!entry) throw new Error(`Snapshot ${swap.snapshotId} doesn't contain ${swap.currentPath}.`);
    restoreFile(root, swap.snapshotId, entry);
    forceLegacy(root, [swap.id]);
    return { kind: "swap", restored: [entry.path], forced: [swap.id], flag: swap.flag, removed: [] };
  }
  const m = loadManifest(root, target);
  for (const e of m.files) restoreFile(root, m.id, e);
  const removed = [];
  if (prune) {
    const keep = new Set([...m.files.map((f) => f.path), OVERRIDES]);
    for (const d of m.dirs) for (const f of listFiles(root, d)) if (!keep.has(f)) { rmSync(join(root, f)); removed.push(f); }
  }
  const forced = reg.map((s) => s.id);
  forceLegacy(root, forced);
  return { kind: "snapshot", restored: m.files.map((f) => f.path), forced, flag: null, removed };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  restore(process.cwd(), args.find((a) => !a.startsWith("--")), { prune: args.includes("--prune") })
    .then((r) => {
      console.log(`Restored ${r.restored.length} file(s); forced to legacy: ${r.forced.join(", ") || "none"}.`);
      if (r.removed.length) console.log(`Removed ${r.removed.length} file(s) added after the snapshot.`);
      console.log(r.flag ? `Also switch off "${r.flag}" on the dashboard (App control › Feature switches).` : "Also switch off the feature flags on the dashboard (App control › Feature switches).");
    })
    .catch((e) => {
      console.error(String(e.message || e));
      process.exit(1);
    });
}
