import type { SignStyle } from "@/speedLimits/resolveLimit";
import { SIDE_MARGIN, SPEED_PAIR_HEIGHT, SPEED_PAIR_WIDTH, SPEED_SIGN_GAP, SPEED_SIGN_REACH, SPEED_SIGN_SIZE, SPEEDOMETER_SIZE } from "@/nav/navControlsLayout";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { GAUGE_COLOURS, arcRadius, gaugeArcPath, gaugeFraction, gaugeTicks, gaugeTone } from "@/speed/gauge";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { shadow } from "@/theme/tokens";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Animated, Pressable, View } from "react-native";
import { Text } from "@/components/AppText";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SpeedLimitSign } from "@/components/SpeedLimitSign";

// Real, explicit request -- shown exactly once, ever, the first time the chime actually fires
// on this device, so a driver who's never seen this before understands what the buzz means.
// Persisted (not just a this-session flag) since "the first time it ever triggers" means
// exactly that, not "the first time per app launch."
const EXPLAINER_SEEN_KEY = "@trackline/speedChimeExplainerSeen";
const explainerText = (threshold: number) => `Speed reminder: you're ${threshold}+ km/h over the limit. Toggle off in Settings.`;
const EXPLAINER_VISIBLE_MS = 5000;

interface Props {
  speedKmh: number;
  /** A real limit (speedLimits/resolveLimit.ts), or null: then no sign at all, never a guess. */
  speedLimitKmh: number | null;
  /** Unit and sign shape for where the driver is (or the unit chosen in Settings). */
  unit?: "km/h" | "mph";
  signStyle?: SignStyle;
  /** While a school zone is in force: badge + "until 9:30 am" on the sign. */
  schoolZone?: { untilLabel: string | null } | null;
  /** Settings > Speedometer: warn this many km/h over the limit (school zones included). */
  thresholdKmh?: number;
  // Whether this should be on screen at all right now -- Home view only shows it while moving
  // above 3km/h or during navigation (MapScreen decides which; this component just fades
  // in/out on whatever it's told).
  visible: boolean;
  chimeEnabled: boolean;
  // Real, confirmed bug this fixes -- see the call site's own comment. Overrides the default
  // bottom-24 position so the caller can shift this dial up out from under NavBottomBar's own
  // real measured height whenever that bar is also on screen. undefined keeps the original
  // fixed offset (the Home, not-navigating view, where no such bar exists).
  bottom?: number;
  /** Tap the sign (or long-press the dial when there's no sign): report / confirm a limit or zone. */
  onPressSign?: () => void;
  /** Settings > Speedometer > Speed limit: whether the sign is drawn right now (the chime doesn't depend on it). */
  showLimit?: boolean;
}

const CHIME_TRIGGER_OVER_KMH = 3;
const CHIME_COOLDOWN_MS = 30_000;

/** Real, explicit request -- bottom-left floating live speed + posted speed-limit sign, shown on
 *  the Home map view (not just during active navigation the way the old nav-card-embedded
 *  CurrentSpeedDial/SpeedLimitSign pair was). White at/under the limit, amber 1-5 km/h over, red
 *  with a gentle pulse 6+ km/h over -- plus an optional soft chime (real, synthesized two-tone
 *  WAV asset, not a placeholder) the first time the driver crosses 3+ km/h over, at most once
 *  every 30s. */
