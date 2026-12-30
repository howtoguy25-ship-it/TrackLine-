#!/usr/bin/env node
// npm run ui:snapshot -- <milestone-name>
// Copies the UI source (src/ui, src/screens, src/components, src/map-v2/layers) into
// ui_snapshots/<timestamp>-<name>/ with manifest.json: every file and its sha256. Git-tracked, so
// a restore never depends on this machine. src/components and the map layers are included as
// well as the spec's src/ui and src/screens because most swap surfaces live there.
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export const SNAPSHOT_DIRS = ["src/ui", "src/screens", "src/components", "src/map-v2/layers"];
const sha256 = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

function listFiles(root, dir) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  const out = [];
  for (const name of readdirSync(abs)) {
    const p = join(abs, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(root, relative(root, p)));
    else out.push(relative(root, p));
  }
  return out.sort();
}

/** Takes a snapshot of `root` and returns its id. */
export function snapshot(root, name, now = new Date()) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,60}$/.test(name || "")) throw new Error("Give the snapshot a name: npm run ui:snapshot -- <milestone-name>");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const id = `${stamp}-${name}`;
  const dest = join(root, "ui_snapshots", id);
  if (existsSync(dest)) throw new Error(`Snapshot ${id} already exists.`);
  const files = SNAPSHOT_DIRS.flatMap((d) => listFiles(root, d));
  for (const f of files) {
    const to = join(dest, "files", f);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(root, f), to);
  }
  const manifest = { id, name, createdAt: now.toISOString(), dirs: SNAPSHOT_DIRS, files: files.map((f) => ({ path: f, sha256: sha256(join(root, f)) })) };
  writeFileSync(join(dest, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  return { id, count: files.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const { id, count } = snapshot(process.cwd(), process.argv[2]);
    console.log(`Snapshot ${id}: ${count} files -> ui_snapshots/${id}/`);
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(1);
  }
}
