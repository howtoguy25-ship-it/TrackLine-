// Procedural product models. Every model is a THREE.Group roughly 2 units tall, built from real
// parts: each part carries userData.ex, the offset it travels to when the product comes apart.
import * as T from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const seg = 72;
const cyl = (r1, r2, h, s = seg, open = false) => new T.CylinderGeometry(r1, r2, h, s, 1, open);
const lathe = (pts, s = 96) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), s);
const smooth = (pts, n = 40) => new T.SplineCurve(pts.map(([x, y]) => new T.Vector2(x, y))).getPoints(n).map((p) => [Math.max(0, p.x), p.y]);
const sph = (r, a = 48, b = 32) => new T.SphereGeometry(r, a, b);
const tor = (r, t, a = 24, b = 96, arc = Math.PI * 2) => new T.TorusGeometry(r, t, a, b, arc);

function roundRect(w, h, r) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
const slab = (w, h, d, r = 0.08, bevel = 0.02) => {
  const g = new T.ExtrudeGeometry(roundRect(w - bevel * 2, h - bevel * 2, r), { depth: Math.max(0.001, d - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 16 });
  g.translate(0, 0, -(d - bevel * 2) / 2); return g;
};
const extrude = (shape, d, bevel = 0.03) => {
  const g = new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 24 });
  g.translate(0, 0, -d / 2); return g;
};

// Flat extrusions have a handful of huge triangles; soft goods need a dense mesh before bending.
// Every triangle is split the same number of times, so neighbours always share edge points.
const dense = (g, n = 3) => {
  let p = Array.from((g.index ? g.toNonIndexed() : g).attributes.position.array);
  for (let k = 0; k < n; k++) { const q = []; for (let i = 0; i < p.length; i += 9) { const a = p.slice(i, i + 3), b = p.slice(i + 3, i + 6), c = p.slice(i + 6, i + 9), m = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2], ab = m(a, b), bc = m(b, c), ca = m(c, a); q.push(...a, ...ab, ...ca, ...ab, ...b, ...bc, ...ca, ...bc, ...c, ...ab, ...bc, ...ca); } p = q; }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(p, 3)); return mergeVertices(o, 1e-4);
};

export function materials(color, accent) {
  const c = new T.Color(color), a = new T.Color(accent);
  const std = (o) => new T.MeshPhysicalMaterial(o);
  return {
    main: std({ color: c, roughness: 0.34, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.18 }),
    satin: std({ color: c, roughness: 0.55, metalness: 0.02, clearcoat: 0.2 }),
    fabric: std({ color: c, roughness: 0.95, metalness: 0, sheen: 0.8, sheenRoughness: 0.5, sheenColor: c.clone().lerp(new T.Color('#fff'), 0.4) }),
    leather: std({ color: c, roughness: 0.62, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
    accent: std({ color: a, roughness: 0.35, metalness: 0.05, clearcoat: 0.6 }),
    steel: std({ color: '#d5d8db', roughness: 0.2, metalness: 1 }),
    brushed: std({ color: '#b9bdc1', roughness: 0.38, metalness: 1 }),
    dark: std({ color: '#17181a', roughness: 0.42, metalness: 0.3, clearcoat: 0.3 }),
    rubber: std({ side: T.DoubleSide, color: '#1d1e20', roughness: 0.88, metalness: 0 }),
    white: std({ color: '#f4f3f0', roughness: 0.4, metalness: 0, clearcoat: 0.4 }),
    gold: std({ color: '#e2b565', roughness: 0.2, metalness: 1 }),
    metalc: std({ color: c, roughness: 0.24, metalness: 0.95 }),
    // Glass is alpha-blended rather than transmissive: transmission needs a second full-screen
    // pass, which is what makes 4K canvases stutter on laptops.
    glass: std({ color: '#ffffff', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.9, depthWrite: false }),
    tint: std({ color: c, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.62, clearcoat: 1, envMapIntensity: 1.5 }),
    screen: std({ color: '#07080a', roughness: 0.08, metalness: 0, clearcoat: 1 }),
    glow: new T.MeshStandardMaterial({ color: '#fff2d6', emissive: '#ffdf9e', emissiveIntensity: 2.2 }),
    wood: std({ color: '#a87547', roughness: 0.6, metalness: 0, clearcoat: 0.15 }),
    leaf: std({ color: '#3f7a45', roughness: 0.55, metalness: 0, side: T.DoubleSide }),
  };
}

const B = {};
const kit = (g) => (geo, mat, p = [0, 0, 0], ex = [0, 0, 0], r) => {
  const m = new T.Mesh(geo, mat); m.position.set(...p); if (r) m.rotation.set(...r);
  m.userData.ex = V(...ex); m.castShadow = !mat.transparent; g.add(m); return m;
};

B.watch = (m, g) => {
  const a = kit(g), R = [Math.PI / 2, 0, 0];
  a(cyl(0.72, 0.68, 0.2), m.steel, [0, 0, 0], [0, 0, 0], R);
  a(cyl(0.66, 0.66, 0.05), m.brushed, [0, 0, -0.12], [0, 0, -0.7], R);
  for (let i = 0; i < 3; i++) { // movement: only seen once it opens up
    const teeth = 18 + i * 6, r = [0.3, 0.2, 0.15][i], sh = new T.Shape();
    for (let k = 0; k <= teeth * 2; k++) { const t = (k / (teeth * 2)) * Math.PI * 2, rr = r * (k % 2 ? 1 : 0.88); k ? sh.lineTo(Math.cos(t) * rr, Math.sin(t) * rr) : sh.moveTo(rr, 0); }
    const h = new T.Path(); h.absarc(0, 0, r * 0.28, 0, Math.PI * 2); sh.holes.push(h);
    const w = a(extrude(sh, 0.02, 0.004), i ? m.gold : m.steel, [[-0.14, 0.1], [0.24, -0.12], [0.18, 0.27]][i].concat(-0.02), [[-0.1, 0.06, 0.32], [0.14, -0.1, 0.42], [0.1, 0.14, 0.5]][i]);
    w.userData.spin = i % 2 ? -1.4 : 1;
  }
  a(cyl(0.63, 0.63, 0.02), m.main, [0, 0, 0.115], [0, 0, 0.78], R);
  for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2, big = i % 3 === 0; a(new T.BoxGeometry(big ? 0.04 : 0.022, big ? 0.13 : 0.09, 0.018), m.steel, [Math.sin(t) * 0.52, Math.cos(t) * 0.52, 0.13], [0, 0, 0.84], [0, 0, -t]); }
  a(new T.BoxGeometry(0.045, 0.32, 0.014).translate(0, 0.12, 0), m.steel, [0, 0, 0.142], [0, 0, 0.98], [0, 0, 1.02]);
  a(new T.BoxGeometry(0.032, 0.48, 0.014).translate(0, 0.19, 0), m.steel, [0, 0, 0.156], [0, 0, 1.06], [0, 0, -1.05]);
  a(new T.BoxGeometry(0.012, 0.56, 0.01).translate(0, 0.18, 0), m.accent, [0, 0, 0.168], [0, 0, 1.14], [0, 0, 2.6]);
  a(cyl(0.035, 0.035, 0.05), m.steel, [0, 0, 0.158], [0, 0, 1.14], R);
  a(tor(0.68, 0.055), m.steel, [0, 0, 0.14], [0, 0, 1.32]);
  a(cyl(0.65, 0.65, 0.03), m.glass, [0, 0, 0.19], [0, 0, 1.62], R);
  a(cyl(0.07, 0.07, 0.12, 24), m.steel, [0.79, 0, 0], [0.4, 0, 0], [0, 0, Math.PI / 2]);
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) {
    const t = i * 0.2, y = 0.76 + Math.sin(t) * 0.9, z = -0.02 - (1 - Math.cos(t)) * 0.95;
    a(slab(0.58 - i * 0.02, 0.17, 0.07, 0.03, 0.012), m.leather, [0, s * y, z], [0, s * (0.14 + i * 0.09), -i * 0.04], [-s * t, 0, 0]);
  }
  g.rotation.set(-0.12, -0.45, 0);
};

