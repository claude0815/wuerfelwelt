#!/usr/bin/env node
// Erzeugt App-Symbole und iPad-Startbildschirme aus einer eigenen Grafik (CC0).
//
//   npm run symbole
//
// Ergebnis (wird eingecheckt):
//   icons/icon.svg                 Symbol mit runden Ecken (Favicon, Druckseite)
//   icons/icon-192.png, -512.png   für das Web-App-Manifest
//   icons/icon-maskable-512.png    randloses Symbol (Android/Chrome schneiden es selbst zu)
//   icons/apple-touch-icon.png     180 × 180, randlos (iPadOS rundet die Ecken selbst)
//   icons/start/start-B×H.png      Startbildschirme für alle iPad-Größen (hoch und quer)
// Außerdem werden die <link rel="apple-touch-startup-image">-Zeilen in index.html erneuert.

import sharp from 'sharp';
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/browser.mjs';

const { CONFIG } = await import('../config.js');
const ICONS = join(ROOT, 'icons');
const START = join(ICONS, 'start');
const HINTERGRUND = '#f6f7fb'; // wie --hintergrund in css/app.css

/** Würfel mit drei Seiten in den Farben der App, Mittelpunkt (0,0), Kante etwa 150 */
const wuerfel = `
  <g stroke="#fff" stroke-width="11" stroke-linejoin="round">
    <path d="M0-150 130-75 0 0-130-75Z" fill="#ffd23f"/>
    <path d="M-130-75 0 0V150L-130 75Z" fill="#ee4266"/>
    <path d="M0 0 130-75V75L0 150Z" fill="#2ec4b6"/>
  </g>
  <g fill="#fff">
    <circle cx="-66" cy="44" r="20"/>
    <path d="M64 30 92 78H36Z"/>
    <path d="M0-98 12-75 0-52-12-75Z"/>
  </g>`;
const funkeln = `
  <g fill="#fff">
    <path d="M392 92 402 118 428 128 402 138 392 164 382 138 356 128 382 118Z"/>
    <path d="M118 108 124 123 139 129 124 135 118 150 112 135 97 129 112 123Z" opacity=".8"/>
  </g>`;
const verlauf = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a63d4"/><stop offset="1" stop-color="${CONFIG.farben?.primaer || '#1849a9'}"/></linearGradient></defs>`;

const symbolRund = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <title>${CONFIG.name}</title>${verlauf}
  <rect width="512" height="512" rx="112" fill="url(#g)"/>
  <g transform="translate(256 282)">${wuerfel}</g>${funkeln}
</svg>
`;
// randlos; der Würfel bleibt im inneren Kreis (80 %), den Android maskiert
const symbolRandlos = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${verlauf}
  <rect width="512" height="512" fill="url(#g)"/>
  <g transform="translate(256 270) scale(.78)">${wuerfel}</g>
  <g transform="translate(64 64) scale(.75)">${funkeln}</g>
</svg>
`;

// iPads (CSS-Pixel im Hochformat, alle mit Pixeldichte 2)
const IPADS = [
  [744, 1133], // iPad mini (6. Gen. und neuer)
  [768, 1024], // iPad 9,7", iPad mini 4/5
  [810, 1080], // iPad 10,2" (7.–9. Gen.)
  [820, 1180], // iPad Air 4/5, iPad 10. Gen. und neuer, iPad Air 11"
  [834, 1112], // iPad Air 3, iPad Pro 10,5"
  [834, 1194], // iPad Pro 11" (1.–4. Gen.)
  [834, 1210], // iPad Pro 11" (M4)
  [1024, 1366], // iPad Pro 12,9", iPad Air 13"
  [1032, 1376], // iPad Pro 13" (M4)
];

rmSync(START, { recursive: true, force: true });
mkdirSync(START, { recursive: true });
writeFileSync(join(ICONS, 'icon.svg'), symbolRund);
const png = (svg, groesse, datei) => sharp(Buffer.from(svg), { density: 72 * (groesse / 512) * 1.0 }).resize(groesse, groesse).png({ compressionLevel: 9 }).toFile(join(ICONS, datei));
await png(symbolRund, 192, 'icon-192.png');
await png(symbolRund, 512, 'icon-512.png');
await png(symbolRandlos, 512, 'icon-maskable-512.png');
await png(symbolRandlos, 180, 'apple-touch-icon.png');
await png(symbolRund, 32, 'favicon-32.png');

const links = [];
for (const [w, h] of IPADS) {
  for (const quer of [false, true]) {
    const W = (quer ? h : w) * 2, H = (quer ? w : h) * 2;
    const s = Math.round(Math.min(W, H) * 0.3);
    const symbol = await sharp(Buffer.from(symbolRund), { density: 72 * (s / 512) }).resize(s, s).png().toBuffer();
    const datei = `start-${W}x${H}.png`;
    await sharp({ create: { width: W, height: H, channels: 3, background: HINTERGRUND } })
      .composite([{ input: symbol, left: Math.round((W - s) / 2), top: Math.round((H - s) / 2 - H * 0.04) }])
      .png({ compressionLevel: 9, palette: true }).toFile(join(START, datei));
    links.push(`<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: 2) and (orientation: ${quer ? 'landscape' : 'portrait'})" href="icons/start/${datei}">`);
  }
}

// Zeilen in index.html zwischen den Markierungen erneuern
const indexPfad = join(ROOT, 'index.html');
const index = readFileSync(indexPfad, 'utf8');
const A = '<!-- startbildschirme:anfang (npm run symbole) -->', E = '<!-- startbildschirme:ende -->';
if (!index.includes(A) || !index.includes(E)) throw new Error('Markierungen für die Startbildschirme fehlen in index.html');
const neu = index.replace(new RegExp(`${A}[\\s\\S]*?${E}`), `${A}\n${links.join('\n')}\n${E}`);
writeFileSync(indexPfad, neu);
console.log(`• ${4 + 1} Symbole und ${links.length} Startbildschirme in icons/ erzeugt, index.html aktualisiert`);