export function LiveSpeedometer({
  speedKmh,
  speedLimitKmh,
  unit = "km/h",
  signStyle = "ring",
  schoolZone = null,
  thresholdKmh = CHIME_TRIGGER_OVER_KMH,
  visible,
  chimeEnabled,
  bottom,
  onPressSign,
  showLimit = true,
}: Props) {
  const overBy = speedLimitKmh != null ? speedKmh - speedLimitKmh : 0;
  const shownSpeed = unit === "mph" ? Math.round(speedKmh / 1.609344) : Math.round(speedKmh);
  // The ring turns red once you're past the speeding-alert threshold.
  const isOverThreshold = speedLimitKmh != null && overBy >= thresholdKmh;
  const isRed = isOverThreshold;
  // Waze-match 4 §5: the gauge's arc -- teal, amber near the limit, red past the threshold.
  const tone = gaugeTone(speedKmh, speedLimitKmh, thresholdKmh);
  const arcColour = GAUGE_COLOURS[tone];
  const arc = gaugeArcPath(gaugeFraction(unit === "mph" ? speedKmh / 1.609344 : speedKmh, unit));
  const ticks = useMemo(() => gaugeTicks(DIAL_SIZE, unit), [unit]);

  const opacity = useState(() => new Animated.Value(visible ? 1 : 0))[0];
  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 350,
      useNativeDriver: true,
    }).start();
  }, [visible, opacity]);

  // One small bump when the speed first turns red, not a looping pulse: nothing on screen
  // loops except the Go now fill and Tracky's idle bob. With Reduce Motion on, no bump at all.
  const reduceMotion = useReduceMotion();
  const pulse = useState(() => new Animated.Value(1))[0];
  useEffect(() => {
    if (!isRed || reduceMotion) {
      pulse.setValue(1);
      return;
    }
    const bump = Animated.sequence([
      Animated.timing(pulse, { toValue: 1.08, duration: 120, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]);
    bump.start();
    return () => bump.stop();
  }, [isRed, pulse, reduceMotion]);

  const chimePlayer = useAudioPlayer(require("../../assets/sounds/speed_warning_chime.wav"));
  const lastChimeAtRef = useRef(0);
  // Real, confirmed bug this replaces: the old check only looked at the CURRENT overBy value, so
  // it kept re-firing every single time the 30s cooldown elapsed for as long as the driver
  // stayed over the limit -- a continuous 5-minute stretch over the limit chimed roughly 10
  // times, not once. wasOverRef makes this edge-triggered instead: it only counts as a new
  // "event" the moment overBy actually CROSSES up into over-limit, so staying over continuously
  // chimes exactly once per crossing, and the 30s cooldown below is now purely a safety cap
  // against GPS noise flickering right at the threshold (drop under, bounce back over, repeat).
  const wasOverRef = useRef(false);
  const [explainerVisible, setExplainerVisible] = useState(false);
  useEffect(() => {
    if (!chimeEnabled || speedLimitKmh == null) {
      wasOverRef.current = false;
      return;
    }
    const isOverNow = overBy >= thresholdKmh;
    if (isOverNow && !wasOverRef.current) {
      const now = Date.now();
      if (now - lastChimeAtRef.current >= CHIME_COOLDOWN_MS) {
        lastChimeAtRef.current = now;
        chimePlayer.seekTo(0).then(() => chimePlayer.play());
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        AsyncStorage.getItem(EXPLAINER_SEEN_KEY)
          .then((seen) => {
            if (seen) return;
            return AsyncStorage.setItem(EXPLAINER_SEEN_KEY, "true").then(() => {
              setExplainerVisible(true);
              setTimeout(() => setExplainerVisible(false), EXPLAINER_VISIBLE_MS);
            });
          })
          .catch(() => {});
      }
    }
    wasOverRef.current = isOverNow;
    // Only speedKmh/speedLimitKmh/chimeEnabled should re-trigger this -- chimePlayer/overBy are
    // derived every render and would otherwise fire the effect (and re-read the cooldown ref)
    // far more often than the real speed actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speedKmh, speedLimitKmh, chimeEnabled, thresholdKmh]);

  return (
    <Animated.View
      pointerEvents={onPressSign && visible ? "box-none" : "none"}
      style={[styles.wrap, { opacity }, bottom != null && { bottom }]}
      accessibilityLabel={`Current speed ${shownSpeed} ${unit === "mph" ? "miles" : "kilometers"} per hour`}
    >
      {/* Waze-match 4 §5: the gauge, bottom-left of the pair's box. */}
      <Pressable onLongPress={onPressSign} disabled={!onPressSign} accessibilityHint={onPressSign ? "Long press to report a speed limit or school zone" : undefined} style={styles.dialBox}>
        <Animated.View style={[styles.dial, { transform: [{ scale: pulse }] }]} testID="speedometer-dial">
          <Svg width={DIAL_SIZE} height={DIAL_SIZE} style={StyleSheet.absoluteFill} testID="speedometer-gauge">
            <Circle cx={DIAL_SIZE / 2} cy={DIAL_SIZE / 2} r={DIAL_SIZE / 2} fill={GAUGE_COLOURS.dial} />
            {/* The track the arc fills, then the arc itself. */}
            <Path d={gaugeArcPath(1)} stroke={GAUGE_COLOURS.track} strokeWidth={3} fill="none" strokeLinecap="round" />
            {arc ? <Path d={arc} stroke={arcColour} strokeWidth={3.5} fill="none" strokeLinecap="round" testID={`speedometer-arc-${tone}`} /> : null}
            {ticks.map((t) => (
              <Line key={t.value} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={t.major ? GAUGE_COLOURS.tickMajor : GAUGE_COLOURS.tick} strokeWidth={t.major ? 1.5 : 1} strokeLinecap="round" />
            ))}
          </Svg>
          <Text style={[styles.dialValue, isOverThreshold && { color: GAUGE_COLOURS.red }]} testID="speedometer-value">
            {shownSpeed}
          </Text>
          <Text style={styles.dialUnit}>{unit}</Text>
        </Animated.View>
      </Pressable>
      {/* The limit sign above-right of the gauge, its centre on the gauge's top-right corner. */}
      {speedLimitKmh != null && showLimit && (
        <Pressable onPress={onPressSign} disabled={!onPressSign} accessibilityRole={onPressSign ? "button" : undefined} accessibilityHint={onPressSign ? "Report a wrong limit or a school zone" : undefined} hitSlop={8} style={styles.signBox} testID="speedometer-limit">
          <View style={styles.signScale}>
            <SpeedLimitSign kmh={speedLimitKmh} unit={unit} signStyle={signStyle} schoolZone={schoolZone} />
          </View>
        </Pressable>
      )}
      {explainerVisible && (
        <Animated.View style={styles.explainerBubble}>
          <Text style={styles.explainerText}>{explainerText(thresholdKmh)}</Text>
        </Animated.View>
      )}
    </Animated.View>
  );
}

// Waze-match 4 §5: the gauge, a 72pt dark dial with a tick ring and a coloured arc (speed/gauge.ts),
// the speed bold, "km/h" under it; the 44pt sign above-right, overlapping its edge (sizes shared
// with the layout, nav/navControlsLayout.ts speedPairFrames).
export const DIAL_SIZE = SPEEDOMETER_SIZE;
export const SIGN_SIZE = SPEED_SIGN_SIZE;
export const SIGN_GAP = SPEED_SIGN_GAP;
/** The arc's radius (inside the dial's edge). */
export const ARC_RADIUS = arcRadius(SPEEDOMETER_SIZE);

const styles = StyleSheet.create({
  // The pair's box: the gauge at its bottom-left, the sign reaching SPEED_SIGN_REACH past the
  // gauge's top and right edges (its bottom edge is the gauge's, so `bottom` places the gauge).
  wrap: {
    position: "absolute",
    left: SIDE_MARGIN,
    bottom: 24,
    width: SPEED_PAIR_WIDTH,
    height: SPEED_PAIR_HEIGHT,
  },
  dialBox: { position: "absolute", left: 0, bottom: 0, width: DIAL_SIZE, height: DIAL_SIZE },
  signBox: { position: "absolute", left: DIAL_SIZE - SPEED_SIGN_REACH, top: 0, width: SIGN_SIZE, height: SIGN_SIZE, alignItems: "center", justifyContent: "center" },
  signScale: { transform: [{ scale: SIGN_SIZE / 64 }] },
  dial: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderRadius: DIAL_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    ...shadow.floating,
  },
  dialValue: {
    fontSize: 26,
    fontWeight: "800",
    lineHeight: 29,
    color: "#FFFFFF",
    marginTop: 4,
  },
  dialUnit: {
    fontSize: 10,
    fontWeight: "600",
    color: "#C9CCD1",
    marginTop: -3,
  },
  explainerBubble: {
    position: "absolute",
    left: 0,
    bottom: DIAL_SIZE + 14,
    maxWidth: 220,
    backgroundColor: "rgba(17, 24, 39, 0.92)",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  explainerText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
  },
});
