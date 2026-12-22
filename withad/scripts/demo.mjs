// node scripts/demo.mjs <outdir> : builds a few sites to disk and photographs them. Dev tool.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
import { compose } from '../server/engine/compose.js'; import { renderSite } from '../server/engine/render-site.js'; import { verifySite } from '../server/engine/verify.js'; import { icon, share } from '../server/engine/art.js';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright'); const out = process.argv[2], only = process.argv[3];
const D = { watch: ['A cinematic scroll motion store called "Meridian" selling watches in dark green. FAQ, wishlist, newsletter, booking', { kind: 'store' }], sneak: ['bold sneaker store called Kerb', { kind: 'store' }], candle: ['minimal candle store called Slow Hours', { kind: 'store' }], barber: ['barber shop named Fade Theory in Sydney, booking, black and red', { kind: 'site' }], burger: ['Motion site for a burger restaurant called Good Stack, yellow and red', { kind: 'site' }] };
const PORT = 5000 + (process.pid % 900); const sites = {}; for (const [k, [b, o]] of Object.entries(D)) { if (only && k !== only) continue; const s = compose(b, o), f = renderSite(s, { mode: 'preview' }); f.set('assets/icon.png', await icon(s)); f.set('assets/og.png', await share(s)); const v = verifySite(f); console.log(k, v.ok ? 'ok' : v.errors.slice(0, 5), v.pages, v.links, v.buttons); sites[k] = f; }
const T = { html: 'text/html', css: 'text/css', js: 'text/javascript', png: 'image/png', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const [, k, ...p] = decodeURI(q.url.split('?')[0]).split('/'), f = sites[k]?.get(p.join('/') || 'index.html'); if (!f) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': T[(p.join('/') || 'index.html').split('.').pop()] }).end(f); }).listen(PORT);
const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
for (const k of Object.keys(sites)) {
  const p = await b.newPage({ viewport: { width: 1440, height: 860 } }); p.on('pageerror', (e) => console.log(k, 'ERR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GL Driver|GPU stall/.test(m.text()) && console.log(k, m.text()));
  const u = `http://localhost:${PORT}/${k}/`; await p.goto(u); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${k}-home.png` });
  if (k === 'watch' || k === 'burger') for (const [i, t] of [[1, 0.2], [2, 0.4], [3, 0.6]]) { await p.evaluate((t) => { const f = document.querySelector('.film'); scrollTo(0, (f.offsetHeight - innerHeight) * t); }, t); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${k}-f${i}.png` }); }
  await p.evaluate(() => scrollTo(0, (document.querySelector('.film,.hero').offsetHeight) - 60)); await p.waitForTimeout(3500); await p.screenshot({ path: `${out}/${k}-list.png` });
  const h = await p.$eval('.card a,.rows a', (a) => a.href); await p.goto(h); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${k}-item.png` }); await p.close();
}
await b.close(); srv.close();
