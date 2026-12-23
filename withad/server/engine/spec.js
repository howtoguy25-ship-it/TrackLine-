// The spec is the single description of a build. Whatever wrote it (the planner, the built-in
// composer or the owner's own edits), normalizeSpec() is the gate it must pass before anything renders.
import { isPhoto, placeFor } from './places.js';
import { PALETTES, PALETTE_KEYS, FONT_KEYS, DIRECTIONS, HEX, contrast, readable, mix, isDark, onColor } from './design.js';
import { PACKS, APP_WORDS } from './packs.js';

export const MODELS = ['watch', 'bottle', 'jar', 'candle', 'can', 'cup', 'ring', 'headphones', 'speaker', 'phone', 'lamp', 'chair', 'shoe', 'bag', 'burger', 'plant', 'dumbbell', 'house', 'camera', 'book', 'tee', 'form', 'barber', 'toolbox', 'bust', 'croissant', 'cake'];
export const PAGES = ['about', 'contact', 'booking', 'faq', 'gallery'];
export const APP_MODULES = ['catalog', 'booking', 'habits', 'journal', 'timer', 'contact'];
export const CURRENCIES = { USD: '$', AUD: 'A$', GBP: '£', EUR: '€', CAD: 'C$', NZD: 'NZ$' };
export const LIMITS = { products: 40, chapters: 6, faq: 12, features: 6 };

const str = (v, max, d = '') => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max) : ''; return s || d; };
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const pick = (v, list, d) => (list.includes(v) ? v : d);
export const slugify = (s, d = 'item') => String(s).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '') || d;
const color = (v, d) => (HEX.test(v || '') ? v.toLowerCase() : d);
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i;

export function fixPalette(p, d = PALETTES.studio) {
  const o = {}; for (const k of ['bg', 'ink', 'surface', 'accent', 'flood']) o[k] = color(p?.[k], d[k]);
  // Text must be readable whatever colours were asked for.
  if (contrast(o.bg, o.ink) < 7) o.ink = readable(o.ink, o.bg, 7);
  if (contrast(o.surface, o.ink) < 4.5) o.surface = mix(o.bg, o.ink, isDark(o.bg) ? 0.1 : 0.08);
  if (contrast(o.bg, o.accent) < 2.2) o.accent = readable(o.accent, o.bg, 3);
  return o;
}

