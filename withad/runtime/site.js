// Behaviour for every generated site: cart, options, filters, forms, booking and the scroll film.
import { ACTIONS } from './actions.js';
const CFG = window.SITE_CONFIG || {}, DATA = window.SITE_DATA || { products: [] }, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], B = document.body, root = document.documentElement;
const base = new URL('assets/', document.baseURI).href;
const key = 'site:' + DATA.name + ':' + (CFG.mode || '') ;
const store = (() => { let mem = {}; try { mem = JSON.parse(localStorage.getItem(key)) || {}; } catch {} return { get: (k, d) => mem[k] ?? d, set(k, v) { mem[k] = v; try { localStorage.setItem(key, JSON.stringify(mem)); } catch {} } }; })();
const byId = Object.fromEntries(DATA.products.map((p) => [p.id, p]));
const money = (n) => (CFG.symbol || '$') + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) n === 'text' ? (e.textContent = v) : e.setAttribute(n, v); e.append(...k); return e; };
let toastT; const toast = (m) => { const t = $('.toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); };

/* 3D stage: loaded after the page is readable, with a picture as the fallback */
let studio; const loadStudio = () => (studio ||= new Promise((ok) => { const s = el('script', { src: base + 'studio.js' }); s.onload = () => ok(window.Studio && Studio.hasWebGL() ? Studio : null); s.onerror = () => ok(null); document.head.append(s); }));
const fallback = (c, m) => { const i = new Image(); i.onload = () => { const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); c.width = r.width * d; c.height = r.height * d; const s = Math.min(c.width, c.height) * 0.9; c.getContext('2d')?.drawImage(i, (c.width - s) / 2, (c.height - s) / 2, s, s); c.classList.add('drawn'); }; i.src = base + 'models/' + m + '.png'; };
const queue = []; let busy = false;
const pump = async () => { if (busy) return; busy = true; const S = await loadStudio(); while (queue.length) { const c = queue.shift(); if (!c.isConnected || !c.clientWidth) { delete c.dataset.q; continue; } if (S) { try { await S.renderStill(c, { model: c.dataset.still, color: c.dataset.color, accent: DATA.accent, yaw: +c.dataset.yaw || 0, zoom: +c.dataset.zoom || 1 }); c.classList.add('drawn'); } catch { fallback(c, c.dataset.still); } } else fallback(c, c.dataset.still); await new Promise((r) => setTimeout(r)); } busy = false; };
const seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting && !e.target.dataset.q) { e.target.dataset.q = 1; queue.push(e.target); seen.unobserve(e.target); } pump(); }, { rootMargin: '500px' });
const stills = (r = document) => $$('canvas[data-still]', r).forEach((c) => seen.observe(c));
const films = new Map();
async function initFilms() {
  const list = $$('canvas[data-film]'); if (!list.length) return; const S = await loadStudio();
  for (const c of list) {
    const d = c.dataset, scrolly = c.closest('.film'); if (!S) { fallback(c, d.film); continue; }
    const wide = () => innerWidth > 860, side = scrolly ? 0.4 : B.classList.contains('d-poster') && c.closest('.hero') ? 0.34 : 0;
    const f = S.createFilm(c, { model: d.film, color: d.color, accent: d.accent, dark: d.dark === '1', chapters: +d.chapters, side: wide() ? side : 0 }); films.set(c, f);
    if (d.drag) { let x = null; const st = c.parentElement; st.addEventListener('pointerdown', (e) => { if (e.target.closest('button,a')) return; x = e.clientX; st.setPointerCapture(e.pointerId); }); st.addEventListener('pointermove', (e) => { if (x === null) return; f.rotate(-(e.clientX - x) * 0.009); x = e.clientX; }); for (const n of ['pointerup', 'pointercancel']) st.addEventListener(n, () => (x = null)); }
    if (scrolly) onScroll();
  }
}
const film = $('.film'), chaps = $$('.chap');
function onScroll() {
  if (!film) return; const n = chaps.length, len = film.offsetHeight - innerHeight, p = Math.min(1, Math.max(0, (scrollY - film.offsetTop) / len)), at = p * (n - 1);
  film.style.setProperty('--p', p.toFixed(4)); B.classList.toggle('past', scrollY > film.offsetTop + len);
  chaps.forEach((c, i) => { const d = at - i, o = Math.max(0, 1 - Math.max(0, Math.abs(d) - 0.2) / 0.24); c.style.setProperty('--o', o.toFixed(3)); c.style.setProperty('--y', (-d).toFixed(3)); c.classList.toggle('on', o > 0.01); });
  films.get($('canvas', film))?.set(p);
}
let tick = 0; addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; onScroll(); }); }, { passive: true }); addEventListener('resize', onScroll); onScroll();