B.bottle = (m, g) => {
  const a = kit(g);
  a(slab(1.06, 1.24, 0.5, 0.1, 0.05), m.glass, [0, -0.3, 0], [0, 0, 0]).renderOrder = 3;
  a(slab(0.88, 0.94, 0.34, 0.07, 0.04), m.tint, [0, -0.36, 0], [0, -0.05, 0]).renderOrder = 1;
  a(slab(0.62, 0.36, 0.012, 0.02, 0.004), m.white, [0, -0.3, 0.262], [0, 0, 0.7]).renderOrder = 4;
  a(new T.BoxGeometry(0.34, 0.018, 0.006), m.dark, [0, -0.26, 0.272], [0, 0, 0.74]).renderOrder = 5;
  a(new T.BoxGeometry(0.2, 0.012, 0.006), m.dark, [0, -0.33, 0.272], [0, 0, 0.74]).renderOrder = 5;
  a(cyl(0.012, 0.012, 1), m.white, [0, -0.14, 0], [0, 0.28, 0]).renderOrder = 2;
  a(cyl(0.2, 0.22, 0.12), m.steel, [0, 0.38, 0], [0, 0.22, 0]);
  a(cyl(0.12, 0.12, 0.16), m.brushed, [0, 0.5, 0], [0, 0.42, 0]);
  a(cyl(0.24, 0.24, 0.5), m.dark, [0, 0.72, 0], [0, 0.98, 0]);
  a(tor(0.241, 0.01, 12, 72), m.gold, [0, 0.52, 0], [0, 0.98, 0], [Math.PI / 2, 0, 0]);
};

B.jar = (m, g) => {
  const a = kit(g);
  a(lathe([[0, -0.6], [0.72, -0.6], [0.8, -0.54], [0.8, 0.12], [0.74, 0.18], [0.66, 0.18], [0.66, -0.4], [0, -0.44]]), m.main);
  a(lathe([[0, 0.14], [0.2, 0.17], [0.42, 0.1], [0.64, 0.13], [0.64, -0.38], [0, -0.4]]), m.white, [0, 0, 0], [0, 0.44, 0]);
  a(cyl(0.7, 0.7, 0.03), m.brushed, [0, 0.21, 0], [0, 0.8, 0]);
  a(lathe([[0, 0.5], [0.76, 0.5], [0.76, 0.24], [0.79, 0.22], [0.83, 0.24], [0.83, 0.55], [0.78, 0.6], [0, 0.6]]), m.steel, [0, 0, 0], [0, 1.02, 0]);
  a(cyl(0.803, 0.803, 0.3, 96, true), m.white, [0, -0.22, 0], [0, -0.0, 0]);
  g.rotation.x = 0.16;
};

