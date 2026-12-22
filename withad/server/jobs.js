// Runs builds and streams what is really happening. Every event below is emitted after the work it names.
import { EventEmitter } from 'node:events'; import fs from 'node:fs'; import path from 'node:path';
import { all, get, run, DATA, tx } from './db.js'; import { plan, change, Declined } from './engine/planner.js';
import { normalizeSpec } from './engine/spec.js'; import { renderSite } from './engine/render-site.js'; import { verifySite } from './engine/verify.js'; import { renderIOS, verifyIOS } from './engine/render-ios.js';
import { icon, share } from './engine/art.js'; import { priceBuild } from './engine/pricing.js'; import { FONTS } from './engine/design.js';
export const bus = new EventEmitter().setMaxListeners(0);
export const readUpload = (p) => { try { return fs.readFileSync(path.join(DATA, 'uploads', path.basename(p))); } catch { return null; } };
export async function makeFiles(spec, o = {}) {
  if (spec.kind === 'app') return renderIOS(spec, { endpoint: o.endpoint, uploads: readUpload });
  const f = renderSite(spec, { ...o, uploads: readUpload }); f.set('assets/icon.png', await icon(spec)); f.set('assets/og.png', await share(spec)); return f;
}
const excerpt = (b) => { const t = b.toString(), i = t.indexOf('<main'); return t.slice(i > 0 ? i : 0, (i > 0 ? i : 0) + 700); };
const kb = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB'), s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let active = 0; const waiting = [], MAX = 3;
export function start(id, job) { waiting.push([id, job]); pump(); }
function pump() { while (active < MAX && waiting.length) { active++; const [id, job] = waiting.shift(); work(id, job).finally(() => { active--; pump(); }); } }

async function work(id, job) {
  const b = get('SELECT * FROM builds WHERE id=?', id); if (!b) return; let seq = 0; run('DELETE FROM events WHERE build_id=?', id);
  const emit = (e) => { e.seq = ++seq; run('INSERT INTO events VALUES(?,?,?)', id, e.seq, JSON.stringify(e)); bus.emit(id, e); };
  const step = async (key, title, f) => { const t = Date.now(); emit({ t: 'step', key, title, s: 'run' }); const note = await f(); emit({ t: 'step', key, title, s: 'ok', note, ms: Date.now() - t }); };
  try {
    let spec, engine = b.engine, F, check;
    if (job.type === 'build') {
      await step('read', 'Reading your description', async () => s(b.brief.trim().split(/\s+/).length, 'word'));
      await step('plan', 'Planning the build', async () => { let last = 0; const r = await plan(b.brief, { kind: b.kind, motion: b.motion === null ? undefined : !!b.motion }, (n) => { if (n - last > 700) { last = n; bus.emit(id, { t: 'pulse', n }); } }); spec = r.spec; engine = r.engine; return `${spec.name}: ${spec.kind === 'app' ? s(spec.modules.length, 'section') : s(spec.pages.length + 1 + (spec.products.length ? 1 : 0), 'main page')}${spec.products.length ? `, ${s(spec.products.length, spec.kind === 'store' ? 'product' : 'item')}` : ''}`; });
    } else if (job.type === 'change') {
      await step('plan', 'Working through your change', async () => { const r = await change(JSON.parse(b.spec), job.request, () => {}); spec = r.spec; engine = r.engine; if (!r.did.length) throw new Declined('I could not tell what to change from that. Try something like “make it dark”, “add Gold Ring $99” or “rename it to North”. You can also edit everything by hand in the Edit tab.'); return r.did.join('. '); });
    } else { spec = normalizeSpec({ ...job.spec, kind: b.kind, starter: job.spec.starter }); await step('plan', 'Saving your edits', async () => spec.name); }
    await step('design', 'Setting colour and type', async () => { emit({ t: 'design', palette: spec.design.palette, font: FONTS[spec.design.font].label, name: spec.name }); return spec.kind === 'app' ? 'System type, your palette' : FONTS[spec.design.font].label; });
    await step('write', spec.kind === 'app' ? 'Writing the app' : 'Writing the pages', async () => { F = await makeFiles(spec, { mode: 'preview' }); let n = 0; for (const [p, body] of F) { const code = /\.(html|css|tsx?|json)$/.test(p) && !/lock|studio/.test(p); if (code || p.endsWith('site.js')) { n++; emit({ t: 'file', path: p, size: body.length, code: code && n <= 14 ? excerpt(body) : '' }); } } return `${F.size} files, ${kb([...F.values()].reduce((a, x) => a + x.length, 0))}`; });
    if (spec.kind !== 'app') await step('objects', spec.motion ? 'Staging the scroll film' : 'Staging the 3D products', async () => spec.motion ? `${s(spec.chapters.length + 2, 'camera move')}, up to 3840 pixels wide` : s(new Set([spec.subject.model, ...spec.products.map((p) => p.model)]).size, '3D model'));
    await step('check', spec.kind === 'app' ? 'Checking the source' : 'Checking every link and button', async () => { check = spec.kind === 'app' ? await verifyIOS(F) : verifySite(F); if (!check.ok) { console.error('[verify]', id, check.errors); throw new Error('The finished build did not pass its checks, so it was not saved.'); } return spec.kind === 'app' ? `${s(check.sources, 'source file')} compiled, every import found` : `${s(check.links, 'link')} and ${s(check.buttons, 'button')} connected on ${s(check.pages, 'page')}`; });
    const price = priceBuild(spec); await step('price', 'Working out the price', async () => s(price.lines.filter((l) => l.amount > 0).length, 'line item'));
    tx(() => run("UPDATE builds SET spec=?,price=?,engine=?,status='ready',error=NULL,version=version+1,updated=? WHERE id=?", JSON.stringify(spec), price.total * 100, engine, Date.now(), id));
    emit({ t: 'done', name: spec.name, price, starter: spec.starter });
  } catch (e) {
    const known = e instanceof Declined; if (!known) console.error('[build]', id, e); const m = known || /did not pass/.test(e.message) ? e.message : 'Something broke on our side while building. Nothing was charged. Try again.';
    const keep = b.spec ? 'ready' : 'failed'; run('UPDATE builds SET status=?,error=?,updated=? WHERE id=?', keep, m, Date.now(), id); emit({ t: 'fail', message: m, kept: keep === 'ready' });
  }
}
export function recover() { run("UPDATE builds SET status=CASE WHEN spec IS NULL THEN 'failed' ELSE 'ready' END,error='The server restarted during this build. Press build again.' WHERE status='building'"); }
