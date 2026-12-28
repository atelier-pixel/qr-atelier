// Conversions, extraction de palette et sélecteur de couleur intégré.
import { luminance } from './render.js';

const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0');
export const toHex = (r, g, b) => `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();
export const toRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export function hsvToHex(h, s, v) {
  const k = (n) => { const x = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(x, 4 - x, 1))); };
  return toHex(k(5), k(3), k(1));
}
export function hexToHsv(hex) {
  const [r, g, b] = toRgb(hex).map((x) => x / 255);
  const v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, v ? d / v : 0, v];
}
export function parseHex(text) {
  let t = text.trim().replace(/^#/, '');
  if (/^[\da-f]{3}$/i.test(t)) t = [...t].map((c) => c + c).join('');
  return /^[\da-f]{6}$/i.test(t) ? `#${t.toUpperCase()}` : null;
}

/** Assombrit une couleur jusqu'à ce qu'elle soit lisible sur blanc. */
export function readable(hex) {
  let [h, s, v] = hexToHsv(hex);
  while (1.05 / (luminance(hsvToHex(h, s, v)) + 0.05) < 4.5 && v > 0.1) v -= 0.03;
  return hsvToHex(h, s, v);
}

/** Couleurs dominantes d'une icône, les plus vives d'abord. */
export async function palette(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: 48, height: 48 });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 48, 48);
  const { data } = ctx.getImageData(0, 0, 48, 48);
  const bins = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    const key = (data[i] >> 5) << 6 | (data[i + 1] >> 5) << 3 | data[i + 2] >> 5;
    const bin = bins.get(key) ?? [0, 0, 0, 0];
    bin[0]++; for (let j = 0; j < 3; j++) bin[j + 1] += data[i + j];
    bins.set(key, bin);
  }
  const found = [...bins.values()].filter((b) => b[0] > 20).map(([n, r, g, b]) => {
    const hex = toHex(r / n, g / n, b / n), [, s, v] = hexToHsv(hex);
    return { hex, rgb: [r / n, g / n, b / n], score: n * (0.08 + s * v) };
  }).sort((a, b) => b.score - a.score);
  const kept = [];
  for (const c of found) {
    if (kept.every((k) => Math.hypot(...k.rgb.map((x, i) => x - c.rgb[i])) > 60)) kept.push(c);
    if (kept.length === 5) break;
  }
  return kept.map((c) => c.hex);
}

const SWATCHES = ['#111214', '#FFFFFF', '#D93A1E', '#E0A100', '#0F7A4D', '#0A6DB5', '#1B2A6B', '#B0123E', '#8A4218', '#FAEFE3'];

/** Construit un sélecteur ; `onPick(hex)` est appelé en continu. */
export function createPicker(h, siteColors, onPick) {
  let [hue, sat, val] = [0, 0, 0];
  const dot = h('i');
  const pad = h('div', { class: 'pad', tabIndex: 0, role: 'slider', 'aria-label': 'Saturation et luminosité' }, dot);
  const range = h('input', { type: 'range', class: 'hue', min: 0, max: 359, 'aria-label': 'Teinte' });
  const text = h('input', { type: 'text', maxLength: 7, spellcheck: false, 'aria-label': 'Code hexadécimal' });
  const swatches = h('div', { class: 'swatches' });
  const el = h('div', { class: 'picker' }, pad, h('div', { class: 'side' }, range, text, swatches));

  const paint = (skipText) => {
    const hex = hsvToHex(hue, sat, val);
    pad.style.setProperty('--hue', hsvToHex(hue, 1, 1));
    pad.setAttribute('aria-valuetext', hex);
    dot.style.cssText = `left:${sat * 100}%;top:${(1 - val) * 100}%;background:${hex}`;
    range.value = hue;
    if (!skipText) text.value = hex;
    return hex;
  };
  const emit = (skipText) => onPick(paint(skipText));
  const setHex = (hex) => {
    const next = hexToHsv(hex);
    if (next[1] && next[2]) hue = next[0]; // un gris ne fait pas perdre la teinte
    [, sat, val] = next;
  };
  const drag = (e) => {
    const b = pad.getBoundingClientRect(), clamp = (x) => Math.min(1, Math.max(0, x));
    sat = clamp((e.clientX - b.left) / b.width);
    val = 1 - clamp((e.clientY - b.top) / b.height);
    emit();
  };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); drag(e); });
  pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) drag(e); });
  pad.addEventListener('keydown', (e) => {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] ?? [];
    if (dx === undefined) return;
    e.preventDefault();
    sat = Math.min(1, Math.max(0, sat + dx * 0.02));
    val = Math.min(1, Math.max(0, val + dy * 0.02));
    emit();
  });
  range.addEventListener('input', () => { hue = +range.value; emit(); });
  text.addEventListener('input', () => { const hex = parseHex(text.value); if (hex) { setHex(hex); emit(true); } });
  text.addEventListener('blur', () => paint());

  return {
    el,
    open(hex) {
      setHex(hex);
      paint();
      swatches.replaceChildren(...[...new Set([...siteColors(), ...SWATCHES])].slice(0, 15).map((c) =>
        h('button', { style: `background:${c}`, title: c, 'aria-label': c, onclick: () => { setHex(c); emit(); } })));
    },
    sync(hex) { if (hex !== hsvToHex(hue, sat, val)) { setHex(hex); paint(document.activeElement === text); } },
  };
}