B.candle = (m, g) => {
  const a = kit(g);
  a(lathe([[0, -0.72], [0.6, -0.72], [0.66, -0.66], [0.66, 0.42], [0.62, 0.42], [0.62, -0.62], [0, -0.64]]), m.glass, [0, 0, 0]).renderOrder = 4;
  a(cyl(0.6, 0.6, 0.86), m.satin, [0, -0.2, 0], [0, 0.0, 0]);
  a(cyl(0.665, 0.665, 0.5, 96, true), m.white, [0, -0.22, 0], [0, -0.7, 0]).renderOrder = 5;
  a(cyl(0.014, 0.014, 0.22), m.dark, [0, 0.32, 0], [0, 0.34, 0]);
  a(lathe([[0, 0], [0.05, 0.05], [0.06, 0.11], [0.03, 0.22], [0, 0.3]], 32), m.glow, [0, 0.4, 0], [0, 0.42, 0]);
  a(cyl(0.66, 0.66, 0.08), m.wood, [0.62, -0.62, 0.58], [0.4, -0.05, 0.2], [0.95, 0.0, -0.5]);
};

B.can = (m, g) => {
  const a = kit(g);
  a(lathe([[0, -0.86], [0.3, -0.86], [0.36, -0.94], [0.42, -0.94], [0.5, -0.8], [0.5, -0.76]]), m.steel, [0, 0, 0], [0, -0.4, 0]);
  a(cyl(0.5, 0.5, 1.46), m.metalc, [0, -0.03, 0]);
  a(cyl(0.503, 0.503, 0.34, 96, true), m.white, [0, -0.06, 0], [0, 0, 0]);
  a(cyl(0.504, 0.504, 0.05, 96, true), m.accent, [0, 0.2, 0], [0, 0.12, 0]);
  a(lathe([[0.5, 0.7], [0.5, 0.74], [0.42, 0.88], [0.41, 0.94], [0.38, 0.94], [0.37, 0.89], [0, 0.89]]), m.steel, [0, 0, 0], [0, 0.42, 0]);
  a(slab(0.16, 0.3, 0.016, 0.07, 0.005), m.brushed, [0, 0.915, 0.05], [0, 0.72, 0], [-Math.PI / 2, 0, 0]);
  g.rotation.set(0.12, 0, -0.1);
};

B.cup = (m, g) => {
  const a = kit(g);
  a(lathe([[0, -0.44], [0.3, -0.44], [0.34, -0.5], [0.4, -0.48], [0.62, -0.12], [0.7, 0.36], [0.655, 0.36], [0.57, -0.1], [0.34, -0.4], [0, -0.4]]), m.main);
  a(tor(0.24, 0.055, 20, 60, Math.PI * 1.15), m.main, [0.68, 0.02, 0], [0.0, 0, 0], [0, 0, -Math.PI / 2 - 0.25]);
  const cof = new T.MeshPhysicalMaterial({ color: '#5a3319', roughness: 0.16, clearcoat: 0.8 });
  a(cyl(0.64, 0.62, 0.04), cof, [0, 0.24, 0], [0, 0.55, 0]);
  a(tor(0.3, 0.05, 14, 60), new T.MeshPhysicalMaterial({ color: '#e6cda8', roughness: 0.5 }), [0, 0.252, 0], [0, 0.72, 0], [Math.PI / 2, 0, 0]).scale.z = 0.28;
  a(sph(0.17), new T.MeshPhysicalMaterial({ color: '#efdcbf', roughness: 0.5 }), [0, 0.258, 0], [0, 0.72, 0]).scale.y = 0.1;
  a(lathe([[0, -0.56], [0.5, -0.56], [0.98, -0.42], [1, -0.4], [0.97, -0.39], [0.48, -0.51], [0, -0.51]]), m.main, [0, 0, 0], [0, -0.5, 0]);
  const bean = new T.MeshPhysicalMaterial({ color: '#3b1f10', roughness: 0.42, clearcoat: 0.4 });
  [[-0.74, -0.38, 0.32], [-0.62, -0.38, 0.5], [-0.82, -0.38, 0.1]].forEach((p, i) => { const b = a(sph(0.085, 24, 16), bean, p, [-0.2 - i * 0.12, 0.75 + i * 0.25, 0.1], [0.4, i, 0.2]); b.scale.set(1.3, 0.62, 0.85); });
  g.rotation.x = 0.3;
};