/* cart */
let cart = store.get('cart', []).filter((l) => byId[l.id]); const total = () => cart.reduce((a, l) => a + byId[l.id].price * l.qty, 0);
const picture = (p) => p.image ? el('img', { src: p.image, alt: '' }) : el('canvas', { 'data-still': p.model, 'data-color': p.color, 'aria-hidden': 'true' });
function drawCart() {
  store.set('cart', cart); const n = cart.reduce((a, l) => a + l.qty, 0); $$('[data-count]').forEach((c) => { c.textContent = n; c.hidden = !n; });
  $$('[data-subtotal]').forEach((s) => (s.textContent = money(total())));
  $$('[data-lines]').forEach((box) => { const edit = !!box.closest('.cart'); box.replaceChildren(...(cart.length ? cart.map((l, i) => { const p = byId[l.id], info = el('div', {}, el('b', { text: p.name }), ...(l.opts ? [el('small', { text: l.opts })] : [])); if (edit) info.append(el('div', { class: 'qty' }, el('button', { 'data-action': 'line-down', 'data-i': i, 'aria-label': 'One less', text: '−' }), el('output', { text: l.qty }), el('button', { 'data-action': 'line-up', 'data-i': i, 'aria-label': 'One more', text: '+' }))); else info.append(el('small', { text: 'Quantity ' + l.qty })); const end = el('div', { class: 'price' }, money(p.price * l.qty)); if (edit) end.append(el('br'), el('button', { class: 'rm', 'data-action': 'line-remove', 'data-i': i, text: 'Remove' })); return el('div', { class: 'line' }, picture(p), info, end); }) : [el('div', { class: 'empty' }, el('p', { text: 'Nothing in here yet.' }), el('a', { class: 'btn', href: 'shop.html', text: 'Go to the shop' }))])); stills(box); });
  $$('[data-action=checkout],[data-pay]').forEach((b) => (b.disabled = !cart.length));
}
const add = (id, qty = 1) => { const opts = $$('.opt[data-opt]').map((o) => `${o.dataset.opt}: ${$('[aria-pressed=true]', o)?.dataset.value}`).join(', '), l = cart.find((x) => x.id === id && x.opts === opts); l ? (l.qty = Math.min(99, l.qty + qty)) : cart.push({ id, opts, qty }); drawCart(); $$('[data-count]').forEach((c) => { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }); };
const openCart = (on) => { const c = $('#cart'); if (!c) return; if (on) drawCart(); c.classList.toggle('open', on); c.inert = !on; $('.scrim').hidden = !on; root.style.overflow = on ? 'hidden' : ''; on ? $('button', c).focus() : $('[data-action=cart]').focus({ preventScroll: true }); };
const menu = (on) => { B.classList.toggle('nav-open', on); $('.burger').setAttribute('aria-expanded', on); };

/* product and shop controls */
let qty = 1; const setQty = (n) => { qty = Math.min(99, Math.max(1, n)); $('[data-qty]').textContent = qty; };
const press = (b) => { for (const x of $$('button', b.parentElement)) x.setAttribute('aria-pressed', x === b); };
const viewer = () => films.get($('.viewer canvas[data-film]')); let yaw = 0;
const favs = new Set(store.get('favs', [])); const drawFavs = () => $$('.fav').forEach((b) => b.setAttribute('aria-pressed', favs.has(b.dataset.id)));
let group = ''; function applyShop() { const g = $('[data-grid]'); if (!g) return; const q = ($('[data-search]')?.value || '').toLowerCase().trim(), s = $('[data-sort]')?.value; g._o ||= $$('.card', g); const v = [...g._o]; if (s) v.sort((a, b) => s === 'name' ? a.dataset.name.localeCompare(b.dataset.name) : (a.dataset.price - b.dataset.price) * (s === 'low' ? 1 : -1)); let n = 0; for (const c of v) { const on = (!group || (group === '\u0000fav' ? favs.has(c.dataset.card) : c.dataset.group === group)) && c.dataset.name.includes(q); c.hidden = !on; n += on; } g.append(...v); g.classList.toggle('flat', !!(group || q || s)); $('.none').hidden = n > 0; }

