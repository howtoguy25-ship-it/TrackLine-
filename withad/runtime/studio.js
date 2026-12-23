// WithAd Studio: a lit product stage that plays with the scroll bar.
// Renders at the screen's own pixels, up to 3840 wide, and steps resolution down while moving if
// a device can't hold the frame rate; as soon as the scroll rests it draws one full-quality frame.
import * as T from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { buildModel as drawn, explode, MODEL_NAMES as DRAWN } from './models.js';
import { REAL, buildReal, bytes } from './real.js';
const MODEL_NAMES = [...new Set([...REAL, ...DRAWN])];
// Scanned objects load on demand; if one can't load, its drawn stand-in is used instead.
const load = async (name, o) => { if (REAL.includes(name)) try { return await buildReal(name, o); } catch { /* use the drawn one */ } const g = drawn(DRAWN.includes(name) ? name : 'form', o); await dress(name, g); return g; };
// Photographed cloth on the T-shirt and a real photo on the phone screen.
const picture = async (f) => { const t = new T.Texture(await createImageBitmap(new Blob([await bytes(f)]), { imageOrientation: 'flipY' })); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; return t; };
async function dress(name, g) { try { if (name === 'tee') { const t = await picture('jersey'); g.traverse((o) => { if (o.isMesh && o.geometry.attributes.uv) { o.material.normalMap = t; o.material.normalScale.set(0.9, 0.9); o.material.sheen = 0.25; } }); } if (name === 'phone') { const t = await picture('photo'); t.colorSpace = T.SRGBColorSpace; g.traverse((o) => { if (o.userData.photo) o.material.map = t; }); } } catch { /* plain is fine */ } }
let hdr; const studioLight = () => (hdr ||= bytes('studio').then((b) => { const d = new HDRLoader().parse(b), t = new T.DataTexture(d.data, d.width, d.height, T.RGBAFormat, d.type); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.LinearSRGBColorSpace; t.minFilter = t.magFilter = T.LinearFilter; t.flipY = true; t.needsUpdate = true; return t; }).catch(() => null));

let sharedEnv;
function envScene() {
  const s = new T.Scene(); s.background = new T.Color('#3a3c3f');
  const box = (w, h, x, y, z, i, c = '#fff') => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  box(7, 4, 0, 7, 1, 7); box(2.2, 8, -7, 1, 2, 9); box(1.2, 8, 7, 1.5, 0, 6); box(6, 1, 0, 1, -8, 4); box(12, 12, 0, -7, 0, 0.5, '#cfcfcf');
  return s;
}
async function envMap(r) { const h = await studioLight(), p = new T.PMREMGenerator(r), t = (h ? p.fromEquirectangular(h) : p.fromScene(envScene(), 0.03)).texture; p.dispose(); return t; }
const lum = (c) => { const k = new T.Color(c); return 0.3 * k.r + 0.59 * k.g + 0.11 * k.b; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (t) => t * t * (3 - 2 * t);

function makeRenderer(canvas, alpha = true) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.02;
  // Machines without a graphics card draw on the CPU: use fewer pixels and a lighter shadow there.
  const gl = r.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'); r.userSoft = /swiftshader|llvmpipe|software|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
  r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; return r;
}
function stage(renderer, g, opts) {
  const scene = new T.Scene(); scene.environmentIntensity = 0.95;
  const holder = new T.Group(); holder.add(g); scene.add(holder);
  const key = new T.DirectionalLight('#fff', 1.9); key.position.set(-1.7, 6, 2.6); key.castShadow = true;
  key.shadow.mapSize.setScalar(renderer.userSoft ? 512 : 2048); key.shadow.radius = 9; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 14 });
  const rim = new T.DirectionalLight('#dfe9ff', 1.1); rim.position.set(4, 2, -4); scene.add(key, rim);
  const floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: opts.dark ? 0.5 : 0.2 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = g.userData.floor - 0.03; floor.receiveShadow = true; scene.add(floor);
  const cam = new T.PerspectiveCamera(28, 1, 0.1, 60);
  return { scene, g, holder, key, rim, floor, cam };
}

