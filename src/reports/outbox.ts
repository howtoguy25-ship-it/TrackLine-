// Fix pass 9 §1: every report really goes through. Pure core of the report outbox and the
// "My reports" ledger; the runtime (storage, sending, retry timer) is reports/reportOutbox.ts.
//
// A report the phone couldn't send (no signal, the server didn't answer) is kept here, on the
// phone, and sent again with backoff -- when the app comes back to the front and on a timer --
// until the server takes it or refuses it for a reason a retry won't change. Each report has an
// id made on the phone, used as the server's document id, so a retry after a dropped answer can't
// file it twice. Once the server has it, its server id (the acknowledgement) is kept with it in
// "My reports", where the status comes from the server's receipt (reports/receipts.js).

export type MyReportStatus = "queued" | "sending" | "received" | "confirmed" | "fixed" | "not_accepted";

export const STATUS_LABEL: Record<MyReportStatus, string> = {
  queued: "Waiting to send",
  sending: "Sending…",
  received: "Received",
  confirmed: "Confirmed",
  fixed: "Fixed",
  not_accepted: "Not accepted",
};

/** What to send: an alert (police, crash, hazard …) or a map fix (speed limit, school zone). */
export type ReportJobPayload =
  | {
      kind: "alert";
      type: string;
      at: { latitude: number; longitude: number };
      from: { latitude: number; longitude: number };
      options: { customTtlMs?: number | null; comment?: string | null; reporterName?: string | null; item?: string | null; closure?: unknown };
    }
  | {
      kind: "road";
      at: { latitude: number; longitude: number };
      heading: number | null;
      input: Record<string, unknown> & { kind: string };
    };

export interface ReportJob {
  /** Made on the phone; the server's document id for road reports and direct-written alerts. */
  id: string;
  uid: string;
  label: string;
  createdAtMs: number;
  attempts: number;
  nextAttemptAtMs: number;
  lastError: string | null;
  payload: ReportJobPayload;
}

export interface MyReport {
  /** The phone's id for the report. */
  id: string;
  /** The server's id once it's acknowledged (pending/alert id, or the road report id). */
  serverId: string | null;
  label: string;
  kind: "alert" | "road";
  createdAtMs: number;
  status: MyReportStatus;
  reason: string | null;
  updatedAtMs: number;
}

export type SendResult =
  | { ok: true; serverId: string }
  /** Worth trying again later (no connection, the server didn't answer). */
  | { ok: false; retry: true; error: string }
  /** The server refused it for a reason a retry won't change. */
  | { ok: false; retry: false; reason: string };

/** Errors that mean "try again later" rather than "no". */
const RETRYABLE_CODES = new Set(["unavailable", "deadline-exceeded", "internal", "unknown", "aborted", "cancelled", "network-request-failed", "timeout"]);

export function isRetryableError(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown; name?: unknown } | null;
  if (!e) return false;
  if (e.name === "ReportRefused") return false;
  const code = typeof e.code === "string" ? e.code.replace(/^(functions|firestore|auth)\//, "") : "";
  if (code) return RETRYABLE_CODES.has(code);
  const msg = typeof e.message === "string" ? e.message.toLowerCase() : "";
  return /network|offline|timed? ?out|failed to fetch|internet|connection/.test(msg);
}

/** 10 s, 30 s, 1.5 min, 4.5 min … capped at 15 min. */
export function backoffMs(attempts: number): number {
  return Math.min(15 * 60_000, 10_000 * Math.pow(3, Math.max(0, attempts - 1)));
}

/** Give up after a week: by then the hazard is long gone (it stays in My reports as not sent). */
export const OUTBOX_MAX_AGE_MS = 7 * 24 * 3600_000;

export function newJob(id: string, uid: string, label: string, payload: ReportJobPayload, nowMs: number): ReportJob {
  return { id, uid, label, createdAtMs: nowMs, attempts: 0, nextAttemptAtMs: nowMs, lastError: null, payload };
}

/** Jobs due now (oldest first). */
export function dueJobs(jobs: readonly ReportJob[], nowMs: number): ReportJob[] {
  return jobs.filter((j) => j.nextAttemptAtMs <= nowMs).sort((a, b) => a.createdAtMs - b.createdAtMs);
}

