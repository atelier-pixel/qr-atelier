import { DEFAULTS, render, contrast, luminance, shape, modulesPath, eyePath, ballPath } from './render.js';
import { PRESETS, siteStyle } from './presets.js';
import { createPicker, palette, parseHex, readable } from './color.js';
import * as host from './browser.js';

const $ = (id) => document.getElementById(id);

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'style') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids);
  return el;
}

const ICONS = {
  undo: 'M6 3 2.5 6.5 6 10M3 6.5h6.5a4 4 0 0 1 0 8H7',
  redo: 'M10 3l3.5 3.5L10 10M13 6.5H6.5a4 4 0 0 0 0 8H9',
  dice: 'M2 4.5h2.2c3.4 0 4.2 7 7.6 7H14M2 11.5h2.2c1 0 1.8-.7 2.4-1.6M9 6.2c.7-1 1.500-1.700 2.800-1.700H14M12 2.500l2 2-2 2M12 9.500l2 2-2 2',
  expand: 'M9.500 2.500h4v4M13.500 2.500l-4.500 4.500M6.500 13.500h-4v-4M2.500 13.500l4.500-4.500',
  reset: 'M3 8a5 5 0 1 0 1.500-3.500L3 6M3 2.500V6h3.500',
  close: 'M4 4l8 8M12 4l-8 8',
};
const icon = (name) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

// ---------- État ----------

let style = { ...DEFAULTS, ...PRESETS[0].style };
let prefs = { format: 'png', size: '1024', clean: true, tab: 'styles' };
let saved = [];
let page = { url: '', title: '' };
let siteColors = [];
let link = '', linkEdited = false;
let result = null;
const undo = [], redo = [];
const syncs = [];

// Ce qu'un style remplace. Le contenu (logo, légende, réglages du code) reste en place.
const LOOK = Object.keys(PRESETS[0].style);

let lastKey, lastTime = 0;
function set(patch, key) {
  const now = Date.now();
  // Un même geste (curseur, couleur) ne crée qu'une étape d'annulation.
  if (!key || key !== lastKey || now - lastTime > 700) { undo.push(style); if (undo.length > 100) undo.shift(); }
  redo.length = 0;
  lastKey = key; lastTime = now;
  style = { ...style, ...patch };
  update();
}
function travel(from, to) {
  if (!from.length) return;
  to.push(style);
  style = from.pop();
  lastKey = undefined;
  update(true);
}

let raf, saveTimer;
function update(pop) {
  if (pop) $('preview').classList.add('pop');
  if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); syncs.forEach((s) => s()); });
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 250);
}
const persist = () => { host.save('style', style); host.save('prefs', prefs); };
addEventListener('pagehide', persist);

// ---------- Aperçu et test de lecture ----------

function draw() {
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  try {
    if (!link.trim()) throw new Error('empty');
    result = render(link, style);
    $('preview').innerHTML = result.svg;
  } catch (e) {
    result = null;
    $('preview').replaceChildren();
    status(e.message === 'empty' ? '' : 'bad', e.message === 'empty' ? 'Saisissez une adresse ou un texte.' : 'Ce contenu est trop long pour un QR code.');
  }
  $('download').disabled = $('copy').disabled = !result;
  clearTimeout(checkTimer);
  checkId++; // un test en cours ne concerne plus ce rendu
  if (result) checkTimer = setTimeout(check, 180);
}
$('preview').addEventListener('animationend', () => $('preview').classList.remove('pop'));

function status(level, text) {
  $('status').dataset.level = level;
  $('status').lastElementChild.textContent = text;
}

let checkTimer, checkId = 0;
async function check() {
  const id = ++checkId, r = result, text = link, st = style;
  let hits = 0;
  // Plusieurs tailles, comme un téléphone qui s'approche.
  for (const w of [160, 220, 300, 420]) {
    const height = Math.round(w * r.height / r.width);
    const canvas = await host.rasterize(r.svg.replace('<svg ', `<svg width="${w}" height="${height}" `), w, height, '#FFFFFF');
    if (id !== checkId) return;
    const { data } = canvas.getContext('2d').getImageData(0, 0, w, height);
    if (jsQR(data, w, height)?.data === text && ++hits === 2) break;
  }
  const { ratio, inverted } = contrast(st);
  if (!hits) {
    if (st.logo !== 'none' && st.logoSize > 0.2) status('bad', 'Lecture incertaine : réduisez le logo.');
    else if (ratio < 3) status('bad', 'Lecture incertaine : augmentez le contraste.');
    else status('bad', 'Lecture incertaine : simplifiez les formes.');
  } else if (ratio < 3) status('warn', 'Contraste faible : certains téléphones peineront.');
  else if (inverted) status('warn', 'Clair sur foncé : certains lecteurs anciens le refusent.');
  else if (st.margin < 2) status('warn', 'Marge étroite : évitez un fond chargé autour.');
  else if (hits < 2) status('warn', 'Lisible, mais testez-le avant d’imprimer.');
  else status('good', 'Lecture vérifiée');
}

