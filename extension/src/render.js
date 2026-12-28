// Moteur de rendu : (texte, style) -> SVG. Aucune dépendance au DOM.
// L'unité de base est le module (un « pixel » du QR code).
import qrcode from '../vendor/qrcode.mjs';

qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)];

export const DEFAULTS = {
  mod: 'liquid', modSize: 1, modRound: 1, modVar: 0,
  eye: 'squircle', eyeRound: 0.6, eyeW: 1,
  ball: 'squircle', ballRound: 0.6, ballSize: 1,
  fill: 'solid', c1: '#111214', c2: '#4A4D55', angle: 45,
  eyeOwn: false, eyeC: '#111214', ballC: '#111214',
  bg: 'solid', b1: '#FFFFFF', b2: '#E9ECF1', bAngle: 90,
  radius: 0.4, margin: 3,
  logo: 'none', logoImg: '', logoText: 'QR', emoji: '✨', logoC: '#111214',
  logoSize: 0.22, logoPad: 0.6, logoShape: 'squircle', logoBg: false, logoBgC: '#FFFFFF',
  frame: 'none', framePos: 'bottom', text: 'Scannez-moi', font: 'system', weight: 700,
  textSize: 1, track: 0, frameC: '#111214', textC: '#FFFFFF',
  ec: 'auto', minV: 1,
};

export const FONTS = {
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, sans-serif',
  serif: 'ui-serif, "New York", Georgia, serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  condensed: '"Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", sans-serif',
};

const f = (n) => +n.toFixed(3);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- Formes ----------

function roundRect(x, y, w, h, r) {
  const max = Math.min(w, h) / 2;
  const [a, b, c, d] = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.min(Math.max(v, 0), max));
  const arc = (q, dx, dy) => (q ? `a${f(q)} ${f(q)} 0 0 1 ${f(dx)} ${f(dy)}` : '');
  return `M${f(x + a)} ${f(y)}H${f(x + w - b)}${arc(b, b, b)}V${f(y + h - c)}${arc(c, -c, c)}` +
    `H${f(x + d)}${arc(d, -d, -d)}V${f(y + a)}${arc(a, a, -a)}Z`;
}

const poly = (pts) => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';

const radial = (cx, cy, n, radius) => poly(Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI - Math.PI / 2;
  return [cx + Math.cos(a) * radius(i), cy + Math.sin(a) * radius(i)];
}));

/** Forme de côté `s` centrée en (cx, cy). `flip` retourne les formes asymétriques. */
export function shape(name, cx, cy, s, round = 0.5, flip = false) {
  const h = s / 2;
  const p = (dx, dy) => `${f(cx + dx * h)} ${f(cy + dy * h)}`;
  switch (name) {
    case 'circle': return roundRect(cx - h, cy - h, s, s, h);
    case 'squircle':
      return `M${p(0, -1)}C${p(0.86, -1)} ${p(1, -0.86)} ${p(1, 0)}C${p(1, 0.86)} ${p(0.86, 1)} ${p(0, 1)}` +
        `C${p(-0.86, 1)} ${p(-1, 0.86)} ${p(-1, 0)}C${p(-1, -0.86)} ${p(-0.86, -1)} ${p(0, -1)}Z`;
    case 'diamond': return radial(cx, cy, 4, () => h * 1.22);
    case 'leaf': {
      const r = h * (0.4 + 0.6 * round);
      return roundRect(cx - h, cy - h, s, s, flip ? [0, r, 0, r] : [r, 0, r, 0]);
    }
    case 'star': return radial(cx, cy, 10, (i) => h * (i % 2 ? 0.62 : 1.22));
    case 'hex': return radial(cx, cy, 6, () => h * 1.1);
    case 'octagon': {
      const k = 0.42;
      return poly([[-k, -1], [k, -1], [1, -k], [1, k], [k, 1], [-k, 1], [-1, k], [-1, -k]]
        .map(([x, y]) => [cx + x * h, cy + y * h]));
    }
    case 'plus': {
      const k = 0.42;
      return poly([[-k, -1], [k, -1], [k, -k], [1, -k], [1, k], [k, k], [k, 1], [-k, 1], [-k, k], [-1, k], [-1, -k], [-k, -k]]
        .map(([x, y]) => [cx + x * h, cy + y * h]));
    }
    case 'sparkle':
      return `M${p(0, -1.2)}Q${p(0.42, -0.42)} ${p(1.2, 0)}Q${p(0.42, 0.42)} ${p(0, 1.2)}` +
        `Q${p(-0.42, 0.42)} ${p(-1.2, 0)}Q${p(-0.42, -0.42)} ${p(0, -1.2)}Z`;
    case 'heart':
      return `M${p(0, 1)}C${p(-0.5, 0.6)} ${p(-1.1, 0.2)} ${p(-1.1, -0.35)}C${p(-1.1, -1.1)} ${p(-0.25, -1.15)} ${p(0, -0.55)}` +
        `C${p(0.25, -1.15)} ${p(1.1, -1.1)} ${p(1.1, -0.35)}C${p(1.1, 0.2)} ${p(0.5, 0.6)} ${p(0, 1)}Z`;
    case 'flower':
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => shape('circle', cx + x * h * 0.46, cy + y * h * 0.46, s * 0.54)).join('') +
        shape('square', cx, cy, s * 0.5, 0);
    default: return roundRect(cx - h, cy - h, s, s, round * h);
  }
}

