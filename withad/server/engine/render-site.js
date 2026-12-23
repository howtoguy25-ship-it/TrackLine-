// spec -> a complete static website. Pure: same spec in, same files out.
// Every page works from a plain folder, a sub-path or its own domain, so all links are relative.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { FONTS, isDark, onColor, mix, readable, contrast } from './design.js';
import { CURRENCIES } from './spec.js';
import { photoBytes } from './places.js'; import { creditsFor } from './credits.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const paras = (s) => String(s).split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
export const money = (n, cur) => { const s = CURRENCIES[cur] || '$'; return n === 0 ? 'Free' : s + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
const cache = new Map(), read = (p) => { if (!cache.has(p) || process.env.NODE_ENV !== 'production') cache.set(p, fs.readFileSync(path.join(ROOT, p))); return cache.get(p); };

const ICON = { bag: '<path d="M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2"/>', menu: '<path d="M4 8h16M4 16h16"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', heart: '<path d="M12 20S4 15 4 9.200A4.200 4.200 0 0 1 12 7a4.200 4.200 0 0 1 8 2.200C20 15 12 20 12 20Z"/>', left: '<path d="m14 6-6 6 6 6"/>', right: '<path d="m10 6 6 6-6 6"/>', search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>' };
const icon = (n) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

export const collectionFile = (s) => (s.kind === 'store' ? 'shop.html' : 'services.html');
export const productFile = (p) => `item-${p.id}.html`;

function shell(s, { title, desc, body, page, film = false }) {
  const col = collectionFile(s), nav = [...(s.products.length ? [[col, s.collection]] : []), ...(s.pages.includes('gallery') ? [['gallery.html', 'Gallery']] : []), ['about.html', 'About'], ...(s.pages.includes('booking') ? [['booking.html', 'Book']] : []), ...(s.pages.includes('faq') ? [['faq.html', 'Questions']] : []), ['contact.html', 'Contact']];
  const link = ([h, t]) => `<a href="${h}"${h === page ? ' aria-current="page"' : ''}>${esc(t)}</a>`, store = s.kind === 'store', c = s.contact;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="assets/og.png">
<meta name="theme-color" content="${s.design.palette.bg}">
<link rel="icon" href="assets/icon.png">
${FONTS[s.design.font].files.map((f, i) => `<link rel="preload" href="assets/fonts/f${i}.woff2" as="font" type="font/woff2" crossorigin>`).join('')}
<link rel="license" href="CREDITS.txt">
<link rel="stylesheet" href="assets/site.css">
</head>
<body class="d-${s.design.direction}${film ? ' has-film' : ''}" data-page="${esc(page)}">
<a class="skip" href="#main">Skip to content</a>
<header class="top"><a class="logo" href="index.html">${esc(s.name)}</a>
<nav class="links" id="nav" aria-label="Main">${nav.map(link).join('')}</nav>
<div class="tools">${store ? `<button class="ico" data-action="cart" aria-label="Open cart">${icon('bag')}<b class="count" data-count hidden>0</b></button>` : s.pages.includes('booking') ? `<a class="btn small" href="booking.html">Book</a>` : ''}<button class="ico burger" data-action="menu" aria-label="Menu" aria-expanded="false" aria-controls="nav">${icon('menu')}</button></div></header>
<main id="main">
${body}
</main>
<footer class="foot"><div class="wrap footgrid"><div><a class="logo big" href="index.html">${esc(s.name)}</a><p>${esc(s.tagline)}</p></div>
<nav aria-label="Footer">${nav.map(link).join('')}</nav>
<div class="reach">${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}${c.phone ? `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>` : ''}${c.address ? `<span>${esc(c.address)}</span>` : ''}${c.hours ? `<span>${esc(c.hours)}</span>` : ''}${c.instagram ? `<a href="https://www.instagram.com/${esc(c.instagram)}/" rel="noopener">Instagram</a>` : ''}</div>
${s.extras.newsletter ? `<form class="news" data-form="newsletter"><label for="nl">Get the next release by email</label><div class="row"><input id="nl" name="email" type="email" required autocomplete="email" placeholder="you@email.com"><button class="btn" type="submit">Sign up</button></div><p class="msg" role="status"></p></form>` : ''}
</div></footer>
${store ? `<div class="scrim" data-action="cart-close" hidden></div>
<aside class="cart" id="cart" aria-label="Cart" inert><header><h2>Cart</h2><button class="ico" data-action="cart-close" aria-label="Close cart">${icon('x')}</button></header><div class="lines" data-lines></div><footer><p class="sum"><span>Subtotal</span><b data-subtotal></b></p><button class="btn wide" data-action="checkout">Checkout</button></footer></aside>` : ''}
<div class="toast" role="status" aria-live="polite"></div>
<script src="assets/config.js"></script><script src="assets/data.js"></script><script src="assets/site.js" defer></script>
</body></html>`;
}

const shot = (p, extra = '') => p.image ? `<img src="assets/img/${esc(path.basename(p.image))}" alt="${esc(p.name)}" loading="lazy"${extra}>` : `<canvas data-still="${p.model}" data-color="${p.color}"${extra} role="img" aria-label="${esc(p.name)}"></canvas>`;
function card(s, p) {
  const inner = `<div class="shot">${shot(p)}</div><div class="meta"><h3>${esc(p.name)}</h3><span class="price">${money(p.price, s.currency)}</span>${p.blurb ? `<p>${esc(p.blurb)}</p>` : ''}</div>`;
  return `<article class="card" data-card="${p.id}" data-group="${esc(p.group)}" data-price="${p.price}" data-name="${esc(p.name.toLowerCase())}"><a href="${productFile(p)}">${inner}</a>${s.extras.favourites && s.kind === 'store' ? `<button class="ico fav" data-action="fav" data-id="${p.id}" aria-pressed="false" aria-label="Save ${esc(p.name)}">${icon('heart')}</button>` : ''}</article>`;
}
const filmAttrs = (s, ch) => `data-film="${s.subject.model}" data-color="${s.subject.color}" data-accent="${s.design.palette.accent}" data-chapters="${ch}" data-dark="${isDark(s.design.palette.bg) ? 1 : 0}"`;

const placeImg = (s) => `<img src="assets/img/${esc(path.basename(s.place))}" alt="" loading="lazy">`;
function home(s) {
  const col = collectionFile(s), main = s.kind === 'store' || !s.pages.includes('booking') ? (s.products.length ? col : 'contact.html') : 'booking.html', feat = s.products.slice(0, 6);
  const head = s.motion
    ? `<section class="film" style="--n:${s.chapters.length + 2}"><div class="stage"><p class="mega" aria-hidden="true" style="--fit:${(100 / Math.max(4, s.name.length) / ({ archivo: 0.72, anton: 0.46 }[s.design.font] || 0.56)).toFixed(1)}vw">${esc(s.name)}</p><canvas ${filmAttrs(s, s.chapters.length + 2)} aria-hidden="true"></canvas>
<div class="chap on" data-ch="0"><h1>${esc(s.hero.title)}</h1><p>${esc(s.hero.body)}</p><a class="btn" href="${main}">${esc(s.hero.cta)}</a></div>
${s.chapters.map((c, i) => `<div class="chap" data-ch="${i + 1}"><h2>${esc(c.title)}</h2><p>${esc(c.body)}</p></div>`).join('\n')}
<div class="chap" data-ch="${s.chapters.length + 1}"><h2>${esc(s.name)}</h2><p>${esc(s.tagline)}</p><a class="btn" href="${main}">${esc(s.hero.cta)}</a></div>
<i class="bar" aria-hidden="true"><b></b></i></div></section>`
    : `<section class="hero"><div class="words"><h1>${esc(s.hero.title)}</h1><p>${esc(s.hero.body)}</p><a class="btn" href="${main}">${esc(s.hero.cta)}</a></div><div class="stage"><canvas ${filmAttrs(s, 2)} data-drag="1" role="img" aria-label="${esc(s.name)}"></canvas></div></section>`;
  const grid = feat.length ? (s.kind === 'store'
    ? `<section class="wrap block"><header class="blockhead"><h2>${esc(s.collection)}</h2><a href="${col}">See all ${s.products.length}</a></header><div class="grid">${feat.map((p) => card(s, p)).join('')}</div></section>`
    : `<section class="wrap block"><header class="blockhead"><h2>${esc(s.collection)}</h2><a href="${col}">See all ${s.products.length}</a></header>${rows(s, feat)}</section>`) : '';
  const f = s.features.length ? `<section class="flood"><div class="wrap feats">${s.features.map((x) => `<div><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p></div>`).join('')}</div></section>` : '';
  const ab = `${s.place ? `<figure class="place">${placeImg(s)}</figure>` : ''}<section class="wrap block split"><h2>${esc(s.about.title)}</h2><div class="prose">${paras(s.about.body.split(/\n{2,}/)[0])}<a class="text" href="about.html">Read more</a></div></section>`;
  return shell(s, { title: `${s.name}: ${s.tagline}`, desc: s.hero.body, page: 'index.html', body: head + grid + f + ab, film: s.motion });
}
const rows = (s, list) => `<ul class="rows">${list.map((p) => `<li><a href="${productFile(p)}"><span class="mini">${shot(p)}</span><span><b>${esc(p.name)}</b><small>${esc(p.blurb)}</small></span><span class="price">${money(p.price, s.currency)}</span></a></li>`).join('')}</ul>`;

function collection(s) {
  const groups = [...new Set(s.products.map((p) => p.group))], store = s.kind === 'store';
  const bar = `<div class="filters">${groups.length > 1 ? `<div class="chips" role="group" aria-label="Filter">${['All', ...groups].map((g, i) => `<button data-action="filter" data-group="${i ? esc(g) : ''}" aria-pressed="${!i}">${esc(g)}</button>`).join('')}</div>` : '<span></span>'}<div class="row">${s.extras.search ? `<label class="find">${icon('search')}<span class="sr">Search</span><input type="search" id="q" data-search placeholder="Search"></label>` : ''}<label><span class="sr">Sort</span><select data-sort id="sort"><option value="">Featured</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option><option value="name">Name</option></select></label></div></div>`;
  return shell(s, { title: `${s.collection} | ${s.name}`, desc: `${s.collection} from ${s.name}. ${s.tagline}`, page: collectionFile(s), body: `<section class="wrap block pagehead"><h1>${esc(s.collection)}</h1><p>${esc(s.tagline)}</p></section><section class="wrap">${store ? bar : ''}${store ? `<div class="grid" data-grid>${s.products.map((p) => card(s, p)).join('')}</div><p class="none" hidden>Nothing matches that search.</p>` : rows(s, s.products)}</section>` });
}
function product(s, p) {
  const store = s.kind === 'store', book = !store, more = s.products.filter((x) => x.id !== p.id).sort((a, b) => (b.group === p.group) - (a.group === p.group)).slice(0, 3);
  const view = p.image ? `<div class="viewer"><div class="stage">${shot(p)}</div></div>` : `<div class="viewer"><div class="stage"><canvas data-film="${p.model}" data-color="${p.color}" data-accent="${s.design.palette.accent}" data-chapters="1" data-drag="1" data-dark="${isDark(s.design.palette.surface) ? 1 : 0}" role="img" aria-label="${esc(p.name)}. Drag to turn it."></canvas><div class="turn"><button class="ico" data-action="spin-left" aria-label="Turn left">${icon('left')}</button><button class="ico" data-action="spin-right" aria-label="Turn right">${icon('right')}</button></div></div><div class="angles">${[['Front', -0.1], ['Side', 1.2], ['Back', 3.14], ['Close', 0.35]].map(([n, y], i) => `<button data-action="angle" data-yaw="${y}" data-zoom="${i === 3 ? 1.7 : 1}"><canvas data-still="${p.model}" data-color="${p.color}" data-yaw="${y}" data-zoom="${i === 3 ? 1.7 : 1}" aria-hidden="true"></canvas><span>${n}</span></button>`).join('')}</div></div>`;
  const opts = p.options.map((o, i) => `<fieldset class="opt" data-opt="${esc(o.name)}"><legend>${esc(o.name)} <b>${esc(o.values[0])}</b></legend><div class="chips">${o.values.map((v, k) => `<button type="button" data-action="option" data-value="${esc(v)}" aria-pressed="${!k}">${esc(v)}</button>`).join('')}</div></fieldset>`).join('');
  const buy = book ? `<a class="btn wide" href="${s.pages.includes('booking') ? `booking.html?for=${encodeURIComponent(p.id)}` : 'contact.html'}">${s.pages.includes('booking') ? (s.category === 'food' ? 'Book a table' : 'Book this') : 'Ask about this'}</a>` : `<div class="buyrow"><div class="qty"><button data-action="qty-down" aria-label="One less">−</button><output data-qty>1</output><button data-action="qty-up" aria-label="One more">+</button></div><button class="btn" data-action="add" data-id="${p.id}">Add to cart</button></div><button class="btn ghost wide" data-action="buy" data-id="${p.id}">Buy now</button>`;
  return shell(s, { title: `${p.name} | ${s.name}`, desc: p.blurb || `${p.name} from ${s.name}`, page: productFile(p), body: `<nav class="wrap crumbs" aria-label="Breadcrumb"><a href="${collectionFile(s)}">${esc(s.collection)}</a> / <span>${esc(p.name)}</span></nav><section class="wrap pdp">${view}<div class="info"><h1>${esc(p.name)}</h1><p class="price">${money(p.price, s.currency)}</p>${p.blurb ? `<p class="lede">${esc(p.blurb)}</p>` : ''}${opts}${buy}${p.about ? `<div class="prose">${paras(p.about)}</div>` : ''}${p.specs.length ? `<details open><summary>Details</summary><ul>${p.specs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}<details><summary>Questions about this?</summary><p><a href="contact.html">Send us a message</a> and a person will answer.</p></details></div></section>${more.length ? `<section class="wrap block"><header class="blockhead"><h2>You may also like</h2></header>${store ? `<div class="grid three">${more.map((x) => card(s, x)).join('')}</div>` : rows(s, more)}</section>` : ''}` });
}
const field = (id, label, o = '') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" ${o}></div>`;
const area = (id, label, o = '') => `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" name="${id}" rows="5" ${o}></textarea></div>`;
function contact(s) {
  const c = s.contact, facts = [c.email && ['Email', `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`], c.phone && ['Phone', `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>`], c.address && ['Address', esc(c.address)], c.hours && ['Hours', esc(c.hours)]].filter(Boolean);
  return shell(s, { title: `Contact | ${s.name}`, desc: `Get in touch with ${s.name}.`, page: 'contact.html', body: `<section class="wrap block split form"><div><h1>Talk to us</h1><p class="lede">Ask anything. A person reads every message.</p>${facts.length ? `<dl>${facts.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>` : ''}</div><form data-form="message">${field('name', 'Your name', 'required autocomplete="name" maxlength="80"')}${field('email', 'Email', 'type="email" required autocomplete="email" maxlength="120"')}${area('message', 'Message', 'required maxlength="2000"')}<button class="btn" type="submit">Send message</button><p class="msg" role="status"></p></form></section>` });
}
function booking(s) {
  return shell(s, { title: `Book | ${s.name}`, desc: `Book a time with ${s.name}.`, page: 'booking.html', body: `<section class="wrap block split form"><div><h1>Pick a time</h1><p class="lede">Choose what you need, a day and a time. We will confirm by email.</p></div><form data-form="booking">${s.products.length && s.category !== 'food' ? `<div class="field"><label for="service">What for</label><select id="service" name="service">${s.products.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}${p.price ? `, ${money(p.price, s.currency)}` : ''}</option>`).join('')}</select></div>` : ''}<fieldset class="opt"><legend>Day <b data-day-label></b></legend><div class="days" data-days></div></fieldset><fieldset class="opt"><legend>Time <b data-time-label></b></legend><div class="chips" data-times></div></fieldset><input type="hidden" name="day"><input type="hidden" name="time">${field('name', 'Your name', 'required autocomplete="name" maxlength="80"')}${field('email', 'Email', 'type="email" required autocomplete="email" maxlength="120"')}${field('phone', 'Phone (optional)', 'type="tel" autocomplete="tel" maxlength="30"')}<button class="btn" type="submit">Request this time</button><p class="msg" role="status"></p></form></section>` });
}
const faq = (s) => shell(s, { title: `Questions | ${s.name}`, desc: `Common questions about ${s.name}.`, page: 'faq.html', body: `<section class="wrap block split"><div><h1>Questions</h1><p class="lede">Not here? <a href="contact.html">Ask us</a>.</p></div><div class="faqs">${s.faq.map((q, i) => `<details${i ? '' : ' open'}><summary>${esc(q.q)}</summary>${paras(q.a)}</details>`).join('')}</div></section>` });
const aboutPage = (s) => shell(s, { title: `About | ${s.name}`, desc: s.tagline, page: 'about.html', body: `<section class="flood aboutflood"><div class="wrap"><h1>${esc(s.about.title)}</h1></div></section><section class="wrap block split"><div class="stage tall">${s.place ? placeImg(s) : `<canvas data-still="${s.subject.model}" data-color="${s.subject.color}" role="img" aria-label="${esc(s.name)}"></canvas>`}</div><div class="prose big">${paras(s.about.body)}<a class="btn" href="contact.html">Get in touch</a></div></section>` });
const gallery = (s) => { const it = s.products.length ? s.products : [{ name: s.name, model: s.subject.model, color: s.subject.color, id: 'x' }]; return shell(s, { title: `Gallery | ${s.name}`, desc: `A closer look at ${s.name}.`, page: 'gallery.html', body: `<section class="wrap block pagehead"><h1>Gallery</h1></section><section class="wrap mosaic">${it.slice(0, 12).map((p, i) => `<figure>${p.image ? shot(p) : `<canvas data-still="${p.model}" data-color="${p.color}" data-yaw="${[-0.3, 0.9, 0.2, 2.4][i % 4]}" data-zoom="${[1, 1.5, 1.15, 1.3][i % 4]}" role="img" aria-label="${esc(p.name)}"></canvas>`}<figcaption>${esc(p.name)}</figcaption></figure>`).join('')}</section>` }); };
const checkout = (s) => shell(s, { title: `Checkout | ${s.name}`, desc: `Finish your order with ${s.name}.`, page: 'checkout.html', body: `<section class="wrap block split form checkout"><form data-form="order"><h1>Checkout</h1>${field('name', 'Full name', 'required autocomplete="name" maxlength="80"')}${field('email', 'Email', 'type="email" required autocomplete="email" maxlength="120"')}${field('phone', 'Phone (optional)', 'type="tel" autocomplete="tel" maxlength="30"')}${field('address', 'Delivery address', 'required autocomplete="street-address" maxlength="240"')}${area('note', 'Anything we should know? (optional)', 'maxlength="600"')}<button class="btn wide" type="submit" data-pay>Place order</button><p class="msg" role="status"></p></form><aside class="summary"><h2>Your order</h2><div data-lines></div><p class="sum"><span>Total</span><b data-subtotal></b></p><p class="small" data-paynote></p></aside></section>` });
const notFound = (s) => shell(s, { title: `Not found | ${s.name}`, desc: s.tagline, page: '404.html', body: `<section class="wrap block pagehead"><h1>That page is not here.</h1><p>It may have moved, or the link may be wrong.</p><a class="btn" href="index.html">Back to the start</a></section>` });

export function css(s) {
  const p = s.design.palette, f = FONTS[s.design.font], fs_ = f.files.map(([fam, , w, st], i) => `@font-face{font-family:'${fam}';src:url(fonts/f${i}.woff2) format('woff2');font-weight:${w};${st ? `font-stretch:${st};` : ''}font-display:swap}`).join('\n');
  const dark = isDark(p.bg), vars = { bg: p.bg, ink: p.ink, tile: p.surface, accent: p.accent, 'on-accent': onColor(p.accent), link: readable(p.accent, p.bg), flood: p.flood, 'on-flood': contrast(p.flood, p.ink) >= 5 ? p.ink : onColor(p.flood), mute: mix(p.ink, p.bg, 0.32), line: mix(p.bg, p.ink, 0.16), 'on-tile': contrast(p.surface, p.ink) >= 4.5 ? p.ink : onColor(p.surface), r: s.design.radius + 'px' };
  return `/* ${s.name.replace(/[*/\\<>]/g, '')} */\n${fs_}\n:root{color-scheme:${dark ? 'dark' : 'light'};${Object.entries(vars).map(([k, v]) => `--${k}:${v}`).join(';')};--display:${f.display},system-ui,sans-serif;--body:${f.body},system-ui,sans-serif}\nh1,h2,.logo,.mega{font-family:var(--display);${f.css}}\n${read('runtime/site.css').toString()}`;
}

const NEEDS = { tee: ['jersey'], phone: ['photo'] }; // extra picture files some objects load
export const HOSTS = { hosted: 'hosted', preview: 'preview', zip: 'static' };
export function renderSite(s, { mode = 'static', payments = false, uploads = null } = {}) {
  const F = new Map(), store = s.kind === 'store';
  F.set('index.html', home(s));
  if (s.products.length) { F.set(collectionFile(s), collection(s)); for (const p of s.products) F.set(productFile(p), product(s, p)); }
  F.set('about.html', aboutPage(s)); F.set('contact.html', contact(s));
  if (s.pages.includes('booking')) F.set('booking.html', booking(s));
  if (s.pages.includes('faq')) F.set('faq.html', faq(s));
  if (s.pages.includes('gallery')) F.set('gallery.html', gallery(s));
  if (store) F.set('checkout.html', checkout(s));
  F.set('404.html', notFound(s));
  F.set('assets/site.css', css(s));
  const cfg = { mode, payments, currency: s.currency, symbol: CURRENCIES[s.currency], email: s.contact.email, endpoint: mode === 'static' ? '' : '_site' };
  F.set('assets/config.js', `// Settings you can change by hand.\n// email: where orders and messages go when there is no endpoint (opens the visitor's mail app).\n// endpoint: a form service URL that accepts JSON by POST, if you use one.\nwindow.SITE_CONFIG = ${js(cfg)};\n`);
  F.set('assets/data.js', `window.SITE_DATA = ${js({ name: s.name, hours: s.contact.hours, accent: s.design.palette.accent, products: s.products.map(({ id, name, price, model, color, image, payLink }) => ({ id, name, price, model, color, image: image ? 'assets/img/' + path.basename(image) : '', payLink })) })};\n`);
  F.set('assets/site.js', read('dist/runtime/site.js')); F.set('assets/studio.js', read('dist/runtime/studio.js'));
  FONTS[s.design.font].files.forEach((f, i) => F.set(`assets/fonts/f${i}.woff2`, read('node_modules/' + f[1])));
  const used = [...new Set([s.subject.model, ...s.products.filter((p) => !p.image).map((p) => p.model)])];
  F.set('assets/models/studio.js', read('dist/runtime/models/studio.js'));
  for (const m of used) { F.set(`assets/models/${m}.png`, read(`assets/models/${m}.png`)); for (const f of [m, ...(NEEDS[m] || [])]) if (fs.existsSync(path.join(ROOT, `dist/runtime/models/${f}.js`))) F.set(`assets/models/${f}.js`, read(`dist/runtime/models/${f}.js`)); }
  for (const u of [s.place, ...s.products.map((p) => p.image)]) if (u) { const b = photoBytes(u, uploads); if (b) F.set('assets/img/' + path.basename(u), b); }
  F.set('CREDITS.txt', creditsFor(used, [s.place, ...s.products.map((p) => p.image)].some((u) => u?.startsWith('/places/'))));
  return F;
}
const js = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
