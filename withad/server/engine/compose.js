// The built-in planner. Reads a plain-language brief and writes a complete spec without any
// outside service, so a build never fails because a provider is down.
import { placeFor } from './places.js';
import { PACKS } from './packs.js';
import { PALETTES, PALETTE_KEYS, COLOR_WORDS, mix, isDark, readable, contrast } from './design.js';
import { normalizeSpec, detectCategory, detectAppModules, wantsMotion, MODELS, CURRENCIES } from './spec.js';

const title = (s) => s.replace(/\s+/g, ' ').trim();
const STOP = new Set('a an the my our your new real best online store shop site website app brand for with and'.split(' '));

export function findName(b) {
  const pats = [/(?:called|named|name(?:\s+is|\s*:)|brand(?:\s+is|\s*:)|business(?:\s+is|\s*:))\s*["“'‘]([^"”'’\n]{2,40})["”'’]/i, /(?:called|named|name\s*(?:is|:)|brand\s*:)\s+((?:[A-Z0-9](?:[\w&'’-]|\.(?=\w))*)(?:\s+(?:&|and|of|the|[A-Z0-9](?:[\w&'’-]|\.(?=\w))*)){0,3})/, /(?:called|named)\s+([a-z0-9][\w'’&-]{1,24})\b/i, /^["“]([^"”\n]{2,40})["”]/, /^([A-Z](?:[\w&'’-]|\.(?=\w))+(?:\s+[A-Z&](?:[\w&'’-]|\.(?=\w))*){0,3})\s*(?:[-–—:,]|is\s)/];
  for (const p of pats) { const m = b.match(p); if (m) { const n = title(m[1]).replace(/[.,;:]+$/, ''); if (n && !STOP.has(n.toLowerCase())) return n; } }
  return '';
}
export function findProducts(b) {
  const out = [], seen = new Set(), cur = '(?:US|A|AU|C|NZ)?[$£€]', add = (n, p, blurb = '') => {
    n = title(n).replace(/^.*\b(?:selling|sells?|offering|offers?)\b\s+/i, '').replace(/^(?:and|or|the|a|an|products?|items?|menu|services?|sell(?:ing)?|we sell|i sell|with|like|including|include|add)\b[:\s]*/i, '').replace(/^(?:products?|items?|menu|services?)\s*[:-]\s*/i, '').replace(/[-–—:,(]+$/, '').trim();
    if (n.length < 2 || n.length > 60 || n.split(' ').length > 8 || seen.has(n.toLowerCase()) || /\b(budget|cost me|price range|from|starting|between|under|over|hosting|month)\b/i.test(n)) return;
    seen.add(n.toLowerCase()); out.push({ name: n[0].toUpperCase() + n.slice(1), price: Number(String(p).replace(/,/g, '')), blurb: title(blurb) }); };
  for (const line of b.split(/\n|;|•|(?<=\d)\.\s|(?<!\b(?:No|Mr|Mrs|Ms|Dr|St|Vol|vs))[.!?]["”']?\s+(?=[A-Z\d"“])|(?<!\d),(?!\d{3}\b)|,(?=\s)|\band\b(?=[^,\n;]{2,50}(?:[$£€]))/)) {
    const m = line.match(new RegExp(`^\\s*(?:[-*]|\\d+[.)])?\\s*(.{2,70}?)\\s*(?:[-–—:(]|\\bfor\\b|\\bat\\b)?\\s*${cur}\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)\\)?\\s*(?:[-–—:]\\s*(.{3,150}))?`, 'i'));
    if (m) { let n = m[1]; const c = n.lastIndexOf(':'); if (c > 0 && c < n.length - 2) n = n.slice(c + 1); add(n, m[2], m[3]); }
  }
  return out.slice(0, 40);
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const colourHits = (t) => { let rest = ` ${t.toLowerCase()} `; const hits = []; for (const w of Object.keys(COLOR_WORDS).sort((a, b) => b.length - a.length)) { const re = new RegExp(`\\b${w}\\b`, 'g'); let m; while ((m = re.exec(rest))) hits.push([m.index, w]); rest = rest.replace(re, ' '.repeat(w.length)); } return hits.sort((a, b) => a[0] - b[0]).map(([, w]) => w); };
export function paletteFrom(b, pack) {
  const hexes = b.match(/#[0-9a-f]{6}\b/gi) || [], hits = colourHits(b.replace(/(^|\n)\s*[-*\d].*[$£€]\s?\d.*/g, ' ')), dark = /\b(dark|moody|night|black background|noir)\b/i.test(b), light = /\b(light|bright|white background|clean white|minimal)\b/i.test(b);
  if (!hexes.length && !hits.length) { const k = dark ? pack.palettes.find((p) => isDark(PALETTES[p].bg)) || 'midnight' : light ? pack.palettes.find((p) => !isDark(PALETTES[p].bg)) || 'studio' : pack.palettes[b.length % pack.palettes.length]; return { ...PALETTES[k] }; }
  const cs = [...new Set([...hexes.map((h) => h.toLowerCase()), ...hits.map((h) => COLOR_WORDS[h])])], neutral = (h) => ['black', 'white', 'cream', 'beige', 'sand', 'grey', 'gray', 'charcoal', 'silver'].some((n) => COLOR_WORDS[n] === h);
  const ground = dark || (hits.includes('black') && !hits.includes('white') && !light) ? '#111214' : cs.find((c) => ['cream', 'beige', 'sand'].some((n) => COLOR_WORDS[n] === c)) ? '#faf5ea' : '#ffffff';
  const strong = cs.filter((c) => !neutral(c)), main = strong[0] || (isDark(ground) ? '#e9e9e6' : '#17181a'), second = strong[1] || main, d = isDark(ground);
  return { bg: ground, ink: d ? '#f4f3f0' : mix('#101112', main, 0.18), surface: !d && second !== main && contrast(second, ground) < 3 ? mix(ground, second, 0.5) : mix(ground, main, d ? 0.14 : 0.13), accent: contrast(second, ground) >= 3 ? second : contrast(main, ground) >= 3 ? main : readable(second, ground, 3.2), flood: d ? mix(ground, main, 0.22) : strong.length ? main : mix(ground, '#101112', 0.14) };
}
const about = (n, c) => ({
  store: `${n} makes and sells ${c}. We keep the range small so every piece earns its place.\n\nIf something is not right when it arrives, tell us and we will sort it out.`,
  site: `${n} is here to make this easy. You tell us what you need, we tell you how it works and what it costs, and then we get on with it.\n\nQuestions are welcome before, during and after.`,
}); 
const NOUN = { watches: 'watches', fragrance: 'fragrance', skincare: 'skincare', candles: 'candles and homeware', drinks: 'drinks', coffee: 'coffee', jewellery: 'jewellery', audio: 'audio gear', tech: 'everyday tech', lighting: 'lighting', furniture: 'furniture', sneakers: 'sneakers', bags: 'bags', fashion: 'clothing', food: 'food worth queueing for', plants: 'plants', fitness: 'training gear', realestate: 'homes', photography: 'photography', books: 'books and stationery', salon: 'hair and beauty', service: 'home services', studio: 'design work' };

export function modelFor(name, pack) {
  const t = name.toLowerCase(), map = [['haircut|beard|shave|trim|fade', 'barber'], ['ring|necklace|earring|bracelet', 'ring'], ['watch|chrono', 'watch'], ['headphone|earbud|buds', 'headphones'], ['speaker|soundbar', 'speaker'], ['phone|tablet|laptop', 'phone'], ['lamp|light', 'lamp'], ['candle|diffuser', 'candle'], ['mug|cup|coffee|latte|espresso|tea|brew|cappuccino', 'cup'], ['cream|balm|mask|scrub|jar|wax|honey|jam', 'jar'], ['perfume|serum|oil|cologne|spray|parfum|wine|sauce', 'bottle'], ['soda|cola|can|juice|beer|drink|water|lemonade', 'can'], ['shoe|sneaker|boot|trainer|runner|slide', 'shoe'], ['bag|tote|backpack|purse|wallet|duffel', 'bag'], ['tee|shirt|hoodie|jumper|sweater|jacket|crewneck|jersey', 'tee'], ['chair|sofa|stool|couch|bench', 'chair'], ['plant|flower|bouquet|fern|cactus', 'plant'], ['croissant|pastry|bread|loaf|bagel|danish', 'croissant'], ['cake|tart|cheesecake|dessert|cupcake|muffin', 'cake'], ['burger|sandwich|stack|bun', 'burger'], ['dumbbell|weight|kettlebell|barbell', 'dumbbell'], ['tool|toolbox|repair', 'toolbox'], ['house|villa|apartment|cottage', 'house'], ['camera|lens|shoot|portrait|session', 'camera'], ['book|notebook|planner|journal|guide|course|ebook', 'book']];
  for (const [re, m] of map) if (new RegExp(`\\b(?:${re})s?\\b`).test(t)) return m; return pack.model;
}
const FAQ = {
  store: [['How do I place an order?', 'Add what you like to the cart, enter your details at checkout and send it through.'], ['Can I change my order?', 'Yes, if it has not been packed yet. Contact us as soon as you can with your name and what to change.'], ['Something arrived damaged. What now?', 'Send us a photo through the contact page and we will make it right.'], ['How do I reach a person?', 'Use the contact page. A real person reads every message.']],
  site: [['How do I book?', 'Pick a day and time on the booking page and we will confirm it with you.'], ['Can I move my booking?', 'Yes. Send us a message with your name and a time that suits you better.'], ['How much will it cost?', 'Prices are listed next to each option. If you need something different, ask and we will quote it.']],
};
const FEATURES = { store: [['Chosen, not stocked', 'A small range we can stand behind.'], ['Simple to buy', 'Clear prices and a checkout that takes a minute.'], ['Easy to reach', 'Questions go to a person, not a queue.']], site: [['Clear prices', 'You know the cost before we start.'], ['Book online', 'Choose a time in under a minute.'], ['One point of contact', 'The person you talk to is the person who helps.']] };
const HABITS = ['Drink water', 'Move for 20 minutes', 'Read ten pages', 'Lights out by 11'];

export function compose(brief, { kind = 'store', motion } = {}) {
  const b = brief.trim(), cat = detectCategory(b) || (kind === 'store' ? 'fashion' : kind === 'app' ? 'tech' : 'studio'), pack = PACKS[cat], starter = [];
  const name = findName(b) || pack.names[b.length % pack.names.length]; if (!findName(b)) starter.push(`The name “${name}”. Your brief did not give one.`);
  const found = findProducts(b), site = kind === 'site', svc = site || pack.service, base = (site && pack.siteItems) || pack.items;
  let products;
  if (found.length) { products = found.map((p, i) => { const words = colourHits(p.name), t = base[i % base.length]; return { ...p, model: modelFor(p.name, pack), color: words.length ? COLOR_WORDS[words[0]] : t[4], group: t[5], image: t[6] || '', blurb: p.blurb || '', options: svc ? [] : pack.options.map(([n, values]) => ({ name: n, values })), specs: [] }; }); const gs = new Set(products.map((p) => p.group)); if (gs.size > 1 && products.length < 5) products.forEach((p) => { p.group = pack.label; }); }
  else { products = base.map(([n, price, blurb, model, color, group, image]) => ({ name: n, image: image || '', price, blurb, model, color, group, options: svc ? [] : pack.options.map(([x, values]) => ({ name: x, values })), specs: pack.specs })); starter.push(`${products.length} ${svc ? 'services' : 'products'} with example names, prices and details.`); }
  const email = b.match(/[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}/i)?.[0] || '', phone = b.match(/(?:phone|call|tel|mobile|text)[^\d+]{0,12}(\+?[\d][\d\s()-]{6,18}\d)/i)?.[1] || '', address = b.match(/(?:address|located at|visit us at|find us at)\s*(?:is|:)?\s*([^\n.;]{6,120})/i)?.[1] || '', hours = b.match(/(?:hours|open)\s*(?:are|:)\s*([^\n.;]{4,100})/i)?.[1] || '', instagram = b.match(/(?:instagram|ig|insta)\s*(?:is|:)?\s*@?([\w.]{2,30})/i)?.[1] || '';
  if (!email) starter.push('A contact email. Add yours so messages have somewhere to go.');
  const currency = /\b(aud|australia|australian|sydney|melbourne|brisbane|perth)\b|A\$/i.test(b) ? 'AUD' : /£|\b(gbp|uk|london|pounds)\b/i.test(b) ? 'GBP' : /€|\beuros?\b/i.test(b) ? 'EUR' : /\b(cad|canada|toronto)\b|C\$/i.test(b) ? 'CAD' : /\b(nzd|new zealand|auckland)\b/i.test(b) ? 'NZD' : 'USD';
  const pages = ['about', 'contact']; if (/\bfaqs?\b|questions/i.test(b) || !site) pages.push('faq'); if (/\b(book|booking|bookings|appointment|reserv\w+|schedule)\b/i.test(b) || (site && pack.booking)) pages.push('booking'); if (/\b(gallery|lookbook|portfolio|photos)\b/i.test(b)) pages.push('gallery');
  const font = /\b(elegant|luxury|luxurious|premium|classy)\b/i.test(b) ? 'playfair' : /\b(bold|loud|street|sport|sporty)\b/i.test(b) ? 'anton' : /\b(techy|futuristic|modern tech|geometric)\b/i.test(b) ? 'grotesk' : /\b(soft|friendly|warm|cosy|cozy)\b/i.test(b) ? 'fraunces' : pack.font;
  const direction = /\b(minimal|minimalist|clean|simple)\b/i.test(b) ? 'gallery' : /\b(bold|loud|colou?rful|fun)\b/i.test(b) ? 'poster' : pack.dir;
  const palette = paletteFrom(b, pack), noun = NOUN[cat], hitsAll = colourHits(b), seen3d = hitsAll.filter((h) => contrast(COLOR_WORDS[h], palette.bg) > 1.6), subj = seen3d.length ? seen3d : hitsAll;
  let modules = detectAppModules(b); if (kind === 'app') { const strong = modules.filter((m) => ['habits', 'journal', 'timer'].includes(m)); if (pack.booking && !strong.length && !modules.includes('booking')) modules.push('booking'); if (!strong.length && !modules.includes('catalog')) modules.unshift('catalog'); modules = [...modules.slice(0, 3), 'contact']; if (!modules.includes('catalog') && !modules.includes('booking')) { products = []; starter.splice(0, starter.length, ...starter.filter((x) => !/example names/.test(x))); } if (modules.includes('habits')) starter.push('The first few habits, as examples.'); }
  if (kind !== 'app' && (placeFor(cat) || products.some((p) => p.image))) starter.push('The photos of places are stock photos, not your business. Add your own under Edit.');
  if (!found.length || kind !== 'app') starter.push('The story, headline and questions are drafted for you. Read them before you publish.');
  const tag = b.match(/(?:tagline|slogan)\s*(?:is|:)?\s*["“]?([^"”\n.]{4,100})/i)?.[1], k = svc ? 'site' : 'store';
  return normalizeSpec({ kind, motion: motion ?? wantsMotion(b), category: cat, name, tagline: tag || pack.tag, currency, design: { palette, font, direction, radius: direction === 'poster' ? 18 : direction === 'gallery' ? 2 : 6 },
    hero: { title: pack.hero, body: tag || pack.tag, cta: svc ? 'Book a time' : pack.cta }, subject: { model: found.length ? modelFor(found[0].name, pack) : pack.model, color: subj.length ? COLOR_WORDS[subj[0]] : pack.color },
    chapters: pack.chapters.map(([t, d]) => ({ title: t, body: d })), collection: svc ? pack.siteLabel || 'Services' : pack.label, products, features: FEATURES[k].map(([t, d]) => ({ title: t, body: d })), about: { title: `Hello from ${name}.`, body: about(name, noun)[k] }, faq: FAQ[k].map(([q, a]) => ({ q, a })),
    contact: { email, phone, address, hours, instagram }, pages, extras: { search: true, favourites: /\b(wishlist|favou?rites?|save for later)\b/i.test(b) || kind === 'app', newsletter: /\b(newsletter|email list|mailing list|subscribe)\b/i.test(b) }, modules, habits: modules.includes('habits') ? HABITS : [], starter });
}

// Plain-language changes, handled without an outside planner. Returns what it understood.
export function revise(spec, ask) {
  const s = structuredClone(spec), did = [], a = ask.trim(), lc = a.toLowerCase(); let m;
  if ((m = a.match(/(?:rename|call|change (?:the )?name)\b(?:\s+(?:it|this|us|the\s+\w+))?(?:\s+to)?\s+["“']?([^"”'\n.]{2,40})/i))) { const old = s.name; s.name = title(m[1]); for (const o of [s.about, s.hero]) for (const k in o) if (typeof o[k] === 'string') o[k] = o[k].replaceAll(old, s.name); did.push(`Renamed to ${s.name}`); }
  if ((m = a.match(/(?:headline|hero title|hero)[^"“]{0,24}?(?:to|:|say(?:s|ing)?)\s*["“']?([^"”'\n]{3,90})/i))) { s.hero.title = title(m[1]); did.push('Changed the headline'); }
  if ((m = a.match(/(?:tagline|slogan)[^"“]{0,20}?(?:to|:)\s*["“']?([^"”'\n]{3,100})/i))) { s.tagline = s.hero.body = title(m[1]); did.push('Changed the tagline'); }
  const newP = findProducts(a);
  if (newP.length) { const pack = PACKS[s.category]; for (const p of newP) { const old = s.products.find((x) => x.name.toLowerCase() === p.name.toLowerCase()); if (old) { old.price = p.price; did.push(`Set ${old.name} to ${CURRENCIES[s.currency]}${p.price}`); } else { const cw = colourHits(p.name)[0]; s.products.push({ ...p, model: modelFor(p.name, pack), color: cw ? COLOR_WORDS[cw] : s.subject.color, group: s.products[0]?.group, options: s.products[0]?.options || [], specs: [] }); did.push(`Added ${p.name}`); } } }
  if ((m = a.match(/(?:remove|delete|drop)\s+(?:the\s+)?["“']?([^"”'\n,.]{2,60})/i))) { const t = m[1].toLowerCase().replace(/\s+(product|item|page)$/, '').trim(); const i = s.products.findIndex((p) => p.name.toLowerCase() === t); if (i >= 0) { did.push(`Removed ${s.products[i].name}`); s.products.splice(i, 1); } else { const pg = ['faq', 'booking', 'gallery'].find((p) => t.includes(p)); if (pg && s.pages.includes(pg)) { s.pages = s.pages.filter((p) => p !== pg); did.push(`Removed the ${pg} page`); } } }
  else for (const [re, pg] of [[/\bfaq|questions\b/, 'faq'], [/\bbook(ing|ings)?\b|appointment/, 'booking'], [/\bgallery|lookbook\b/, 'gallery']]) if (re.test(lc) && !s.pages.includes(pg) && !(s.kind === 'app')) { s.pages.push(pg); if (pg === 'faq' && !s.faq.length) s.faq = FAQ.store.map(([q, x]) => ({ q, a: x })); did.push(`Added a ${pg === 'faq' ? 'questions' : pg} page`); }
  if (!newP.length && !/rename|headline|tagline/.test(lc)) {
    const hits = colourHits(a), hex = a.match(/#[0-9a-f]{6}\b/i);
    if (hits.length || hex) { const c = hex ? hex[0] : COLOR_WORDS[hits[0]]; if (/\b(object|model|watch|bottle|3d|product shot)\b/.test(lc)) { s.subject.color = c; did.push('Recoloured the hero object'); } else if (/background/.test(lc)) { const d = isDark(c); s.design.palette = { bg: c, ink: d ? '#f5f4f1' : '#141516', surface: mix(c, d ? '#ffffff' : '#000000', 0.09), accent: s.design.palette.accent, flood: mix(c, s.design.palette.accent, 0.3) }; did.push('Changed the background'); } else { s.design.palette = paletteFrom(a, PACKS[s.category]); did.push(`Rebuilt the palette around ${hex ? c : hits.join(' and ')}`); } }
    else if (/\b(dark|darker|night)\b/.test(lc)) { const p = s.design.palette; s.design.palette = { bg: '#101214', ink: '#f3f3f1', surface: mix('#101214', p.accent, 0.13), accent: readable(p.accent, '#101214', 4), flood: mix('#101214', p.accent, 0.2) }; did.push('Switched to a dark look'); }
    else if (/\b(light|lighter|brighter|white)\b/.test(lc)) { const p = s.design.palette; s.design.palette = { bg: '#ffffff', ink: '#131415', surface: mix('#ffffff', p.accent, 0.12), accent: readable(p.accent, '#ffffff', 3.2), flood: p.accent }; did.push('Switched to a light look'); }
  }
  for (const [re, f] of [[/elegant|luxur|premium|classy|serif/, 'playfair'], [/\bbold(er)?\b|loud|sporty|condensed/, 'anton'], [/techy|futuristic|geometric/, 'grotesk'], [/friendly|softer|warm(er)?/, 'fraunces'], [/wide|strong(er)?/, 'archivo']]) if (re.test(lc) && s.design.font !== f && !newP.length) { s.design.font = f; did.push('Changed the type'); break; }
  if (/\b(add|make|turn|want).{0,40}\b(motion|cinematic|scroll|3d)\b/.test(lc) && !s.motion && s.kind !== 'app') { s.motion = true; did.push('Added the scroll film'); }
  if (/\b(remove|no|without)\b.{0,20}\b(motion|film|3d)\b/.test(lc) && s.motion) { s.motion = false; did.push('Removed the scroll film'); }
  if (/newsletter|mailing list/.test(lc)) { s.extras.newsletter = !/remove|delete|no /.test(lc); did.push(s.extras.newsletter ? 'Added a newsletter form' : 'Removed the newsletter form'); }
  if (/wishlist|favou?rites/.test(lc)) { s.extras.favourites = !/remove|delete|no /.test(lc); did.push(s.extras.favourites ? 'Added favourites' : 'Removed favourites'); }
  if ((m = a.match(/[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}/i))) { s.contact.email = m[0]; s.starter = s.starter.filter((x) => !/contact email/.test(x)); did.push(`Set the contact email to ${m[0]}`); }
  return { spec: normalizeSpec(s), did };
}
