// What the phone shows. Drawn at 1080 x 2400, then used as a live texture.
const SW = 1080, SH = 2400;
const screenCanvas = Object.assign(document.createElement('canvas'), { width: SW, height: SH });
const sx = screenCanvas.getContext('2d');
const font = (c, w, s, f = 'Display') => c.font = `${w} ${s}px ${f}, system-ui, sans-serif`;
const rrect = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const cached = {};
function cache(key, draw) {
  if (!cached[key]) { const e = Object.assign(document.createElement('canvas'), { width: SW, height: SH }); draw(e.getContext('2d')); cached[key] = e; }
  return cached[key];
}
const grad = (c, x0, y0, x1, y1, ...s) => { const g = c.createLinearGradient(x0, y0, x1, y1); s.forEach((k, i) => g.addColorStop(i / (s.length - 1), k)); return g; };
const arch = (c, cx, base, w, h) => { const r = w / 2; c.beginPath(); c.moveTo(cx - r, base); c.lineTo(cx - r, base - h + r); c.arc(cx, base - h + r, r, Math.PI, 0); c.lineTo(cx + r, base); c.closePath(); };
const mix = (a, b, t) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t))})`; };

// Wallpaper: looking out through nested window arches.
const wallpaper = i => cache('w' + i, c => {
  const s = FINISHES[i].sky;
  c.fillStyle = s[3]; c.fillRect(0, 0, SW, SH);
  for (let k = 0; k < 6; k++) {
    const w = 1240 - k * 178, h = 2060 - k * 262, a = mix(s[3], s[1], (k + 1) / 7), b = mix(s[3], s[2], (k + 1) / 6);
    c.save(); c.shadowColor = '#0007'; c.shadowBlur = 70; c.shadowOffsetX = -18; arch(c, SW / 2, SH + 10, w, h); c.fillStyle = grad(c, 540 - w / 2, 0, 540 + w / 2, 0, b, a, b); c.fill(); c.restore();
  }
  arch(c, SW / 2, SH + 10, 250, 560); c.save(); c.clip();
  c.fillStyle = grad(c, 0, 1840, 0, 2400, s[0], s[1]); c.fillRect(0, 0, SW, SH);
  c.beginPath(); c.arc(566, 2080, 62, 0, 7); c.fillStyle = '#fffdf6'; c.fill();
  c.fillStyle = s[2]; c.beginPath(); c.moveTo(380, 2290); c.quadraticCurveTo(500, 2200, 700, 2280); c.lineTo(700, 2420); c.lineTo(380, 2420); c.fill(); c.restore();
});
function status(c, col) {
  c.fillStyle = col; font(c, 600, 40); c.textAlign = 'left'; c.fillText(clock(), 84, 104);
  c.lineWidth = 4; c.strokeStyle = col; rrect(c, 908, 72, 74, 36, 11); c.stroke(); rrect(c, 915, 79, 46, 22, 5); c.fill(); rrect(c, 986, 83, 6, 14, 3); c.fill();
}
const clock = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

function lock(c, i) {
  c.drawImage(wallpaper(i), 0, 0);
  const d = new Date(); c.fillStyle = '#fff'; c.textAlign = 'center';
  font(c, 500, 50, 'Text'); c.fillText(d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }), 540, 330);
  font(c, 500, 290); c.letterSpacing = '-14px'; c.fillText(clock(), 533, 590); c.letterSpacing = '0px';
  rrect(c, 400, 2336, 280, 10, 5); c.fill();
}

/* the conversation */
const TALK = [
  { me: 0, dots: [.02, .13], at: [.13, .28], text: 'Hello. I’m Oriel.' },
  { me: 1, dots: [0, 0], at: [.31, .38], text: 'Show me.' },
  { me: 0, dots: [.4, .48], at: [.48, .72], text: 'One pane of glass, one very good lens, and nothing you have to learn.' },
  { me: 0, dots: [.75, .82], at: [.82, .94], text: 'Keep scrolling. I’ll open up.' },
];
function wrap(c, t, w) { const out = ['']; for (const word of t.split(' ')) { const l = out[out.length - 1], n = l ? l + ' ' + word : word; c.measureText(n).width > w && l ? out.push(word) : out[out.length - 1] = n; } return out; }
function chat(c, i, p, beat) {
  const s = FINISHES[i].sky;
  c.fillStyle = '#f4efe8'; c.fillRect(0, 0, SW, SH);
  c.fillStyle = grad(c, 0, 0, 0, 2400, '#fffdf9', '#e9e0d6'); c.fillRect(0, 0, SW, SH);
  status(c, '#1a1413');
  arch(c, 540, 640, 116, 146); c.fillStyle = s[2]; c.fill(); arch(c, 540, 640, 50, 92); c.fillStyle = s[0]; c.fill();
  c.fillStyle = '#1a1413'; c.textAlign = 'center'; font(c, 600, 46); c.fillText('Oriel', 540, 708);
  let y = 790;
  for (const m of TALK) {
    font(c, 500, 60, 'Text'); c.textAlign = 'left';
    const lines = wrap(c, m.text, 640), bw = Math.max(...lines.map(l => c.measureText(l).width)) + 92, bh = lines.length * 78 + 56;
    if (p >= m.at[0]) {
      const pop = smooth((p - m.at[0]) / .035), x = m.me ? SW - 70 - bw : 70;
      c.save(); c.globalAlpha *= pop; c.translate(m.me ? x + bw : x, y + bh); c.scale(.6 + .4 * pop, .6 + .4 * pop); c.translate(-(m.me ? x + bw : x), -(y + bh));
      rrect(c, x, y, bw, bh, m.me ? [52, 52, 14, 52] : [52, 52, 52, 14]); c.fillStyle = m.me ? s[2] : '#fff'; c.shadowColor = '#3a1c1022'; c.shadowBlur = 40; c.shadowOffsetY = 12; c.fill(); c.shadowColor = 'transparent';
      c.fillStyle = m.me ? '#fff' : '#1a1413';
      let left = Math.round(m.text.length * clamp((p - m.at[0]) / (m.at[1] - m.at[0])));
      lines.forEach((l, k) => { c.fillText(l.slice(0, Math.max(0, left)), x + 46, y + 88 + k * 78); left -= l.length + 1; });
      c.restore(); y += bh + 26;
    } else {
      if (p > m.dots[0] && p < m.dots[1]) {
        rrect(c, 70, y, 220, 124, [52, 52, 52, 14]); c.fillStyle = '#fff'; c.fill();
        for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(128 + k * 52, y + 62 - Math.max(0, Math.sin(beat * .8 - k * .9)) * 18, 15, 0, 7); c.fillStyle = s[2]; c.fill(); }
      }
      break;
    }
  }
}

/* four apps */
const hills = (c, base, amp, col, seed) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, SH); for (let x = 0; x <= SW; x += 20) c.lineTo(x, base + Math.sin(x / 210 + seed) * amp + Math.sin(x / 83 + seed * 3) * amp * .3); c.lineTo(SW, SH); c.fill(); };
const apps = [
  c => {
    c.fillStyle = grad(c, 0, 0, 0, SH, '#1f6f9c', '#8fc3cf', '#f6cf9b', '#ec8f63'); c.fillRect(0, 0, SW, SH);
    c.beginPath(); c.arc(760, 1160, 150, 0, 7); c.fillStyle = '#fff3d2'; c.fill();
    [[230, 960, 1], [820, 1330, 1.3], [420, 1240, .8]].forEach(([x, y, k]) => { c.fillStyle = '#ffffffd0'; c.beginPath(); c.arc(x, y, 70 * k, 0, 7); c.arc(x + 90 * k, y - 34 * k, 92 * k, 0, 7); c.arc(x + 190 * k, y, 72 * k, 0, 7); c.rect(x, y, 190 * k, 70 * k); c.fill(); });
    hills(c, 1560, 50, '#a4583f', 1); hills(c, 1690, 60, '#5d2c2b', 2.6);
    status(c, '#fff'); c.textAlign = 'left'; font(c, 600, 72); c.fillText('Harbour', 84, 300); font(c, 500, 330); c.letterSpacing = '-20px'; c.fillText('18°', 66, 610); c.letterSpacing = '0px'; font(c, 500, 48, 'Text'); c.fillText('Clear by sunset', 90, 700);
    [['Now', 18], ['18', 17], ['19', 16], ['20', 14], ['21', 13]].forEach(([h, t], k) => { const x = 134 + k * 203; c.textAlign = 'center'; c.fillStyle = '#ffe9d5'; font(c, 500, 42, 'Text'); c.fillText(h, x, 2220); rrect(c, x - 11, 2150 - (t - 11) * 38, 22, (t - 11) * 38, 11); c.fillStyle = '#f6b98a'; c.fill(); c.fillStyle = '#fff'; font(c, 600, 48); c.fillText(t + '°', x, 2120 - (t - 11) * 38); });
  },
  c => {
    c.fillStyle = '#0c0b0b'; c.fillRect(0, 0, SW, SH);
    c.save(); rrect(c, 0, 250, SW, 1440, 0); c.clip();
    c.fillStyle = grad(c, 0, 250, 0, 1500, '#f3b596', '#f7e0c3', '#9ec7c9'); c.fillRect(0, 250, SW, 1440);
    c.beginPath(); c.arc(330, 720, 96, 0, 7); c.fillStyle = '#fff8e6'; c.fill();
    c.fillStyle = '#7f9fa8'; c.beginPath(); c.moveTo(0, 1180); c.lineTo(300, 820); c.lineTo(480, 1010); c.lineTo(760, 660); c.lineTo(1080, 1100); c.lineTo(1080, 1700); c.lineTo(0, 1700); c.fill();
    c.fillStyle = '#f9f2e6'; c.beginPath(); c.moveTo(760, 660); c.lineTo(655, 792); c.lineTo(735, 768); c.lineTo(790, 822); c.lineTo(872, 814); c.fill();
    c.fillStyle = grad(c, 0, 1180, 0, 1690, '#4e8790', '#17444d'); c.fillRect(0, 1180, SW, 520);
    c.strokeStyle = '#ffffff55'; c.lineWidth = 6; for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(250 - k * 14 + (k % 2) * 40, 1230 + k * 40); c.lineTo(420 + k * 16, 1230 + k * 40); c.stroke(); }
    c.fillStyle = '#c4412e'; c.beginPath(); c.moveTo(640, 1370); c.lineTo(930, 1370); c.quadraticCurveTo(890, 1440, 850, 1440); c.lineTo(700, 1440); c.fill(); c.fillStyle = '#fff6e8'; c.beginPath(); c.moveTo(780, 1100); c.lineTo(780, 1350); c.lineTo(640, 1350); c.fill(); c.beginPath(); c.moveTo(800, 1140); c.lineTo(800, 1350); c.lineTo(910, 1350); c.fill();
    c.strokeStyle = '#ffffff50'; c.lineWidth = 3; [360, 720].forEach(x => { c.beginPath(); c.moveTo(x, 250); c.lineTo(x, 1690); c.stroke(); }); [730, 1210].forEach(y => { c.beginPath(); c.moveTo(0, y); c.lineTo(SW, y); c.stroke(); }); c.restore();
    status(c, '#fff'); c.textAlign = 'center'; font(c, 600, 44); [['1x', 440, 1], ['2x', 640, 0]].forEach(([t, x, on]) => { c.beginPath(); c.arc(x, 1590, 58, 0, 7); c.fillStyle = on ? '#fff' : '#0009'; c.fill(); c.fillStyle = on ? '#111' : '#fff'; c.fillText(t, x, 1606); });
    c.fillStyle = '#fff'; font(c, 600, 50); c.fillText('Photo', 540, 1810); c.globalAlpha = .7; c.fillText('Video', 780, 1810); c.fillText('Night', 300, 1810); c.globalAlpha = 1;
    c.lineWidth = 12; c.strokeStyle = '#fff'; c.beginPath(); c.arc(540, 2050, 138, 0, 7); c.stroke(); c.beginPath(); c.arc(540, 2050, 112, 0, 7); c.fill(); rrect(c, 130, 1980, 140, 140, 34); c.fillStyle = grad(c, 130, 1980, 270, 2120, '#f3b596', '#17444d'); c.fill(); c.beginPath(); c.arc(880, 2050, 70, 0, 7); c.fillStyle = '#2b2727'; c.fill();
  },
  c => {
    c.fillStyle = grad(c, 0, 0, 0, SH, '#e2563b', '#8e2219'); c.fillRect(0, 0, SW, SH); status(c, '#fff');
    c.save(); rrect(c, 90, 330, 900, 900, 60); c.clip(); c.fillStyle = '#f6dfc4'; c.fillRect(0, 0, SW, SH);
    ['#e2563b', '#f0a13c', '#0d5561', '#f6dfc4', '#8e2219'].forEach((k, i) => { c.beginPath(); c.arc(990, 1230, 860 - i * 160, 0, 7); c.fillStyle = k; c.fill(); }); c.beginPath(); c.arc(330, 570, 110, 0, 7); c.fillStyle = '#0d5561'; c.fill(); c.restore();
    c.fillStyle = '#fff'; c.textAlign = 'left'; font(c, 600, 84); c.fillText('Low Tide', 90, 1400); font(c, 500, 50, 'Text'); c.fillText('Paper Harbour', 92, 1476);
    c.globalAlpha = .35; rrect(c, 90, 1590, 900, 14, 7); c.fill(); c.globalAlpha = 1; rrect(c, 90, 1590, 380, 14, 7); c.fill(); c.beginPath(); c.arc(470, 1597, 24, 0, 7); c.fill(); font(c, 500, 40, 'Text'); c.fillText('1:42', 90, 1670); c.textAlign = 'right'; c.fillText('4:01', 990, 1670);
    c.beginPath(); c.arc(540, 1930, 150, 0, 7); c.fill(); c.fillStyle = '#8e2219'; rrect(c, 482, 1866, 40, 128, 12); c.fill(); rrect(c, 558, 1866, 40, 128, 12); c.fill();
    c.fillStyle = '#fff'; [[230, -1], [850, 1]].forEach(([x, d]) => { [0, 62].forEach(o => { c.beginPath(); c.moveTo(x + d * (o - 60), 1874); c.lineTo(x + d * (o + 4), 1930); c.lineTo(x + d * (o - 60), 1986); c.fill(); }); });
  },
  c => {
    c.fillStyle = '#e9e2d6'; c.fillRect(0, 0, SW, SH);
    c.fillStyle = '#9cc6cf'; c.beginPath(); c.moveTo(0, 1500); c.bezierCurveTo(300, 1380, 420, 1720, 700, 1650); c.bezierCurveTo(900, 1600, 980, 1420, SW, 1440); c.lineTo(SW, 1800); c.bezierCurveTo(860, 1790, 760, 1960, 520, 1930); c.bezierCurveTo(300, 1900, 200, 1700, 0, 1790); c.fill();
    c.fillStyle = '#bfd3a8'; rrect(c, 610, 820, 330, 420, 60); c.fill(); rrect(c, 60, 2010, 380, 300, 60); c.fill();
    const road = (pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
    [[[-50, 760], [1130, 700]], [[-50, 1310], [1130, 1290]], [[170, 0], [200, 2450]], [[540, 0], [560, 2450]], [[1000, 500], [970, 2450]], [[-50, 2060], [1130, 2130]]].forEach(p => road(p, 52, '#fff'));
    const r = [[556, 2080], [550, 1302], [986, 1292], [998, 708], [545, 735], [542, 560]]; road(r, 52, '#7c1527'); road(r, 30, '#e2563b');
    c.beginPath(); c.arc(556, 2080, 62, 0, 7); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(556, 2080, 42, 0, 7); c.fillStyle = '#0d5561'; c.fill();
    c.fillStyle = '#7c1527'; c.beginPath(); c.arc(542, 510, 62, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(542, 510, 24, 0, 7); c.fill();
    status(c, '#1a1413'); rrect(c, 60, 170, 960, 220, 64); c.fillStyle = '#7c1527'; c.fill(); c.fillStyle = '#fff'; c.textAlign = 'left'; font(c, 600, 76); c.fillText('Right in 300 m', 250, 275); font(c, 500, 46, 'Text'); c.fillText('Quay Street', 252, 342);
    c.lineWidth = 18; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(130, 335); c.lineTo(130, 265); c.lineTo(196, 265); c.moveTo(170, 232); c.lineTo(204, 265); c.lineTo(170, 298); c.stroke();
  },
];
let lastKey = '';
// blend: 0 lock screen, 1 chat, 2 apps. Returns true when the picture changed.
function drawScreen({ blend, talk, page, time }) {
  const i = state.fin, typing = TALK.some(m => talk > m.dots[0] && talk < m.dots[1]);
  const beat = typing && blend > 0 && blend < 1.5 ? Math.floor(time * 14) : 0;
  const key = [i, blend.toFixed(3), blend > 0 && blend < 2 ? talk.toFixed(3) : 0, blend > 1 ? page.toFixed(3) : 0, beat, clock()].join();
  if (key === lastKey) return false; lastKey = key;
  const c = sx; c.globalAlpha = 1;
  if (blend < 1) lock(c, i);
  if (blend > 0 && blend < 2) { c.save(); c.globalAlpha = Math.min(1, blend); chat(c, i, talk, beat); c.restore(); }
  if (blend > 1) {
    c.globalAlpha = blend - 1; c.fillStyle = '#000'; c.fillRect(0, 0, SW, SH);
    apps.forEach((a, k) => { const x = (k - page) * SW; if (Math.abs(x) < SW) c.drawImage(cache('a' + k, a), x, 0); });
    c.globalAlpha = 1;
  }
  c.globalCompositeOperation = 'destination-in'; rrect(c, 0, 0, SW, SH, 127); c.fillStyle = '#000'; c.fill(); c.globalCompositeOperation = 'source-over'; // rounded corners
  return true;
}
