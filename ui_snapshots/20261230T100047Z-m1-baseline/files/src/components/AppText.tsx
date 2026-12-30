import React from "react";
import {
  Text as RNText,
  TextInput as RNTextInput,
  StyleSheet,
  type StyleProp,
  type TextProps,
  type TextInputProps,
  type TextStyle,
} from "react-native";
import { isRubikReady, rubikFamilyForWeight } from "@/theme/typography";
import { SurfaceSchemeContext, darkText, darkTextOverrides } from "@/components/ui/surfaceScheme";

// Drop-in replacements for React Native's Text and TextInput that render in Rubik.
//
// Every screen imports Text/TextInput from here instead of from "react-native"; nothing else
// about how they're used changes. The wrapper reads the fontWeight a style asks for, picks the
// Rubik file that really is that weight (see theme/typography.ts), and then clears fontWeight so
// neither platform tries to embolden an already-bold face.
//
// A style that names its own fontFamily is left exactly as written.

function withRubik<T extends TextStyle>(style: StyleProp<T>): StyleProp<T> {
  if (!isRubikReady()) return style;
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (flat.fontFamily) return style;
  const rubik = { fontFamily: rubikFamilyForWeight(flat.fontWeight), fontWeight: "normal" } as unknown as T;
  return [style, rubik];
}

/** Inside a dark SurfaceScheme, light-theme text colours become their dark-theme ones. */
function withScheme<T extends TextStyle>(style: StyleProp<T>, dark: boolean): StyleProp<T> {
  if (!dark) return style;
  const extra = darkTextOverrides(StyleSheet.flatten(style) as Record<string, unknown>);
  return extra ? [style, extra as T] : style;
}

// Release gate §2 (largest Dynamic Type): text grows with the phone's text size, up to a cap.
// Map, sheets and the driving screen sit in fixed places over the map, so they stop at 1.3x;
// list pages (Settings, Menu, Licences...) reflow and wrap, so they go to 2x (TextScaleCap).
export const MAP_TEXT_SCALE = 1.3;
export const LIST_TEXT_SCALE = 2;
const TextScaleContext = React.createContext<number>(MAP_TEXT_SCALE);
export function TextScaleCap({ max, children }: { max: number; children: React.ReactNode }) {
  return <TextScaleContext.Provider value={max}>{children}</TextScaleContext.Provider>;
}

// Add-on A, Driving mode: the driving screen's text drawn this much bigger (tablets and phones
// mounted further from the driver). 1 = normal.
const TextBoostContext = React.createContext<number>(1);
export function TextBoost({ factor, children }: { factor: number; children: React.ReactNode }) {
  return <TextBoostContext.Provider value={factor}>{children}</TextBoostContext.Provider>;
}
function withBoost<T extends TextStyle>(style: StyleProp<T>, boost: number): StyleProp<T> {
  if (boost === 1) return style;
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const extra: TextStyle = { fontSize: (flat.fontSize ?? 14) * boost };
  if (typeof flat.lineHeight === "number") extra.lineHeight = flat.lineHeight * boost;
  return [style, extra as T];
}

export const Text = React.forwardRef<RNText, TextProps>(function Text({ style, maxFontSizeMultiplier, ...rest }, ref) {
  const dark = React.useContext(SurfaceSchemeContext) === "dark";
  const cap = React.useContext(TextScaleContext);
  const boost = React.useContext(TextBoostContext);
  return <RNText ref={ref} {...rest} maxFontSizeMultiplier={maxFontSizeMultiplier ?? cap} style={withBoost(withScheme(withRubik(style), dark), boost)} />;
});
// Lets `Text` keep working as a TYPE too (useRef<Text>), exactly as the React Native export does.
// eslint-disable-next-line @typescript-eslint/no-redeclare
export type Text = RNText;

export const TextInput = React.forwardRef<RNTextInput, TextInputProps>(function TextInput(
  { style, placeholderTextColor, maxFontSizeMultiplier, ...rest },
  ref
) {
  const dark = React.useContext(SurfaceSchemeContext) === "dark";
  const cap = React.useContext(TextScaleContext);
  return (
    <RNTextInput
      ref={ref}
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? cap}
      placeholderTextColor={dark ? (darkText(placeholderTextColor) as string | undefined) : placeholderTextColor}
      style={withScheme(withRubik(style), dark)}
    />
  );
});
// eslint-disable-next-line @typescript-eslint/no-redeclare
export type TextInput = RNTextInput;
