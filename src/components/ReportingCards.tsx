// Fix pass 9 §3: the anti-spam cards. Our own design: a centred card over a dimmed map.
//   ReportCheckCard   -- "Is this a real report?" before a careless-looking report is placed.
//   ReportingNoticeCard -- a warning (1-3) or a suspension, shown once, with Appeal.
//   AppealSheet       -- pick a reason, add a note, then it opens your mail app with everything
//                        support needs already filled in (and logs the appeal for the admins).
import React, { useState } from "react";
import { Linking, Modal, Pressable, StyleSheet, TextInput, View } from "react-native";
import Constants from "expo-constants";
import { Text } from "@/components/AppText";
import { Button, Chip } from "@/components/ui/Button";
import { colors, radius, shadow, spacing } from "@/theme/tokens";
import { APPEAL_REASONS, appealMailto, pausedLabel, SPAM_CARD, SPAM_DETAIL, type SpamReason } from "@/reports/spamCheck";
import type { ReportingNotice, ReportingStatus } from "@/reports/reportingStatus";
import { callFn } from "@/services/callable";

function Card({ children, onClose, testID }: { children: React.ReactNode; onClose: () => void; testID: string }) {
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={styles.card} onPress={() => {}} testID={testID}>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ReportCheckCard({ reason, onYes, onCancel }: { reason: SpamReason; onYes: () => void; onCancel: () => void }) {
  return (
    <Card onClose={onCancel} testID="spam-card">
      <Text style={styles.title}>{SPAM_CARD.title}</Text>
      <Text style={styles.body}>{SPAM_CARD.body}</Text>
      <Text style={styles.detail}>{SPAM_DETAIL[reason]}</Text>
      <View style={styles.row}>
        <Button variant="secondary" label={SPAM_CARD.cancel} onPress={onCancel} style={styles.flex} testID="spam-cancel" />
        <Button variant="primary" label={SPAM_CARD.yes} onPress={onYes} style={styles.flex} testID="spam-yes" />
      </View>
    </Card>
  );
}

export function noticeText(n: ReportingNotice, nowMs: number): { title: string; body: string } {
  if (n.kind === "warning") {
    return {
      title: `Warning ${n.number ?? 1} of ${n.of ?? 3}`,
      body: `${n.reason} After ${n.of ?? 3} warnings, reporting is paused for a while. You can still navigate as normal.`,
    };
  }
  if (n.kind === "suspension") {
    return {
      title: pausedLabel(n.untilMs ?? nowMs, nowMs),
      body: `${n.reason} You can still navigate as normal; only reporting is paused${n.days ? ` (${n.days} days)` : ""}. If you think this is wrong, you can appeal.`,
    };
  }
  if (n.kind === "lifted") return { title: "Reporting is back on", body: "Your appeal was accepted. Thanks for your patience." };
  return { title: pausedLabel(n.untilMs ?? nowMs, nowMs), body: "Your appeal was reviewed and the pause was shortened." };
}

export function ReportingNoticeCard({ notice, nowMs, onOk, onAppeal }: { notice: ReportingNotice; nowMs: number; onOk: () => void; onAppeal: () => void }) {
  const t = noticeText(notice, nowMs);
  return (
    <Card onClose={onOk} testID="reporting-notice">
      <Text style={styles.title}>{t.title}</Text>
      <Text style={styles.body}>{t.body}</Text>
      <View style={styles.row}>
        {notice.kind === "suspension" || notice.kind === "warning" ? <Button variant="secondary" label="Appeal" onPress={onAppeal} style={styles.flex} testID="reporting-appeal" /> : null}
        <Button variant="primary" label="OK" onPress={onOk} style={styles.flex} testID="reporting-ok" />
      </View>
    </Card>
  );
}

/** Shown when the report button is tapped while reporting is paused. */
export function ReportingPausedCard({ untilMs, nowMs, onOk, onAppeal }: { untilMs: number; nowMs: number; onOk: () => void; onAppeal: () => void }) {
  return (
    <Card onClose={onOk} testID="reporting-paused">
      <Text style={styles.title}>{pausedLabel(untilMs, nowMs)}</Text>
      <Text style={styles.body}>Reports from this account were found to be false or spam. You can still navigate as normal.</Text>
      <View style={styles.row}>
        <Button variant="secondary" label="Appeal" onPress={onAppeal} style={styles.flex} testID="paused-appeal" />
        <Button variant="primary" label="OK" onPress={onOk} style={styles.flex} testID="paused-ok" />
      </View>
    </Card>
  );
}

export function AppealSheet({ uid, status, onDone }: { uid: string; status: ReportingStatus; onDone: (sent: boolean) => void }) {
  const [reason, setReason] = useState<string>(APPEAL_REASONS[0]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    const reportIds = status.history.map((h) => h.reportId).filter((x): x is string => !!x);
    const url = appealMailto({
      uid,
      reportIds,
      suspendedUntilMs: status.suspendedUntilMs,
      strikeDates: status.history.map((h) => h.atMs),
      reason,
      text,
      appVersion: Constants.expoConfig?.version ?? "?",
    });
    // Logged for the admins' Appeals list too (best effort: the email is what counts).
    callFn("logReportAppeal", { reason, text, reportIds }).catch(() => {});
    try {
      await Linking.openURL(url);
      onDone(true);
    } catch {
      setError("No mail app is set up on this phone. Email support@tracklinemaps.com with your user id and what happened.");
    }
  };
  return (
    <Card onClose={() => onDone(false)} testID="appeal-sheet">
      <Text style={styles.title}>Appeal</Text>
      <Text style={styles.body}>This opens your mail app with an email to TrackLine support, already filled in with your account and the reports concerned. Add anything you want us to know.</Text>
      <View style={styles.chips}>
        {APPEAL_REASONS.map((r, i) => (
          <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} testID={`appeal-reason-${i}`} />
        ))}
      </View>
      <TextInput value={text} onChangeText={setText} placeholder="What happened? (optional)" placeholderTextColor={colors.textMuted} multiline style={styles.input} maxLength={1500} testID="appeal-text" />
      {error ? <Text style={styles.detail}>{error}</Text> : null}
      <View style={styles.row}>
        <Button variant="secondary" label="Cancel" onPress={() => onDone(false)} style={styles.flex} testID="appeal-cancel" />
        <Button variant="primary" label="Write email" onPress={send} style={styles.flex} testID="appeal-send" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", padding: spacing.lg },
  card: { width: "100%", maxWidth: 420, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, ...shadow.floating },
  title: { fontSize: 19, fontWeight: "800", color: colors.text },
  body: { fontSize: 15, lineHeight: 21, color: colors.text },
  detail: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  row: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  flex: { flex: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { minHeight: 80, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm, color: colors.text, textAlignVertical: "top" },
});