// Bruit stable : un même module garde toujours la même taille.
const noise = (r, c) => { const v = Math.sin(r * 127.1 + c * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Tracé des modules. `on(r, c)` : allumé ; `free(r, c)` : zone où l'on peut dessiner. */
export function modulesPath(n, on, st, free = () => true) {
  let d = '';
  const { mod, modSize: size, modRound: round } = st;
  if (mod === 'vbar' || mod === 'hbar') {
    const vertical = mod === 'vbar';
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        const lit = (i) => (vertical ? on(i, a) : on(a, i));
        if (!lit(b)) continue;
        const start = b;
        while (b + 1 < n && lit(b + 1)) b++;
        const gap = (1 - size) / 2, len = b - start + 1 - 2 * gap;
        d += vertical
          ? roundRect(a + gap, start + gap, size, len, round * size / 2)
          : roundRect(start + gap, a + gap, len, size, round * size / 2);
      }
    }
    return d;
  }
  const R = round / 2;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const lit = on(r, c);
      if (mod === 'fluid' || mod === 'liquid') {
        const up = on(r - 1, c), dn = on(r + 1, c), lf = on(r, c - 1), rt = on(r, c + 1);
        if (lit) {
          d += roundRect(c, r, 1, 1, [!up && !lf ? R : 0, !up && !rt ? R : 0, !dn && !rt ? R : 0, !dn && !lf ? R : 0]);
        } else if (mod === 'liquid' && R && free(r, c)) {
          // Raccords concaves entre modules voisins : l'effet « goutte ».
          const q = f(R);
          if (up && lf && on(r - 1, c - 1)) d += `M${c} ${r}h${q}a${q} ${q} 0 0 0 ${-q} ${q}Z`;
          if (up && rt && on(r - 1, c + 1)) d += `M${c + 1} ${r}v${q}a${q} ${q} 0 0 0 ${-q} ${-q}Z`;
          if (dn && rt && on(r + 1, c + 1)) d += `M${c + 1} ${r + 1}h${-q}a${q} ${q} 0 0 0 ${q} ${-q}Z`;
          if (dn && lf && on(r + 1, c - 1)) d += `M${c} ${r + 1}v${-q}a${q} ${q} 0 0 0 ${q} ${q}Z`;
        }
      } else if (lit) {
        d += shape(mod, c + 0.5, r + 0.5, size * (1 - st.modVar * 0.6 * noise(r, c)), round, (r + c) % 2 === 1);
      }
    }
  }
  return d;
}

/** Anneau d'un repère. `corner` : 0 haut-gauche, 1 haut-droite, 2 bas-gauche. */
export function eyePath(x, y, st, corner = 0) {
  const { eye, eyeRound, eyeW: w } = st;
  const cx = x + 3.5, cy = y + 3.5, inner = 7 - 2 * w;
  const ring = (radii) => roundRect(x, y, 7, 7, radii(3.5 * eyeRound)) +
    roundRect(x + w, y + w, inner, inner, radii(Math.max(0, 3.5 * eyeRound - w)));
  if (eye === 'dots') {
    let d = '';
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
      if (i % 6 === 0 || j % 6 === 0) d += shape('circle', x + j + 0.5, y + i + 0.5, Math.min(1, 0.98 * w));
    }
    return d;
  }
  if (eye === 'square') return ring((r) => [r, r, r, r]);
  // La pointe regarde vers le centre du code.
  if (eye === 'drop') return ring((r) => [[r, r, 0, r], [r, r, r, 0], [r, 0, r, r]][corner]);
  if (eye === 'leaf') return ring((r) => (corner ? [0, r, 0, r] : [r, 0, r, 0]));
  return shape(eye, cx, cy, 7) + shape(eye, cx, cy, inner);
}

