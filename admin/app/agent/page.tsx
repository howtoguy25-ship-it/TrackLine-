"use client";
// Fix pass 9 §2: the AI report agent -- what it did with each report, the map fixes it made
// (each one can be undone), and app-bug fixes waiting for a person to approve the OTA release.
// Server: firebase/functions/agent (adminAgent). Every action needs a reason and is audited.
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { canDo } from "@/lib/nav";
import { fmtTime } from "@/lib/format";
import { useStaff } from "@/components/AuthGate";
import { Page, Stat, Status, useAction, useData } from "@/components/ui";

type Item = { id: string; source: "road" | "ticket"; refId: string; status: string; action: string; reason: string; kind: string | null; subject: string | null; category: string | null; confidence: number | null; summary: string | null; drivers: number | null; reports: number | null; issue: { number: number; url: string } | null; overlayVersion: number | null; updatedAtMs: number };
type Version = { version: number; reportId: string; before: { status: string }; after: { status: string }; by: string; atMs: number; reverted: boolean; revertedBy?: string; revertedAtMs?: number };
type Fix = { pr: { number: number; url: string; state: string; merged: boolean; headSha: string } | null; ci: { state: string; runs: { name: string; status: string; conclusion: string | null }[] } | null; ota: { url: string; status: string; conclusion: string | null } | null; error?: string } | null;

const TABS = [
  { key: "", label: "Everything" },
  { key: "needs_approval", label: "Map fixes to approve" },
  { key: "issue_open", label: "App bugs" },
  { key: "needs_human", label: "For a person" },
  { key: "applied", label: "Applied" },
];
const STATUS_LABEL: Record<string, string> = {
  applied: "Map fix applied",
  needs_approval: "Map fix waiting for approval",
  needs_human: "For a person",
  merged: "Duplicate",
  issue_open: "GitHub issue open",
  releasing: "OTA release running",
  released: "Shipped",
  release_failed: "Release stopped",
  dismissed: "Dismissed",
  applying: "Applying",
};
const osm = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;

