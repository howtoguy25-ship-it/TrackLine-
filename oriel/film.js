// The film: scroll position in, camera moves out.
(async () => {
  const stage = $('#stage'), track = $('#top'), canvas = $('#gl'), root = document.documentElement;
  await Promise.race([Promise.all([document.fonts.load('600 40px Display'), document.fonts.load('500 40px Text')]).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  let renderer;
  const flat = () => { root.classList.add('no3d'); $$('[data-split]').forEach(h => gather(h, 1)); const f = FINISHES[state.fin]; root.style.setProperty('--g1', f.g1); root.style.setProperty('--g2', f.g2); };
  film.finish = () => { const f = FINISHES[state.fin]; root.style.setProperty('--g1', f.g1); root.style.setProperty('--g2', f.g2); };
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return flat(); }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const P = makePhone(renderer), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 200), K = 2 * Math.tan(14 * Math.PI / 180);
  scene.environment = P.env; scene.add(P.phone);
  scene.add(new THREE.HemisphereLight('#fff3e6', '#5b4a44', 1.5)); // soft fill only, so the glass never flares
  // dust in the light
  const N = 170, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) dp.set([(Math.sin(i * 91.7) * 43758 % 1) * 16, (Math.sin(i * 47.3) * 24634 % 1) * 10, (Math.sin(i * 12.1) * 9631 % 1) * 9], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#ffe9d6', size: .035, transparent: true, opacity: .5, depthWrite: false })); scene.add(dust);

  // Poses: x,y as a share of the view; h,w the phone's largest share of view height and width.
  const PI = Math.PI;
  const WIDE = {
    hero: { x: 0, y: -.01, h: .84, w: .9, rx: 0, ry: 0, e: 0 }, face: { x: 0, y: 0, h: 1.5, w: .96, rx: 0, ry: 0, e: 0 },
    open: { x: .17, y: -.07, h: .5, w: .2, rx: .2, ry: -.98, e: 1 }, open2: { x: .17, y: -.07, h: .53, w: .21, rx: .16, ry: -1.12, e: 1 },
    whole: { x: .2, y: 0, h: .74, w: .4, rx: .06, ry: .5, e: 0 }, whole2: { x: .2, y: 0, h: .78, w: .4, rx: .04, ry: .85, e: 0 },
    lens: { x: .2, ly: .02, h: 1.6, w: 1, rx: .12, ry: PI - .5, e: 0 }, lens2: { x: .2, ly: 0, h: 2.3, w: 1.4, rx: -.05, ry: PI + .28, e: 0 },
    screens: { x: 0, y: -.01, h: .86, w: .5, rx: 0, ry: 2 * PI, e: 0 }, build: { x: -.2, y: -.01, h: .78, w: .34, rx: .05, ry: 3 * PI - .5, e: 0 } };
  const TALL = {
    hero: { x: 0, y: -.065, h: .52, w: .66, rx: 0, ry: 0, e: 0 }, face: { x: 0, y: 0, h: 1.5, w: .97, rx: 0, ry: 0, e: 0 },
    open: { x: -.17, y: .1, h: .52, w: .42, rx: -1.05, ry: 0, e: 1 }, open2: { x: -.17, y: .1, h: .52, w: .43, rx: -1.15, ry: 0, e: 1 },
    whole: { x: 0, y: .13, h: .54, w: .62, rx: .06, ry: .5, e: 0 }, whole2: { x: 0, y: .13, h: .56, w: .64, rx: .04, ry: .85, e: 0 },
    lens: { x: 0, ly: .15, h: .95, w: 1, rx: .12, ry: PI - .5, e: 0 }, lens2: { x: 0, ly: .14, h: 1.3, w: 1.4, rx: -.05, ry: PI + .28, e: 0 },
    screens: { x: 0, y: .13, h: .56, w: .66, rx: 0, ry: 2 * PI, e: 0 }, build: { x: 0, y: .2, h: .4, w: .5, rx: .05, ry: 3 * PI - .5, e: 0 } };
  const KEYS = [[0, 'hero'], [.3, 'hero'], [1.3, 'face'], [3.7, 'face'], [4.9, 'open'], [5.9, 'open2'], [7, 'whole'], [7.8, 'whole2'], [9, 'lens'], [10.1, 'lens2'], [11.4, 'screens'], [12.8, 'screens'], [14, 'build'], [15, 'build']];
  const CUES = { hero: [-2, -1, .3, .8], inside: [4.1, 4.9, 5.8, 6.2], whole: [6.3, 7, 7.8, 8.2], lens: [8.4, 9.1, 10, 10.4], screens: [10.8, 11.4, 12.7, 13.1], build: [13.3, 14, 99, 100] };
  film.time = { top: 0, message: 1.4, inside: 5.3, whole: 7.4, lens: 9.6, screens: 12, build: 14.4 };
  film.unit = () => (track.offsetHeight - innerHeight) / 15;

  let vw = 1, vh = 1, asp = 1, tall = false, small = false, ratio = 1;
  function size() {
    vw = stage.clientWidth; vh = stage.clientHeight; asp = vw / vh; tall = matchMedia('(max-aspect-ratio:11/10)').matches;
    small = !tall && (vw < 1000 || vh < 560); root.classList.toggle('small', small);
    const cap = Math.sqrt(3840 * 2160 / (vw * vh)); // up to a full 4K frame
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 3, cap) * ratio); renderer.setSize(vw, vh, false);
    cam.aspect = asp; cam.updateProjectionMatrix();
  }
  new ResizeObserver(size).observe(stage); size();
  const solve = q => { const d = Math.max(P.H / (q.h * K), P.W / (q.w * K * asp)), hgt = d * K; return { d: Math.log(d), x: q.x, y: q.ly !== undefined ? q.ly - P.lensY / hgt : q.y, rx: q.rx, ry: q.ry, e: q.e }; };
  function pose(t) {
    const set = tall ? TALL : WIDE; let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
    const [a, A] = KEYS[i], [b, B] = KEYS[i + 1], m = smooth((t - a) / (b - a)), fitted = n => small && set[n].e ? { ...set[n], y: -.13, h: set[n].h * .88 } : set[n], p = solve(fitted(A)), q = solve(fitted(B)), o = {};
    for (const k in p) o[k] = p[k] + (q[k] - p[k]) * m; return o;
  }

  /* labels on the open phone */
  const labels = LAYERS.map(([a, b]) => { const d = document.createElement('div'); d.innerHTML = `<i></i><span><b>${a}</b><small>${b}</small></span>`; $('#labels').append(d); return d; });
  const v = new THREE.Vector3();
  function placeLabels(k) {
    labels.forEach((d, i) => {
      const o = k <= 0 ? 0 : smooth(k * 1.8 - i * .14);
      d.style.opacity = o; if (!o) return;
      v.set(tall ? P.W / 2 : 0, tall ? 0 : P.H / 2, P.layers[i].position.z); P.phone.localToWorld(v).project(cam);
      d.style.transform = `translate(${(v.x + 1) / 2 * vw}px,${(1 - v.y) / 2 * vh}px)`;
      d.style.setProperty('--l', (tall ? 26 : small ? 16 + (2 - i % 3) * 25 : i % 2 ? 26 : 84) * o + 'px');
    });
  }

  /* finish change: the phone turns once and comes round in its new colour */
  const cur = {}, C = s => new THREE.Color(s), want = () => { const f = FINISHES[state.fin]; return { body: C(f.body), metal: C(f.metal), key: C(f.key), g1: C(f.g1), g2: C(f.g2) }; };
  let goal = want(); for (const k in goal) cur[k] = goal[k].clone();
  let spin = 0, spinTo = 0, fading = true, shown = state.fin;
  film.finish = dir => { goal = want(); fading = true; if (dir && !calm.matches) spinTo += dir * 2 * PI; };
  let page = 0, drag = null, pull = 0, pullTo = 0; film.page = () => {};

  /* swipe */
  let t = 0;
  const mode = () => t < 1 || t > 13.3 ? 'finish' : t > 10.8 && t < 13.1 ? 'page' : 'turn';
  stage.addEventListener('pointerdown', e => { if (e.button || e.target.closest('a,button,label,input')) return; drag = { x: e.clientX, id: e.pointerId, m: mode(), dx: 0, from: state.page }; });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }
    if (!drag || e.pointerId !== drag.id) return;
    drag.dx = e.clientX - drag.x; if (drag.m !== 'page') pullTo = clamp(drag.dx / Math.min(vw, 700), -1, 1) * 2.4;
  });
  const drop = e => {
    if (!drag || e.pointerId !== drag.id) return; const { dx, m } = drag; drag = null;
    if (Math.abs(dx) > 40 && e.type === 'pointerup') {
      const s = dx < 0 ? 1 : -1;
      if (m === 'page') setPage(state.page + s);
      else if (m === 'finish') { setFinish(state.fin + s, -s); }
    }
    pullTo = 0;
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d || openId || e.target.matches('input,[role=tab]') || scrollY > track.offsetHeight - innerHeight / 2) return;
    mode() === 'page' ? setPage(state.page + d) : mode() === 'finish' && setFinish(state.fin + d, d);
  });

  let mx = 0, my = 0, ax = 0, ay = 0, last = performance.now(), born = last, slow = 0, n = 0;
  const scenes = $$('.scene').map(el => ({ el, cue: CUES[el.dataset.s], title: el.querySelector('[data-split]') }));
  const target = () => clamp((scrollY - track.offsetTop) / film.unit(), 0, 15);
  t = target();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000), raw = now - last; last = now;
    if (document.hidden || scrollY > track.offsetTop + track.offsetHeight) return;
    const ease = k => calm.matches ? 1 : 1 - Math.exp(-dt * k);
    t += (target() - t) * ease(6.5); if (Math.abs(target() - t) < .0004) t = target();
    ax += (mx - ax) * ease(3); ay += (my - ay) * ease(3); pull += (pullTo - pull) * ease(9);
    spin += (spinTo - spin) * ease(4.2);

    // colour turns over while the phone is edge-on
    if (fading) {
      let far = 0; const late = Math.abs(spinTo - spin) > 4.9 ? .4 : 1;
      for (const k in goal) { cur[k].lerp(goal[k], ease(7 * late)); far = Math.max(far, Math.abs(cur[k].r - goal[k].r) + Math.abs(cur[k].g - goal[k].g) + Math.abs(cur[k].b - goal[k].b)); }
      if (far < .002) { for (const k in goal) cur[k].copy(goal[k]); fading = false; }
      P.mats.body.copy(cur.body); P.mats.metal.copy(cur.metal); P.mats.key.copy(cur.key);
      root.style.setProperty('--g1', '#' + cur.g1.getHexString()); root.style.setProperty('--g2', '#' + cur.g2.getHexString());
    }

    const p = pose(t), sec = now / 1000, near = Math.exp(p.d), quiet = calm.matches ? 0 : 1;
    // opening shot: out of the dark, right up to your face, then back to arm's length
    const born_ = quiet ? clamp((now - born) / 2600) : 1, rush = t < .5 ? 1 - born_ : 0;
    const pop = rush ? (born_ < .5 ? 5 + (.52 - 5) * smooth(born_ / .5) : .52 + .48 * smooth((born_ - .5) / .5)) : 1;
    const d = near * pop, hgt = d * K, loose_ = clamp((near - 10) / 6) * quiet;
    P.phone.position.set(p.x * hgt * asp, p.y * hgt + Math.sin(sec * .9) * .05 * loose_, -d);
    P.phone.rotation.set(p.rx + ay * .1 * loose_ + Math.sin(sec * .7) * .012 * loose_, p.ry + ax * .2 * loose_ + spin + pull + (rush ? (1 - smooth(born_ / .5)) * -3.6 : 0), Math.sin(sec * .55) * .01 * loose_);
    dust.position.set(-ax * .3, (sec * .06) % 2 - 1 + t * .25 % 2, -d * .75); dust.visible = quiet;
    P.open(p.e, tall ? 1.55 : 1.95);
    P.halo.material.color.setScalar(.35 + .75 * smooth((t - 8.6) / 1));

    if (drag?.m === 'page') page = clamp(drag.from - drag.dx / Math.min(vw * .6, 420), -.25, PAGES.length - .75); else page += (state.page - page) * ease(9);
    const blend = t < 2.8 ? smooth((t - .75) / .5) : 1 + smooth((t - 8.2) / .5);
    if (drawScreen({ blend: t > 14.2 ? 2 : blend, talk: clamp((t - 1.25) / 2.35), page: Math.abs(page - state.page) < .001 ? state.page : page, time: sec })) P.screenTex.needsUpdate = true;

    let sc = 0;
    for (const s of scenes) {
      const [a, b, c, e] = s.cue, i = (t - a) / (b - a), o = (t - c) / (e - c), on = i > 0 && o < 1, k = Math.min(clamp(i * 1.6), 1 - clamp(o));
      s.el.classList.toggle('on', on); s.el.classList.toggle('live', k > .6);
      if (!on) continue;
      s.el.style.opacity = s.cue === CUES.hero ? Math.min(k, clamp((born_ - .55) / .35)) : k;
      s.el.style.transform = quiet ? `translateY(${(1 - clamp(i)) * 40 - clamp(o) * 60}px)` : '';
      if (s.title) { gather(s.title, i); s.el.style.setProperty('--p', quiet ? smooth((i - .55) / .4).toFixed(3) : 1); } // words wait for the title to land
      sc = Math.max(sc, k);
    }
    stage.style.setProperty('--sc', sc.toFixed(2));
    stage.classList.toggle('grab', mode() !== 'turn');
    scene.updateMatrixWorld(); placeLabels(Math.min((t - 4.4) / .6, (6.1 - t) / .4));
    renderer.render(scene, cam);
    // hold a smooth frame rate: ease resolution down on slower devices
    if (raw < 200) { slow += raw; if (++n === 50) { if (slow / n > 30 && ratio > .5) { ratio *= .8; size(); } slow = n = 0; } }
  }
  if (location.hash.length > 1) { go(location.hash.slice(1), true); t = target(); }
  gatherBands(); requestAnimationFrame(frame);
})();