const ACT = {
  menu: () => menu(!B.classList.contains('nav-open')), cart: () => openCart(true), 'cart-close': () => openCart(false),
  add: (b) => { add(b.dataset.id, qty); openCart(true); },
  buy: (b) => { const p = byId[b.dataset.id]; if (p.payLink && CFG.mode !== 'preview') location.href = p.payLink; else { add(p.id, qty); location.href = 'checkout.html'; } },
  'qty-up': () => setQty(qty + 1), 'qty-down': () => setQty(qty - 1),
  'line-up': (b) => { cart[b.dataset.i].qty = Math.min(99, cart[b.dataset.i].qty + 1); drawCart(); }, 'line-down': (b) => { const l = cart[b.dataset.i]; if (--l.qty < 1) cart.splice(b.dataset.i, 1); drawCart(); }, 'line-remove': (b) => { cart.splice(b.dataset.i, 1); drawCart(); },
  option: (b) => { press(b); $('legend b', b.closest('.opt')).textContent = b.dataset.value; },
  'spin-left': () => viewer()?.rotate(-0.8), 'spin-right': () => viewer()?.rotate(0.8), angle: (b) => { viewer()?.rotate(+b.dataset.yaw - yaw); yaw = +b.dataset.yaw; },
  filter: (b) => { group = b.dataset.group; press(b); applyShop(); }, fav: (b) => { const id = b.dataset.id; favs.has(id) ? favs.delete(id) : favs.add(id); store.set('favs', [...favs]); drawFavs(); toast(favs.has(id) ? 'Saved' : 'Removed from saved'); },
  'slot-day': (b) => pickDay(b), 'slot-time': (b) => { press(b); $('[name=time]').value = b.dataset.v; $('[data-time-label]').textContent = b.textContent; },
  'search-open': () => $('[data-search]')?.focus(), checkout: () => (location.href = 'checkout.html'),
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-action]'); if (b) ACT[b.dataset.action]?.(b); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if ($('#cart.open')) openCart(false); if (B.classList.contains('nav-open')) menu(false); } });
$('[data-search]')?.addEventListener('input', applyShop); $('[data-sort]')?.addEventListener('change', applyShop);
if (favs.size !== undefined && $('.fav') && $('.filters .chips')) $('.filters .chips').append(el('button', { 'data-action': 'filter', 'data-group': '\u0000fav', 'aria-pressed': 'false', text: 'Saved' }));