B.ring = (m, g) => {
  const a = kit(g);
  const band = a(tor(0.68, 0.085, 28, 140), m.gold, [0, -0.2, 0]); band.scale.z = 1.25;
  a(lathe([[0.1, 0.42], [0.16, 0.48], [0.3, 0.66], [0.27, 0.66], [0.13, 0.5], [0.08, 0.46]], 6), m.gold, [0, 0, 0], [0, 0.16, 0]);
  const gem = new T.MeshPhysicalMaterial({ color: m.main.color, roughness: 0.02, metalness: 0.15, clearcoat: 1, flatShading: true, envMapIntensity: 2.6 });
  a(lathe([[0, 0.44], [0.33, 0.74], [0.35, 0.78], [0.22, 0.89], [0, 0.89]], 10), gem, [0, 0, 0], [0, 0.62, 0]);
  for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; a(cyl(0.017, 0.022, 0.3, 12), m.gold, [Math.cos(t) * 0.31, 0.68, Math.sin(t) * 0.31], [0, 0.18, 0]); a(sph(0.028, 16, 12), m.gold, [Math.cos(t) * 0.31, 0.83, Math.sin(t) * 0.31], [0, 0.18, 0]); }
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) { const t = Math.PI / 2 + s * (0.38 + i * 0.15); a(new T.OctahedronGeometry(0.052, 0), gem, [Math.cos(t) * 0.765, -0.2 + Math.sin(t) * 0.765, 0], [Math.cos(t) * 0.42, Math.sin(t) * 0.42, 0]); }
  g.rotation.set(0.15, 0.6, 0.08);
};

B.headphones = (m, g) => {
  const a = kit(g);
  a(tor(0.74, 0.06, 20, 90, Math.PI), m.main, [0, 0.06, 0], [0, 0.42, 0]).scale.z = 1.7;
  a(tor(0.68, 0.055, 20, 90, Math.PI * 0.72), m.leather, [0, 0.07, 0], [0, 0.2, 0], [0, 0, Math.PI * 0.14]).scale.z = 1.9;
  for (const s of [1, -1]) {
    const R = [0, 0, Math.PI / 2];
    a(slab(0.05, 0.42, 0.09, 0.02, 0.008), m.steel, [s * 0.755, -0.08, 0], [s * 0.16, 0.12, 0]);
    a(cyl(0.38, 0.38, 0.13), m.main, [s * 0.78, -0.36, 0], [s * 0.5, 0, 0], R);
    a(cyl(0.3, 0.33, 0.05), m.steel, [s * 0.86, -0.36, 0], [s * 0.8, 0, 0], R);
    a(cyl(0.27, 0.27, 0.03), m.accent, [s * 0.7, -0.36, 0], [s * 0.22, 0, 0], R);
    a(tor(0.27, 0.1, 22, 72), m.leather, [s * 0.65, -0.36, 0], [-s * 0.0, 0, 0], [0, Math.PI / 2, 0]);
  }
  g.rotation.set(0.1, 0.62, 0);
};

B.speaker = (m, g) => {
  const a = kit(g);
  a(slab(1, 1.6, 0.72, 0.14, 0.05), m.main, [0, 0, -0.08], [0, 0, -0.3]);
  const cone = (r, y, e) => {
    a(tor(r, 0.03, 16, 80), m.steel, [0, y, 0.3], [0, 0, e + 0.24]);
    a(lathe([[0, -0.1], [r * 0.4, -0.09], [r * 0.86, 0.02], [r, 0]], 72), m.rubber, [0, y, 0.29], [0, 0, e], [Math.PI / 2, 0, 0]);
    a(sph(r * 0.32), m.accent, [0, y, 0.22], [0, 0, e + 0.12]).scale.z = 0.55;
    a(cyl(r * 0.6, r * 0.4, 0.18), m.brushed, [0, y, 0.08], [0, 0, e - 0.34], [Math.PI / 2, 0, 0]);
  };
  cone(0.36, -0.3, 0.6); cone(0.19, 0.42, 0.6);
  a(cyl(0.05, 0.05, 0.04, 32), m.steel, [0.32, 0.42, 0.3], [0.1, 0.05, 0.3], [Math.PI / 2, 0, 0]);
  g.rotation.set(0.06, -0.5, 0);
};

B.phone = (m, g) => {
  const a = kit(g);
  a(slab(0.96, 1.96, 0.1, 0.15, 0.025), m.metalc, [0, 0, -0.02], [0, 0, 0]);
  a(slab(0.84, 0.92, 0.03, 0.05, 0.008), m.dark, [0, -0.36, 0.0], [0, 0, 0.36]);
  a(slab(0.42, 0.62, 0.02, 0.03, 0.006), m.gold, [0.16, 0.5, 0.0], [0, 0, 0.5]);
  a(slab(0.9, 1.9, 0.018, 0.13, 0.006), m.screen, [0, 0, 0.045], [0, 0, 0.82]);
  a(slab(0.72, 0.36, 0.006, 0.06, 0.002), m.accent, [0, 0.52, 0.06], [0, 0, 1.06]);
  a(slab(0.34, 0.3, 0.006, 0.05, 0.002), m.white, [-0.19, 0.12, 0.06], [0, 0, 1.12]);
  a(slab(0.34, 0.3, 0.006, 0.05, 0.002), m.main, [0.19, 0.12, 0.06], [0, 0, 1.18]);
  a(slab(0.72, 0.62, 0.006, 0.06, 0.002), m.white, [0, -0.42, 0.06], [0, 0, 1.24]);
  a(new T.PlaneGeometry(0.72, 0.62), new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }), [0, -0.42, 0.066], [0, 0, 1.24]).userData.photo = true;
  a(slab(0.24, 0.06, 0.006, 0.028, 0.002), m.dark, [0, 0.86, 0.06], [0, 0, 1.0]);
  a(slab(0.92, 1.92, 0.012, 0.13, 0.004), m.glass, [0, 0, 0.07], [0, 0, 1.5]).renderOrder = 5;
  g.rotation.set(-0.1, -0.5, 0.05);
};

