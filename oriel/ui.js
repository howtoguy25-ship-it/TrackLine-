// Page furniture: menu, bag, builder, FAQ, policies. Works even if 3D is unavailable.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const money = n => '$' + n.toLocaleString('en-US');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };

const state = { fin: 0, store: 0, bag: [], page: 0 };
try {
  const s = JSON.parse(localStorage.oriel || '{}');
  if (FINISHES[s.fin]) state.fin = s.fin;
  if (STORAGE[s.store]) state.store = s.store;
  if (Array.isArray(s.bag)) state.bag = s.bag.filter(b => FINISHES[b.fin] && STORAGE[b.store] && b.n > 0);
} catch {}
const save = () => { try { localStorage.oriel = JSON.stringify({ fin: state.fin, store: state.store, bag: state.bag }); } catch {} };
const film = { finish() {}, page() {}, time: {} }; // film.js fills this in

/* finishes */
$$('[data-dots]').forEach(d => d.innerHTML = FINISHES.map((f, i) => `<button type="button" data-set="${i}" style="--c:${f.body}" aria-label="${f.name}"></button>`).join(''));
function setFinish(i, dir) {
  const n = FINISHES.length, was = state.fin;
  state.fin = (i % n + n) % n;
  const f = FINISHES[state.fin];
  $('#finName').textContent = $('#finName2').textContent = f.name;
  $$('[data-set]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.set === state.fin));
  document.documentElement.style.setProperty('--pop', f.pop);
  if (dir === undefined) dir = Math.sign(state.fin - was);
  film.finish(dir); save();
}
$$('[data-set]').forEach(b => b.onclick = () => setFinish(+b.dataset.set));
$$('[data-fin]').forEach(b => b.onclick = () => setFinish(state.fin + +b.dataset.fin, +b.dataset.fin));

/* phone screens */
$('#pgTabs').innerHTML = PAGES.map((p, i) => `<button type="button" data-page="${i}">${p.name}</button>`).join('');
function setPage(i) {
  state.page = clamp(i, 0, PAGES.length - 1);
  const p = PAGES[state.page];
  $('#pgT').textContent = p.name; $('#pgD').textContent = p.text;
  if (!calm.matches) $$('#pgT,#pgD').forEach((e, k) => e.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: k * 70, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  $$('[data-page]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.page === state.page));
  film.page();
}
$$('[data-page]').forEach(b => b.onclick = () => setPage(+b.dataset.page));
$$('[data-pg]').forEach(b => b.onclick = () => setPage((state.page + +b.dataset.pg + PAGES.length) % PAGES.length));

/* builder and bag */
$('#stores').innerHTML = STORAGE.map((s, i) => `<label><input type="radio" name="store" id="st${i}" value="${i}"><span>${s.gb}<small>${money(s.price)}</small></span></label>`).join('');
function setStore(i) { state.store = i; $('#st' + i).checked = true; $('#price').textContent = money(STORAGE[i].price); save(); }
$('#stores').onchange = e => setStore(+e.target.value);
$('#buildForm').onsubmit = e => {
  e.preventDefault();
  const b = state.bag.find(b => b.fin === state.fin && b.store === state.store);
  b ? b.n++ : state.bag.push({ fin: state.fin, store: state.store, n: 1 });
  drawBag(); save(); openD('bag');
};
function drawBag(done) {
  const n = state.bag.reduce((a, b) => a + b.n, 0);
  $('#bagN').textContent = n;
  $('#bagBtn').setAttribute('aria-label', `Bag, ${n} ${n === 1 ? 'phone' : 'phones'}`);
  $('#bagBody').innerHTML = n ? state.bag.map((b, i) => `<div class="item" style="--c:${FINISHES[b.fin].body}"><i></i><div><b>Oriel, ${FINISHES[b.fin].name}</b><br>${STORAGE[b.store].gb}<div class="qty"><button data-q="${i},-1" aria-label="One fewer">−</button><span>${b.n}</span><button data-q="${i},1" aria-label="One more">+</button></div></div><span>${money(STORAGE[b.store].price * b.n)}</span></div>`).join('')
    + `<div class="sum"><span>Total</span><span>${money(state.bag.reduce((a, b) => a + STORAGE[b.store].price * b.n, 0))}</span></div><p>This is a concept shop, so there is no payment step and nothing will be sent.</p><button class="btn" data-done>Finish sample order</button>`
    : `<p>${done ? 'Sample order finished. You haven’t been charged, and your bag is empty again.' : 'Nothing in here yet. Pick a finish and a size, and it will show up.'}</p><button class="btn" data-build>${done ? 'Build another' : 'Build yours'}</button>`;
}
$('#bagBody').onclick = e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.q) { const [i, d] = t.dataset.q.split(',').map(Number); state.bag[i].n += d; if (state.bag[i].n < 1) state.bag.splice(i, 1); drawBag(); save(); ($(`[data-q="${i},${d}"]`) || $('#bagBody .btn')).focus(); }
  else if ('done' in t.dataset) { state.bag = []; drawBag(true); save(); $('#bagBody .btn').focus(); }
  else { closeD(); go('build'); }
};

/* dialogs, and the menu's wave: a line drops, then pulls the panel out behind it */
let openId = null, raf = 0;
function wave(opening, end) {
  const W = innerWidth, H = innerHeight, w = Math.min(420, W * .86), t0 = performance.now(), dur = calm.matches ? 1 : opening ? 1700 : 520;
  cancelAnimationFrame(raf);
  (function f(now) {
    const p = clamp((now - t0) / dur), s = p * dur / 1000;
    let x, amp, drop = 1;
    if (opening) {
      drop = calm.matches ? 1 : smooth(s / .38);
      const q = Math.max(0, s - .25);
      x = calm.matches || p === 1 ? W - w : W - 10 - (w - 10) * (1 - Math.exp(-6.5 * q) * Math.cos(7.5 * q));
      amp = p === 1 ? 6 : 6 + 46 * Math.exp(-3 * q) * Math.min(1, s * 5);
    } else { const q = smooth(p); x = W - w + (w + 60) * q; amp = 6 + 40 * Math.sin(Math.PI * p); }
    let d = '';
    for (let i = 0; i <= 48; i++) { const y = H * i / 48 * drop; d += `${i ? 'L' : 'M'}${(x + 8 + amp * Math.sin(i / 48 * 9 - s * 8)).toFixed(1)} ${y.toFixed(1)}`; }
    $('#wline').setAttribute('d', d);
    $('#wave').setAttribute('d', d + `L${W + 90} ${H * drop}L${W + 90} 0Z`);
    p < 1 ? raf = requestAnimationFrame(f) : end && end();
  })(t0);
}
function openD(id) {
  if (openId) return;
  const d = $('#' + id); openId = id;
  if (!d.open) d.showModal();
  d.offsetWidth; d.classList.add('in');
  if (id === 'menu') wave(true);
}
function closeD() {
  if (!openId) return;
  const id = openId, d = $('#' + id); openId = null; d.classList.remove('in');
  const end = () => { if (openId !== id) d.close(); };
  id === 'menu' ? wave(false, end) : setTimeout(end, calm.matches ? 0 : 450);
}
$('#menuBtn').onclick = () => openD('menu');
$('#bagBtn').onclick = () => openD('bag');
$('[data-open]').onclick = () => openD('bag');
$$('[data-close]').forEach(b => b.onclick = closeD);
$$('dialog').forEach(d => { d.oncancel = e => { e.preventDefault(); closeD(); }; d.onclick = e => e.target === d && closeD(); });
addEventListener('resize', () => openId === 'menu' && wave(true));
$('#menuNav').innerHTML = [['top','The phone'],['inside','Inside'],['lens','Lens'],['screens','Screens'],['build','Build yours'],['specs','Numbers'],['faq','Questions'],['policies','Terms and policies']].map(([h, t], i) => `<a href="#${h}" style="--i:${i + 1}">${t}</a>`).join('');

/* numbers, questions, policies */
$('#specList').innerHTML = SPECS.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
$('#faqs').innerHTML = FAQS.map(([q, a]) => `<details><summary>${q}</summary><div class="ans"><p>${a}</p></div></details>`).join('');
$$('details').forEach(d => {
  const a = d.querySelector('.ans'); let an;
  d.querySelector('summary').onclick = e => {
    e.preventDefault();
    const up = !d.classList.contains('up'), from = d.open ? a.offsetHeight : 0;
    d.classList.toggle('up', up); d.open = true; an?.cancel();
    an = a.animate({ height: [from + 'px', (up ? a.scrollHeight : 0) + 'px'], opacity: [up ? 0 : 1, up ? 1 : 0] }, { duration: calm.matches ? 1 : 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
    an.onfinish = () => { if (!up) d.open = false; };
  };
});
$('#q').oninput = e => {
  const q = e.target.value.trim().toLowerCase(); let n = 0;
  $$('details').forEach(d => { const hit = d.textContent.toLowerCase().includes(q); d.hidden = !hit; n += hit; });
  $('#qNone').textContent = n ? (q ? `${n} ${n === 1 ? 'answer' : 'answers'}` : '') : 'No match. Try a shorter word.';
};
const lk = Object.keys(LEGAL);
$('#lTabs').innerHTML = lk.map(k => `<button role="tab" id="tab-${k}" data-l="${k}" aria-controls="p-${k}">${LEGAL[k][0]}</button>`).join('');
$('#lPanels').innerHTML = lk.map(k => `<article role="tabpanel" id="p-${k}" aria-labelledby="tab-${k}">${LEGAL[k][1].map(([h, t]) => `<div><h3>${h}</h3><p>${t}</p></div>`).join('')}</article>`).join('');
function setLegal(k) {
  lk.forEach(j => { $('#p-' + j).hidden = j !== k; const t = $('#tab-' + j); t.setAttribute('aria-selected', j === k); t.tabIndex = j === k ? 0 : -1; });
  if (!calm.matches) $('#p-' + k).animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'ease-out' });
}
$('#lTabs').onclick = e => e.target.dataset.l && setLegal(e.target.dataset.l);
$('#lTabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const k = lk[(lk.indexOf(e.target.dataset.l) + d + lk.length) % lk.length]; setLegal(k); $('#tab-' + k).focus(); };

/* gliding to a place on the page; any wheel, touch or key takes back control */
let glide = 0;
function whereIs(k) {
  if (k in film.time) return $('#top').offsetTop + film.time[k] * film.unit();
  const el = lk.includes(k) ? $('#policies') : $('#' + k) || $(`[data-s="${k}"]`);
  return el ? el.getBoundingClientRect().top + scrollY : null;
}
function go(k, instant) {
  if (lk.includes(k)) setLegal(k);
  const to = whereIs(k); if (to === null) return;
  try { history.replaceState(null, '', '#' + k); } catch {}
  cancelAnimationFrame(glide);
  const from = scrollY, D = to - from;
  if (instant || calm.matches) return scrollTo(0, to);
  const dur = clamp(700 + Math.abs(D) / innerHeight * 260, 900, 3200), t0 = performance.now();
  (function f(now) { const p = clamp((now - t0) / dur); scrollTo(0, from + D * smooth(p)); if (p < 1) glide = requestAnimationFrame(f); })(t0);
}
['wheel', 'touchstart', 'keydown'].forEach(t => addEventListener(t, () => cancelAnimationFrame(glide), { passive: true }));
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"],[data-go]'); if (!a) return;
  e.preventDefault(); const k = a.dataset.go || a.hash.slice(1);
  if (openId) closeD();
  go(k);
});
addEventListener('hashchange', () => go(location.hash.slice(1)));

