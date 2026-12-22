import { spec } from './spec';
const p = spec.design.palette;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => { const y = rgb(b); return '#' + rgb(a).map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lum = (h: string) => { const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const on = (h: string) => (1.05 / (lum(h) + 0.05) >= 4 ? '#ffffff' : '#111213');
export const dark = lum(p.bg) < 0.18;
export const C = { ...p, onAccent: on(p.accent), onFlood: on(p.flood), mute: mix(p.ink, p.bg, 0.38), line: mix(p.bg, p.ink, 0.13) };
export const R = Math.max(12, spec.design.radius);
