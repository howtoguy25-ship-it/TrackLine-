// Real scanned objects (see assets/real/CREDITS.md). Each file is a small script holding the model, so
// a downloaded site also works when it is opened straight from a folder.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const REAL = ['watch', 'jar', 'candle', 'cup', 'speaker', 'lamp', 'chair', 'shoe', 'bag', 'plant', 'dumbbell', 'camera', 'book', 'barber', 'toolbox', 'bust', 'croissant', 'cake', 'burger'];
const here = document.currentScript?.src || '', files = new Map(), models = new Map();
export function bytes(name) {
  if (!files.has(name)) files.set(name, new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = new URL(`models/${name}.js`, window.STUDIO_BASE || here || location.href); s.async = true;
    s.onload = () => { const d = window.STUDIO_FILES?.[name]; if (!d) return no(new Error(name)); delete window.STUDIO_FILES[name]; const b = atob(d), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); ok(a.buffer); };
    s.onerror = () => no(new Error(name)); document.head.append(s);
  }));
  return files.get(name);
}
const parsed = (name) => { if (!models.has(name)) models.set(name, bytes(name).then((b) => new GLTFLoader().parseAsync(b, ''))); return models.get(name); };

// Recolours the part of the scan that carries the product colour and keeps its photographed
// wear, stitching and shading, so a green shoe still looks like the real shoe.
const MODE = { all: '1.0', dark: '1.0 - smoothstep(0.34, 0.5, mx)', light: 'smoothstep(0.55, 0.75, mn) ', hue: 'smoothstep(uKey.y, uKey.y * 0.65, dh) * smoothstep(uKey.z * 0.6, uKey.z, sat)' };
function tinted(src, color) {
  const t = src.userData.tint, m = src.clone(); if (!t) return m;
  const u = { uTint: { value: new T.Color(color) }, uKey: { value: new T.Vector4(t.hue || 0, t.r || 0.1, t.sat || 0.25, t.L) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform vec4 uKey;').replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 c = pow(max(diffuseColor.rgb, vec3(1e-4)), vec3(0.4545)); float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = max(mx - mn, 1e-4), sat = d / mx;
  float h = fract((mx == c.r ? (c.g - c.b) / d : mx == c.g ? 2.0 + (c.b - c.r) / d : 4.0 + (c.r - c.g) / d) / 6.0 + 1.0), dh = abs(h - uKey.x); dh = min(dh, 1.0 - dh);
  float w = clamp(${MODE[t.mode]}, 0.0, 1.0), l = clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / uKey.w, 0.3, 1.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, min(uTint * l, vec3(1.0)), w); }`);
  };
  m.customProgramCacheKey = () => 'tint-' + t.mode; return m;
}
export async function buildReal(name, { color = '#c8ccd0' } = {}) {
  const src = (await parsed(name)).scene, g = new T.Group(), inner = new T.Group(), made = new Map(); g.add(inner);
  for (const c of src.children) {
    const o = c.clone(true); inner.add(o);
    o.traverse((n) => { if (!n.isMesh) return; if (!made.has(n.material)) { const m = tinted(n.material, color); for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].anisotropy = 8; if (m.transparent) m.depthWrite = false; made.set(n.material, m); } n.material = made.get(n.material); n.castShadow = !n.material.transparent; n.receiveShadow = true; });
  }
  inner.rotation.set(...(src.userData.pose || [0, 0, 0]));
  g.updateMatrixWorld(true); const box = new T.Box3().setFromObject(inner, true), mid = box.getCenter(new T.Vector3()); inner.position.sub(mid);
  g.userData = { shared: true, floor: box.min.y - mid.y, parts: inner.children.map((o) => ({ o, home: o.position.clone(), rot: o.rotation.clone(), ex: new T.Vector3(...(o.userData.ex || [0, 0, 0])), spin: 0 })) };
  return g;
}
