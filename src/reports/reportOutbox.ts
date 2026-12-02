// Runtime of the report outbox and "My reports" (pure core: reports/outbox.ts). Every report the
// app sends goes through sendReport(): it's tried straight away; if the phone has no connection
// (or the server doesn't answer in 15 s) it's saved on the phone and sent again later -- when the
// app comes back to the front, and every 30 s while anything is waiting. The server's
// acknowledgement id is kept in "My reports", and the server's receipts
// (users/{uid}/reportReceipts) move each report to Confirmed / Fixed / Not accepted.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import * as Crypto from "expo-crypto";
import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { db } from "@/services/firebase";
import { submitReport, ReportRefused, type ReportResult } from "@/services/alerts";
import { submitRoadReport, type RoadReportInput } from "@/services/roadFeatureReports";
import type { AlertType } from "@/types/alert";
import { withTimeout } from "@/utils/withTimeout";
import {
  applySendResult,
  dueJobs,
  isRetryableError,
  mergeReceipts,
  newJob,
  type MyReport,
  type Receipt,
  type ReportJob,
  type ReportJobPayload,
  type SendResult,
} from "@/reports/outbox";

const KEY = "@trackline/reportOutbox.v1";
const SEND_TIMEOUT_MS = 15_000;
const TICK_MS = 30_000;

type State = { jobs: ReportJob[]; reports: MyReport[] };
let state: State = { jobs: [], reports: [] };
let receipts: Receipt[] = [];
let loaded: Promise<void> | null = null;
let flushing = false;
const listeners = new Set<(reports: MyReport[], waiting: number) => void>();

function emit() {
  const merged = mergeReceipts(state.reports, receipts);
  listeners.forEach((l) => l(merged, state.jobs.length));
}

async function load(): Promise<void> {
  if (!loaded) {
    loaded = (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        const parsed = raw ? (JSON.parse(raw) as Partial<State>) : null;
        if (parsed && Array.isArray(parsed.jobs) && Array.isArray(parsed.reports)) state = { jobs: parsed.jobs, reports: parsed.reports };
      } catch {
        // A bad copy on the phone: start empty rather than crash.
      }
    })();
  }
  return loaded;
}

async function save(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full: the in-memory copy still sends this session.
  }
}

/** One attempt to send. Alerts return the server's ReportResult (for the 3 s Undo). */
async function attempt(job: ReportJob): Promise<{ result: SendResult; alert?: ReportResult; refusal?: ReportRefused }> {
  try {
    if (job.payload.kind === "alert") {
      const p = job.payload;
      const r = await withTimeout(
        submitReport(p.type as AlertType, p.at, p.from, job.uid, { ...(p.options as Parameters<typeof submitReport>[4]), clientId: job.id }),
        SEND_TIMEOUT_MS,
        "report"
      );
      const serverId = r.kind === "pending" ? r.pendingId : r.alertId;
      return { result: { ok: true, serverId }, alert: r };
    }
    const p = job.payload;
    const id = await withTimeout(submitRoadReport(job.uid, p.at, p.heading, p.input as unknown as RoadReportInput, job.id), SEND_TIMEOUT_MS, "road report");
    return { result: { ok: true, serverId: id } };
  } catch (err) {
    if (err instanceof ReportRefused) return { result: { ok: false, retry: false, reason: err.message }, refusal: err };
    const timedOut = err instanceof Error && /timed out/i.test(err.message);
    if (timedOut || isRetryableError(err)) return { result: { ok: false, retry: true, error: String((err as Error)?.message ?? err) } };
    const code = (err as { code?: string })?.code ?? "";
    // Refused by the database rules: a retry won't change that.
    if (/permission-denied/.test(code)) return { result: { ok: false, retry: false, reason: "The server refused it (permission-denied)." } };
    return { result: { ok: false, retry: true, error: String((err as Error)?.message ?? err) } };
  }
}

export type SendOutcome =
  | { outcome: "sent"; serverId: string; alert?: ReportResult }
  | { outcome: "queued" }
  | { outcome: "refused"; reason: string; error: ReportRefused | null };

/**
 * Sends a report now, or keeps it to send later. Returns "sent" (with the server's id), "queued"
 * (no connection -- it will go when there is one), or "refused" (the server said no; the caller
 * shows the reason).
 */
