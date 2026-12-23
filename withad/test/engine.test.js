import test from 'node:test'; import assert from 'node:assert/strict';
import { compose, revise, findProducts } from '../server/engine/compose.js'; import { priceBuild } from '../server/engine/pricing.js'; import { normalizeSpec } from '../server/engine/spec.js'; import { renderSite } from '../server/engine/render-site.js'; import { verifySite } from '../server/engine/verify.js'; import { renderIOS, verifyIOS } from '../server/engine/render-ios.js'; import { PACKS } from '../server/engine/packs.js'; import { EXAMPLES } from '../server/examples.js';
const names = (b) => findProducts(b).map((p) => `${p.name}=${p.price}`);
test('reads products out of sentences and lists', () => {
  assert.deepEqual(names('Deep blue and sand. Salt & Fig $128, Amber Room $145, Paper Iris $132. Add a FAQ'), ['Salt & Fig=128', 'Amber Room=145', 'Paper Iris=132']);
  assert.deepEqual(names('A watch store called Meridian. Dark green. Field 38 $245, Diver 41 $390.'), ['Field 38=245', 'Diver 41=390']);
  assert.deepEqual(names('- Tote bag - $1,250.50\n- No. 5 Mug: $18'), ['Tote bag=1250.5', 'No. 5 Mug=18']);
  assert.deepEqual(names('A shop selling Red Hat $20 and Blue Hat $25'), ['Red Hat=20', 'Blue Hat=25']);
});
test('plain-language changes', () => {
  const s = compose('A store called Low Tide selling perfume. Salt & Fig $128', { kind: 'store' });
  let r = revise(s, 'Change the headline to "Smell the sea". Add Kelp $90.'); assert.equal(r.spec.hero.title, 'Smell the sea'); assert.ok(r.spec.products.some((p) => p.name === 'Kelp' && p.price === 90));
  assert.ok(priceBuild(r.spec).total > priceBuild(s).total); r = revise(s, 'Rename it to High Tide'); assert.equal(r.spec.name, 'High Tide'); r = revise(s, 'Make it dark'); assert.notEqual(r.spec.design.palette.bg, s.design.palette.bg);
});
test('every category, kind and film setting renders with nothing broken and a price in range', async () => {
  for (const cat of Object.keys(PACKS)) for (const [kind, motion] of [['store', false], ['store', true], ['site', false], ['site', true]]) {
    const s = normalizeSpec({ ...compose(`A ${cat} business called Test Place`, { kind, motion }), category: cat }); const p = priceBuild(s).total, [lo, hi] = motion ? [1800, 3000] : [300, 1000]; assert.ok(p >= lo && p <= hi, `${cat} ${kind} ${p}`);
    for (const mode of ['static', 'hosted']) { const v = verifySite(new Map([...renderSite(s, { mode }), ['assets/icon.png', ''], ['assets/og.png', '']])); assert.deepEqual(v.errors, [], `${cat} ${kind} ${mode}`); }
  }
});
test('price is capped however much is added', () => { const s = compose('A store called Big. Item $5', { kind: 'store', motion: true }); s.products = Array.from({ length: 40 }, (_, i) => ({ ...s.products[0], name: 'Item ' + i })); s.pages = ['about', 'contact', 'faq', 'booking', 'gallery']; s.extras = { search: true, favourites: true, newsletter: true }; assert.equal(priceBuild(normalizeSpec(s)).total, 3000); s.motion = false; assert.equal(priceBuild(normalizeSpec(s)).total, 1000); });
test('hostile text stays text', async () => {
  const x = '"><script>alert(1)</script><img src=x onerror=alert(1)>', s = compose('A store called Safe. Item $5', { kind: 'store' }); s.name = x; s.hero.title = x; s.tagline = x; s.products[0].name = x; s.products[0].image = 'javascript:alert(1)'; s.products[0].payLink = 'javascript:alert(1)'; s.contact.address = x; s.faq = [{ q: x, a: x }]; s.design.palette.bg = 'red;}</style><script>alert(1)</script>';
  for (const [f, body] of await renderSite(normalizeSpec(s), { mode: 'hosted' })) if (/\.(html|css)$/.test(f)) { const t = String(body); assert.ok(!t.includes('<script>alert') && !t.includes('<img src=x') && !t.includes('javascript:alert'), f); }
});
test('iOS projects are complete for every kind of app', async () => { for (const b of ['An app called Calm with a focus timer, journal and habits', 'An app for a barber called Fade with booking', 'A sneaker shop app called Kick. Runner $99']) { const s = compose(b, { kind: 'app' }), f = await renderIOS(s, {}), v = await verifyIOS(f); assert.deepEqual(v.errors, [], b); const p = priceBuild(s).total; assert.ok(p >= 300 && p <= 1000); } });
test('house examples price inside their bands', () => { for (const e of EXAMPLES) { const [lo, hi] = e.spec.motion ? [1800, 3000] : [300, 1000]; assert.ok(e.price >= lo && e.price <= hi, e.id); } });

test('asking for a scroll film does not make it a photography business', () => { assert.equal(compose('Website for a barber called Fringe with booking and a scroll film', { kind: 'site', motion: true }).category, 'salon'); assert.equal(compose('A wedding film and photo business called Reel', { kind: 'site' }).category, 'photography'); });
test('real objects, real photos and their credits ship with the site', () => {
  const s = compose('A sneaker store called Kerb. Runner $120', { kind: 'store', motion: true }), f = renderSite(s, {});
  for (const n of ['assets/models/studio.js', 'assets/models/shoe.js', 'assets/img/park.jpg', 'CREDITS.txt']) assert.ok(f.get(n)?.length > 100, n);
  assert.match(String(f.get('CREDITS.txt')), /Shopify[\s\S]*CC BY 4\.0/); assert.ok(s.starter.some((x) => /stock photos/.test(x)));
  assert.equal(normalizeSpec({ ...s, place: '/places/../../.env' }).place, ''); assert.equal(normalizeSpec({ ...s, place: '' }).place, '');
});
