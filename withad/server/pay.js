// Stripe: one-off build price, optional $29.99/month hosting, and shop owners' own card payments.
import Stripe from 'stripe'; import { get, run, tx } from './db.js'; import { id, open } from './auth.js'; import { PRICING } from './engine/pricing.js'; import { slugify } from './engine/spec.js';
const opts = () => { const o = { maxNetworkRetries: 2, timeout: 20000 }; if (process.env.STRIPE_API_BASE) { const u = new URL(process.env.STRIPE_API_BASE); Object.assign(o, { host: u.hostname, port: u.port, protocol: u.protocol.slice(0, -1) }); } return o; };
let s; export const stripe = () => (process.env.STRIPE_SECRET_KEY ? (s ||= new Stripe(process.env.STRIPE_SECRET_KEY, opts())) : null);
export const sellerStripe = (sealed) => new Stripe(open(sealed), opts());
export const due = (b) => Math.max(0, b.price - b.paid);
export const owns = (b, u) => u?.role === 'owner' || (b.price > 0 && b.paid >= b.price);

export async function checkout(b, u, hosting, base) {
  const amount = due(b), items = [], name = JSON.parse(b.spec).name;
  if (amount) items.push({ quantity: 1, price_data: { currency: 'usd', unit_amount: amount, product_data: { name: `${name}: ${b.paid ? 'additions to your build' : { store: 'store build', site: 'website build', app: 'iOS app build' }[b.kind]}` } } });
  if (hosting) items.push({ quantity: 1, price_data: { currency: 'usd', unit_amount: Math.round(PRICING.hostingMonthly * 100), recurring: { interval: 'month' }, product_data: { name: `WithAd hosting: ${name}` } } });
  if (!items.length) return null;
  const metadata = { app: 'withad', build: b.id, user: u.id, amount: String(amount), hosting: hosting ? '1' : '0' };
  return stripe().checkout.sessions.create({ mode: hosting ? 'subscription' : 'payment', line_items: items, metadata, client_reference_id: b.id, ...(u.customer ? { customer: u.customer } : { customer_email: u.email, ...(hosting ? {} : { customer_creation: 'always' }) }), ...(hosting ? { subscription_data: { metadata } } : {}), success_url: `${base}/build/${b.id}?paid={CHECKOUT_SESSION_ID}`, cancel_url: `${base}/build/${b.id}` });
}
export function freeSlug(name) { const b = slugify(name, 'site').slice(0, 36).replace(/-+$/, ''), bad = new Set(['www', 'api', 'app', 'admin', 'mail', 'site', 'help', 'login', 'join']); let x = bad.has(b) ? b + '-1' : b; for (let n = 2; get('SELECT 1 FROM builds WHERE slug=?', x); n++) x = `${b}-${n}`; return x; }
export function putLive(bid) { const b = get('SELECT * FROM builds WHERE id=?', bid); run("UPDATE builds SET hosting='active',live_spec=spec,slug=COALESCE(slug,?),updated=? WHERE id=?", freeSlug(JSON.parse(b.spec).name), Date.now(), bid); }

// Safe to call any number of times for the same session: the webhook and the return page both do.
export function fulfil(ses) {
  const m = ses.metadata || {}; if (m.app !== 'withad' || ses.payment_status !== 'paid') return false;
  return tx(() => {
    if (get('SELECT 1 FROM orders WHERE id=?', ses.id)) return true; const b = get('SELECT * FROM builds WHERE id=?', m.build); if (!b) return false;
    const amount = Number(m.amount) || 0, hosting = m.hosting === '1';
    run('INSERT INTO orders VALUES(?,?,?,?,?,?)', ses.id, b.id, m.user, amount, hosting ? 1 : 0, Date.now()); run('UPDATE builds SET paid=paid+?,updated=? WHERE id=?', amount, Date.now(), b.id);
    if (ses.customer) run('UPDATE users SET customer=? WHERE id=?', typeof ses.customer === 'string' ? ses.customer : ses.customer.id, m.user);
    if (hosting) { run('UPDATE builds SET subscription=? WHERE id=?', typeof ses.subscription === 'string' ? ses.subscription : ses.subscription?.id ?? null, b.id); if (b.kind !== 'app') putLive(b.id); else run("UPDATE builds SET hosting='active',slug=COALESCE(slug,?) WHERE id=?", freeSlug(JSON.parse(b.spec).name), b.id); }
    return true;
  });
}
export function onEvent(e) {
  const o = e.data.object;
  if (e.type === 'checkout.session.completed' || e.type === 'checkout.session.async_payment_succeeded') fulfil(o);
  else if (e.type === 'customer.subscription.deleted') run("UPDATE builds SET hosting='ended',subscription=NULL,updated=? WHERE subscription=?", Date.now(), o.id);
  else if (e.type === 'customer.subscription.updated') run('UPDATE builds SET hosting=? WHERE subscription=?', ['active', 'trialing', 'past_due'].includes(o.status) ? 'active' : 'ended', o.id);
}
export async function sellerCheckout(b, spec, order, lines, siteUrl) {
  return sellerStripe(b.paykey).checkout.sessions.create({ mode: 'payment', customer_email: order.data.email, client_reference_id: order.id, line_items: lines.map((l) => ({ quantity: l.qty, price_data: { currency: spec.currency.toLowerCase(), unit_amount: Math.round(l.price * 100), product_data: { name: l.name, ...(l.opts ? { description: l.opts } : {}) } } })), success_url: `${siteUrl}checkout.html?paid=1&cs={CHECKOUT_SESSION_ID}`, cancel_url: `${siteUrl}checkout.html` });
}
