// Tout ce qui touche au navigateur : page active, icône du site, stockage, export.
const ext = globalThis.browser?.runtime?.id ? globalThis.browser : globalThis.chrome?.runtime?.id ? globalThis.chrome : null;
const isSafari = location.protocol === 'safari-web-extension:';
export const inTab = new URLSearchParams(location.search).has('tab');

let tabId;

// ---------- Stockage ----------
export async function load(key) {
  if (ext) return (await ext.storage.local.get(key))[key];
  return JSON.parse(localStorage.getItem(key) ?? 'null') ?? undefined;
}
export async function save(key, value) {
  if (ext) return ext.storage.local.set({ [key]: value });
  localStorage.setItem(key, JSON.stringify(value));
}

// ---------- Page ----------

// Exécutée dans la page : trouve la meilleure icône et la renvoie en data URL.
async function grabIcon() {
  const area = (l) => (l.href.includes('.svg') ? 200 : parseInt(l.sizes?.value) || (l.rel.includes('apple') ? 180 : 24));
  const links = [...document.querySelectorAll('link[rel~="icon"], link[rel^="apple-touch-icon"]')].sort((a, b) => area(b) - area(a));
  const theme = document.querySelector('meta[name="theme-color"]')?.content ?? '';
  for (const href of [...links.map((l) => l.href), new URL('/favicon.ico', location.href).href].slice(0, 5)) {
    try {
      const res = await fetch(href, { signal: AbortSignal.timeout(2500) });
      const blob = await res.blob();
      if (!res.ok || !blob.size || blob.type.startsWith('text/')) continue;
      const icon = await new Promise((ok, ko) => {
        const r = new FileReader();
        r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob);
      });
      return { icon, theme };
    } catch { /* icône suivante */ }
  }
  return { icon: '', theme };
}

export async function currentPage() {
  if (!ext) return { url: 'https://exemple.fr/journal/lumiere-d-hiver', title: 'Lumière d’hiver' };
  // Ouvert en grand : la page d'origine a été mémorisée par la petite fenêtre.
  if (inTab) return (await ext.storage.session.get('page')).page ?? {};
  const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id;
  return { url: tab?.url ?? '', title: tab?.title ?? '', favicon: tab?.favIconUrl };
}

export async function siteIcon(page) {
  if (page.icon !== undefined || !ext || inTab) return { icon: page.icon ?? '', theme: page.theme ?? '' };
  try {
    const [{ result }] = await ext.scripting.executeScript({ target: { tabId }, func: grabIcon });
    if (result?.icon) return result;
  } catch { /* page protégée (réglages, boutique d'extensions…) */ }
  return { icon: page.favicon?.startsWith('data:') ? page.favicon : '', theme: '' };
}

export async function openInTab(page) {
  if (!ext) return void window.open('?tab');
  await ext.storage.session.set({ page });
  await ext.tabs.create({ url: ext.runtime.getURL('popup.html?tab') });
  window.close();
}

// ---------- Images ----------

const loadImage = async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
};

/** Ramène n'importe quelle image à un PNG carré transparent. */
export async function normalizeImage(source, size = 384) {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth || size, h = img.naturalHeight || size, k = size / Math.max(w, h);
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
    return canvas.toDataURL('image/png');
  } finally {
    if (typeof source !== 'string') URL.revokeObjectURL(url);
  }
}

export async function rasterize(svg, width, height, background) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = await loadImage(url);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d', { willReadFrequently: width < 1000 });
    if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, width, height); }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const toBlob = (canvas, type) => new Promise((ok, ko) =>
  canvas.toBlob((b) => (b ? ok(b) : ko(new Error('Export impossible'))), type, 0.95));

// ---------- Export ----------

function clickDownload(href, name) {
  const a = Object.assign(document.createElement('a'), { href, download: name });
  document.body.append(a);
  a.click();
  a.remove();
}

export async function download(blob, name) {
  // La fenêtre d'une extension Safari ne sait pas télécharger : on passe par la page ouverte.
  if (isSafari && tabId !== undefined) {
    try {
      const data = await new Promise((ok) => {
        const r = new FileReader();
        r.onload = () => ok(r.result); r.readAsDataURL(blob);
      });
      await ext.scripting.executeScript({ target: { tabId }, func: clickDownload, args: [data, name] });
      return;
    } catch { /* page protégée : essai direct ci-dessous */ }
  }
  const url = URL.createObjectURL(blob);
  clickDownload(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** `make` est une promesse : Safari exige que l'écriture démarre dans le clic. */
export const copyPng = (make) => navigator.clipboard.write([new ClipboardItem({ 'image/png': make })]);
