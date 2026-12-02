import React, { useEffect, useState } from "react";
import { SettingsActionRow, SettingsNoteRow, SettingsPage, SettingsRow, SettingsSection } from "@/components/settings/SettingsKit";
import { useAuth } from "@/context/AuthContext";
import { STATUS_LABEL, type MyReport, type MyReportStatus } from "@/reports/outbox";
import { flushReportOutbox, subscribeMyReports } from "@/reports/reportOutbox";
import type { IconName } from "@/components/ui/Icon";
import { useNow, useReportingStatus } from "@/reports/reportingStatus";
import { pausedLabel } from "@/reports/spamCheck";
import { AppealSheet } from "@/components/ReportingCards";

// Menu › My reports (fix pass 9 §1): every report this driver sent, and what happened to it --
// Waiting to send (no connection yet), Received, Confirmed (other drivers agreed), Fixed (applied
// to the map), Not accepted (with the reason). Statuses come from the server's receipts.

const STATUS_ICON: Record<MyReportStatus, IconName> = {
  queued: "cloud-offline",
  sending: "send",
  received: "checkmark",
  confirmed: "check-decagram",
  fixed: "construct",
  not_accepted: "close-circle",
};

function when(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function MyReportsScreen() {
  const { user } = useAuth();
  const [reports, setReports] = useState<MyReport[] | null>(null);
  const [waiting, setWaiting] = useState(0);
  const standing = useReportingStatus(user?.uid ?? null);
  const [appealOpen, setAppealOpen] = useState(false);
  const now = useNow();
  const paused = standing.suspendedUntilMs > now;
  useEffect(
    () =>
      subscribeMyReports(user?.uid ?? null, (r, w) => {
        setReports(r);
        setWaiting(w);
      }),
    [user?.uid]
  );
  return (
    <SettingsPage title="My reports" testID="my-reports">
      {/* Fix pass 9 §3: this account's reporting standing, and Appeal. */}
      <SettingsSection
        title="Reporting"
        footer="A report removed as false, turned down, or sent in a burst is a strike: 3 warnings, then reporting pauses for 3 days, then 7, 30, 90 days and a year. Six months with no strike clears them. You can always navigate."
      >
        <SettingsRow
          title={paused ? pausedLabel(standing.suspendedUntilMs, now) : "Reporting is on"}
          subtitle={standing.strikes ? `${standing.strikes} strike${standing.strikes === 1 ? "" : "s"}${paused ? "" : ` · ${standing.warningsLeft} warning${standing.warningsLeft === 1 ? "" : "s"} left`}` : "No strikes"}
          icon={paused ? "lock-closed" : "checkmark-circle"}
          meaning="reports"
          testID="reporting-standing"
        />
        {standing.strikes > 0 || paused ? <SettingsActionRow title="Appeal" onPress={() => setAppealOpen(true)} testID="my-reports-appeal" /> : null}
      </SettingsSection>
      {appealOpen && user ? <AppealSheet uid={user.uid} status={standing} onDone={() => setAppealOpen(false)} /> : null}
      {waiting > 0 ? (
        <SettingsSection footer="Kept on this phone and sent automatically as soon as you have a connection.">
          <SettingsNoteRow text={`${waiting} report${waiting === 1 ? "" : "s"} waiting to send`} icon="cloud-offline" testID="my-reports-waiting" />
          <SettingsActionRow title="Send now" onPress={() => void flushReportOutbox()} testID="my-reports-send-now" />
        </SettingsSection>
      ) : null}
      <SettingsSection
        title="Reports you sent"
        footer="Received: we have it. Confirmed: other drivers agreed. Fixed: it's been applied to the map. Not accepted: it was removed or turned down (the reason is shown)."
      >
        {reports === null ? <SettingsNoteRow text="Loading…" icon="time" testID="my-reports-loading" /> : null}
        {reports && reports.length === 0 ? <SettingsNoteRow text="No reports yet. Reports you send from the map show here." icon="flag" testID="my-reports-empty" /> : null}
        {(reports ?? []).map((r) => (
          <SettingsRow
            key={r.id}
            title={r.label}
            subtitle={[when(r.createdAtMs), r.reason].filter(Boolean).join("\n")}
            value={STATUS_LABEL[r.status]}
            icon={STATUS_ICON[r.status]}
            meaning="reports"
            testID={`my-report-${r.id}`}
          />
        ))}
      </SettingsSection>
    </SettingsPage>
  );
}
