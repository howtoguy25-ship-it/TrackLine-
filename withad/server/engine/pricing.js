// The price of a build, worked out from what is actually in it. Whole US dollars.
// Standard stores, sites and apps land between $300 and $1,000. Scroll-film builds go up to $3,000.
export const PRICING = { hostingMonthly: 29.99, standard: { base: 300, cap: 1000 }, motion: { base: 1800, cap: 3000 } };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function priceBuild(spec) {
  const m = spec.motion, t = m ? PRICING.motion : PRICING.standard, k = m ? 2 : 1, L = [];
  const add = (label, amount) => amount > 0 && L.push({ label, amount });
  add(spec.kind === 'app' ? 'iOS app foundation' : m ? 'Scroll-film foundation' : spec.kind === 'store' ? 'Store foundation' : 'Website foundation', t.base);
  if (m) add(plural(spec.chapters.length, 'film chapter'), spec.chapters.length * 120);
  const n = spec.products.length;
  if (spec.kind === 'app') {
    if (spec.modules.includes('catalog')) { add('Catalogue, item screens and cart', 140); add(plural(n, 'item'), Math.min(160, n * 10)); }
    if (spec.modules.includes('booking')) add('Booking calendar', 120);
    if (spec.modules.includes('habits')) add('Habit tracker with streaks', 160);
    if (spec.modules.includes('journal')) add('Journal', 110);
    if (spec.modules.includes('timer')) add('Focus timer', 110);
    if (spec.extras.favourites && spec.modules.includes('catalog')) add('Favourites', 40);
  } else {
    if (spec.kind === 'store') add('Cart and checkout', 80 * k);
    if (n) add(`${plural(n, spec.kind === 'store' ? 'product page' : 'listed service')}`, Math.min(500, n * (spec.kind === 'store' ? 15 : 10)) * k);
    if (spec.pages.includes('booking')) add('Booking page', 90 * k);
    if (spec.pages.includes('gallery')) add('Gallery page', 50 * k);
    if (spec.pages.includes('faq')) add('Questions page', 30 * k);
    if (spec.extras.favourites) add('Favourites', 40 * k);
    if (spec.extras.newsletter) add('Newsletter signup', 30 * k);
  }
  const sum = L.reduce((a, l) => a + l.amount, 0), total = Math.min(t.cap, sum);
  if (sum > total) L.push({ label: `Capped at $${t.cap.toLocaleString('en-US')}`, amount: total - sum });
  return { lines: L, total, currency: 'usd', hostingMonthly: PRICING.hostingMonthly };
}
