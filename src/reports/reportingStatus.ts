// Fix pass 9 §3: this driver's reporting standing -- strikes, warnings, a suspension -- as the
// server keeps it (users/{uid}/private/reporting, reports/strikes.js), plus what the server said
// when it last refused a report ("suspended" / "blocked" carry the date). Also the local list of
// recent sends the pre-send check uses.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/services/firebase";

export interface ReportingNotice {
  kind: "warning" | "suspension" | "lifted" | "shortened";
  number?: number;
  of?: number;
  days?: number;
  untilMs?: number;
  reason: string;
  atMs: number;
}

export interface ReportingStatus {
  strikes: number;
  warningsLeft: number;
  suspendedUntilMs: number;
  notice: ReportingNotice | null;
  history: { kind: string; reason: string; reportId: string | null; atMs: number }[];
}

export const EMPTY_STATUS: ReportingStatus = { strikes: 0, warningsLeft: 3, suspendedUntilMs: 0, notice: null, history: [] };

let serverStatus: ReportingStatus = EMPTY_STATUS;
let refusedUntilMs = 0;
const listeners = new Set<(s: ReportingStatus) => void>();

function current(): ReportingStatus {
  return refusedUntilMs > serverStatus.suspendedUntilMs ? { ...serverStatus, suspendedUntilMs: refusedUntilMs } : serverStatus;
}

function emit() {
  const s = current();
  listeners.forEach((l) => l(s));
}

/** The server refused a report as suspended (the date comes with it): show it right away. */
export function noteSuspendedUntil(untilMs: number) {
  if (untilMs > refusedUntilMs) {
    refusedUntilMs = untilMs;
    emit();
  }
}

/** Live standing for this account (server copy once deployed; refusals in the meantime). */
export function useReportingStatus(uid: string | null): ReportingStatus {
  const [s, setS] = useState<ReportingStatus>(current);
  useEffect(() => {
    listeners.add(setS);
    let unsub: (() => void) | null = null;
    if (uid) {
      try {
        unsub = onSnapshot(
          doc(db, "users", uid, "private", "reporting"),
          (snap) => {
            const d = snap.exists() ? (snap.data() as Partial<ReportingStatus>) : null;
            serverStatus = d
              ? {
                  strikes: d.strikes ?? 0,
                  warningsLeft: d.warningsLeft ?? 3,
                  suspendedUntilMs: d.suspendedUntilMs ?? 0,
                  notice: d.notice ?? null,
                  history: Array.isArray(d.history) ? d.history : [],
                }
              : EMPTY_STATUS;
            emit();
          },
          () => {}
        );
      } catch {
        unsub = null;
      }
    }
    return () => {
      listeners.delete(setS);
      unsub?.();
    };
  }, [uid]);
  return s;
}

const SEEN_KEY = "@trackline/reportingNoticeSeenAt";

/** A warning / suspension the driver hasn't been shown yet (each is shown once). */
export async function unseenNotice(s: ReportingStatus): Promise<ReportingNotice | null> {
  if (!s.notice) return null;
  try {
    const seen = Number((await AsyncStorage.getItem(SEEN_KEY)) ?? 0);
    return s.notice.atMs > seen ? s.notice : null;
  } catch {
    return s.notice;
  }
}

export async function markNoticeSeen(n: ReportingNotice) {
  try {
    await AsyncStorage.setItem(SEEN_KEY, String(n.atMs));
  } catch {
    // shown again next time: harmless
  }
}

// Recent sends from this phone, for the "several reports in a row" check.
const recentSends: number[] = [];
export function noteReportSent(atMs: number) {
  recentSends.push(atMs);
  while (recentSends.length > 20) recentSends.shift();
}
export function recentSentTimes(): readonly number[] {
  return recentSends;
}

/** For tests. */
export function __resetReportingStatusForTests() {
  serverStatus = EMPTY_STATUS;
  refusedUntilMs = 0;
  recentSends.length = 0;
}

/** The time, re-read every `everyMs` (for "paused until" checks during render). */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}