// ---------- Contrôles ----------

const pressed = (buttons, get) => syncs.push(() => { const v = get(); for (const [value, b] of buttons) b.setAttribute('aria-pressed', value === v); });

function when(test, ...els) {
  syncs.push(() => { const show = test(style); els.forEach((el) => { el.hidden = !show; }); });
  return els;
}

const row = (name, control) => h('div', { class: 'row' }, h('span', { class: 'name' }, name), control);
const pct = (v) => `${Math.round(v * 100)} %`;

function slider(key, name, min, max, step, format = pct) {
  const input = h('input', { type: 'range', min, max, step, 'aria-label': name, title: 'Double-clic : valeur d’origine' });
  const out = h('output');
  input.addEventListener('input', () => set({ [key]: +input.value }, key));
  input.addEventListener('dblclick', () => set({ [key]: DEFAULTS[key] }));
  syncs.push(() => {
    input.value = style[key];
    input.style.setProperty('--p', `${(style[key] - min) / (max - min) * 100}%`);
    out.textContent = format(style[key]);
    input.setAttribute('aria-valuetext', out.textContent);
  });
  return row(name, h('div', { class: 'slide' }, input, out));
}

function segments(options, get, pick, name) {
  const buttons = Object.entries(options).map(([value, text]) => [value, h('button', { onclick: () => pick(value) }, text)]);
  pressed(buttons, get);
  return h('div', { class: 'seg', role: 'group', 'aria-label': name }, ...buttons.map(([, b]) => b));
}
const seg = (key, name, options) => row(name, segments(options, () => String(style[key]), (v) => set({ [key]: typeof DEFAULTS[key] === 'number' ? +v : v }), name));

function toggle(name, get, flip) {
  const b = h('button', { class: 'switch', role: 'switch', 'aria-label': name, onclick: flip });
  syncs.push(() => b.setAttribute('aria-checked', !!get()));
  return row(name, b);
}
const flag = (key, name) => toggle(name, () => style[key], () => set({ [key]: !style[key] }));

function tiles(key, options, draw) {
  const buttons = Object.entries(options).map(([value, name]) => [value,
    h('button', { onclick: () => set({ [key]: value }), html: `${draw(value)}<span>${name}</span>` })]);
  pressed(buttons, () => style[key]);
  return h('div', { class: 'tiles' }, ...buttons.map(([, b]) => b));
}

function textField(key, name, props = {}) {
  const input = h('input', { type: 'text', 'aria-label': name, ...props });
  input.addEventListener('input', () => set({ [key]: input.value }, key));
  syncs.push(() => { if (input.value !== style[key]) input.value = style[key]; });
  return row(name, input);
}

let openColor = null;
const picker = createPicker(h, () => siteColors, (hex) => openColor && set({ [openColor.key]: hex }, openColor.key));
function closePicker() {
  openColor?.button.setAttribute('aria-expanded', false);
  picker.el.remove();
  openColor = null;
}
function color(key, name) {
  const chip = h('i'), code = h('span');
  const button = h('button', { class: 'color', 'aria-label': name, 'aria-expanded': false }, chip, code);
  const line = row(name, button);
  button.onclick = () => {
    const again = openColor?.key === key;
    closePicker();
    if (again) return;
    openColor = { key, button, line };
    button.setAttribute('aria-expanded', true);
    picker.open(style[key]);
    line.after(picker.el);
    picker.el.scrollIntoView({ block: 'nearest' });
  };
  syncs.push(() => {
    chip.style.background = style[key];
    code.textContent = style[key];
    if (openColor?.key !== key) return;
    if (line.hidden) closePicker(); else picker.sync(style[key]);
  });
  return line;
}

const title = (text) => h('h2', {}, text);
const hint = (text) => h('p', { class: 'hint' }, text);

