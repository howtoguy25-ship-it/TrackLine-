// Pre-renders each model on a transparent ground (fallback pictures, app artwork, icons).
import fs from 'node:fs'; import { createRequire } from 'node:module'; import sharp from 'sharp';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright'); const { PACKS } = await import('../server/engine/packs.js');
const color = {}; for (const p of Object.values(PACKS)) { color[p.model] ??= p.color; for (const i of p.items) color[i[3]] ??= i[4]; } color.form = '#e8401c';
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 700, height: 700 } }); await p.setContent('<canvas id=c style="width:640px;height:640px"></canvas>'); await p.addScriptTag({ path: 'dist/runtime/studio.js' }); fs.mkdirSync('assets/models', { recursive: true });
for (const n of await p.evaluate(() => Studio.MODEL_NAMES)) { const u = await p.evaluate(([n, c]) => { const e = document.getElementById('c'); Studio.renderStill(e, { model: n, color: c, accent: '#e8401c', size: 640, zoom: 1.2 }); return e.toDataURL(); }, [n, color[n] || '#8a8e92']); await sharp(Buffer.from(u.split(',')[1], 'base64')).png({ palette: true, quality: 88 }).toFile(`assets/models/${n}.png`); }
await b.close(); console.log(fs.readdirSync('assets/models').length, 'stills');
