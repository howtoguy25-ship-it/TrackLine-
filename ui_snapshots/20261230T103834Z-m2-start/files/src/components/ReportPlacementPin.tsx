// Fix pass 9 §6: the pin you move the map under while placing a report. It shows WHAT you're
// placing -- the chosen item's own icon and name, exactly what will appear on the map -- and it's
// see-through, with a thin stem down to a dot that marks the precise point (the screen centre),
// so the road under it stays visible. (It used to be one solid red location icon for every
// report type, covering the very spot being picked.)
import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/AppText";
import { ReportItemIcon } from "@/components/settings/ReportItemIcon";
import { REPORT_ITEM_BY_ID, type ReportItemId } from "@/settings/reportCatalog";
import { colors } from "@/theme/tokens";

export const PIN_ICON = 40;
const LABEL_H = 24;
const GAP = 4;
const STEM = 16;
const DOT = 8;
/** From the top of the label to the centre of the dot: the dot centre sits on the map centre. */
export const PIN_HEIGHT = LABEL_H + GAP + PIN_ICON + STEM + DOT / 2;
/** See-through enough to read the road beneath, solid enough to see. */
export const PIN_OPACITY = 0.82;

export function ReportPlacementPin({ item }: { item: ReportItemId | null }) {
  const title = item ? (REPORT_ITEM_BY_ID[item]?.title ?? "Report") : "Report";
  return (
    <View pointerEvents="none" style={styles.wrap} testID="placement-pin" accessibilityLabel={`Placing: ${title}`}>
      <View style={styles.label}>
        <Text style={styles.labelText} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View style={[styles.badge, { opacity: PIN_OPACITY }]}>{item ? <ReportItemIcon id={item} size={PIN_ICON - 6} /> : null}</View>
      <View style={styles.stem} />
      <View style={styles.dot} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: "50%",
    left: "50%",
    width: 200,
    marginLeft: -100,
    marginTop: -PIN_HEIGHT,
    alignItems: "center",
  },
  label: {
    height: LABEL_H,
    paddingHorizontal: 10,
    borderRadius: LABEL_H / 2,
    backgroundColor: "rgba(20,22,26,0.82)",
    justifyContent: "center",
    marginBottom: GAP,
    maxWidth: 200,
  },
  labelText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  badge: {
    width: PIN_ICON,
    height: PIN_ICON,
    borderRadius: PIN_ICON / 2,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(20,22,26,0.5)",
  },
  stem: { width: 2, height: STEM, backgroundColor: "rgba(20,22,26,0.7)" },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.danger, borderWidth: 1.5, borderColor: "#FFFFFF" },
});
