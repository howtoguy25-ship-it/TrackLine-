import React from "react";
import { Button } from "@/components/ui/Button";
import { View, StyleSheet, Modal } from "react-native";
import { Text } from "@/components/AppText";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colors, radius, shadow, spacing } from "@/theme/tokens";

// Release gate §6: a driving-safety notice the first time the app opens, shown once per device.
// Agreeing is stored here; MapScreen shows it before the Ghost mode explainer.
const SAFETY_NOTICE_KEY = "@trackline/safetyNoticeAccepted";

export const SAFETY_TITLE = "Drive safely";
export const SAFETY_LINES = [
  "TrackLine is a driving aid only. Always obey road rules, signs and police directions. They come before anything the app shows.",
  "Alerts come from other drivers and public feeds and can be out of date.",
  "Don't use your phone in your hand while driving. Set your route before you go, use voice, or let a passenger report.",
];

export async function hasAcceptedSafetyNotice(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SAFETY_NOTICE_KEY)) === "true";
  } catch {
    return false;
  }
}

export async function markSafetyNoticeAccepted(): Promise<void> {
  await AsyncStorage.setItem(SAFETY_NOTICE_KEY, "true").catch(() => {});
}

export function SafetyNoticeModal({ visible, onAccept }: { visible: boolean; onAccept: () => void }) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onAccept}>
      <View style={styles.overlay}>
        <View style={styles.card} testID="safety-notice">
          <Text style={styles.title} accessibilityRole="header">
            {SAFETY_TITLE}
          </Text>
          {SAFETY_LINES.map((line) => (
            <Text key={line} style={styles.body}>
              {line}
            </Text>
          ))}
          <View style={styles.actions}>
            <Button variant="primary" label="I understand" onPress={onAccept} fullWidth testID="safety-notice-accept" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
  },
  card: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadow.high,
  },
  title: { fontSize: 18, fontWeight: "800", color: colors.text, textAlign: "center", marginBottom: spacing.sm },
  body: { fontSize: 14, color: colors.textMuted, lineHeight: 20, marginBottom: spacing.sm },
  actions: { marginTop: spacing.md },
});
