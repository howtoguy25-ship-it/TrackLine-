import data from './spec.json';
export type Item = { id: string; name: string; price: number; blurb: string; about: string; group: string; model: string; color: string; image: string; options: { name: string; values: string[] }[]; specs: string[] };
export type Spec = {
  name: string; tagline: string; currency: string; collection: string; category: string; endpoint?: string;
  design: { palette: { bg: string; ink: string; surface: string; accent: string; flood: string }; radius: number };
  hero: { title: string; body: string; cta: string }; subject: { model: string; color: string };
  products: Item[]; about: { title: string; body: string }; faq: { q: string; a: string }[]; modules: string[]; habits: string[];
  contact: { email: string; phone: string; address: string; hours: string; instagram: string }; extras: { favourites: boolean; search: boolean };
};
// The live preview passes its spec in; the shipped app reads spec.json.
export const spec: Spec = ((globalThis as any).__APP_SPEC__ as Spec) ?? (data as unknown as Spec);
export const isPreview = !!(globalThis as any).__APP_SPEC__;
const SYMBOL: Record<string, string> = { USD: '$', AUD: 'A$', GBP: '£', EUR: '€', CAD: 'C$', NZD: 'NZ$' };
export const money = (n: number) => (n === 0 ? 'Free' : (SYMBOL[spec.currency] ?? '$') + (n % 1 ? n.toFixed(2) : String(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