/* titles are built from letters that fly together */
$$('[data-split]').forEach((h, n) => {
  const t = h.textContent; h.setAttribute('aria-label', t); let k = n * 7;
  h.innerHTML = t.split(' ').map(w => `<span aria-hidden="true">${[...w].map(c => `<span>${c}</span>`).join('')}</span>`).join(' ');
  h.bits = [...h.querySelectorAll('span span')].map(el => { const r = m => Math.sin(++k * m) ; return { el, x: r(12.9) * 260, y: r(78.2) * 200, r: r(37.7) * 70, d: (r(4.1) + 1) / 2 * .35 }; });
});
function gather(h, p) { // 0 scattered, 1 set
  p = calm.matches ? 1 : clamp(p); if (h.p === p) return; h.p = p;
  for (const b of h.bits) { const q = 1 - smooth((p - b.d) / .65); b.el.style.cssText = q ? `transform:translate(${b.x * q}px,${b.y * q}px) rotate(${b.r * q}deg);opacity:${(1 - q).toFixed(3)}` : ''; }
}
const loose = $$('.band [data-split]');
function gatherBands() { for (const h of loose) { const r = h.getBoundingClientRect(); if (r.top < innerHeight * 1.3) gather(h, .25 + .75 * (innerHeight * 1.05 - r.top) / (innerHeight * .45)); } }
addEventListener('scroll', gatherBands, { passive: true });

setFinish(state.fin, 0); setStore(state.store); setPage(0); setLegal('terms'); drawBag(); gatherBands();
