// App state, saved on the phone so it is still there next time.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Linking } from 'react-native';
import { isPreview, spec } from './spec';

export type Line = { id: string; qty: number; opts: string };
export type Habit = { id: string; name: string; days: string[] };
export type Entry = { id: string; at: number; title: string; text: string };
export type Booking = { id: string; service: string; day: string; time: string; name: string };
type State = { cart: Line[]; favs: string[]; habits: Habit[]; entries: Entry[]; bookings: Booking[]; focus: Record<string, number>; me: { name: string; email: string } };
const KEY = 'state:v1';
const first: State = { cart: [], favs: [], habits: spec.habits.map((name, i) => ({ id: 'h' + i, name, days: [] })), entries: [], bookings: [], focus: {}, me: { name: '', email: '' } };
const Ctx = createContext<{ s: State; set: (f: (s: State) => Partial<State>) => void; ready: boolean }>({ s: first, set: () => {}, ready: false });

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState(first), [ready, setReady] = useState(false);
  useEffect(() => { if (isPreview) { setReady(true); return; } AsyncStorage.getItem(KEY).then((v) => { if (v) setS({ ...first, ...JSON.parse(v) }); }).catch(() => {}).finally(() => setReady(true)); }, []);
  useEffect(() => { if (ready && !isPreview) AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {}); }, [s, ready]);
  const set = useCallback((f: (s: State) => Partial<State>) => setS((o) => ({ ...o, ...f(o) })), []);
  const v = useMemo(() => ({ s, set, ready }), [s, set, ready]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useStore = () => useContext(Ctx);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export function streak(days: string[]) { const has = new Set(days); let d = new Date(), n = 0; if (!has.has(dayKey(d))) d = addDays(d, -1); while (has.has(dayKey(d))) { n++; d = addDays(d, -1); } return n; }

// Orders, bookings and messages: to the owner's inbox when the app is hosted, otherwise through the Mail app.
export async function deliver(type: 'order' | 'booking' | 'message', data: Record<string, string>, items?: Line[]): Promise<'sent' | 'mail' | 'preview'> {
  if (isPreview) return 'preview';
  if (spec.endpoint) {
    const r = await fetch(spec.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type, data, items }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'That did not go through. Please try again.');
    if (j.url) await Linking.openURL(j.url); return 'sent';
  }
  if (!spec.contact.email) throw new Error('This app has no contact email set up yet.');
  const lines = Object.entries(data).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  if (items) lines.push('', ...items.map((l) => `${l.qty} x ${spec.products.find((p) => p.id === l.id)?.name}${l.opts ? ` (${l.opts})` : ''}`));
  await Linking.openURL(`mailto:${spec.contact.email}?subject=${encodeURIComponent(`${spec.name}: new ${type}`)}&body=${encodeURIComponent(lines.join('\n'))}`);
  return 'mail';
}