/** The outbox and ledger after one send attempt for `job`. */
export function applySendResult(
  state: { jobs: ReportJob[]; reports: MyReport[] },
  job: ReportJob,
  result: SendResult,
  nowMs: number
): { jobs: ReportJob[]; reports: MyReport[] } {
  const others = state.jobs.filter((j) => j.id !== job.id);
  if (result.ok) {
    return { jobs: others, reports: upsertReport(state.reports, { ...ledgerEntry(job, nowMs), serverId: result.serverId, status: "received", reason: null }) };
  }
  if (!result.retry) {
    return { jobs: others, reports: upsertReport(state.reports, { ...ledgerEntry(job, nowMs), status: "not_accepted", reason: result.reason }) };
  }
  const attempts = job.attempts + 1;
  if (nowMs - job.createdAtMs > OUTBOX_MAX_AGE_MS) {
    return { jobs: others, reports: upsertReport(state.reports, { ...ledgerEntry(job, nowMs), status: "not_accepted", reason: "Couldn't be sent within a week." }) };
  }
  const updated: ReportJob = { ...job, attempts, nextAttemptAtMs: nowMs + backoffMs(attempts), lastError: result.error };
  return { jobs: [...others, updated], reports: upsertReport(state.reports, { ...ledgerEntry(job, nowMs), status: "queued", reason: null }) };
}

function ledgerEntry(job: ReportJob, nowMs: number): MyReport {
  return { id: job.id, serverId: null, label: job.label, kind: job.payload.kind, createdAtMs: job.createdAtMs, status: "sending", reason: null, updatedAtMs: nowMs };
}

/** Insert or replace by id, newest first, at most 200 kept. */
export function upsertReport(reports: readonly MyReport[], r: MyReport): MyReport[] {
  const prev = reports.find((x) => x.id === r.id);
  const merged = prev ? { ...prev, ...r, serverId: r.serverId ?? prev.serverId } : r;
  return [merged, ...reports.filter((x) => x.id !== r.id)].sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 200);
}

/** A server receipt (users/{uid}/reportReceipts/{serverId}) as the ledger sees it. */
export interface Receipt {
  id: string;
  status: string;
  reason?: string | null;
  label?: string | null;
  createdAtMs?: number | null;
  updatedAtMs?: number | null;
}

const SERVER_STATUSES = new Set<MyReportStatus>(["received", "confirmed", "fixed", "not_accepted"]);

/**
 * My reports = the phone's ledger with each report's server receipt applied (the server decides
 * confirmed / fixed / not accepted), plus receipts for reports sent from another phone.
 */
export function mergeReceipts(reports: readonly MyReport[], receipts: readonly Receipt[]): MyReport[] {
  const byServer = new Map(receipts.map((r) => [r.id, r]));
  const seen = new Set<string>();
  const out: MyReport[] = reports.map((r) => {
    const rc = r.serverId ? byServer.get(r.serverId) : undefined;
    if (!rc) return r;
    seen.add(rc.id);
    const status = SERVER_STATUSES.has(rc.status as MyReportStatus) ? (rc.status as MyReportStatus) : r.status;
    return { ...r, status, reason: rc.reason ?? null, updatedAtMs: rc.updatedAtMs ?? r.updatedAtMs };
  });
  for (const rc of receipts) {
    if (seen.has(rc.id) || !SERVER_STATUSES.has(rc.status as MyReportStatus)) continue;
    out.push({
      id: rc.id,
      serverId: rc.id,
      label: rc.label || "Report",
      kind: "alert",
      createdAtMs: rc.createdAtMs ?? 0,
      status: rc.status as MyReportStatus,
      reason: rc.reason ?? null,
      updatedAtMs: rc.updatedAtMs ?? rc.createdAtMs ?? 0,
    });
  }
  return out.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

/** The line shown once a report is safely with the server, or kept to send later. */
export function sentMessage(result: "sent" | "queued"): string {
  return result === "sent" ? "Report sent — thanks" : "No connection — your report is saved and will be sent when you're back online.";
}
