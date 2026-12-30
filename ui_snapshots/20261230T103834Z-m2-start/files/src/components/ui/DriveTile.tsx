import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/AppText";
import { Icon, type IconName } from "@/components/ui/Icon";
import { PressableScale } from "@/components/ui/PressableScale";
import { DRIVE_TILE, WHITE, type DriveTileKind } from "@/theme/colors";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";

// A round, coloured action tile with its label underneath, for the in-drive sheets (quick
// actions in the ETA sheet, categories in Search along route): big, high-contrast targets a
// driver can hit at a glance. Our own palette and line icons (theme/colors.ts DRIVE_TILE).

export const DRIVE_TILE_SIZE = 56;

/** Waze-match 4 §8: a lighter shade of a tile colour, for the top of its gradient disc. */
export function lighten(hex: string, amount = 0.32): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) + (255 - ((n >> shift) & 255)) * amount);
  return `#${[16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

export function DriveTile({
  kind,
  icon,
  label,
  selected,
  onPress,
  testID,
  accessibilityLabel,
  gradient = false,
}: {
  /** Waze-match 4 §8: a two-tone gradient disc (our own colours), light top-left to the colour. */
  gradient?: boolean;
  kind: DriveTileKind;
  icon: IconName;
  label: string;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const c = DRIVE_TILE[kind];
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={selected != null ? { selected } : undefined}
      style={styles.wrap}
      testID={testID}
    >
      <View style={[styles.disc, { backgroundColor: gradient ? "transparent" : c.fill }, selected && styles.selected]} testID={gradient && testID ? `${testID}-gradient` : undefined}>
        {gradient ? (
          <Svg width={DRIVE_TILE_SIZE} height={DRIVE_TILE_SIZE} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id={`g-${kind}`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={lighten(c.fill)} />
                <Stop offset="1" stopColor={c.fill} />
              </LinearGradient>
            </Defs>
            <Circle cx={DRIVE_TILE_SIZE / 2} cy={DRIVE_TILE_SIZE / 2} r={DRIVE_TILE_SIZE / 2} fill={`url(#g-${kind})`} />
          </Svg>
        ) : null}
        <Icon name={icon} size={26} color={c.glyph} />
      </View>
      <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", minWidth: 64, gap: 6 },
  disc: { width: DRIVE_TILE_SIZE, height: DRIVE_TILE_SIZE, borderRadius: DRIVE_TILE_SIZE / 2, alignItems: "center", justifyContent: "center" },
  // A white ring marks the chosen category (on the dark sheet).
  selected: { borderWidth: 3, borderColor: WHITE },
  label: { fontSize: 13, fontWeight: "600", color: WHITE },
  labelSelected: { fontWeight: "800" },
});
