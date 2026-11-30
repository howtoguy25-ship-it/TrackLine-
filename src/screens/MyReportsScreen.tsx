import React, { useEffect, useState } from "react";
import { SettingsActionRow, SettingsNoteRow, SettingsPage, SettingsRow, SettingsSection } from "@/components/settings/SettingsKit";
import { useAuth } from "@/context/AuthContext";
import { STATUS_LABEL, type MyReport, type MyReportStatus } from "@/reports/outbox";
import { flushReportOutbox, subscribeMyReports } from "@/reports/reportOutbox";
import type { IconName } from "@/components/ui/Icon";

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
