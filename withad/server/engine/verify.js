// Opens every page of a finished build and proves the wiring: links resolve, buttons do something,
// files exist, ids are unique, every field has a label. A build that fails this is not shown as done.
import { parse } from 'node-html-parser';
import { ACTIONS } from '../../runtime/actions.js';
export function verifySite(files) {
  const errors = [], n = { pages: 0, links: 0, buttons: 0, forms: 0, images: 0 }, ids = new Map(), docs = [];
  for (const [name, body] of files) if (name.endsWith('.html')) { const d = parse(body.toString()); docs.push([name, d]); const set = new Set(); for (const e of d.querySelectorAll('[id]')) { if (set.has(e.id)) errors.push(`${name}: id "${e.id}" is used twice`); set.add(e.id); } ids.set(name, set); }
  const resolve = (from, href) => { const [p, hash] = href.split('#'), f = p.split('?')[0] || from; if (!files.has(f)) return `missing file ${f}`; if (hash && !ids.get(f)?.has(hash)) return `missing section #${hash} in ${f}`; };
  for (const [name, d] of docs) {
    n.pages++; const bad = (m) => errors.push(`${name}: ${m}`);
    if (!d.querySelector('title')?.text.trim()) bad('no title'); if (d.querySelectorAll('h1').length !== 1) bad(`${d.querySelectorAll('h1').length} main headings`);
    for (const a of d.querySelectorAll('a')) { const h = a.getAttribute('href'); n.links++; if (!h) bad('a link goes nowhere'); else if (!/^(https:|mailto:|tel:)/.test(h)) { const e = resolve(name, h); if (e) bad(e); } if (!a.text.trim() && !a.getAttribute('aria-label')) bad(`unnamed link ${h}`); }
    for (const b of d.querySelectorAll('button')) { n.buttons++; const act = b.getAttribute('data-action'); if (act ? !ACTIONS.includes(act) : !(b.getAttribute('type') === 'submit' && b.closest('form')?.getAttribute('data-form'))) bad(`button "${b.text.trim()}" does nothing`); if (!b.text.trim() && !b.getAttribute('aria-label')) bad('unnamed button'); }
    for (const f of d.querySelectorAll('form')) { n.forms++; for (const i of f.querySelectorAll('input,select,textarea')) if (i.getAttribute('type') !== 'hidden' && !f.querySelector(`label[for="${i.id}"]`) && !i.closest('label')) bad(`field ${i.getAttribute('name')} has no label`); }
    for (const i of d.querySelectorAll('img,script[src],link[href]')) { const u = i.getAttribute('src') || i.getAttribute('href'); if (i.tagName === 'IMG') n.images++; if (!files.has(u)) bad(`missing ${u}`); }
    n.images += d.querySelectorAll('canvas').length;
  }
  return { ok: !errors.length, errors, ...n };
}