B.lamp = (m, g) => {
  const a = kit(g);
  a(lathe([[0, -0.98], [0.44, -0.98], [0.46, -0.95], [0.44, -0.9], [0.05, -0.88], [0, -0.88]]), m.steel, [0, 0, 0], [0, -0.3, 0]);
  a(cyl(0.028, 0.028, 1.2, 24), m.steel, [0, -0.3, 0], [0, 0, 0]);
  a(sph(0.14), m.glow, [0, 0.36, 0], [0, 0.22, 0]);
  a(cyl(0.05, 0.05, 0.12, 24), m.gold, [0, 0.24, 0], [0, 0.1, 0]);
  const shade = m.main.clone(); shade.side = T.DoubleSide;
  a(lathe(smooth([[0.7, 0.16], [0.69, 0.3], [0.56, 0.6], [0.32, 0.8], [0.06, 0.88], [0, 0.88]])), shade, [0, 0, 0], [0, 0.72, 0]);
  a(sph(0.05), m.gold, [0, 0.91, 0], [0, 0.94, 0]);
};

B.chair = (m, g) => {
  const a = kit(g);
  a(slab(1.05, 0.95, 0.2, 0.18, 0.07), m.fabric, [0, -0.2, 0.05], [0, 0.22, 0.12], [Math.PI / 2 + 0.05, 0, 0]);
  a(slab(1.08, 0.95, 0.18, 0.26, 0.07), m.fabric, [0, 0.4, -0.46], [0, 0.42, -0.4], [-0.2, 0, 0]);
  a(slab(1.0, 0.88, 0.05, 0.1, 0.015), m.wood, [0, -0.35, 0.03], [0, 0, 0], [Math.PI / 2 + 0.05, 0, 0]);
  for (const s of [1, -1]) {
    a(cyl(0.045, 0.028, 0.72, 24), m.wood, [s * 0.46, -0.68, 0.42], [s * 0.18, -0.3, 0.16], [-0.12, 0, s * 0.12]);
    a(cyl(0.045, 0.028, 0.72, 24), m.wood, [s * 0.46, -0.68, -0.38], [s * 0.18, -0.3, -0.16], [0.16, 0, s * 0.12]);
    a(slab(0.1, 0.92, 0.07, 0.03, 0.015), m.wood, [s * 0.58, 0.06, 0.02], [s * 0.42, 0.06, 0], [Math.PI / 2, 0, 0]);
    a(cyl(0.028, 0.028, 0.36, 20), m.wood, [s * 0.58, -0.13, 0.36], [s * 0.4, 0, 0.05]);
  }
  g.rotation.set(0.1, -0.6, 0);
};

B.shoe = (m, g) => {
  const a = kit(g);
  const S = (pts, start) => { const s = new T.Shape(); s.moveTo(...start); pts.forEach((p) => (p.length === 2 ? s.lineTo(...p) : p.length === 4 ? s.quadraticCurveTo(...p) : s.bezierCurveTo(...p))); return s; };
  const taper = (flat, k = 0.42) => { const geo = dense(flat); // narrow toward the top and the toe so it reads as a shoe, not a cut-out
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const top = T.MathUtils.clamp((y + 0.2) / 0.75, 0, 1), toe = T.MathUtils.clamp((x - 0.45) / 0.6, 0, 1); p.setZ(i, p.getZ(i) * (1 - top * k) * (1 - toe * toe * 0.5)); } geo.computeVertexNormals(); return geo; };
  a(taper(extrude(S([[-1.0, -0.62, -0.86, -0.62], [0.7, -0.62], [1.06, -0.6, 1.08, -0.4], [0.9, -0.36], [-0.98, -0.34]], [-1.0, -0.5]), 0.56, 0.05), 0), m.white, [0, 0, 0], [0, -0.42, 0]);
  a(taper(extrude(S([[0.72, -0.7], [0.95, -0.66], [0.9, -0.6], [-0.9, -0.62]], [-0.9, -0.7]), 0.54, 0.03), 0), m.accent, [0, 0, 0], [0, -0.68, 0]);
  a(taper(extrude(S([[-1.0, 0.02, -0.92, 0.36], [-0.8, 0.46, -0.6, 0.34], [-0.42, 0.24, -0.26, 0.42], [-0.12, 0.44], [0.1, 0.12, 0.5, -0.02], [0.98, -0.12, 1.02, -0.36]], [-0.96, -0.34]), 0.44, 0.08)), m.main, [0, 0, 0], [0, 0.1, 0]);
  a(taper(extrude(S([[-0.99, 0.0, -0.92, 0.2], [-0.62, 0.12, -0.5, -0.3]], [-0.97, -0.32]), 0.5, 0.075)), m.dark, [0, 0, 0], [-0.4, 0.1, 0]);
  a(taper(extrude(S([[0.62, -0.1, 0.72, -0.08], [1.0, -0.14, 1.04, -0.35]], [0.56, -0.35]), 0.46, 0.08)), m.accent, [0, 0, 0], [0.4, 0.06, 0]);
  for (let i = 0; i < 5; i++) a(cyl(0.025, 0.025, 0.36 - i * 0.012, 12), m.white, [-0.08 + i * 0.13, 0.42 - i * 0.092, 0], [0.12 + i * 0.03, 0.5 + i * 0.02, 0], [Math.PI / 2, 0, 0]);
  a(slab(0.3, 0.5, 0.07, 0.08, 0.02), m.satin, [-0.24, 0.47, 0], [-0.05, 0.78, 0], [0, Math.PI / 2, 0.0]);
  g.rotation.set(0.12, -0.55, 0.1);
};

