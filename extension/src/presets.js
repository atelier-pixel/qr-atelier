// Chaque style part de `base`, puis ne décrit que ses différences.
const base = {
  mod: 'square', modSize: 1, modRound: 0, modVar: 0,
  eye: 'square', eyeRound: 0, eyeW: 1, ball: 'square', ballRound: 0, ballSize: 1,
  fill: 'solid', c1: '#111214', c2: '#4A4D55', angle: 45, eyeOwn: false, eyeC: '#111214', ballC: '#111214',
  bg: 'solid', b1: '#FFFFFF', b2: '#E9ECF1', bAngle: 90, radius: 0.4, margin: 3,
};

const make = (name, style) => {
  const s = { ...base, ...style };
  // Les éléments annexes suivent la palette du style.
  return { name, style: { ...s, frameC: s.c1, textC: s.b1, logoC: s.c1, logoBgC: s.b1 } };
};

export const PRESETS = [
  make('Encre', { mod: 'liquid', modRound: 1, eye: 'squircle', ball: 'squircle' }),
  make('Classique', { radius: 0 }),
  make('Corail', { mod: 'circle', modSize: 0.9, eye: 'circle', ball: 'circle', fill: 'linear', c1: '#D93A1E', c2: '#8E1038' }),
  make('Forêt', { mod: 'leaf', modRound: 1, eye: 'leaf', eyeRound: 0.9, ball: 'leaf', ballRound: 1, c1: '#0F4C3A', b1: '#EDF5EA' }),
  make('Océan', { mod: 'vbar', modSize: 0.78, modRound: 1, eye: 'square', eyeRound: 0.55, ball: 'square', ballRound: 0.6, fill: 'linear', angle: 90, c1: '#0A6DB5', c2: '#08264F' }),
  make('Confetti', { mod: 'circle', modVar: 0.55, eye: 'circle', ball: 'circle', c1: '#1D2B53', eyeOwn: true, eyeC: '#C4204F', ballC: '#0B7A75' }),
  make('Pixel', { mod: 'square', modSize: 0.84, modRound: 0.15, eye: 'square', eyeRound: 0.1, ball: 'square', ballRound: 0.1, c1: '#23262B', b1: '#F1F2F4' }),
  make('Cuivre', { mod: 'diamond', eye: 'octagon', ball: 'diamond', fill: 'linear', c1: '#8A4218', c2: '#3B1B0B', b1: '#FAEFE3' }),
  make('Tendre', { mod: 'heart', modSize: 0.98, eye: 'drop', eyeRound: 0.7, ball: 'heart', ballSize: 1.1, c1: '#B0123E', b1: '#FFEFF2' }),
  make('Étincelle', { mod: 'sparkle', modSize: 1.12, eye: 'squircle', ball: 'flower', ballSize: 1.05, c1: '#1B2A6B', b1: '#FFF5D6' }),
  make('Tissage', { mod: 'hbar', modSize: 0.62, modRound: 1, eye: 'drop', eyeRound: 0.8, ball: 'circle', c1: '#5B2333', b1: '#F6F1EE' }),
  make('Nuit', { mod: 'fluid', modRound: 1, eye: 'square', eyeRound: 0.6, ball: 'circle', fill: 'linear', c1: '#D4FF5C', c2: '#5CF2C0', b1: '#101317' }),
];

export const siteStyle = ([main, second]) => make('Couleurs du site', {
  mod: 'liquid', modRound: 1, eye: 'square', eyeRound: 0.6, ball: 'square', ballRound: 0.7,
  c1: main, c2: second ?? main, fill: second ? 'linear' : 'solid',
});
