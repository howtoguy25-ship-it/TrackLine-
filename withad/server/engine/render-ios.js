// spec -> a complete Expo / React Native project that builds to a real iOS app.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { transform } from 'esbuild';
import { icon } from './art.js'; import { photoBytes } from './places.js'; import { creditsFor } from './credits.js';
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../ios-template');
const SRC = ['App.tsx', 'index.ts', 'tsconfig.json', 'package.json', 'package-lock.json', 'src/spec.ts', 'src/theme.ts', 'src/store.tsx', 'src/ui.tsx', 'src/screens/Catalog.tsx', 'src/screens/Tools.tsx'];
export const appId = (s) => 'com.' + (s.name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^\d+/, '') || 'app') + '.app';
export function appSpec(s, { endpoint = '' } = {}) { const { v, motion, chapters, starter, features, pages, place, ...rest } = s; return { ...rest, endpoint, products: s.products.map(({ payLink, ...p }) => p) }; }
export async function renderIOS(s, { endpoint = '', uploads = null } = {}) {
  const F = new Map(); for (const f of SRC) F.set(f, fs.readFileSync(path.join(DIR, f)));
  const slug = appId(s).split('.')[1], pal = s.design.palette;
  F.set('app.json', JSON.stringify({ expo: { name: s.name, slug, version: '1.0.0', orientation: 'portrait', icon: './assets/icon.png', userInterfaceStyle: 'automatic', platforms: ['ios'], ios: { bundleIdentifier: appId(s), supportsTablet: true, infoPlist: { ITSAppUsesNonExemptEncryption: false } }, plugins: [['expo-splash-screen', { image: './assets/icon.png', imageWidth: 160, backgroundColor: pal.bg }]] } }, null, 2));
  F.set('eas.json', JSON.stringify({ cli: { appVersionSource: 'remote' }, build: { preview: { distribution: 'internal', ios: { simulator: true } }, production: { autoIncrement: true } }, submit: { production: {} } }, null, 2));
  const spec = appSpec(s, { endpoint }), art = [];
  for (const m of new Set([s.subject.model, ...s.products.map((p) => p.model)])) { F.set(`assets/models/${m}.png`, fs.readFileSync(path.join(DIR, '../assets/models', m + '.png'))); art.push(`  ${m}: require('../assets/models/${m}.png'),`); }
  for (const p of spec.products) if (p.image) { const b = photoBytes(p.image, uploads), f = 'assets/img/' + path.basename(p.image); if (b) { F.set(f, b); art.push(`  'img:${p.id}': require('../${f}'),`); } else p.image = ''; }
  if (!art.some((a) => a.startsWith('  form:'))) { F.set('assets/models/form.png', fs.readFileSync(path.join(DIR, '../assets/models/form.png'))); art.push("  form: require('../assets/models/form.png'),"); }
  F.set('src/spec.json', JSON.stringify(spec, null, 2));
  F.set('src/art.ts', `// Pictures bundled into the app.\nimport type { ImageSourcePropType } from 'react-native';\nexport const ART: Record<string, ImageSourcePropType> = {\n${art.join('\n')}\n};\n`);
  F.set('assets/icon.png', await icon(s, 1024)); F.set('CREDITS.txt', creditsFor([s.subject.model, ...s.products.map((p) => p.model)], s.products.some((p) => p.image?.startsWith('/places/'))));
  F.set('.gitignore', 'node_modules/\n.expo/\ndist/\n/ios\n');
  return F;
}
export async function verifyIOS(F) {
  const errors = []; let sources = 0;
  for (const [n, b] of F) {
    if (/\.tsx?$/.test(n)) { sources++; try { await transform(b.toString(), { loader: n.endsWith('x') ? 'tsx' : 'ts', tsconfigRaw: '{}' }); } catch (e) { errors.push(`${n}: ${e.message.split('\n')[1] || e.message}`); }
      for (const m of b.toString().matchAll(/(?:from|require\()\s*'(\.[^']+)'/g)) { const p = path.posix.join(path.posix.dirname(n), m[1]); if (!['', '.ts', '.tsx', '.json'].some((x) => F.has(p + x))) errors.push(`${n}: cannot find ${m[1]}`); } }
    if (n.endsWith('.json')) try { JSON.parse(b.toString()); } catch { errors.push(`${n}: not valid JSON`); }
  }
  if (!/^com\.[a-z][a-z0-9]*\.app$/.test(JSON.parse(F.get('app.json')).expo.ios.bundleIdentifier)) errors.push('app.json: bad bundle identifier');
  return { ok: !errors.length, errors, sources, screens: JSON.parse(F.get('src/spec.json')).modules.length };
}