// ---------- Vignettes ----------

const svg = (box, d, rule = 'nonzero') => `<svg viewBox="${box}" aria-hidden="true"><path fill-rule="${rule}" d="${d}"/></svg>`;
const SAMPLE = ['1101', '1110', '0111', '1011'];
const sample = (r, c) => SAMPLE[r]?.[c] === '1';
const modThumb = (mod) => svg('-.2 -.2 4.4 4.4', modulesPath(4, sample, {
  mod, modVar: 0, modRound: mod === 'square' ? 0 : 1, modSize: { vbar: 0.78, hbar: 0.78, square: 1, fluid: 1, liquid: 1 }[mod] ?? 0.94,
}));
const eyeThumb = (eye) => svg('-.3 -.3 7.6 7.6', eyePath(0, 0, { eye, eyeRound: eye === 'square' ? 0 : 0.8, eyeW: 1 }), 'evenodd');
const ballThumb = (ball) => svg('1.1 1.1 4.8 4.8', ballPath(0, 0, { ball, ballRound: ball === 'square' ? 0 : 0.8, ballSize: 1 }));

// ---------- Panneaux ----------

function gallery() {
  const own = h('div', { class: 'gallery' }), stock = h('div', { class: 'gallery' });
  const note = hint('Enregistrez un réglage pour le retrouver ici, prêt à servir sur n’importe quel site.');
  const card = (look, remove) => {
    const same = () => Object.keys(look.style).every((k) => style[k] === look.style[k]);
    const button = h('button', { class: 'look', onclick: () => { set(look.style); update(true); } },
      h('span', { html: render('qr-atelier', { ...look.style, frame: remove ? look.style.frame : 'none', logo: 'none', margin: Math.min(2, look.style.margin) }).svg }), look.name);
    const fig = h('figure', {}, button);
    if (remove) fig.append(h('button', { class: 'icon del', title: 'Supprimer', 'aria-label': `Supprimer ${look.name}`, html: icon('close'), onclick: remove }));
    return { fig, button, same };
  };
  let cards = [];
  const build = () => {
    const inks = siteColors.filter((c) => luminance(c) < 0.8).slice(0, 2).map(readable);
    const site = inks.length ? [siteStyle(inks)] : [];
    const a = [...site, ...PRESETS].map((p) => card(p));
    const b = saved.map((p, i) => card(p, () => { saved.splice(i, 1); host.save('saved', saved); build(); mark(); }));
    stock.replaceChildren(...a.map((c) => c.fig));
    own.replaceChildren(...b.map((c) => c.fig));
    own.hidden = !b.length; note.hidden = !!b.length;
    cards = [...a, ...b];
  };
  const mark = () => cards.forEach((c) => c.button.setAttribute('aria-pressed', c.same()));
  build();
  syncs.push(mark);
  gallery.rebuild = () => { build(); mark(); };
  const keep = h('button', { class: 'wide', onclick: () => {
    const last = Math.max(0, ...saved.map((s) => +s.name.match(/\d+$/)?.[0] || 0));
    saved.push({ name: `Style ${last + 1}`, style: { ...style } });
    host.save('saved', saved);
    build(); mark();
  } }, 'Enregistrer le style actuel');
  return [title('Styles'), stock, title('Mes styles'), note, own, keep];
}

function logoImport() {
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const zone = h('button', { class: 'dropzone', onclick: () => input.click() }, h('b', {}, 'Choisir une image'), 'ou glissez-la ici, ou collez-la avec ⌘V');
  const take = async (file) => {
    if (!file?.type.startsWith('image/')) return;
    try { set({ logo: 'image', logoImg: await host.normalizeImage(file) }); }
    catch { status('bad', 'Cette image n’a pas pu être lue.'); }
  };
  input.onchange = () => { take(input.files[0]); input.value = ''; };
  addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  addEventListener('dragleave', () => zone.classList.remove('over'));
  addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); take(e.dataTransfer.files[0]); });
  addEventListener('paste', (e) => { const file = e.clipboardData.files[0]; if (file) { e.preventDefault(); take(file); } });
  return h('div', {}, zone, input);
}

const isolated = (s) => !['fluid', 'liquid'].includes(s.mod);
const FILLS = { solid: 'Uni', linear: 'Linéaire', radial: 'Radial' };
const deg = (v) => `${v}°`;