export const ballPath = (x, y, st, corner = 0) =>
  shape(st.ball, x + 3.5, y + 3.5, 3 * st.ballSize, st.ballRound, corner > 0);

// ---------- Matrice ----------

export function matrix(text, st) {
  const level = st.ec === 'auto' ? (st.logo === 'none' ? 'M' : 'H') : st.ec;
  const make = (version) => {
    const q = qrcode(version, level);
    q.addData(text, 'Byte');
    q.make();
    return q;
  };
  let q = make(0);
  if ((q.getModuleCount() - 17) / 4 < st.minV) q = make(st.minV);
  return { n: q.getModuleCount(), dark: (r, c) => q.isDark(r, c), level };
}

// ---------- Composition ----------

let uid = 0;

function gradient(id, type, a, b, angle, x, y, w, h) {
  const stops = `<stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/>`;
  const cx = x + w / 2, cy = y + h / 2;
  if (type === 'radial') {
    return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${f(cx)}" cy="${f(cy)}" r="${f(Math.max(w, h) * 0.62)}">${stops}</radialGradient>`;
  }
  const t = angle * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t);
  const k = (Math.abs(cos) * w + Math.abs(sin) * h) / 2;
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(cx - cos * k)}" y1="${f(cy - sin * k)}" x2="${f(cx + cos * k)}" y2="${f(cy + sin * k)}">${stops}</linearGradient>`;
}

let ctx;
function textWidth(text, size, st) {
  if (typeof document === 'undefined') return text.length * size * (0.6 + st.track);
  ctx ??= document.createElement('canvas').getContext('2d');
  // Mesuré en petit corps, là où les polices système sont les plus larges.
  ctx.font = `${st.weight} 20px ${FONTS[st.font]}`;
  return (ctx.measureText(text).width / 20 + text.length * st.track) * size;
}

function label(text, cx, cy, size, color, st) {
  return `<text x="${f(cx + st.track * size / 2)}" y="${f(cy + size * 0.35)}" text-anchor="middle" font-family="${esc(FONTS[st.font])}" ` +
    `font-weight="${st.weight}" font-size="${f(size)}" letter-spacing="${f(st.track * size)}" fill="${color}">${esc(text)}</text>`;
}