export function normalizeSpec(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const kind = pick(s.kind, ['store', 'site', 'app'], 'store'), pack = PACKS[s.category] || PACKS.studio;
  const used = new Set();
  const products = arr(s.products, LIMITS.products).map((p) => {
    const name = str(p?.name, 60); if (!name) return null;
    let id = slugify(p.id || name); for (let n = 2; used.has(id); n++) id = `${slugify(p.id || name).slice(0, 44)}-${n}`; used.add(id);
    const price = Number(p.price);
    return { id, name, price: Number.isFinite(price) ? Math.min(9_999_999, Math.max(0, Math.round(price * 100) / 100)) : 0, blurb: str(p.blurb, 160), about: str(p.about, 900), group: str(p.group, 30, pack.label), model: pick(p.model, MODELS, pack.model), color: color(p.color, pack.color),
      image: isPhoto(p.image) ? p.image : '', payLink: /^https:\/\/[^\s"'<>]{4,300}$/.test(p.payLink || '') ? p.payLink : '',
      options: arr(p.options, 3).map((o) => ({ name: str(o?.name, 24), values: [...new Set(arr(o?.values, 12).map((v) => str(String(v ?? ''), 24)).filter(Boolean))] })).filter((o) => o.name && o.values.length > 1), specs: arr(p.specs, 8).map((x) => str(x, 80)).filter(Boolean) };
  }).filter(Boolean);
  const pal = fixPalette(s.design?.palette, PALETTES[pack.palettes[0]]);
  const text = (o, a, b) => ({ title: str(o?.title, a), body: str(o?.body, b) });
  const pages = [...new Set(['about', 'contact', ...arr(s.pages, 8)])].filter((p) => PAGES.includes(p));
  const email = str(s.contact?.email, 120), out = {
    v: 1, kind, motion: kind !== 'app' && !!s.motion, category: PACKS[s.category] ? s.category : 'studio',
    name: str(s.name, 40, pack.names[0]), tagline: str(s.tagline, 110, pack.tag),
    currency: pick(s.currency, Object.keys(CURRENCIES), 'USD'),
    design: { palette: pal, font: pick(s.design?.font, FONT_KEYS, pack.font), direction: pick(s.design?.direction, DIRECTIONS, pack.dir), radius: Math.min(28, Math.max(0, Number(s.design?.radius ?? 4) || 0)) },
    hero: { title: str(s.hero?.title, 90, pack.hero), body: str(s.hero?.body, 220, pack.tag), cta: str(s.hero?.cta, 32, pack.cta) },
    subject: { model: pick(s.subject?.model, MODELS, pack.model), color: color(s.subject?.color, pack.color) },
    place: s.place === undefined ? placeFor(PACKS[s.category] ? s.category : 'studio') : isPhoto(s.place) ? s.place : '',
    chapters: arr(s.chapters, 4).map((c) => text(c, 60, 200)).filter((c) => c.title),
    collection: str(s.collection, 24, kind === 'site' ? pack.siteLabel || 'Services' : pack.label), products,
    features: arr(s.features, LIMITS.features).map((f) => text(f, 60, 200)).filter((f) => f.title),
    about: text(s.about, 90, 1600), faq: arr(s.faq, LIMITS.faq).map((q) => ({ q: str(q?.q, 140), a: str(q?.a, 600) })).filter((q) => q.q && q.a),
    contact: { email: EMAIL.test(email) ? email : '', phone: str(s.contact?.phone, 30).replace(/[^\d+()\-\s]/g, ''), address: str(s.contact?.address, 160), hours: str(s.contact?.hours, 120), instagram: str(s.contact?.instagram, 40).replace(/^@/, '').replace(/[^\w.]/g, '') },
    pages, extras: { search: s.extras?.search !== false, favourites: !!s.extras?.favourites, newsletter: !!s.extras?.newsletter },
    modules: [...new Set(arr(s.modules, 6))].filter((m) => APP_MODULES.includes(m)).slice(0, 4), habits: arr(s.habits, 8).map((h) => str(h, 40)).filter(Boolean),
    starter: arr(s.starter, 12).map((x) => str(x, 160)).filter(Boolean),
  };
  if (!out.about.title) out.about.title = `About ${out.name}`;
  if (!out.about.body) out.about.body = `${out.tagline}\n\n${out.hero.body}`;
  if (out.motion && !out.chapters.length) out.chapters = pack.chapters.map(([title, body]) => ({ title, body }));
  if (out.pages.includes('faq') && !out.faq.length) out.pages = out.pages.filter((p) => p !== 'faq');
  if (kind === 'app' && !out.modules.length) out.modules = ['catalog', 'contact'];
  return out;
}

const words = (t) => ` ${t.toLowerCase().replace(/[^a-z0-9é&'\s-]/g, ' ').replace(/\s+/g, ' ')} `;
export function detectCategory(brief) {
  const t = words(brief.replace(/\b(?:4k|3d|4d|cinematic|scroll\w*|motion)[\s-]+(?:\w+[\s-]+){0,2}?(?:films?|videos?|photos?)\b/gi, ' ')); let best = null, top = 0;
  for (const p of Object.values(PACKS)) { let n = 0; for (const w of new Set(p.words.split(' '))) { const i = t.indexOf(` ${w} `); if (i >= 0) n += 1 + (i < 160 ? 0.6 : 0) + (w.length > 6 ? 0.2 : 0); } if (n > top) { top = n; best = p.id; } }
  return best;
}
export function detectAppModules(brief) { const t = words(brief); return Object.entries(APP_WORDS).filter(([, w]) => w.split(' ').some((x) => t.includes(` ${x} `))).map(([k]) => k); }
export const wantsMotion = (b) => /\b(motion|cinematic|scroll[- ]?(driven|animation|animated|story)|3d|4k|animated|film)\b/i.test(b);
export { onColor };