// Camera moves, one per chapter. yaw/pitch orbit the product; d is distance; x/y shift it in frame.
const SHOTS = {
  hero: { yaw: 0, pitch: 0.12, d: 6.6, ex: 0, x: 0, y: 0, key: 1 },
  macro: { yaw: 0.75, pitch: 0.2, d: 3.3, ex: 0, x: 0.2, y: 0.12, key: 0.8 },
  open: { yaw: 0.95, pitch: 0.2, d: 8.2, ex: 1, x: 0, y: 0, key: 1.1 },
  low: { yaw: 2.35, pitch: 0.04, d: 5.0, ex: 0.12, x: 0, y: 0.08, key: 0.75 },
  over: { yaw: 3.6, pitch: 0.85, d: 5.6, ex: 0, x: 0, y: 0, key: 1 },
  final: { yaw: Math.PI * 2, pitch: 0.1, d: 6.2, ex: 0, x: 0, y: 0, key: 1.05 },
};
const SEQ = { 1: ['hero'], 2: ['hero', 'final'], 3: ['hero', 'open', 'final'], 4: ['hero', 'macro', 'open', 'final'], 5: ['hero', 'macro', 'open', 'low', 'final'], 6: ['hero', 'macro', 'open', 'low', 'over', 'final'] };

export function createFilm(canvas, { model = 'form', color, accent, dark = false, chapters = 5, side = 0, maxWidth = 3840, idle = true, onFrame } = {}) {
  const renderer = makeRenderer(canvas); const blank = new T.Group(); blank.userData = { parts: [], floor: -1 };
  const st = stage(renderer, blank, { dark }); let dead = false, turn = 0;
  const show = (g, env) => { if (dead) return; if (env) st.scene.environment = env; st.holder.remove(st.g); st.g = g; st.holder.add(g); st.floor.position.y = g.userData.floor - 0.03; canvas.style.opacity = 1; sharp = false; restAt = performance.now(); draw(performance.now()); kick(); };
  const put = async (name, o, first) => { const n = ++turn; const [g, env] = await Promise.all([load(name, o), first ? envMap(renderer) : null]); if (first) st.scene.environment = env; if (n === turn) show(g); };
  canvas.style.opacity = 0; canvas.style.transition ||= 'opacity .5s';
  const seq = (SEQ[clamp(chapters, 1, 6)]).map((k) => SHOTS[k]);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let target = 0, p = 0, scale = 1, w = 0, h = 0, raf = 0, last = 0, slow = 0, fast = 0, running = false, visible = true, sharp = false, px = 0, py = 0, tx = 0, ty = 0, drag = 0, dragT = 0, t0 = performance.now();
  const base = () => Math.min(devicePixelRatio || 1, maxWidth / Math.max(1, w), 2160 / Math.max(1, h) * 1.4) * (renderer.userSoft && !sharp ? 0.45 : 1);
  function resize(k = scale) { w = canvas.clientWidth || 1; h = canvas.clientHeight || 1; renderer.setPixelRatio(Math.max(0.4, base() * k)); renderer.setSize(w, h, false); st.cam.aspect = w / h; st.cam.updateProjectionMatrix(); }
  function pose(time) {
    const f = clamp(p) * (seq.length - 1), i = Math.min(seq.length - 2, Math.floor(f)), A = seq[Math.max(0, i)], Bs = seq[Math.max(0, i) + 1] || A, k = ease(clamp(f - Math.max(0, i)));
    const m = (n) => A[n] + (Bs[n] - A[n]) * k, portrait = clamp(1.15 - w / h, 0, 0.7);
    const whole = st.g.userData.parts.length < 2 ? m('ex') : 0;
    const yaw = m('yaw') + tx * 0.18 + drag, pitch = clamp(m('pitch') + ty * 0.1, -0.02, 1.3), d = (m('d') - whole * 3.4) * (1 + portrait * (0.9 + 0.5 * (m('ex') - whole)));
    st.cam.position.set(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d); st.cam.lookAt(0, 0, 0);
    const shift = (side * (1 - portrait * 1.4) - m('x')) * w * 0.5;
    st.cam.setViewOffset(w, h, -shift, (m('y') + (portrait ? 0.16 * portrait / 0.7 : 0)) * h * 0.5, w, h);
    st.key.intensity = 1.9 * m('key'); explode(st.g, m('ex'), time);
    st.holder.position.y = idle && !calm ? Math.sin(time * 0.9) * 0.018 : 0;
    st.floor.material.opacity = (dark ? 0.5 : 0.2) * (1 - m('ex') * 0.55);
    onFrame && onFrame(p, m('ex'));
  }
  const draw = (now) => { pose((now - t0) / 1000); renderer.render(st.scene, st.cam); };
  function frame(now) {
    raf = 0; if (!visible || document.hidden) { running = false; return; }
    const dt = Math.min(100, now - last); last = now;
    const s = 1 - Math.pow(0.0016, dt / 1000); p += (target - p) * (calm ? 1 : s); tx += (px - tx) * s; ty += (py - ty) * s; drag += (dragT - drag) * s;
    const moving = Math.abs(target - p) > 0.0004 || Math.abs(px - tx) + Math.abs(py - ty) > 0.004 || Math.abs(dragT - drag) > 0.002;
    if (moving) {
      if (sharp) { sharp = false; resize(scale); }
      if (dt > 26) { slow++; fast = 0; } else { fast++; slow = Math.max(0, slow - 0.5); }
      if (slow > 6 && scale > 0.45) { scale *= 0.8; slow = 0; resize(scale); } else if (fast > 240 && scale < 1) { scale = Math.min(1, scale * 1.15); fast = 0; resize(scale); }
    } else if (!sharp) { p = target; sharp = true; resize(1); }
    draw(now);
    // at rest: stop the loop entirely, so an open tab costs nothing
    if (moving || (idle && !calm && scale > 0.8 && now - restAt < 2500)) { if (moving) restAt = now; raf = requestAnimationFrame(frame); } else running = false;
  }
  let restAt = performance.now();
  const kick = () => { if (!running && visible) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible && kick(); }); io.observe(canvas);
  const ro = new ResizeObserver(() => { resize(sharp ? 1 : scale); draw(performance.now()); kick(); }); ro.observe(canvas.parentElement);
  const move = (e) => { if (e.pointerType === 'touch') return; px = (e.clientX / innerWidth) * 2 - 1; py = (e.clientY / innerHeight) * 2 - 1; kick(); };
  if (!calm) addEventListener('pointermove', move, { passive: true });
  resize(1); const ready = put(model, { color, accent }, true);
  return {
    ready,
    set(v) { target = clamp(v); restAt = performance.now(); kick(); },
    rotate(v) { dragT += v; restAt = performance.now(); kick(); },
    swap: (name, o) => put(name, o),
    size: () => [canvas.width, canvas.height],
    destroy() { dead = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); removeEventListener('pointermove', move); renderer.dispose(); },
  };
}

