// Contact sheet of every model, closed and opened up. Dev tool.
import { build } from 'esbuild'; import { createRequire } from 'node:module'; import fs from 'node:fs';
const out = process.argv[2]; const require = createRequire('/opt/node22/lib/node_modules/'); const { chromium } = require('playwright');
const r = await build({ stdin: { contents: `import {renderStill,MODEL_NAMES,createFilm} from './runtime/studio.js';Object.assign(window,{renderStill,MODEL_NAMES,createFilm})`, resolveDir: '.' }, bundle: true, write: false, format: 'iife', minify: true });
console.log('bundle KB', (r.outputFiles[0].text.length / 1024) | 0);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 1250 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text()));
await p.setContent('<body style="margin:0;background:#d9dbdc;font:12px sans-serif;display:grid;grid-template-columns:repeat(5,1fr)"></body>'); await p.addScriptTag({ content: r.outputFiles[0].text });
await p.evaluate(() => { const C = ['#1f3d36', '#b8443a', '#e9e4da', '#23406e', '#c9a27c', '#6b3f69', '#d97a3a']; MODEL_NAMES.forEach((n, i) => { const d = document.createElement('div'); d.innerHTML = `<canvas style="width:300px;height:290px"></canvas><b>${n}</b>`; document.body.append(d); renderStill(d.firstChild, { model: n, color: C[i % 7], accent: '#e8401c' }); }); });
await p.screenshot({ path: out + '/models.png', fullPage: true });
await p.setContent('<body style="margin:0;background:#d9dbdc;display:grid;grid-template-columns:repeat(4,1fr)"></body>'); await p.addScriptTag({ content: r.outputFiles[0].text });
await p.evaluate(async () => { for (const n of ['watch', 'headphones', 'burger', 'bottle', 'shoe', 'camera', 'phone', 'speaker']) { const d = document.createElement('div'); d.style.cssText = 'height:400px;position:relative'; d.innerHTML = '<canvas style="width:100%;height:100%"></canvas>'; document.body.append(d); const f = createFilm(d.firstChild, { model: n, color: '#23406e', accent: '#e8401c', chapters: 3, idle: false }); f.set(0.5); } await new Promise((r) => setTimeout(r, 9000)); });
await p.screenshot({ path: out + '/open.png', fullPage: true }); await b.close();