const PANELS = {
  styles: ['Styles', gallery],
  shapes: ['Formes', () => [
    title('Motif'),
    tiles('mod', {
      liquid: 'Goutte', fluid: 'Fluide', square: 'Carré', squircle: 'Galet', circle: 'Point', vbar: 'Colonnes', hbar: 'Lignes',
      leaf: 'Feuille', diamond: 'Losange', hex: 'Hexagone', plus: 'Croix', star: 'Étoile', sparkle: 'Éclat', heart: 'Cœur', flower: 'Fleur',
    }, modThumb),
    ...when((s) => ['liquid', 'fluid', 'square', 'vbar', 'hbar', 'leaf'].includes(s.mod), slider('modRound', 'Arrondi', 0, 1, 0.01)),
    ...when(isolated, slider('modSize', 'Taille', 0.5, 1.15, 0.01)),
    ...when((s) => isolated(s) && !s.mod.endsWith('bar'), slider('modVar', 'Irrégularité', 0, 1, 0.01)),
    title('Repères'),
    tiles('eye', { squircle: 'Galet', square: 'Carré', circle: 'Cercle', drop: 'Bulle', leaf: 'Feuille', octagon: 'Octogone', dots: 'Perles' }, eyeThumb),
    ...when((s) => ['square', 'drop', 'leaf'].includes(s.eye), slider('eyeRound', 'Arrondi', 0, 1, 0.01)),
    slider('eyeW', 'Épaisseur', 0.6, 1.3, 0.01),
    title('Centre des repères'),
    tiles('ball', {
      squircle: 'Galet', square: 'Carré', circle: 'Cercle', leaf: 'Feuille', diamond: 'Losange', octagon: 'Octogone', flower: 'Fleur', star: 'Étoile', heart: 'Cœur', sparkle: 'Éclat',
    }, ballThumb),
    ...when((s) => ['square', 'leaf'].includes(s.ball), slider('ballRound', 'Arrondi', 0, 1, 0.01)),
    slider('ballSize', 'Taille', 0.7, 1.25, 0.01),
  ]],
  colors: ['Couleurs', () => [
    title('Motif'),
    seg('fill', 'Remplissage', FILLS),
    color('c1', 'Couleur'),
    ...when((s) => s.fill !== 'solid', color('c2', 'Seconde couleur')),
    ...when((s) => s.fill === 'linear', slider('angle', 'Angle', 0, 360, 5, deg)),
    title('Repères'),
    flag('eyeOwn', 'Couleurs à part'),
    ...when((s) => s.eyeOwn, color('eyeC', 'Contour'), color('ballC', 'Centre')),
    title('Fond'),
    seg('bg', 'Remplissage', { ...FILLS, none: 'Aucun' }),
    ...when((s) => s.bg !== 'none', color('b1', 'Couleur')),
    ...when((s) => s.bg === 'linear' || s.bg === 'radial', color('b2', 'Seconde couleur')),
    ...when((s) => s.bg === 'linear', slider('bAngle', 'Angle', 0, 360, 5, deg)),
    ...when((s) => s.bg !== 'none' || s.frame === 'banner', slider('radius', 'Coins arrondis', 0, 1, 0.01)),
    slider('margin', 'Marge', 0, 8, 0.5, (v) => String(v).replace('.', ',')),
  ]],
  logo: ['Logo', () => [
    title('Logo au centre'),
    segments({ none: 'Aucun', site: 'Icône du site', image: 'Image', emoji: 'Emoji', text: 'Texte' }, () => style.logo, pickLogo, 'Type de logo'),
    ...when((s) => s.logo === 'site' && !s.logoImg, hint('Aucune icône n’a pu être récupérée sur cette page. Essayez une image ou du texte.')),
    ...when((s) => s.logo === 'image', logoImport()),
    ...when((s) => s.logo === 'emoji', textField('emoji', 'Emoji', { maxLength: 12 })),
    ...when((s) => s.logo === 'text', textField('logoText', 'Texte', { maxLength: 12 }), color('logoC', 'Couleur')),
    ...when((s) => s.logo !== 'none',
      slider('logoSize', 'Taille', 0.1, 0.34, 0.01),
      slider('logoPad', 'Espace autour', 0, 2.5, 0.1, (v) => v.toFixed(1).replace('.', ',')),
      seg('logoShape', 'Forme', { square: 'Carré', squircle: 'Galet', circle: 'Cercle' }),
      flag('logoBg', 'Pastille de fond')),
    ...when((s) => s.logo !== 'none' && s.logoBg, color('logoBgC', 'Couleur du fond')),
  ]],
  frame: ['Cadre', () => [
    title('Cadre et légende'),
    segments({ none: 'Aucun', caption: 'Légende', banner: 'Bordure', pill: 'Étiquette', bubble: 'Bulle' }, () => style.frame, (v) => set({ frame: v }), 'Type de cadre'),
    ...when((s) => s.frame !== 'none',
      textField('text', 'Texte', { maxLength: 60 }),
      seg('framePos', 'Position', { top: 'Au-dessus', bottom: 'En dessous' }),
      seg('font', 'Police', { system: 'Système', rounded: 'Ronde', serif: 'Serif', mono: 'Mono', condensed: 'Étroite' }),
      seg('weight', 'Graisse', { 400: 'Normal', 600: 'Moyen', 700: 'Gras', 900: 'Noir' }),
      slider('textSize', 'Taille', 0.5, 1.8, 0.05),
      slider('track', 'Espacement', -0.05, 0.3, 0.01),
      color('frameC', 'Couleur du cadre')),
    ...when((s) => !['none', 'caption'].includes(s.frame), color('textC', 'Couleur du texte')),
  ]],
  code: ['Code', () => [
    title('Contenu'),
    toggle('Lien nettoyé', () => prefs.clean, () => { prefs.clean = !prefs.clean; if (!linkEdited) resetLink(); update(); }),
    hint('Retire les marqueurs de suivi (utm, fbclid…) de l’adresse. Le code est plus simple et plus rapide à lire.'),
    title('Résistance'),
    seg('ec', 'Correction', { auto: 'Auto', L: '7 %', M: '15 %', Q: '25 %', H: '30 %' }),
    hint('Part du code qui peut être masquée ou abîmée sans gêner la lecture. Auto choisit 30 % dès qu’un logo est présent.'),
    slider('minV', 'Densité minimale', 1, 15, 1, (v) => (v === 1 ? 'Auto' : `${17 + 4 * v}²`)),
    hint('Ajoute des modules pour un motif plus fin.'),
  ]],
};