/* booking */
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function pickDay(b) { press(b); $('[name=day]').value = b.dataset.v; $('[data-day-label]').textContent = b.dataset.label; const now = new Date(), today = iso(now) === b.dataset.v, t = []; for (let h = 9; h < 17; h++) for (const m of [0, 30]) if (!today || h * 60 + m > now.getHours() * 60 + now.getMinutes() + 60) t.push([h, m]); $('[data-times]').replaceChildren(...(t.length ? t.map(([h, m]) => el('button', { type: 'button', 'data-action': 'slot-time', 'data-v': `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, 'aria-pressed': 'false', text: `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` })) : [el('p', { text: 'No times left today. Try another day.' })])); $('[name=time]').value = ''; $('[data-time-label]').textContent = ''; }
if ($('[data-days]')) { const out = []; for (let i = 0, d = new Date(); out.length < 14; i++, d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) if (d.getDay()) out.push(el('button', { type: 'button', 'data-action': 'slot-day', 'data-v': iso(d), 'data-label': d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), 'aria-pressed': 'false' }, el('small', { text: d.toLocaleDateString(undefined, { weekday: 'short' }) }), el('b', { text: d.getDate() }))); $('[data-days]').replaceChildren(...out); pickDay(out[1]); const f = new URLSearchParams(location.search).get('for'); if (f && byId[f] && $('#service')) $('#service').value = f; }

/* forms: hosted sites deliver to the owner's inbox; exported sites post to an endpoint or open an email */
const DONE = { message: ['Message sent', 'We will get back to you by email.'], booking: ['Request sent', 'We will confirm your time by email.'], order: ['Order placed', 'We will email you to confirm payment and delivery.'], newsletter: ['You are on the list', ''] };
function finish(f, [h, p], extra) { if (f.dataset.form === 'newsletter') { f.querySelector('.msg').textContent = h + '.'; f.reset(); return; } const d = el('div', { class: 'done', role: 'status', tabindex: '-1' }, el('h2', { text: h }), el('p', { text: extra || p }), el('a', { class: 'btn', href: 'index.html', text: 'Back to the start' })); if (f.dataset.form === 'order') f.closest('.checkout')?.querySelectorAll(':scope > :not(form)').forEach((x) => x.remove()); f.replaceWith(d); d.focus(); }
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); const type = f.dataset.form, msg = $('.msg', f), b = $('[type=submit]', f), data = Object.fromEntries(new FormData(f)); msg.className = 'msg'; msg.textContent = '';
  const fail = (t) => { msg.className = 'msg bad'; msg.textContent = t; b.disabled = false; };
  if (type === 'booking' && !data.time) return fail('Pick a time first.'); if (type === 'order' && !cart.length) return fail('Your cart is empty.');
  const items = type === 'order' ? cart.map((l) => ({ id: l.id, qty: l.qty, opts: l.opts })) : undefined;
  if (CFG.mode === 'preview') { if (type === 'order') { cart = []; drawCart(); } return finish(f, DONE[type], 'This is a preview, so nothing was sent. On the live site it goes straight to the owner.'); }
  b.disabled = true;
  if (CFG.endpoint) { try { const r = await fetch(CFG.mode === 'hosted' ? CFG.endpoint + '/submit' : CFG.endpoint, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ type, data, items }) }), j = await r.json().catch(() => ({})); if (!r.ok) return fail(j.error || 'That did not go through. Please try again.'); if (j.url) return void (location.href = j.url); if (type === 'order') { cart = []; drawCart(); } return finish(f, DONE[type]); } catch { return fail('No connection. Check your internet and try again.'); } }
  if (CFG.email) { const L = Object.entries(data).filter(([, v]) => v).map(([k, v]) => `${k}: ${byId[v]?.name || v}`); if (items) L.push('', ...cart.map((l) => `${l.qty} x ${byId[l.id].name}${l.opts ? ` (${l.opts})` : ''}: ${money(byId[l.id].price * l.qty)}`), `Total: ${money(total())}`); location.href = `mailto:${CFG.email}?subject=${encodeURIComponent(`${{ order: 'Order', booking: 'Booking request', newsletter: 'Newsletter signup' }[type] || 'Message'} from ${data.name || data.email}`)}&body=${encodeURIComponent(L.join('\n'))}`; b.disabled = false; msg.textContent = 'Your email app has the details ready. Press send there to finish.'; return; }
  fail('This site has no email address set up yet.');
});
const note = $('[data-paynote]'); if (note) { note.textContent = CFG.payments ? 'You will pay by card on the next page.' : 'No card needed now. You will get an email to arrange payment.'; if (CFG.payments) $('[data-pay]').textContent = 'Continue to payment'; }
const q = new URLSearchParams(location.search); const paidForm = $('[data-form=order]');
if (q.get('paid') === '1' && q.get('cs') && CFG.mode === 'hosted' && paidForm) fetch('_site/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cs: q.get('cs') }) }).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error); cart = []; drawCart(); finish(paidForm, ['Payment received', ''], 'Thank you. The shop has your order.'); }).catch((e) => { const m = $('.msg', paidForm); m.className = 'msg bad'; m.textContent = e.message || 'We could not check that payment.'; });
if (Object.keys(ACT).length !== ACTIONS.length) console.warn('An action is missing a handler');
drawCart(); drawFavs(); stills(); initFilms();