B.bag = (m, g) => {
  const a = kit(g);
  const geo = slab(1.3, 1.02, 0.48, 0.12, 0.06), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + 0.51) / 1.02; p.setX(i, p.getX(i) * (1 - t * 0.14)); p.setZ(i, p.getZ(i) * (1 - t * 0.45)); }
  geo.computeVertexNormals();
  a(geo, m.leather, [0, -0.3, 0]);
  a(slab(1.16, 0.5, 0.05, 0.1, 0.02), m.leather, [0, -0.02, 0.2], [0, 0.3, 0.5], [-0.13, 0, 0]);
  a(slab(0.2, 0.16, 0.04, 0.03, 0.012), m.gold, [0, -0.2, 0.255], [0, 0.12, 0.8], [-0.1, 0, 0]);
  for (const s of [1, -1]) {
    a(tor(0.36, 0.032, 16, 64, Math.PI), m.leather, [0, 0.24, s * 0.1], [0, 0.5, s * 0.12]).scale.y = 1.45;
    for (const x of [-0.36, 0.36]) a(tor(0.055, 0.014, 12, 32), m.gold, [x, 0.22, s * 0.12], [x * 0.5, 0.26, s * 0.16]);
  }
  for (const s of [1, -1]) for (const f of [1, -1]) a(sph(0.035, 16, 12), m.gold, [s * 0.5, -0.83, f * 0.16], [0, -0.3, 0]);
  g.rotation.set(0.1, -0.5, 0);
};

B.burger = (m, g) => {
  const a = kit(g), M = (c, r = 0.6, o = {}) => new T.MeshPhysicalMaterial({ color: c, roughness: r, ...o });
  const bun = M('#d08a3e', 0.45, { clearcoat: 0.35 }), wavy = (r, amp, h, c, y, ex) => {
    const s = new T.Shape(); for (let i = 0; i <= 160; i++) { const t = (i / 160) * Math.PI * 2, rr = r + Math.sin(t * 11) * amp + Math.sin(t * 7 + 1) * amp * 0.7; i ? s.lineTo(Math.cos(t) * rr, Math.sin(t) * rr) : s.moveTo(rr, 0); }
    a(extrude(s, h, 0.02), c, [0, y, 0], [0, ex, 0], [-Math.PI / 2, 0, 0]); };
  a(lathe([[0, -0.62], ...smooth([[0.68, -0.62], [0.8, -0.54], [0.8, -0.42], [0.74, -0.36]], 16), [0, -0.36]]), bun, [0, 0, 0], [0, -0.52, 0]);
  a(lathe([[0, -0.36], ...smooth([[0.74, -0.36], [0.83, -0.28], [0.83, -0.18], [0.75, -0.11]], 16), [0, -0.11]]), M('#4d2716', 0.82), [0, 0, 0], [0, -0.26, 0]);
  a(new T.BoxGeometry(1.32, 0.045, 1.32), M('#f6ae2d', 0.38, { clearcoat: 0.4 }), [0, -0.09, 0], [0, -0.02, 0], [0, 0.6, 0]);
  a(cyl(0.7, 0.7, 0.075), M('#d63a2a', 0.3, { clearcoat: 0.7 }), [0, -0.02, 0], [0, 0.2, 0]);
  wavy(0.8, 0.05, 0.03, M('#6fae3a', 0.5), 0.05, 0.42);
  a(lathe([[0, 0.1], ...smooth([[0.74, 0.1], [0.83, 0.18], [0.8, 0.34], [0.62, 0.55], [0.34, 0.66], [0, 0.7]])]), bun, [0, 0, 0], [0, 0.68, 0]);
  const seed = M('#fbeccb', 0.5);
  for (let i = 0; i < 46; i++) { const t = i * 2.39996, r = 0.62 * Math.sqrt((i + 0.5) / 46), y = 0.7 - r * r * 0.52 - r ** 6 * 0.6; const s = a(sph(0.028, 12, 8), seed, [Math.cos(t) * r, y + 0.006, Math.sin(t) * r], [0, 0.68, 0], [0, -t, -r * 0.8]); s.scale.set(1.5, 0.6, 0.9); }
  g.rotation.x = 0.16;
};

B.plant = (m, g) => {
  const a = kit(g);
  a(lathe([[0, -0.92], [0.36, -0.92], [0.42, -0.88], [0.54, -0.24], [0.5, -0.24], [0.4, -0.8], [0, -0.82]]), m.main, [0, 0, 0], [0, -0.24, 0]);
  a(cyl(0.49, 0.44, 0.06), new T.MeshPhysicalMaterial({ color: '#3a2a1f', roughness: 1 }), [0, -0.3, 0], [0, 0.0, 0]);
  const leafGeo = (() => { const s = new T.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.24, 0.2, 0.22, 0.62, 0, 0.95); s.bezierCurveTo(-0.22, 0.62, -0.24, 0.2, 0, 0); const q = new T.ShapeGeometry(s, 24), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -y * y * 0.42 + Math.abs(x) * 0.5); } q.computeVertexNormals(); return q; })();
  for (let i = 0; i < 13; i++) { const t = i * 2.4, tilt = 0.12 + (i / 13) * 0.72, o = new T.Group(); const l = new T.Mesh(leafGeo, m.leaf); l.castShadow = true; l.scale.setScalar(1.28 - i * 0.045); l.rotation.x = tilt; o.add(l); o.position.set(0, -0.3, 0); o.rotation.y = t; o.userData.ex = V(Math.sin(t) * 0.42, 0.3 + (13 - i) * 0.03, Math.cos(t) * 0.42); g.add(o); }
};