function pickLogo(kind) {
  if (kind === 'site') set({ logo: kind, logoImg: page.icon ?? '' });
  else if (kind === 'image' && style.logo === 'site') set({ logo: kind, logoImg: '' });
  else set({ logo: kind });
}

const tabs = Object.entries(PANELS).map(([id, [name, build]]) => {
  const panel = h('div', { class: 'panel', role: 'tabpanel', id: `p-${id}`, 'aria-label': name });
  const tab = h('button', { role: 'tab', 'aria-controls': panel.id, onclick: () => showTab(id) }, name);
  return { id, tab, panel, build };
});
function showTab(id) {
  prefs.tab = id;
  closePicker();
  for (const t of tabs) {
    t.panel.hidden = t.id !== id;
    t.tab.setAttribute('aria-selected', t.id === id);
    t.tab.tabIndex = t.id === id ? 0 : -1;
  }
  $('panels').scrollTop = 0;
}
$('tabs').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  const next = tabs[(tabs.findIndex((t) => t.id === prefs.tab) + step + tabs.length) % tabs.length];
  showTab(next.id);
  next.tab.focus();
});

// ---------- Lien ----------

const TRACKERS = /^(utm_.*|fbclid|gclid|gbraid|wbraid|msclkid|dclid|yclid|igshid|igsh|mc_[ce]id|_hs(enc|mi)|ref_src|si|twclid|ttclid|vero_id)$/i;
function cleanUrl(url) {
  try {
    const u = new URL(url), extra = [...u.searchParams.keys()].filter((k) => TRACKERS.test(k));
    if (!extra.length) return url;
    extra.forEach((k) => u.searchParams.delete(k));
    return u.href;
  } catch { return url; }
}
function resetLink() {
  link = prefs.clean ? cleanUrl(page.url) : page.url;
  linkEdited = false;
  $('link').value = link;
  $('resetLink').hidden = true;
}
$('link').addEventListener('input', () => {
  link = $('link').value;
  linkEdited = true;
  $('resetLink').hidden = !page.url;
  update();
});
$('resetLink').onclick = () => { resetLink(); update(); };

// ---------- Hasard ----------

