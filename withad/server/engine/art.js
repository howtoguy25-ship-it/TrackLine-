// Icons and share images, composed from the build's own model and palette.
import sharp from 'sharp'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { mix, isDark, contrast } from './design.js';
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../assets/models');
const memo = new Map();
async function art(model, bg, w, h, k) {
  const key = [model, bg, w, h, k].join(); if (memo.has(key)) return memo.get(key);
  const s = Math.round(Math.min(w, h) * k), m = await sharp(path.join(DIR, model + '.png')).resize(s, s).toBuffer();
  const g = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(bg, '#ffffff', isDark(bg) ? 0.12 : 0.25)}"/><stop offset="1" stop-color="${bg}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
  const out = await sharp(g).composite([{ input: m, gravity: 'centre' }]).flatten({ background: bg }).png({ palette: true }).toBuffer();
  if (memo.size > 200) memo.clear(); memo.set(key, out); return out;
}
const ground = (s) => (contrast(s.design.palette.flood, s.subject.color) > 1.5 ? s.design.palette.flood : s.design.palette.surface);
export const icon = (s, size = 256) => art(s.subject.model, ground(s), size, size, 0.92);
export const share = (s) => art(s.subject.model, ground(s), 1200, 630, 0.95);
