import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { ReactNode, useRef } from 'react';
import { Animated, Image, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { ART } from './art';
import { Item } from './spec';
import { C, mix, R } from './theme';

export const tap = () => { if (Platform.OS === 'ios') Haptics.selectionAsync().catch(() => {}); };
export const success = () => { if (Platform.OS === 'ios') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); };
export type IconName = keyof typeof Ionicons.glyphMap;
export const Icon = ({ name, size = 22, color = C.ink }: { name: IconName; size?: number; color?: string }) => <Ionicons name={name} size={size} color={color} />;

export function Press({ children, onPress, style, label, disabled }: { children: ReactNode; onPress: () => void; style?: StyleProp<ViewStyle>; label?: string; disabled?: boolean }) {
  const v = useRef(new Animated.Value(1)).current, to = (toValue: number) => Animated.spring(v, { toValue, useNativeDriver: Platform.OS !== 'web', speed: 40, bounciness: 4 }).start();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPressIn={() => to(0.97)} onPressOut={() => to(1)} onPress={() => { tap(); onPress(); }}><Animated.View style={[style, { transform: [{ scale: v }], opacity: disabled ? 0.45 : 1 }]}>{children}</Animated.View></Pressable>;
}
export const Button = ({ title, onPress, kind = 'solid', disabled }: { title: string; onPress: () => void; kind?: 'solid' | 'soft'; disabled?: boolean }) => (
  <Press onPress={onPress} label={title} disabled={disabled} style={[st.btn, { backgroundColor: kind === 'solid' ? C.accent : C.surface }]}><Text style={[st.btnT, { color: kind === 'solid' ? C.onAccent : C.ink }]}>{title}</Text></Press>
);
export const Page = ({ children, pad = true }: { children: ReactNode; pad?: boolean }) => <ScrollView style={{ backgroundColor: C.bg }} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: pad ? 20 : 0, paddingBottom: 48, gap: 18 }}>{children}</ScrollView>;
export const H = ({ children, size = 30, color = C.ink }: { children: ReactNode; size?: number; color?: string }) => <Text style={{ fontSize: size, lineHeight: size * 1.12, fontWeight: '700', letterSpacing: -size * 0.02, color }}>{children}</Text>;
export const P = ({ children, mute, size = 17 }: { children: ReactNode; mute?: boolean; size?: number }) => <Text style={{ fontSize: size, lineHeight: size * 1.42, color: mute ? C.mute : C.ink }}>{children}</Text>;
export const Chip = ({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) => <Press onPress={onPress} label={title} style={[st.chip, { backgroundColor: on ? C.ink : C.surface }]}><Text style={{ color: on ? C.bg : C.ink, fontSize: 15, fontWeight: '600' }}>{title}</Text></Press>;
export const Field = (p: TextInputProps & { label: string }) => <View style={{ gap: 7 }}><Text style={{ color: C.mute, fontSize: 14, fontWeight: '600' }}>{p.label}</Text><TextInput accessibilityLabel={p.label} placeholderTextColor={C.mute} {...p} style={[st.input, p.multiline && { height: 130, textAlignVertical: 'top' }]} /></View>;
export const Empty = ({ icon, title, body }: { icon: IconName; title: string; body: string }) => <View style={{ alignItems: 'center', paddingVertical: 64, gap: 10 }}><Icon name={icon} size={38} color={C.mute} /><H size={21}>{title}</H><Text style={{ color: C.mute, fontSize: 16, textAlign: 'center', maxWidth: 270 }}>{body}</Text></View>;
export function Art({ item, model, height, ground }: { item?: Item; model?: string; height: number; ground?: string }) {
  const src = item?.image ? ART['img:' + item.id] ?? { uri: item.image } : ART[item?.model ?? model ?? 'form'];
  return <View style={{ height, borderRadius: R, overflow: 'hidden', backgroundColor: ground ?? (item && !item.image ? mix(C.surface, item.color, 0.16) : C.surface), alignItems: 'center', justifyContent: 'center' }}><Image source={src} resizeMode={item?.image ? 'cover' : 'contain'} style={item?.image ? { width: '100%', height } : { width: height * 0.94, height: height * 0.94 }} accessibilityLabel={item?.name} /></View>;
}
export const st = StyleSheet.create({
  btn: { minHeight: 54, borderRadius: R, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 }, btnT: { fontSize: 17, fontWeight: '600' },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center' },
  input: { minHeight: 52, borderRadius: R, backgroundColor: C.surface, paddingHorizontal: 16, paddingVertical: 14, fontSize: 17, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
