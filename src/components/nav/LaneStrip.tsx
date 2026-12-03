import React from "react";
import { StyleSheet, View } from "react-native";
import { LaneArrow } from "@/components/nav/LaneArrow";
import type { Lane } from "@/nav/lanes";
import { BLUE, WHITE } from "@/theme/colors";

// One arrow per lane, left to right, inside the black instruction bar. Waze-match 4 §7: lanes for
// this route are white arrows (a little larger), the others grey -- straight on the bar's black,
// from the route's own lane guidance data (no tiles; they used to be white on go-blue tiles).

export const LANE_TILE = { valid: { fill: "transparent", arrow: WHITE }, other: { fill: "transparent", arrow: "#6B7079" } } as const;
/** Kept for anything still drawing the older blue tile. */
export const LANE_TILE_BLUE = BLUE;

// Memoised: it only redraws when the lanes change, not on every GPS fix that re-renders the card.
export const LaneStrip = React.memo(function LaneStrip({
  lanes,
  scale = 1,
  drivingSide = "right",
}: {
  lanes: Lane[] | null | undefined;
  scale?: number;
  drivingSide?: "left" | "right";
}) {
  // No lane data for this manoeuvre: no strip (the plain instruction says it all).
  if (!lanes || lanes.length === 0) return null;
  const base = 34 * scale;
  return (
    <View
      style={[styles.row, { gap: 5 * scale }]}
      accessibilityRole="image"
      accessibilityLabel={laneAccessibilityLabel(lanes)}
      testID="lane-strip"
    >
      {lanes.map((lane, i) => {
        const size = lane.valid ? (lane.active ? base * 1.12 : base * 1.04) : base;
        const tile = lane.valid ? LANE_TILE.valid : LANE_TILE.other;
        return (
          <View
            key={i}
            testID={lane.valid ? "lane-valid" : "lane-other"}
            style={[styles.tile, { width: size, height: size + 4 * scale, borderRadius: 9 * scale, backgroundColor: tile.fill }]}
          >
            <LaneArrow
              indications={lane.indications}
              highlight={lane.valid ? lane.validIndication ?? lane.indications[0] : undefined}
              color={tile.arrow}
              dimColor={lane.valid ? "rgba(255,255,255,0.4)" : tile.arrow}
              size={size * 0.72}
              drivingSide={drivingSide}
            />
          </View>
        );
      })}
    </View>
  );
});

/** "Lanes: 1 and 2 of 4" for screen readers. */
export function laneAccessibilityLabel(lanes: Lane[]): string {
  const valid = lanes.map((l, i) => (l.valid ? i + 1 : 0)).filter(Boolean);
  if (valid.length === 0) return `${lanes.length} lanes`;
  const list = valid.length === 1 ? String(valid[0]) : `${valid.slice(0, -1).join(", ")} and ${valid[valid.length - 1]}`;
  return `Use lane${valid.length > 1 ? "s" : ""} ${list} of ${lanes.length}, counting from the left`;
}

const styles = StyleSheet.create({
  // direction "ltr": the leftmost lane is always drawn on the left, even in an RTL language
  // (React Native would otherwise reverse a row in Arabic). Arrows are never mirrored.
  row: { flexDirection: "row", direction: "ltr", alignItems: "flex-end", justifyContent: "center", paddingTop: 8 },
  tile: { alignItems: "center", justifyContent: "center" },
});
