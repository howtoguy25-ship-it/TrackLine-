// The average-speed zone card (nav/averageSpeedZone.ts): at the top of the left column while you
// drive through a zone (nav/navControlsLayout.ts places it, as wide as the speed pair) -- your real
// average since the zone's start, the limit, a progress bar and the distance to go.
// Our own design: a dark card like the speedometer; the average green at or under the limit, red
// over it.
import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/AppText";
import { shadow } from "@/theme/tokens";
import type { AvgZoneView } from "@/nav/averageSpeedZone";

const OK = "#3DDC84";
const OVER = "#FF4D55";

export type ZoneUnit = "km/h" | "mph";

export function speedIn(kmh: number, unit: ZoneUnit): number {
  return unit === "mph" ? Math.round(kmh / 1.609344) : kmh;
}

export function zoneDistanceText(m: number, unit: ZoneUnit): string {
  if (unit === "mph") {
    const mi = m / 1609.344;
    return mi >= 0.1 ? `${mi >= 10 ? Math.round(mi) : mi.toFixed(1)} mi` : `${Math.round((m * 3.28084) / 50) * 50} ft`;
  }
  return m >= 1000 ? `${m >= 10_000 ? Math.round(m / 1000) : (m / 1000).toFixed(1)} km` : `${Math.round(m / 50) * 50} m`;
}

export function AverageSpeedZoneCard({ view, unit, style }: { view: AvgZoneView; unit: ZoneUnit; style?: object }) {
  const avg = view.averageKmh != null ? speedIn(view.averageKmh, unit) : null;
  const limit = view.limitKmh != null ? speedIn(view.limitKmh, unit) : null;
  const colour = view.averageKmh == null || view.limitKmh == null ? "#FFFFFF" : view.over ? OVER : OK;
  const label = view.finished ? "Zone done" : "Avg speed zone";
  const toGo = view.finished ? "Your average" : `${zoneDistanceText(view.remainingM, unit)} to go`;
  const a11y = `${label}. ${avg != null ? `Your average ${avg} ${unit}` : "Measuring your average"}${limit != null ? `, limit ${limit}` : ""}${view.finished ? "" : `, ${toGo}`}.`;
  return (
    <View style={[styles.card, style]} pointerEvents="none" accessible accessibilityLabel={a11y} testID="avg-zone-card">
      <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </Text>
      <View style={styles.row}>
        <Text style={[styles.avg, { color: colour }]} numberOfLines={1} testID="avg-zone-average">
          {avg != null ? avg : "–"}
          <Text style={styles.unit}> {unit}</Text>
        </Text>
        {limit != null && (
          <Text style={styles.limit} testID="avg-zone-limit">
            max {limit}
          </Text>
        )}
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(Math.min(1, Math.max(0, view.fraction)) * 100)}%`, backgroundColor: view.over ? OVER : OK }]} testID="avg-zone-progress" />
      </View>
      <Text style={styles.toGo} numberOfLines={1} testID="avg-zone-to-go">
        {toGo}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    backgroundColor: "#1C1D20",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 8,
    paddingVertical: 6,
    justifyContent: "space-between",
    ...shadow.floating,
  },
  label: { color: "#C9CCD1", fontSize: 10, fontWeight: "700", textTransform: "uppercase" },
  row: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 4 },
  avg: { fontSize: 20, fontWeight: "800", lineHeight: 23, flexShrink: 1 },
  unit: { fontSize: 10, fontWeight: "600", color: "#C9CCD1" },
  limit: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  track: { height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.16)", overflow: "hidden" },
  fill: { height: 5, borderRadius: 3 },
  toGo: { color: "#C9CCD1", fontSize: 10, fontWeight: "600" },
});