/** Renvoie { svg, width, height, n, level } ; les dimensions sont en modules. */
export function render(text, style, px) {
  const st = { ...DEFAULTS, ...style };
  const { n, dark, level } = matrix(text, st);
  const id = `q${++uid}`;
  const box = n + 2 * st.margin;
  const defs = [];

  // Cadre et légende
  const caption = st.text.trim();
  const frame = caption ? st.frame : 'none';
  const border = frame === 'banner' ? box * 0.04 : 0;
  const width = box + 2 * border;
  let size = box * 0.085 * st.textSize;
  size *= Math.min(1, (width * 0.86) / textWidth(caption, size, st));
  const gap = frame === 'pill' || frame === 'bubble' ? box * 0.045 : 0;
  const band = { none: 0, caption: size * 1.35 + box * 0.03, banner: size * 1.9, pill: size * 2 + gap, bubble: size * 2 + gap }[frame];
  const top = st.framePos === 'top';
  const height = box + band + (frame === 'banner' ? border : 0);
  const ox = border, oy = top ? band : border;
  const R = st.radius * box * 0.22;

  // Fond
  let bgFill = st.b1;
  const cardY = frame === 'caption' ? 0 : oy, cardH = frame === 'caption' ? height : box;
  if (st.bg === 'linear' || st.bg === 'radial') {
    defs.push(gradient(`${id}b`, st.bg, st.b1, st.b2, st.bAngle, ox, cardY, box, cardH));
    bgFill = `url(#${id}b)`;
  }
  let out = '';
  if (frame === 'banner') {
    out += `<path fill-rule="evenodd" fill="${st.frameC}" d="${roundRect(0, 0, width, height, R)}${roundRect(ox, oy, box, box, Math.max(0, R - border))}"/>`;
  }
  if (st.bg !== 'none') {
    // Léger recouvrement sous la bordure pour éviter un liseré.
    out += `<path fill="${bgFill}" d="${roundRect(ox, cardY, box, cardH, frame === 'banner' ? Math.max(0, R - border) : R)}"/>`;
  }
  if (frame !== 'none') {
    let cy = top ? band / 2 : height - band / 2;
    if (frame === 'caption') cy = top ? height - box - band / 2 + box * 0.03 : height - band / 2 - box * 0.03;
    if (gap) {
      const ph = size * 2, pw = Math.min(width, textWidth(caption, size, st) + size * 2);
      cy = top ? ph / 2 : height - ph / 2;
      out += `<path fill="${st.frameC}" d="${roundRect((width - pw) / 2, cy - ph / 2, pw, ph, st.radius > 0.05 ? ph / 2 : 0)}"/>`;
      if (frame === 'bubble') {
        const base = top ? cy + ph / 2 - 0.05 : cy - ph / 2 + 0.05, tip = base + (top ? 1 : -1) * gap * 0.8, w = gap * 0.9;
        out += `<path fill="${st.frameC}" d="${poly([[width / 2 - w, base], [width / 2 + w, base], [width / 2, tip]])}"/>`;
      }
    }
    out += label(caption, width / 2, cy, size, frame === 'caption' ? st.frameC : st.textC, st);
  }

  // Code
  const x0 = ox + st.margin, y0 = oy + st.margin, mid = n / 2;
  const L = st.logo === 'none' ? 0 : st.logoSize * n;
  const reach = L / 2 + st.logoPad;
  const inEye = (r, c) => (r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7);
  const inLogo = (r, c) => {
    if (!L) return false;
    const dx = Math.abs(c + 0.5 - mid), dy = Math.abs(r + 0.5 - mid);
    return st.logoShape === 'circle' ? Math.hypot(dx, dy) < reach : Math.max(dx, dy) < reach;
  };
  const free = (r, c) => r >= 0 && c >= 0 && r < n && c < n && !inEye(r, c) && !inLogo(r, c);
  const on = (r, c) => free(r, c) && dark(r, c);

  let ink = st.c1;
  if (st.fill !== 'solid') {
    defs.push(gradient(`${id}f`, st.fill, st.c1, st.c2, st.angle, 0, 0, n, n));
    ink = `url(#${id}f)`;
  }
  const eyes = [[0, 0], [n - 7, 0], [0, n - 7]];
  out += `<g transform="translate(${f(x0)} ${f(y0)})">` +
    `<path fill="${ink}" d="${modulesPath(n, on, st, free)}"/>` +
    `<path fill="${st.eyeOwn ? st.eyeC : ink}" fill-rule="evenodd" d="${eyes.map(([x, y], i) => eyePath(x, y, st, i)).join('')}"/>` +
    `<path fill="${st.eyeOwn ? st.ballC : ink}" d="${eyes.map(([x, y], i) => ballPath(x, y, st, i)).join('')}"/>`;

  // Logo
  if (L) {
    if (st.logoBg) out += `<path fill="${st.logoBgC}" d="${shape(st.logoShape, mid, mid, L + st.logoPad, 0.45)}"/>`;
    if ((st.logo === 'image' || st.logo === 'site') && st.logoImg) {
      defs.push(`<clipPath id="${id}c"><path d="${shape(st.logoShape, mid, mid, L, 0)}"/></clipPath>`);
      const a = `x="${f(mid - L / 2)}" y="${f(mid - L / 2)}" width="${f(L)}" height="${f(L)}"`;
      out += `<image ${a} href="${esc(st.logoImg)}" clip-path="url(#${id}c)" preserveAspectRatio="xMidYMid meet"/>`;
    } else if (st.logo === 'emoji') {
      out += label(st.emoji, mid, mid, L * 0.86, '#000000', { ...st, track: 0, font: 'system' });
    } else if (st.logo === 'text' && st.logoText) {
      const s = { ...st, track: 0 }, w = textWidth(st.logoText, 1, s);
      out += label(st.logoText, mid, mid, Math.min(L * 0.95, (L * 0.95) / w), st.logoC, s);
    }
  }
  out += '</g>';

  const dim = px ? ` width="${px}" height="${Math.round(px * height / width)}"` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(width)} ${f(height)}"${dim}>` +
    `${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${out}</svg>`;
  return { svg, width, height, n, level };
}

// ---------- Couleur ----------

export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste le plus faible entre l'encre et le fond, et indicateur « clair sur foncé ». */
export function contrast(style) {
  const st = { ...DEFAULTS, ...style };
  const inks = [st.c1, ...(st.fill === 'solid' ? [] : [st.c2]), ...(st.eyeOwn ? [st.eyeC, st.ballC] : [])].map(luminance);
  const bgs = (st.bg === 'none' ? ['#FFFFFF'] : st.bg === 'solid' ? [st.b1] : [st.b1, st.b2]).map(luminance);
  let ratio = Infinity;
  for (const a of inks) for (const b of bgs) ratio = Math.min(ratio, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
  return { ratio, inverted: Math.max(...inks) > Math.max(...bgs) };
}
