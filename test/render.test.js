import test from 'node:test';
import assert from 'node:assert/strict';
import { Resvg } from '@resvg/resvg-js';
import jsqrModule from 'jsqr';
import { render, contrast } from '../extension/src/render.js';
import { PRESETS, siteStyle } from '../extension/src/presets.js';

const jsQR = jsqrModule.default ?? jsqrModule;
const URL_TEST = 'https://exemple.fr/articles/été?id=42&lang=fr';

function decode(style, text = URL_TEST) {
  const { svg } = render(text, style);
  assert.ok(!/NaN|undefined|Infinity/.test(svg), 'SVG invalide');
  // Comme un téléphone qui s'approche : le code doit être lu à au moins une distance.
  for (const value of [200, 130, 160, 260, 330, 420, 600]) {
    const img = new Resvg(svg, { background: '#ffffff', fitTo: { mode: 'width', value } }).render();
    const hit = jsQR(new Uint8ClampedArray(img.pixels), img.width, img.height);
    if (hit) return hit.data;
  }
}
const readable = (name, style, text) => test(name, () => assert.equal(decode(style, text), text ?? URL_TEST));

for (const p of [...PRESETS, siteStyle(['#0A6DB5', '#08264F'])]) readable(`style ${p.name}`, p.style);
for (const mod of ['square', 'fluid', 'liquid', 'circle', 'squircle', 'vbar', 'hbar', 'diamond', 'leaf', 'hex', 'plus', 'star', 'sparkle', 'heart', 'flower']) readable(`motif ${mod}`, { mod });
for (const eye of ['square', 'squircle', 'circle', 'octagon', 'drop', 'leaf', 'dots']) readable(`repère ${eye}`, { eye });
for (const ball of ['square', 'squircle', 'circle', 'octagon', 'diamond', 'leaf', 'flower', 'star', 'heart', 'sparkle']) readable(`centre ${ball}`, { ball });
for (const frame of ['caption', 'banner', 'pill', 'bubble']) for (const framePos of ['top', 'bottom']) readable(`cadre ${frame} ${framePos}`, { frame, framePos });
for (const logoShape of ['square', 'squircle', 'circle']) readable(`logo ${logoShape}`, { logo: 'text', logoShape, logoBg: true });
readable('fond transparent', { bg: 'none' });
readable('version minimale imposée', { minV: 12 });
readable('texte long', {}, `https://exemple.fr/?q=${'a'.repeat(700)}`);

test('le texte est échappé', () => {
  const { svg } = render('x', { frame: 'pill', text: '<script>"&' });
  assert.ok(!svg.includes('<script>'));
});
test('un contenu trop long lève une erreur', () => assert.throws(() => render('a'.repeat(4000), {})));
test('contraste', () => {
  assert.ok(contrast({ c1: '#000000', b1: '#FFFFFF' }).ratio > 20);
  assert.equal(contrast({ c1: '#FFFFFF', b1: '#000000' }).inverted, true);
});
