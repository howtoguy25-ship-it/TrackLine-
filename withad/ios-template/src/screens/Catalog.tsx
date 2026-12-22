import { useNavigation, useRoute } from '@react-navigation/native';
import { useLayoutEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, Text, TextInput, View } from 'react-native';
import { deliver, useStore } from '../store';
import { money, spec } from '../spec';
import { C, R } from '../theme';
import { Art, Button, Chip, Empty, Field, H, Icon, P, Page, Press, st, success } from '../ui';

export function CartButton() {
  const nav = useNavigation<any>(), n = useStore().s.cart.reduce((a, l) => a + l.qty, 0);
  return <Press label={`Cart, ${n} items`} onPress={() => nav.navigate('Cart')} style={{ padding: 8, flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="bag-outline" size={24} />{n > 0 && <Text style={{ color: C.ink, fontWeight: '700' }}>{n}</Text>}</Press>;
}

export function Catalog() {
  const nav = useNavigation<any>(), { s, set } = useStore(), [q, setQ] = useState(''), [g, setG] = useState('All');
  const groups = useMemo(() => ['All', ...new Set(spec.products.map((p) => p.group)), ...(spec.extras.favourites ? ['Saved'] : [])], []);
  const list = spec.products.filter((p) => (g === 'All' || (g === 'Saved' ? s.favs.includes(p.id) : p.group === g)) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const fav = (id: string) => set((o) => ({ favs: o.favs.includes(id) ? o.favs.filter((x) => x !== id) : [...o.favs, id] }));
  return (
    <FlatList data={list} keyExtractor={(p) => p.id} numColumns={2} style={{ backgroundColor: C.bg }} contentInsetAdjustmentBehavior="automatic" keyboardDismissMode="on-drag" columnWrapperStyle={{ gap: 14 }} contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 40 }}
      ListHeaderComponent={<View style={{ gap: 14 }}>
        <View style={[st.input, st.row, { paddingVertical: 0 }]}><Icon name="search" size={19} color={C.mute} /><TextInput accessibilityLabel="Search" value={q} onChangeText={setQ} placeholder="Search" placeholderTextColor={C.mute} style={{ flex: 1, fontSize: 17, color: C.ink, height: 52, outlineWidth: 0 } as any} /></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{groups.map((x) => <Chip key={x} title={x} on={x === g} onPress={() => setG(x)} />)}</ScrollView></View>}
      ListEmptyComponent={<Empty icon={g === 'Saved' ? 'heart-outline' : 'search'} title={g === 'Saved' ? 'Nothing saved yet' : 'No matches'} body={g === 'Saved' ? 'Tap the heart on anything you like.' : 'Try a shorter word.'} />}
      renderItem={({ item }) => <View style={{ flex: 1, maxWidth: '50%' }}><Press label={`${item.name}, ${money(item.price)}`} onPress={() => nav.navigate('Item', { id: item.id })}><Art item={item} height={176} /><Text numberOfLines={1} style={{ color: C.ink, fontSize: 16, fontWeight: '600', marginTop: 10 }}>{item.name}</Text><Text style={{ color: C.mute, fontSize: 15, marginTop: 2 }}>{money(item.price)}</Text></Press>
        {spec.extras.favourites && <View style={{ position: 'absolute', top: 4, right: 4 }}><Press label={`Save ${item.name}`} onPress={() => fav(item.id)} style={{ padding: 10 }}><Icon name={s.favs.includes(item.id) ? 'heart' : 'heart-outline'} color={s.favs.includes(item.id) ? C.accent : C.ink} /></Press></View>}</View>} />
  );
}

export function ItemScreen() {
  const nav = useNavigation<any>(), id = useRoute<any>().params?.id, item = spec.products.find((p) => p.id === id) ?? spec.products[0], { set } = useStore();
  const [opt, setOpt] = useState<Record<string, string>>(() => Object.fromEntries(item.options.map((o) => [o.name, o.values[0]]))), [qty, setQty] = useState(1);
  useLayoutEffect(() => nav.setOptions({ title: item.name }), [nav, item]);
  const add = () => { const opts = Object.entries(opt).map(([k, v]) => `${k}: ${v}`).join(', '); set((o) => { const i = o.cart.findIndex((l) => l.id === item.id && l.opts === opts); return { cart: i < 0 ? [...o.cart, { id: item.id, qty, opts }] : o.cart.map((l, k) => (k === i ? { ...l, qty: l.qty + qty } : l)) }; }); success(); nav.navigate('Cart'); };
  return <Page><Art item={item} height={330} /><View style={{ gap: 6 }}><H>{item.name}</H><P size={20}>{money(item.price)}</P></View>{!!item.blurb && <P>{item.blurb}</P>}
    {item.options.map((o) => <View key={o.name} style={{ gap: 10 }}><P mute size={15}>{o.name}</P><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{o.values.map((v) => <Chip key={v} title={v} on={opt[o.name] === v} onPress={() => setOpt({ ...opt, [o.name]: v })} />)}</View></View>)}
    <Stepper n={qty} set={setQty} /><Button title="Add to cart" onPress={add} />
    {!!item.about && <P>{item.about}</P>}{item.specs.map((x) => <View key={x} style={st.row}><Icon name="checkmark" size={18} color={C.mute} /><P mute>{x}</P></View>)}</Page>;
}
const Stepper = ({ n, set, min = 1 }: { n: number; set: (n: number) => void; min?: number }) => <View style={[st.row, { gap: 4 }]}><Press label="One less" onPress={() => set(Math.max(min, n - 1))} style={{ padding: 9 }}><Icon name="remove-circle-outline" size={28} /></Press><Text style={{ color: C.ink, fontSize: 18, fontWeight: '600', minWidth: 26, textAlign: 'center' }}>{n}</Text><Press label="One more" onPress={() => set(Math.min(99, n + 1))} style={{ padding: 9 }}><Icon name="add-circle-outline" size={28} /></Press></View>;

export function Cart() {
  const { s, set } = useStore(), nav = useNavigation<any>(), [f, setF] = useState({ ...s.me, address: '' }), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState('');
  const lines = s.cart.map((l) => ({ l, p: spec.products.find((p) => p.id === l.id)! })).filter((x) => x.p), total = lines.reduce((a, { l, p }) => a + p.price * l.qty, 0);
  const change = (i: number, qty: number) => set((o) => ({ cart: qty < 1 ? o.cart.filter((_, k) => k !== i) : o.cart.map((l, k) => (k === i ? { ...l, qty } : l)) }));
  const send = async () => { if (!f.name.trim() || !/^\S+@\S+\.\S+$/.test(f.email)) return setMsg('Add your name and email first.'); setBusy(true); setMsg(''); try { const r = await deliver('order', f, s.cart); set(() => ({ cart: [], me: { name: f.name, email: f.email } })); success(); setDone(r === 'preview' ? 'This is a preview, so nothing was sent.' : r === 'mail' ? 'Press send in Mail to finish your order.' : 'We will email you to confirm payment and delivery.'); } catch (e) { setMsg((e as Error).message); } setBusy(false); };
  if (done) return <Page><Empty icon="checkmark-circle-outline" title="Order placed" body={done} /><Button title="Done" onPress={() => nav.goBack()} /></Page>;
  if (!lines.length) return <Page><Empty icon="bag-outline" title="Your cart is empty" body="Things you add will show up here." /></Page>;
  return <Page>{lines.map(({ l, p }, i) => <View key={i} style={st.row}><View style={{ width: 84 }}><Art item={p} height={84} /></View><View style={{ flex: 1 }}><Text style={{ color: C.ink, fontSize: 17, fontWeight: '600' }}>{p.name}</Text>{!!l.opts && <Text style={{ color: C.mute, fontSize: 14 }}>{l.opts}</Text>}<Stepper n={l.qty} min={0} set={(n) => change(i, n)} /></View><P>{money(p.price * l.qty)}</P></View>)}
    <View style={[st.row, { justifyContent: 'space-between', borderTopWidth: 1, borderColor: C.line, paddingTop: 16 }]}><P>Total</P><H size={24}>{money(total)}</H></View>
    <Field label="Your name" value={f.name} onChangeText={(name) => setF({ ...f, name })} autoComplete="name" /><Field label="Email" value={f.email} onChangeText={(email) => setF({ ...f, email })} keyboardType="email-address" autoCapitalize="none" autoComplete="email" /><Field label="Delivery address" value={f.address} onChangeText={(address) => setF({ ...f, address })} autoComplete="street-address" />
    {!!msg && <P>{msg}</P>}<Button title={busy ? 'Sending' : 'Place order'} onPress={send} disabled={busy} /></Page>;
}

export function Home() {
  const nav = useNavigation<any>(), shop = spec.modules.includes('catalog'), book = spec.modules.includes('booking');
  return <Page><View style={{ backgroundColor: C.flood, borderRadius: R + 8, overflow: 'hidden' }}><Art model={spec.subject.model} height={270} ground={C.flood} /><View style={{ padding: 22, paddingTop: 0, gap: 8 }}><H size={34} color={C.onFlood}>{spec.hero.title}</H><Text style={{ color: C.onFlood, fontSize: 17, lineHeight: 24 }}>{spec.hero.body}</Text></View></View>
    {shop && <Button title={spec.hero.cta} onPress={() => nav.navigate('catalogTab')} />}{book && <Button kind={shop ? 'soft' : 'solid'} title="Book a time" onPress={() => nav.navigate('bookingTab')} />}
    {shop && <View style={{ gap: 14 }}><H size={24}>Popular</H><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>{spec.products.slice(0, 6).map((p) => <Press key={p.id} label={p.name} onPress={() => nav.navigate('Item', { id: p.id })} style={{ width: 164 }}><Art item={p} height={164} /><Text numberOfLines={1} style={{ color: C.ink, fontSize: 16, fontWeight: '600', marginTop: 8 }}>{p.name}</Text><Text style={{ color: C.mute, fontSize: 15 }}>{money(p.price)}</Text></Press>)}</ScrollView></View>}
    <View style={{ gap: 8 }}><H size={24}>{spec.about.title}</H>{spec.about.body.split('\n\n').map((t, i) => <P key={i} mute>{t}</P>)}</View></Page>;
}