// One hidden renderer draws every product still on the page, then copies into plain 2D canvases,
// so a shop with 40 products still uses a single WebGL context.
let still;
export async function renderStill(canvas, { model, color, accent, yaw = 0, zoom = 1, size }) {
  if (!still) { const c = document.createElement('canvas'); still = makeRenderer(c); still.shadowMap.autoUpdate = true; sharedEnv = envMap(still); }
  const env = await sharedEnv, g = await load(model, { color, accent });
  const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(size || Math.max(1, r.width) * dpr), H = Math.round(size || Math.max(1, r.height) * dpr);
  still.setPixelRatio(1); still.setSize(W, H, false);
  const st = stage(still, g, {}); st.scene.environment = env;
  st.cam.aspect = W / H; const d = 6.1 / zoom * (W < H ? 1 + (H / W - 1) * 0.55 : 1); st.cam.position.set(Math.sin(yaw) * d, 0.9, Math.cos(yaw) * d); st.cam.lookAt(0, -0.02, 0); st.cam.updateProjectionMatrix();
  still.render(st.scene, st.cam); canvas.width = W; canvas.height = H; canvas.getContext('2d').drawImage(still.domElement, 0, 0);
  if (!g.userData.shared) st.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); st.key.shadow.map?.dispose();
}
export const preload = (names) => names.forEach((n) => REAL.includes(n) && bytes(n).catch(() => {}));
export const hasWebGL = () => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; } };
export { MODEL_NAMES, lum };
