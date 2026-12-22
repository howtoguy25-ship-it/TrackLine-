// The Oriel phone, modelled in code. Six layers that slide apart along its depth.
function makePhone(renderer) {
  const T = THREE, W = 3.5, H = 7.4, R = .5;
  const shape = (w, h, r) => { const s = new T.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const fit = (g, w, h) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return g; };
  const slab = (w, h, r, d, b = .02) => { const s = shape(w, h, r),  g = new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 6, curveSegments: 28 }); g.translate(0, 0, b - d / 2); return fit(g, w, h); };
  // rounded-rectangle outline with a fixed number of points, so rings always line up
  const outline = (w, h, r, n = 28) => [[1, -1, -.5], [1, 1, 0], [-1, 1, .5], [-1, -1, 1]].flatMap(([sx, sy, t]) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (t + i / n / 2); return [sx * (w / 2 - r) + r * Math.cos(a), sy * (h / 2 - r) + r * Math.sin(a)]; }));
  // a rounded-rectangle ring: a side profile of [inset, z] points swept right round the edge
  const band = (w, h, r, profile) => {
    const rows = profile.map(([i, z]) => outline(w - 2 * i, h - 2 * i, r - i).map(q => [...q, z])), m = rows[0].length, n = rows.length, pos = rows.flat(2), idx = [];
    for (let j = 0; j < n; j++) for (let k = 0; k < m; k++) { const a = j * m + k, b = j * m + (k + 1) % m, c = (j + 1) % n * m + k, d = (j + 1) % n * m + (k + 1) % m; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const curve = (inset, half, n = 14) => { const o = []; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; o.push([.1 * (1 - Math.cos(a) ** .6), half * Math.sin(a)]); } return [[inset, -half], ...o, [inset, half]]; };
  const std = (color, roughness, metalness, more) => new T.MeshPhysicalMaterial({ color, roughness, metalness, ...more });
  const tex = (w, h, draw) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.anisotropy = 8; return t; };
  const phone = new T.Group(), layers = [];
  const layer = () => { const g = new T.Group(); phone.add(g); layers.push(g); return g; };
  const add = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const disc = (r, d, b = 0) => { const g = new T.CylinderGeometry(r, r + b, d, 72); g.rotateX(Math.PI / 2); return g; };

  // 0 cover glass: only its reflections are drawn, so the screen stays crisp behind it
  const sheen = new T.MeshPhysicalMaterial({ color: 0, roughness: .06, metalness: 0, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, depthWrite: false, envMapIntensity: .06 });
  const glass = layer(); const pane = new T.BufferGeometry(), rim = outline(3.38, 7.28, .45), pv = [0, 0, 0], pn = [0, 0, 1], pi = [];
  rim.forEach((q, i) => { pv.push(...q, 0); pn.push(0, 0, 1); pi.push(0, i + 1, (i + 1) % rim.length + 1); }); // a clean fan, no sliver triangles
  pane.setAttribute('position', new T.Float32BufferAttribute(pv, 3)); pane.setAttribute('normal', new T.Float32BufferAttribute(pn, 3)); pane.setIndex(pi);
  add(glass, pane, sheen, 0, 0, .21).renderOrder = 2; add(glass, band(3.4, 7.3, .46, [[.03, -.025], [0, -.025], [0, .012], [.013, .025], [.03, .025]]), sheen, 0, 0, .185).renderOrder = 2;
  // 1 display
  const display = layer(); add(display, slab(3.4, 7.3, .46, .05, .015), std('#050505', .35, .2), 0, 0, .135);
  const screenTex = new T.CanvasTexture(screenCanvas); screenTex.colorSpace = T.SRGBColorSpace; screenTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const sw = 3.24, sh = 7.2; add(display, new T.PlaneGeometry(sw, sh), new T.MeshBasicMaterial({ map: screenTex, toneMapped: false, transparent: true }), 0, 0, .1625).renderOrder = 1;
  add(display, new T.CircleGeometry(.055, 40), new T.MeshBasicMaterial({ color: '#050505', transparent: true }), 0, 3.34, .164).renderOrder = 1;
  // 2 frame with the board in it
  const metal = std('#fff', .24, 1), key = std('#fff', .3, .6), frame = layer();
  add(frame, band(W, H, R, curve(.11, .2)), metal);
  add(frame, slab(3.32, 7.2, .42, .04, .005), std('#8d8984', .5, .9), 0, 0, -.02);
  add(frame, slab(.09, .95, .045, .13, .03), key, W / 2 + .01, 1.15); add(frame, slab(.09, 1.3, .045, .13, .03), metal, -W / 2 - .01, 1.3);
  const board = tex(620, 900, c => { c.fillStyle = '#12363a'; c.fillRect(0, 0, 620, 900); c.lineWidth = 3; for (let i = 0; i < 90; i++) { c.strokeStyle = i % 3 ? '#1f565a' : '#b98b4a'; let x = (i * 71) % 620, y = (i * 137) % 900; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y += 60 + i % 5 * 20); c.lineTo(x += (i % 2 ? 70 : -70), y + 60); c.stroke(); c.fillStyle = '#d8b06a'; c.beginPath(); c.arc(x, y + 60, 6, 0, 7); c.fill(); } });
  board.colorSpace = T.SRGBColorSpace;
  add(frame, slab(3, 2.6, .2, .05, .008), std('#fff', .6, .2, { map: board }), 0, 2.1, .03);
  const chip = std('#1b1a1a', .35, .5), tin = std('#c9c4bc', .3, 1);
  [[-.7, 2.5, 1.1, 1.1, tin], [.65, 2.7, .9, .6, chip], [.6, 1.85, 1, .7, tin], [-.75, 1.45, .7, .5, chip], [0, -3.2, 2.6, .5, chip]].forEach(([x, y, w, h, m]) => add(frame, slab(w, h, .06, .06, .012), m, x, y, .07));
  // 3 battery
  const cell = layer(), lab = tex(900, 1300, c => { c.fillStyle = '#26221f'; c.fillRect(0, 0, 900, 1300); c.fillStyle = '#e9e2d8'; font(c, 600, 120); c.fillText('Oriel', 90, 200); font(c, 500, 52, 'Text'); c.fillText('4,900 mAh', 92, 290); c.fillText('Lift the tab to remove', 92, 1200); });
  lab.colorSpace = T.SRGBColorSpace; add(cell, slab(2.9, 4.2, .16, .2, .04), std('#fff', .45, .3, { map: lab }), 0, -.75, 0); add(cell, slab(.5, .5, .1, .03, .005), key, 0, 1.45, 0);
  // 4 charging coil
  const coil = layer(), copper = std('#d98a58', .28, 1); add(coil, disc(1.32, .02), std('#2b2725', .7, .2), 0, -.6, -.06);
  for (let i = 0; i < 9; i++) add(coil, new T.TorusGeometry(.62 + i * .075, .028, 10, 90), copper, 0, -.6, -.06);
  // 5 fluted back with the lens
  const back = layer(), flutes = tex(1024, 2048, c => { const im = c.createImageData(1024, 1), n = 44; for (let x = 0; x < 1024; x++) { const a = (x / 1024 * n % 1) * 2 - 1; im.data.set([128 + a * 105, 128, 200, 255], x * 4); } c.fillStyle = 'rgb(128,128,255)'; c.fillRect(0, 0, 1024, 2048); const s = Object.assign(document.createElement('canvas'), { width: 1024, height: 1 }); s.getContext('2d').putImageData(im, 0, 0); c.drawImage(s, 0, 790, 1024, 1258); });
  const shell = std('#fff', .3, .25, { clearcoat: 1, clearcoatRoughness: .08, normalMap: flutes, normalScale: new T.Vector2(1, 1) });
  add(back, slab(3.4, 7.3, .46, .07, .025), shell, 0, 0, -.18);
  const lens = new T.Group(); lens.position.set(0, 2.2, -.21); lens.rotation.y = Math.PI; back.add(lens);
  add(lens, disc(.98, .14, .05), metal, 0, 0, .05);
  const halo = add(lens, new T.TorusGeometry(.84, .035, 16, 120), new T.MeshBasicMaterial({ color: '#fff4e4', toneMapped: false }), 0, 0, .125);
  add(lens, disc(.72, .1), std('#0b0a0a', .3, .6), 0, 0, .1);
  [.6, .5, .4].forEach((r, i) => add(lens, new T.TorusGeometry(r, .022, 12, 100), std('#2c2a2a', .25, .9), 0, 0, .15 - i * .004));
  const dome = new T.SphereGeometry(.62, 64, 32, 0, 7, 0, .62); dome.rotateX(Math.PI / 2);
  add(lens, dome, std('#131a2a', .03, .1, { clearcoat: 1, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [260, 420], envMapIntensity: 1.5 }), 0, 0, -.33);
  add(lens, disc(.15, .01), new T.MeshBasicMaterial({ color: '#020203' }), 0, 0, .125).visible = false;
  [-1.3, 1.3].forEach(x => { add(lens, disc(.075, .03), metal, x, 0, 0); add(lens, disc(.055, .034), std('#0b0a0a', .1, .3), x, 0, .001); });

  // Studio light: tall soft boxes in a dark room, baked into reflections
  const room = new T.Scene(), box = (w, h, x, y, z, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k * .97, k * .93), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  room.add(new T.Mesh(new T.SphereGeometry(30), new T.MeshBasicMaterial({ color: '#5a5350', side: T.BackSide })));
  box(2, 16, -12, 2, 2, 8); box(1.2, 16, 12, 0, 3, 10); box(14, 3, 0, 13, 1, 6); box(5, 10, 8, 2, -11, 5); box(2, 14, -9, 0, -9, 7); box(10, 2, 0, -12, 3, 1.5);
  const pm = new T.PMREMGenerator(renderer), env = pm.fromScene(room, .015).texture;

  const mats = { body: shell.color, metal: metal.color, key: key.color };
  return { phone, layers, env, screenTex, mats, halo, H, W, lensY: 2.2,
    open(e, gap) { layers.forEach((l, i) => { l.position.z = (2.5 - i) * gap * e; }); for (const m of [cell, coil, ...frame.children.slice(4)]) m.visible = e > .002; /* insides exist only once it opens */ sheen.envMapIntensity = .06 + e * 2.3; } };
}
