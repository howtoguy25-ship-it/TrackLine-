// Type pairings, palettes and layout directions the engine can choose from.
export const FONTS = {
  archivo: { label: 'Archivo wide', display: "'Archivo Variable'", body: "'Archivo Variable'", css: 'font-weight:800;font-stretch:118%;letter-spacing:-.03em', files: [['Archivo Variable', '@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2', '100 900', '62% 125%']] },
  fraunces: { label: 'Fraunces and Figtree', display: "'Fraunces Variable'", body: "'Figtree Variable'", css: 'font-weight:430;letter-spacing:-.025em', files: [['Fraunces Variable', '@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2', '100 900'], ['Figtree Variable', '@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2', '300 900']] },
  playfair: { label: 'Playfair and Manrope', display: "'Playfair Display Variable'", body: "'Manrope Variable'", css: 'font-weight:500;letter-spacing:-.02em', files: [['Playfair Display Variable', '@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2', '400 900'], ['Manrope Variable', '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2', '200 800']] },
  grotesk: { label: 'Space Grotesk', display: "'Space Grotesk Variable'", body: "'Hanken Grotesk Variable'", css: 'font-weight:600;letter-spacing:-.04em', files: [['Space Grotesk Variable', '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2', '300 700'], ['Hanken Grotesk Variable', '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2', '100 900']] },
  anton: { label: 'Anton and Instrument Sans', display: "'Anton'", body: "'Instrument Sans Variable'", css: 'font-weight:400;text-transform:uppercase;letter-spacing:-.005em', files: [['Anton', '@fontsource/anton/files/anton-latin-400-normal.woff2', '400'], ['Instrument Sans Variable', '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2', '400 700']] },
  outfit: { label: 'Outfit', display: "'Outfit Variable'", body: "'Outfit Variable'", css: 'font-weight:600;letter-spacing:-.035em', files: [['Outfit Variable', '@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2', '100 900']] },
  newsreader: { label: 'Newsreader and Hanken', display: "'Newsreader Variable'", body: "'Hanken Grotesk Variable'", css: 'font-weight:400;letter-spacing:-.03em', files: [['Newsreader Variable', '@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2', '200 800'], ['Hanken Grotesk Variable', '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2', '100 900']] },
};
export const FONT_KEYS = Object.keys(FONTS);
export const DIRECTIONS = ['gallery', 'poster', 'atelier'];

// bg page, ink text, surface product tiles, accent buttons, flood the big colour field
export const PALETTES = {
  studio: { bg: '#ffffff', ink: '#111213', surface: '#e6e8e9', accent: '#e8401c', flood: '#d9dcdd' },
  midnight: { bg: '#0f1113', ink: '#f2f3f3', surface: '#1b1e21', accent: '#ff6a3d', flood: '#16191c' },
  forest: { bg: '#f3f6f1', ink: '#12241b', surface: '#dde7dc', accent: '#1f6b45', flood: '#1d4a35' },
  ocean: { bg: '#f2f7fa', ink: '#0c2233', surface: '#d7e6ee', accent: '#0f6f9c', flood: '#0f4c6e' },
  rose: { bg: '#fff6f5', ink: '#3a1620', surface: '#f8dcdc', accent: '#b52a4a', flood: '#e8a6ab' },
  clay: { bg: '#fbf3ee', ink: '#33190f', surface: '#f0d9cb', accent: '#b4461f', flood: '#cf7650' },
  sun: { bg: '#fffaf0', ink: '#231a05', surface: '#ffe9b0', accent: '#c4380a', flood: '#ffc53d' },
  lilac: { bg: '#f9f6fd', ink: '#23153a', surface: '#e6dbf6', accent: '#6b3fc0', flood: '#b79be6' },
  cobalt: { bg: '#f5f7ff', ink: '#0b1440', surface: '#dbe2ff', accent: '#1f3fe0', flood: '#1f3fe0' },
  cherry: { bg: '#fff7f5', ink: '#2b0808', surface: '#ffdcd6', accent: '#c9150f', flood: '#c9150f' },
  mint: { bg: '#f2fbf8', ink: '#08302a', surface: '#cfeee4', accent: '#0b7d69', flood: '#8fdcc6' },
  noirgold: { bg: '#12100d', ink: '#f6efe2', surface: '#211d17', accent: '#d9ac5a', flood: '#1b1712' },
  espresso: { bg: '#1c120c', ink: '#f8ece0', surface: '#2c1e15', accent: '#e39a5b', flood: '#261810' },
  stone: { bg: '#f1f1ee', ink: '#1d1d1b', surface: '#dedfd9', accent: '#3c3c38', flood: '#c4c6bd' },
};
export const PALETTE_KEYS = Object.keys(PALETTES);

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const luminance = (h) => { const [r, g, b] = hex(h).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const onColor = (h) => (contrast(h, '#ffffff') >= 4.5 ? '#ffffff' : contrast(h, '#111213') >= 4.5 ? '#111213' : contrast(h, '#ffffff') > contrast(h, '#111213') ? '#ffffff' : '#111213');
export const isDark = (h) => luminance(h) < 0.18;
export const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round((v + (hex(b)[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('');
// Walk a colour toward the ink until it is readable on the given ground.
export function readable(c, ground, min = 4.5) { const to = isDark(ground) ? '#ffffff' : '#000000'; for (let t = 0; t <= 1; t += 0.05) { const k = mix(c, to, t); if (contrast(k, ground) >= min) return k; } return to; }
export const HEX = /^#[0-9a-f]{6}$/i;

export const COLOR_WORDS = { black: '#17181a', white: '#f1f1ef', red: '#c9231a', crimson: '#a3122a', burgundy: '#6e1428', maroon: '#6e1428', pink: '#e58ba0', 'hot pink': '#e0387a', rose: '#d98a94', orange: '#e8641b', coral: '#ee6a54', peach: '#f2ab87', yellow: '#f2c21a', gold: '#d3a24a', mustard: '#c9971c', green: '#2f7d4a', 'forest green': '#1f4d36', 'dark green': '#1f4d36', 'dark blue': '#1b2a4d', 'dark red': '#7a1420', 'light blue': '#9cc7e8', 'light green': '#a9d6a0', 'light pink': '#f3c3cd', olive: '#6d7338', sage: '#93a58a', emerald: '#0f7a55', mint: '#8fd6bd', teal: '#0f7478', turquoise: '#22a7a5', blue: '#2458c9', navy: '#1b2a4d', 'sky blue': '#6fb2e0', cobalt: '#1f3fe0', purple: '#6b3fa0', violet: '#7a4fd0', lilac: '#b79be6', lavender: '#b9aae0', brown: '#6b4428', chocolate: '#4a2a18', tan: '#c39a6b', beige: '#d9c7ab', cream: '#efe6d2', sand: '#d8c39e', terracotta: '#b9593a', grey: '#8a8e92', gray: '#8a8e92', charcoal: '#33363a', silver: '#c4c8cc' };
