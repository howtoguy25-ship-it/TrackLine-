// Release gate add-on A: full-screen pages (Settings, Menu, Inbox, Help...) never stretch phone UI
// edge to edge on an iPad or a wide window. From READABLE_FROM_WIDTH up, the page sits in a
// centred column PAGE_MAX_WIDTH wide, on the page's own background. Phones are untouched.
import React from "react";
import { View, useWindowDimensions } from "react-native";
import { PAGE_MAX_WIDTH } from "@/layout/screenLayout";
import { useSettingsColours } from "@/components/settings/settingsScheme";

/** Narrower windows show the page as it is. */
export const READABLE_FROM_WIDTH = 760;

export function ReadableColumn({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const c = useSettingsColours();
  if (width < READABLE_FROM_WIDTH) return <>{children}</>;
  return (
    <View style={{ flex: 1, alignItems: "center", backgroundColor: c.page }} testID="readable-column">
      <View style={{ flex: 1, width: "100%", maxWidth: PAGE_MAX_WIDTH }}>{children}</View>
    </View>
  );
}

const wrapped = new WeakMap<React.ComponentType<never>, React.ComponentType<never>>();

/** The screen component inside a ReadableColumn (one wrapper per component, so it stays stable). */
export function readable<P extends object>(Screen: React.ComponentType<P>): React.ComponentType<P> {
  const hit = wrapped.get(Screen as React.ComponentType<never>);
  if (hit) return hit as unknown as React.ComponentType<P>;
  function Readable(props: P) {
    return (
      <ReadableColumn>
        <Screen {...props} />
      </ReadableColumn>
    );
  }
  Readable.displayName = `Readable(${Screen.displayName ?? Screen.name ?? "Screen"})`;
  wrapped.set(Screen as React.ComponentType<never>, Readable as React.ComponentType<never>);
  return Readable;
}