B.dumbbell = (m, g) => {
  const a = kit(g), R = [0, 0, Math.PI / 2];
  a(cyl(0.075, 0.075, 1.1, 40), m.steel, [0, 0, 0], [0, 0, 0], R);
  for (let i = 0; i < 9; i++) a(tor(0.076, 0.007, 8, 40), m.brushed, [-0.24 + i * 0.06, 0, 0], [0, 0, 0], [0, Math.PI / 2, 0]);
  for (const s of [1, -1]) {
    a(cyl(0.15, 0.15, 0.06, 40), m.steel, [s * 0.38, 0, 0], [s * 0.1, 0, 0], R);
    [[0.52, 0.16, m.rubber], [0.46, 0.13, m.main], [0.36, 0.1, m.rubber]].forEach(([r, w, mat], i) => { const x = 0.5 + i * 0.16; a(lathe([[0.08, -w / 2], [r - 0.03, -w / 2], [r, -w / 2 + 0.03], [r, w / 2 - 0.03], [r - 0.03, w / 2], [0.08, w / 2]], 96), mat, [s * x, 0, 0], [s * (0.24 + i * 0.26), 0, 0], R); });
    a(cyl(0.11, 0.11, 0.08, 6), m.accent, [s * 0.94, 0, 0], [s * 1.02, 0, 0], R);
  }
  g.rotation.set(0.2, -0.62, 0.32);
};

B.house = (m, g) => {
  const a = kit(g), win = new T.MeshPhysicalMaterial({ color: '#2a3a44', roughness: 0.06, metalness: 0.3, clearcoat: 1 });
  a(slab(2, 1.3, 0.08, 0.04, 0.02), new T.MeshPhysicalMaterial({ color: '#8fa673', roughness: 0.95 }), [0, -0.7, 0], [0, -0.22, 0], [Math.PI / 2, 0, 0]);
  a(new T.BoxGeometry(1.3, 0.52, 0.8), m.white, [-0.1, -0.4, 0], [0, 0, 0]);
  a(new T.BoxGeometry(1.0, 0.5, 0.86), m.main, [0.26, 0.13, 0.04], [0, 0.42, 0]);
  a(new T.BoxGeometry(1.12, 0.05, 0.98), m.dark, [0.26, 0.4, 0.04], [0, 0.8, 0]);
  a(new T.BoxGeometry(0.5, 0.05, 0.94), m.dark, [-0.5, -0.12, 0], [-0.2, 0.3, 0]);
  a(new T.BoxGeometry(0.72, 0.32, 0.02), win, [0.3, 0.14, 0.475], [0, 0.42, 0.34]);
  a(new T.BoxGeometry(0.44, 0.34, 0.02), win, [-0.44, -0.38, 0.405], [0, 0, 0.34]);
  a(new T.BoxGeometry(0.2, 0.4, 0.03), m.wood, [0.02, -0.46, 0.41], [0, 0, 0.42]);
  a(new T.BoxGeometry(0.5, 0.03, 0.44), new T.MeshPhysicalMaterial({ color: '#4aa3b8', roughness: 0.05, clearcoat: 1 }), [0.6, -0.655, 0.42], [0.2, 0, 0.3]);
  for (const [x, z, s] of [[-0.84, 0.36, 1], [-0.8, -0.34, 1.3], [0.86, -0.38, 1.1]]) { a(cyl(0.02, 0.03, 0.2, 10), m.wood, [x, -0.58, z], [x * 0.2, 0, 0]); a(new T.IcosahedronGeometry(0.15 * s, 2), m.leaf, [x, -0.38, z], [x * 0.3, 0.2, 0]); }
  g.rotation.set(0.34, -0.62, 0);
};

B.camera = (m, g) => {
  const a = kit(g), R = [Math.PI / 2, 0, 0];
  a(slab(1.7, 0.94, 0.44, 0.12, 0.04), m.leather, [0, -0.12, 0]);
  a(slab(1.72, 0.2, 0.46, 0.08, 0.03), m.steel, [0, 0.36, 0], [0, 0.4, 0]);
  a(slab(0.5, 0.22, 0.4, 0.05, 0.03), m.steel, [0, 0.52, 0], [0, 0.6, 0]);
  a(cyl(0.12, 0.12, 0.1, 40), m.brushed, [0.58, 0.5, 0], [0.1, 0.62, 0]); a(cyl(0.09, 0.09, 0.08, 40), m.accent, [-0.56, 0.49, 0], [-0.1, 0.62, 0]);
  [[0.46, 0.14, 0.28, m.steel, 0.24], [0.43, 0.2, 0.44, m.dark, 0.5], [0.4, 0.1, 0.6, m.brushed, 0.78], [0.42, 0.12, 0.7, m.dark, 1.04]].forEach(([r, h, z, mat, e]) => a(lathe([[r * 0.76, -h / 2], [r, -h / 2], [r, h / 2], [r * 0.76, h / 2]], 90), mat, [0, -0.1, z], [0, 0, e], R));
  const lens = new T.MeshPhysicalMaterial({ color: '#16324a', roughness: 0.02, metalness: 0.4, clearcoat: 1, envMapIntensity: 2 });
  a(sph(0.33), lens, [0, -0.1, 0.56], [0, 0, 0.9]).scale.z = 0.4;
  a(tor(0.36, 0.012, 12, 72), m.accent, [0, -0.1, 0.77], [0, 0, 1.06]);
  g.rotation.set(0.08, -0.5, 0);
};