function shuffle() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)], between = (a, b) => +(a + Math.random() * (b - a)).toFixed(2);
  const look = { ...pick(PRESETS).style }, shapes = pick(PRESETS).style, eyes = pick(PRESETS).style;
  for (const k of ['mod', 'modSize', 'modVar']) look[k] = shapes[k];
  for (const k of ['eye', 'ball', 'ballSize']) look[k] = eyes[k];
  set({ ...look, modRound: between(0.3, 1), eyeRound: between(0, 1), ballRound: between(0, 1), radius: between(0, 0.8), angle: Math.floor(Math.random() * 72) * 5 });
  update(true);
}

// ---------- Export ----------

const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
async function exportBlob(format) {
  const px = +prefs.size, height = Math.round(px * result.height / result.width);
  const { svg } = render(link, style, px);
  if (format === 'svg') return new Blob([svg], { type: 'image/svg+xml' });
  return host.toBlob(await host.rasterize(svg, px, height, format === 'jpg' ? '#FFFFFF' : null), MIME[format]);
}
function flash(button, text) {
  button.dataset.label ??= button.textContent;
  button.textContent = text;
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { button.textContent = button.dataset.label; }, 1600);
}
const fileName = () => {
  try { return `qr-${new URL(link).hostname.replace(/^www\./, '') || 'code'}`; } catch { return 'qr-code'; }
};
$('download').onclick = async () => {
  try {
    const blob = await exportBlob(prefs.format);
    // Le type réel fait foi : Safari produit un PNG quand il ne sait pas écrire du WebP.
    const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[blob.type];
    await host.download(blob, `${fileName()}.${extension}`);
    flash($('download'), 'Téléchargé');
  } catch { flash($('download'), 'Échec, réessayez'); }
};
$('copy').onclick = async () => {
  try { await host.copyPng(exportBlob('png')); flash($('copy'), 'Copié'); }
  catch { flash($('copy'), 'Échec'); }
};

// ---------- Démarrage ----------

for (const id of ['undo', 'redo', 'dice', 'expand']) $(id).innerHTML = icon(id);
$('resetLink').innerHTML = icon('reset');
$('undo').onclick = () => travel(undo, redo);
$('redo').onclick = () => travel(redo, undo);
$('dice').onclick = shuffle;
$('expand').onclick = () => { persist(); host.openInTab({ ...page, icon: page.icon ?? '' }); };
addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.target.matches('input[type=text]')) return;
  e.preventDefault();
  if (e.shiftKey) travel(redo, undo); else travel(undo, redo);
});

async function start() {
  document.documentElement.classList.toggle('tab', host.inTab);
  const [storedStyle, storedPrefs, storedSaved, current] = await Promise.all([
    host.load('style'), host.load('prefs'), host.load('saved'), host.currentPage()]);
  if (storedStyle) style = { ...DEFAULTS, ...storedStyle };
  prefs = { ...prefs, ...storedPrefs };
  saved = storedSaved ?? [];
  page = { url: '', title: '', ...current };
  // L'icône appartient à la page ouverte, pas à la précédente.
  if (style.logo === 'site') style.logoImg = page.icon ?? '';

  for (const t of tabs) {
    t.panel.append(...t.build());
    $('panels').append(t.panel);
    $('tabs').append(t.tab);
  }
  showTab(PANELS[prefs.tab] ? prefs.tab : 'styles');
  $('format').replaceWith(segments({ png: 'PNG', svg: 'SVG', jpg: 'JPG', webp: 'WebP' }, () => prefs.format, (v) => { prefs.format = v; update(); }, 'Format'));
  $('size').value = prefs.size;
  $('size').onchange = () => { prefs.size = $('size').value; update(); };
  $('pageTitle').textContent = page.title || 'QR Atelier';
  $('pageTitle').title = page.title;
  resetLink();
  update(true);

  const { icon: raw, theme } = await host.siteIcon(page);
  page.icon = raw ? await host.normalizeImage(raw).catch(() => '') : '';
  page.theme = theme;
  if (page.icon) {
    $('pageIcon').replaceChildren(h('img', { src: page.icon, alt: '' }));
    siteColors = await palette(page.icon).catch(() => []);
  }
  const themeHex = parseHex(theme ?? '');
  if (themeHex && !siteColors.includes(themeHex)) siteColors.push(themeHex);
  if (siteColors.length) gallery.rebuild();
  if (style.logo === 'site') { style = { ...style, logoImg: page.icon }; update(); }
}
start();