export async function sendReport(uid: string, label: string, payload: ReportJobPayload): Promise<SendOutcome> {
  await load();
  const job = newJob(newReportId(), uid, label, payload, Date.now());
  state = { ...state, jobs: [...state.jobs, job] };
  const { result, alert } = await attemptAndRecord(job);
  ensureTicking();
  if (result.ok) return { outcome: "sent", serverId: result.serverId, ...(alert ? { alert } : {}) };
  if (result.retry) return { outcome: "queued" };
  return { outcome: "refused", reason: result.reason, error: lastRefusal };
}

let lastRefusal: ReportRefused | null = null;

/** 20 hex characters, made on the phone (a valid Firestore id). */
function newReportId(): string {
  const uuid = typeof Crypto.randomUUID === "function" ? Crypto.randomUUID() : null;
  if (uuid) return uuid.replace(/-/g, "").slice(0, 20);
  let out = "";
  while (out.length < 20) out += Math.floor(Math.random() * 16).toString(16);
  return out;
}

async function attemptAndRecord(job: ReportJob): Promise<{ result: SendResult; alert?: ReportResult }> {
  lastRefusal = null;
  const out = await attempt(job);
  if (!out.result.ok && !out.result.retry) lastRefusal = out.refusal ?? new ReportRefused("refused", out.result.reason);
  state = applySendResult(state, job, out.result, Date.now());
  await save();
  emit();
  return out;
}

/** Send everything that's due (called on a timer and when the app comes to the front). */
export async function flushReportOutbox(): Promise<number> {
  await load();
  if (flushing) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const job of dueJobs(state.jobs, Date.now())) {
      const { result } = await attemptAndRecord(job);
      if (result.ok) sent++;
      else if (result.retry) break; // still offline: don't hammer the rest
    }
  } finally {
    flushing = false;
  }
  return sent;
}

let ticker: ReturnType<typeof setInterval> | null = null;
let appStateSub: { remove(): void } | null = null;

function ensureTicking() {
  if (state.jobs.length === 0) {
    if (ticker) clearInterval(ticker);
    ticker = null;
    return;
  }
  if (!ticker) ticker = setInterval(() => void flushReportOutbox().then(ensureTicking), TICK_MS);
}

/** Start the outbox once at app start: load what's waiting and send it when possible. */
export function startReportOutbox(): () => void {
  void load().then(() => {
    emit();
    void flushReportOutbox().then(ensureTicking);
  });
  appStateSub?.remove();
  appStateSub = AppState.addEventListener("change", (s) => {
    if (s === "active") void flushReportOutbox().then(ensureTicking);
  });
  return () => {
    appStateSub?.remove();
    appStateSub = null;
    if (ticker) clearInterval(ticker);
    ticker = null;
  };
}

/** My reports, live: the phone's ledger with the server's receipts applied. */
export function subscribeMyReports(uid: string | null, onChange: (reports: MyReport[], waiting: number) => void): () => void {
  listeners.add(onChange);
  void load().then(emit);
  let unsub: Unsubscribe | null = null;
  if (uid) {
    try {
      unsub = onSnapshot(
        collection(db, "users", uid, "reportReceipts"),
        (snap) => {
          receipts = snap.docs.map((d) => {
            const x = d.data() as { status?: string; reason?: string | null; label?: string | null; type?: string; createdAt?: { toMillis?: () => number }; updatedAt?: { toMillis?: () => number } };
            return {
              id: d.id,
              status: x.status ?? "received",
              reason: x.reason ?? null,
              label: x.label ?? x.type ?? null,
              createdAtMs: x.createdAt?.toMillis?.() ?? null,
              updatedAtMs: x.updatedAt?.toMillis?.() ?? null,
            };
          });
          emit();
        },
        // Not deployed yet (rules refuse the read): the phone's own ledger still shows.
        () => {}
      );
    } catch {
      unsub = null;
    }
  }
  return () => {
    listeners.delete(onChange);
    unsub?.();
  };
}

/** For tests: reset the in-memory state. */
export function __resetReportOutboxForTests() {
  state = { jobs: [], reports: [] };
  receipts = [];
  loaded = null;
  flushing = false;
  if (ticker) clearInterval(ticker);
  ticker = null;
}