B.book = (m, g) => {
  const a = kit(g);
  a(slab(1.2, 1.66, 0.045, 0.03, 0.01), m.main, [0, 0, 0.16], [0, 0, 0.6]);
  a(slab(1.2, 1.66, 0.045, 0.03, 0.01), m.main, [0, 0, -0.16], [0, 0, -0.6]);
  a(slab(0.05, 1.66, 0.36, 0.01, 0.01), m.main, [-0.6, 0, 0], [-0.5, 0, 0]);
  for (let i = 0; i < 6; i++) a(new T.BoxGeometry(1.13, 1.58, 0.042), m.white, [0.0, 0, -0.112 + i * 0.045], [0.06 * (i % 2 ? 1 : -1), 0, (i - 2.5) * 0.16]);
  a(slab(0.8, 0.05, 0.008, 0.01, 0.002), m.accent, [0, 0.3, 0.187], [0, 0, 0.74]); a(slab(0.5, 0.05, 0.008, 0.01, 0.002), m.accent, [-0.15, 0.18, 0.187], [0, 0, 0.74]);
  g.rotation.set(-0.12, 0.55, 0.06);
};

B.tee = (m, g) => {
  const a = kit(g), s = new T.Shape();
  s.moveTo(-0.52, -0.92); s.lineTo(0.52, -0.92); s.quadraticCurveTo(0.5, -0.2, 0.54, 0.3); s.lineTo(0.82, 0.1); s.lineTo(1.04, 0.42); s.lineTo(0.62, 0.78);
  s.quadraticCurveTo(0.46, 0.88, 0.25, 0.9); s.quadraticCurveTo(0, 0.62, -0.25, 0.9); s.quadraticCurveTo(-0.46, 0.88, -0.62, 0.78); s.lineTo(-1.04, 0.42); s.lineTo(-0.82, 0.1); s.lineTo(-0.54, 0.3); s.quadraticCurveTo(-0.5, -0.2, -0.52, -0.92);
  const soft = (d) => { const q = dense(extrude(s, d, 0.05)), p = q.attributes.position, uv = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.push(x * 2.2, y * 2.2); p.setZ(i, p.getZ(i) * (1.7 - x * x * 1.3) + Math.sin(x * 9 + y * 3) * 0.018 + Math.sin(y * 11 - x * 4) * 0.012); } q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.computeVertexNormals(); return q; };
  a(soft(0.09), m.fabric, [0, 0, 0.0], [0, 0, 0.0]);
  a(tor(0.27, 0.028, 12, 60, Math.PI), m.fabric, [0, 0.88, 0.11], [0, 0.16, 0.5], [0.2, 0, Math.PI]);
  g.rotation.set(0, -0.4, 0);
};

B.form = (m, g) => { // the abstract piece for studios, agencies and services with no product
  const a = kit(g);
  a(sph(0.42, 72, 48), m.main, [0, 0, 0], [0, 0, 0]);
  [[0.66, 0.07, m.steel, [1.2, 0.2, 0], 0.5], [0.86, 0.045, m.accent, [0.5, 0.9, 0], -0.5], [1.02, 0.03, m.brushed, [1.9, -0.6, 0.3], 0.8]].forEach(([r, t, mat, rot, e]) => { const q = a(tor(r, t, 28, 180), mat, [0, 0, 0], [e * 0.4, e, e * 0.6], rot); q.userData.spin = e; });
  [[0.66, 0.5, 0.2], [-0.72, -0.32, 0.4], [0.2, -0.9, -0.2]].forEach((p, i) => a(sph([0.11, 0.075, 0.09][i]), i === 1 ? m.accent : m.steel, p, p.map((v) => v * 0.8)));
};

export const MODEL_NAMES = Object.keys(B);
export function buildModel(name, { color = '#c8ccd0', accent = '#e8401c' } = {}) {
  const inner = new T.Group(); (B[name] || B.form)(materials(color, accent), inner);
  const box = new T.Box3().setFromObject(inner), size = box.getSize(V()), mid = box.getCenter(V());
  const g = new T.Group(); inner.position.sub(mid); g.add(inner);
  const k = 2 / Math.max(size.y, size.x * 0.9, 0.001); g.scale.setScalar(k);
  g.userData.parts = inner.children.map((o) => ({ o, home: o.position.clone(), rot: o.rotation.clone(), ex: o.userData.ex || V(), spin: o.userData.spin || 0 }));
  g.userData.floor = -(size.y * k) / 2;
  return g;
}
export function explode(g, t, time = 0) {
  for (const { o, home, rot, ex, spin } of g.userData.parts) {
    o.position.copy(home).addScaledVector(ex, t);
    if (spin) o.rotation.z = rot.z + spin * (time * 0.6 + t * 1.4);
  }
}
