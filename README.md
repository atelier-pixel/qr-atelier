# QR Atelier

Un bouton dans la barre d'outils du navigateur qui transforme la page ouverte en QR code, entièrement personnalisable, avec aperçu en direct.

![L'interface en mode clair](docs/clair.png)

## Ce qu'on peut régler

- **Styles** : 12 styles prêts à l'emploi, un style tiré des couleurs du site visité, vos propres styles enregistrés, et un bouton « au hasard ».
- **Formes** : 15 motifs, 7 repères, 10 centres de repères, avec arrondi, taille, épaisseur et irrégularité.
- **Couleurs** : uni, dégradé linéaire ou radial, repères à part, fond transparent, coins arrondis, marge.
- **Logo** : icône du site, image (fichier, glisser-déposer ou ⌘V), emoji ou texte.
- **Cadre** : légende, bordure, étiquette ou bulle, avec police, graisse, taille et espacement.
- **Code** : retrait des marqueurs de suivi, niveau de correction, densité.

Export en PNG, SVG, JPG ou WebP jusqu'à 4096 px, ou copie directe. À chaque changement, l'extension relit le code et prévient s'il devient difficile à scanner. Avant une impression, testez-le quand même avec un téléphone.

## Installer

Récupérez d'abord le projet (**Code › Download ZIP**, ou `git clone`).

### Chrome, Edge, Brave, Arc, Opera

1. Ouvrez `chrome://extensions`.
2. Activez le **mode développeur**.
3. Cliquez sur **Charger l'extension non empaquetée** et choisissez le dossier `extension`.
4. Épinglez QR Atelier depuis l'icône en forme de puzzle.

Raccourci clavier : `Alt+Maj+Q`.

### Safari (macOS 13.3 ou plus récent, avec Xcode)

1. Ouvrez `safari/QR Atelier/QR Atelier.xcodeproj` dans Xcode et lancez le projet (⌘R).
2. Dans Safari, **Réglages › Avancés** : affichez les fonctionnalités pour les développeurs web.
3. **Réglages › Développeur** : autorisez les extensions non signées. Safari oublie ce choix quand on le quitte ; signer l'app avec votre équipe Apple dans Xcode évite cette étape.
4. **Réglages › Extensions** : activez QR Atelier.

## Vie privée

Rien n'est envoyé sur Internet : le code est généré et vérifié sur votre machine. L'extension n'accède à une page que lorsque vous cliquez sur son bouton.

## Développer

Aucune étape de compilation : modifiez `extension/`, puis rechargez l'extension.

```bash
npm install
```

```bash
npm test
```

Les tests génèrent chaque forme, cadre et style, puis relisent le QR code obtenu.

| Fichier | Rôle |
| --- | --- |
| `extension/src/render.js` | Moteur de rendu SVG, sans dépendance au navigateur |
| `extension/src/presets.js` | Styles prêts à l'emploi |
| `extension/src/popup.js` | Interface |
| `extension/src/color.js` | Sélecteur de couleur et palette du site |
| `extension/src/browser.js` | Page active, stockage, export |

## Licence

MIT. Inclut [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) et [jsQR](https://github.com/cozmo/jsQR) (Apache 2.0).
