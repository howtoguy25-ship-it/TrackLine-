import React, { useEffect, useState } from "react";
import { useLatest } from "@/hooks/useLatest";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Animated, StyleSheet } from "react-native";
import { Text } from "@/components/AppText";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, shadow, spacing } from "@/theme/tokens";

interface Props {
  visible: boolean;
  message: string;
  onDismiss: () => void;
}

/**
 * How far up the banner slides to be fully off screen: its own top offset plus its height, plus
 * a margin for the shadow. Root cause of the red strip at the top of every screen in the
 * simulator recording: it slid a fixed 120 pt, but it starts 59 pt down (safe area + 12) and is
 * ~68 pt tall, so its bottom 7 pt stayed on screen, red, over the status bar.
 */
export function bannerHiddenOffset(top: number, height: number): number {
  return -(top + height + 24);
}

export function AlertBanner({ visible, message, onDismiss }: Props) {
  const insets = useSafeAreaInsets();
  const top = insets.top + spacing.md;
  const [height, setHeight] = useState(120);
  const [mounted, setMounted] = useState(visible);
  const translateY = useState(() => new Animated.Value(bannerHiddenOffset(top, 120)))[0];
  const onDismissRef = useLatest(onDismiss);

  useEffect(() => {
    Animated.spring(translateY, {
      toValue: visible ? 0 : bannerHiddenOffset(top, height),
      useNativeDriver: true,
      bounciness: 6,
    }).start(({ finished }) => {
      // Gone means gone: nothing left drawn (or read out by VoiceOver) once it's slid away.
      if (finished) setMounted(visible);
    });

    if (visible) {
      const timer = setTimeout(() => onDismissRef.current(), 6000);
      return () => clearTimeout(timer);
    }
  }, [visible, translateY, onDismissRef, top, height]);

  // Drawn while showing, and while sliding away; nothing at all once it's gone.
  if (!mounted && !visible) return null;
  return (
    <Animated.View
      style={[styles.banner, { top, transform: [{ translateY }] }]}
      pointerEvents={visible ? "auto" : "none"}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      testID="alert-banner"
    >
      <Icon name="ambulance" size={22} color="#FFFFFF" />
      <Text style={styles.text}>{message}</Text>
      <Button
        variant="ghost"
        icon="close"
        iconColor="#FFFFFF"
        onPress={onDismiss}
        accessibilityLabel="Close"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    backgroundColor: colors.danger,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 2,
    ...shadow.high,
  },
  text: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 15,
    flex: 1,
  },
});