function List() {
  const role = useStaff()?.role ?? null;
  const [tab, setTab] = useState("");
  const { act, dialog, banner } = useAction();
  const { data, error, busy, reload } = useData(() => api<{ enabled: boolean; items: Item[]; versions: Version[]; githubReady: boolean }>("adminAgent", "list", tab ? { status: tab } : {}), [tab]);
  const items = data?.items ?? [];
  const count = (s: string) => items.filter((i) => i.status === s).length;
  return (
    <Page title="AI agent" actions={TABS.map((t) => <button key={t.key} className={t.key === tab ? "btn-primary" : "btn-secondary"} onClick={() => setTab(t.key)}>{t.label}</button>)}>
      {dialog}
      {banner}
      <Status busy={busy} error={error} />
      {data && (
        <div className="grid gap-3 md:grid-cols-4">
          <Stat label="Agent" value={data.enabled ? "On" : "Off"} note={canDo(role, "agent.settings") ? undefined : "Owner/admin can switch it"} />
          <Stat label="Map fixes applied" value={count("applied")} />
          <Stat label="Waiting for approval" value={count("needs_approval")} />
          <Stat label="GitHub" value={data.githubReady ? "Connected" : "No token"} note={data.githubReady ? undefined : "Set AGENT_GITHUB_TOKEN (DEPLOY.md)"} />
        </div>
      )}
      {data && canDo(role, "agent.settings") && (
        <div className="card flex items-center gap-3 text-sm">
          <span>{data.enabled ? "The agent triages every new report." : "The agent is off: new reports wait for a person."}</span>
          <button className="btn-secondary" onClick={() => act(data.enabled ? "Switch the agent off" : "Switch the agent on", (reason) => api("adminAgent", "settings", { enabled: !data.enabled, reason }), reload)}>{data.enabled ? "Switch off" : "Switch on"}</button>
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Report</th><th>AI said</th><th>What happened</th><th>Updated</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td><a className="text-brand underline" href={`/agent/?id=${i.id}`}>{i.source === "road" ? i.kind : i.subject || "Help message"}</a><div className="text-xs text-slate-500">{i.source === "road" ? "Map report" : "Help message"}</div></td>
                <td>{i.category ? <><span className="pill">{i.category}</span> {i.confidence?.toFixed(2)}</> : "—"}<div className="max-w-md text-xs">{i.summary}</div></td>
                <td><b>{STATUS_LABEL[i.status] ?? i.status}</b><div className="text-xs">{i.reason}</div>{i.issue && <a className="text-xs underline" href={i.issue.url} target="_blank" rel="noreferrer">Issue #{i.issue.number}</a>}</td>
                <td>{fmtTime(i.updatedAtMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && !items.length && <p className="p-3 text-sm text-slate-500">Nothing here yet.</p>}
      </div>
      <div className="card overflow-x-auto">
        <div className="label">Map changes (newest first) -- each one can be undone</div>
        <table className="table">
          <thead><tr><th>#</th><th>Report</th><th>Change</th><th>By</th><th>When</th><th /></tr></thead>
          <tbody>
            {data?.versions.map((v) => (
              <tr key={v.version}>
                <td>{v.version}</td>
                <td className="font-mono text-xs">{v.reportId}</td>
                <td>{v.before.status} → {v.after.status}{v.reverted && <span className="pill ml-1">undone</span>}</td>
                <td className="text-xs">{v.by === "agent" ? "AI agent" : v.by.slice(0, 8)}</td>
                <td>{fmtTime(v.atMs)}</td>
                <td>{!v.reverted && canDo(role, "agent.mapFix") && <button className="text-red-600 underline" onClick={() => act(`Undo map change ${v.version}`, (reason) => api("adminAgent", "revertFix", { version: v.version, reason }), reload)}>Undo</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Page>
  );
}

function Detail({ id }: { id: string }) {
  const role = useStaff()?.role ?? null;
  const { act, dialog, banner } = useAction();
  const [readDiff, setReadDiff] = useState(false);
  const { data, error, busy, reload } = useData(() => api<{ item: Item & { triage?: { bug?: { title: string; area: string; steps: string[]; expected: string; actual: string } | null }; lat?: number; lng?: number; history?: { what: string; atMs: number }[]; duplicateOf?: string[] }; fix: Fix }>("adminAgent", "get", { id }), [id]);
  if (!data) return <Page title="AI agent"><Status busy={busy} error={error} /></Page>;
  const { item, fix } = data;
  const bug = item.triage?.bug;
  const canRelease = canDo(role, "agent.release") && fix?.pr?.state === "open" && fix.ci?.state === "success" && item.status !== "releasing" && item.status !== "released";
  return (
    <Page title={item.source === "road" ? `Map report: ${item.kind}` : item.subject || "Help message"} actions={<a className="btn-secondary" href="/agent/">All items</a>}>
      {dialog}
      {banner}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="card space-y-2 md:col-span-2 text-sm">
          <div className="label">What the AI made of it</div>
          <div><span className="pill">{item.category ?? "no answer"}</span> confidence {item.confidence?.toFixed(2) ?? "—"}</div>
          <p>{item.summary ?? "—"}</p>
          <div><b>{STATUS_LABEL[item.status] ?? item.status}</b> -- {item.reason}</div>
          {item.source === "road" && typeof item.lat === "number" && typeof item.lng === "number" && <a className="text-brand underline" href={osm(item.lat, item.lng)} target="_blank" rel="noreferrer">See the place</a>}
          {item.drivers ? <div>{item.drivers} driver(s) reported this.</div> : null}
          {bug && (
            <div className="rounded-lg bg-slate-50 p-2">
              <b>{bug.title}</b> <span className="text-xs">({bug.area})</span>
              <ol className="list-decimal pl-5">{bug.steps.map((s, k) => <li key={k}>{s}</li>)}</ol>
              <div>Expected: {bug.expected}</div><div>Actual: {bug.actual}</div>
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-2">
            {item.source === "road" && item.status === "needs_approval" && canDo(role, "agent.mapFix") && (
              <button className="btn-primary" onClick={() => act("Apply this map fix", (reason) => api("adminAgent", "applyFix", { id, reason }), reload)}>Apply map fix</button>
            )}
            {!["dismissed", "released", "applied"].includes(item.status) && canDo(role, "agent.mapFix") && (
              <button className="btn-secondary" onClick={() => act("Dismiss", (reason) => api("adminAgent", "dismiss", { id, reason }), reload)}>Dismiss</button>
            )}
          </div>
        </div>
        <div className="space-y-3">
          {item.issue && (
            <div className="card space-y-1 text-sm">
              <div className="label">The fix</div>
              <a className="underline" href={item.issue.url} target="_blank" rel="noreferrer">Issue #{item.issue.number}</a>
              {fix?.error && <div className="text-red-700">{fix.error}</div>}
              {fix && !fix.error && !fix.pr && <div>No fix pull request yet (the fix workflow opens one).</div>}
              {fix?.pr && <div><a className="underline" href={`${fix.pr.url}/files`} target="_blank" rel="noreferrer">Pull request #{fix.pr.number} -- read the changes</a> ({fix.pr.merged ? "merged" : fix.pr.state})</div>}
              {fix?.ci && <div>CI: <b>{fix.ci.state}</b>{fix.ci.runs.map((r) => <div key={r.name} className="text-xs">{r.name}: {r.conclusion ?? r.status}</div>)}</div>}
              {fix?.ota && <div>OTA release: <a className="underline" href={fix.ota.url} target="_blank" rel="noreferrer">{fix.ota.conclusion ?? fix.ota.status}</a></div>}
              {canDo(role, "agent.release") && fix?.pr && (
                <div className="space-y-2 pt-2">
                  <label className="flex items-center gap-2"><input type="checkbox" checked={readDiff} onChange={(e) => setReadDiff(e.target.checked)} /> I&apos;ve read every change in the pull request</label>
                  <button className="btn-primary" disabled={!canRelease || !readDiff} onClick={() => act("Approve and release with EAS Update (10% first, rolled back automatically if it goes wrong)", (reason) => api("adminAgent", "approveRelease", { id, reason, reviewedDiff: readDiff }), reload)}>Approve + release</button>
                  {!canRelease && <div className="text-xs text-slate-500">Needs an open pull request with green CI.</div>}
                </div>
              )}
            </div>
          )}
          <div className="card space-y-1 text-xs">
            <div className="label">History</div>
            {(item.history ?? []).map((h, k) => <div key={k}>{fmtTime(h.atMs)} · {h.what}</div>)}
          </div>
        </div>
      </div>
    </Page>
  );
}

function AgentPage() {
  const id = useSearchParams().get("id");
  return id ? <Detail id={id} /> : <List />;
}

export default function AgentRoute() {
  return (
    <Suspense>
      <AgentPage />
    </Suspense>
  );
}
