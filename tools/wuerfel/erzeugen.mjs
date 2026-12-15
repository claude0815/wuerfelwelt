#!/usr/bin/env node
// Erzeugt alles rund um den eigenen WürfelWelt-Würfel:
//   tools/wuerfel/seiten/*.svg          – die 6 Seitenbilder (CC0)
//   targets/wuerfelwelt.mind            – Erkennungsdaten für die App
//   print/wuerfelwelt-wuerfel.pdf       – Bastelvorlage A4, Kante 5,4 cm
//   print/wuerfelwelt-wuerfel-gross.pdf – Bastelvorlage A4, Kante 6,4 cm (wird aus größerer Entfernung erkannt)
//
// Aufruf:  npm run wuerfel            (alles)
//          npm run wuerfel -- --ohne-mind   (nur Bilder und PDFs)

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, openPage } from '../lib/browser.mjs';
import { seiteSVG, GROESSE, RAND } from './seiten.mjs';
import { foldCube, seams, uprightRotation } from '../../js/ar/cube-geometry.js';

const { CONFIG } = await import('../../config.js');
const WUERFEL = CONFIG.wuerfel.eigen;
const ohneMind = process.argv.includes('--ohne-mind');

const faces = foldCube(WUERFEL);
const svgs = faces.map((f) => seiteSVG(f.name, uprightRotation(f)));

// Kontrolle: Rand in config.js passt zum Generator?
if (Math.abs(WUERFEL.abdeckung - (1 - (2 * RAND) / GROESSE)) > 1e-6) {
  throw new Error('config.js abdeckung passt nicht zu RAND in seiten.mjs');
}

// 1) SVG-Seiten speichern
const svgDir = join(ROOT, 'tools', 'wuerfel', 'seiten');
mkdirSync(svgDir, { recursive: true });
svgs.forEach((s, i) => writeFileSync(join(svgDir, `${i + 1}-${faces[i].name}.svg`), s));
console.log(`• 6 Seitenbilder → ${svgDir}`);

// ---------- Bastelvorlage (A4) ----------

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function vorlageSVG(k) {
  const W = 210, H = 297;
  const ox = (W - 3 * k) / 2;
  const oy = (H - 4 * k) / 2 + 3;
  const t = Math.min(9, k * 0.17); // Laschentiefe
  const cell = (f) => ({ x: ox + f.zelle[0] * k, y: oy + f.zelle[1] * k });

  // Kanten einer Zelle als Strecke [p0, p1] und Außenrichtung
  const kante = (f, side) => {
    const { x, y } = cell(f);
    switch (side) {
      case 'top': return { p0: [x, y], p1: [x + k, y], out: [0, -1] };
      case 'bottom': return { p0: [x + k, y + k], p1: [x, y + k], out: [0, 1] };
      case 'left': return { p0: [x, y + k], p1: [x, y], out: [-1, 0] };
      case 'right': return { p0: [x + k, y], p1: [x + k, y + k], out: [1, 0] };
    }
  };
  const lasche = (e) => {
    const along = [(e.p1[0] - e.p0[0]) / k, (e.p1[1] - e.p0[1]) / k];
    const a = [e.p0[0] + e.out[0] * t + along[0] * t, e.p0[1] + e.out[1] * t + along[1] * t];
    const b = [e.p1[0] + e.out[0] * t - along[0] * t, e.p1[1] + e.out[1] * t - along[1] * t];
    return [e.p0, a, b, e.p1];
  };
  const netzUnten = oy + 4 * k;
  const bewerte = (f, side) => {
    const poly = lasche(kante(f, side));
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    let s = 0;
    s += Math.max(0, ox - Math.min(...xs)) * 1000 + Math.max(0, Math.max(...xs) - (ox + 3 * k)) * 1000;
    if (Math.max(...ys) > netzUnten + 0.01) s += 100;
    if (side === 'left' || side === 'right') s += 1;
    return s;
  };

  const laschen = [];
  const schnittKanten = [];
  for (const { a, b } of seams(WUERFEL)) {
    const fa = faces[a.face], fb = faces[b.face];
    const [mitLasche, ohne] = bewerte(fa, a.side) <= bewerte(fb, b.side) ? [[fa, a.side], [fb, b.side]] : [[fb, b.side], [fa, a.side]];
    laschen.push({ face: mitLasche[0], side: mitLasche[1] });
    schnittKanten.push(kante(ohne[0], ohne[1]));
  }

  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" font-family="Inter, 'DejaVu Sans', Arial, sans-serif">`;
  s += `<rect width="${W}" height="${H}" fill="#fff"/>`;

  // Laschen
  for (const l of laschen) {
    const e = kante(l.face, l.side);
    const p = lasche(e);
    s += `<polygon points="${p.map((q) => q.join(',')).join(' ')}" fill="#d9dce3" stroke="#000" stroke-width="0.3" stroke-linejoin="round"/>`;
    const mx = (p[1][0] + p[2][0] + e.p0[0] + e.p1[0]) / 4, my = (p[1][1] + p[2][1] + e.p0[1] + e.p1[1]) / 4;
    const winkel = e.out[0] !== 0 ? 90 : 0;
    s += `<text x="${mx}" y="${my}" font-size="2.6" fill="#6b7280" text-anchor="middle" dominant-baseline="middle" transform="rotate(${winkel} ${mx} ${my})">kleben</text>`;
  }
  // Seitenbilder
  faces.forEach((f, i) => {
    const { x, y } = cell(f);
    s += svgs[i].replace(/<svg ([^>]*)width="\d+" height="\d+">/, `<svg $1 x="${x}" y="${y}" width="${k}" height="${k}">`);
  });
  // Falzlinien: alle Kanten zwischen zwei Seiten + Laschenansätze
  const istZelle = (c, r) => faces.some((f) => f.zelle[0] === c && f.zelle[1] === r);
  const falz = [];
  for (const f of faces) {
    const [c, r] = f.zelle;
    if (istZelle(c + 1, r)) { const e = kante(f, 'right'); falz.push(e); }
    if (istZelle(c, r + 1)) { const e = kante(f, 'bottom'); falz.push(e); }
  }
  for (const l of laschen) falz.push(kante(l.face, l.side));
  for (const e of falz) {
    s += `<line x1="${e.p0[0]}" y1="${e.p0[1]}" x2="${e.p1[0]}" y2="${e.p1[1]}" stroke="#222" stroke-width="0.35" stroke-dasharray="2 1.6"/>`;
  }
  // Schnittlinien (Außenkanten ohne Lasche)
  for (const e of schnittKanten) {
    s += `<line x1="${e.p0[0]}" y1="${e.p0[1]}" x2="${e.p1[0]}" y2="${e.p1[1]}" stroke="#000" stroke-width="0.35" stroke-linecap="square"/>`;
  }

  // ---- Texte ----
  const fs = k >= 60 ? 3.5 : 3.1;
  const zeilen = (x, y, arr, size = fs, extra = '') => {
    let out = `<text x="${x}" y="${y}" font-size="${size}" fill="#14161a" ${extra}>`;
    arr.forEach((z, i) => {
      const fett = z.startsWith('**');
      const einzug = /^\s+/.test(z) ? size * 1.1 : 0;
      const txt = (fett ? z.slice(2) : z).trim();
      out += `<tspan x="${x + einzug}" dy="${i === 0 ? 0 : size * 1.35}" ${fett ? 'font-weight="700"' : ''}>${esc(txt)}</tspan>`;
    });
    return out + '</text>';
  };
  const links = ox + 1, rechts = ox + 2 * k + 3;
  // Titel (links oben)
  s += `<text x="${links}" y="${oy + 9}" font-size="${k >= 60 ? 8 : 7}" font-weight="800" fill="${CONFIG.farben.primaer}">${esc(CONFIG.name)}</text>`;
  s += zeilen(links, oy + 16, ['**Würfel zum Basteln', `Kantenlänge ${(k / 10).toFixed(1).replace('.', ',')} cm`]);
  // Legende (rechts oben)
  const ly = oy + 8;
  s += `<line x1="${rechts}" y1="${ly}" x2="${rechts + 12}" y2="${ly}" stroke="#000" stroke-width="0.4"/>`;
  s += zeilen(rechts + 15, ly + 1, ['schneiden']);
  s += `<line x1="${rechts}" y1="${ly + 7}" x2="${rechts + 12}" y2="${ly + 7}" stroke="#222" stroke-width="0.4" stroke-dasharray="2 1.6"/>`;
  s += zeilen(rechts + 15, ly + 8, ['knicken']);
  s += `<rect x="${rechts}" y="${ly + 12}" width="12" height="4.5" fill="#d9dce3" stroke="#000" stroke-width="0.3"/>`;
  s += zeilen(rechts + 15, ly + 15.5, ['kleben']);
  // Anleitung (links unten)
  const ay = oy + 2 * k + t + 7;
  s += zeilen(links, ay, [
    '**So geht’s:',
    '1. In Originalgröße drucken',
    '   (100 %, nicht „anpassen“).',
    '   Festes, mattes Papier',
    '   (160–200 g/m²) ist am besten.',
    '2. An den durchgezogenen',
    '   Linien ausschneiden.',
    '3. Alle gestrichelten Linien',
    '   knicken.',
    '4. Graue Laschen mit Kleber',
    '   bestreichen und den',
    '   Würfel zusammenkleben.',
  ]);
  // Tipps (rechts unten)
  s += zeilen(rechts, ay, [
    '**Tipps:',
    '• Bilder nicht bemalen,',
    '  nicht knicken.',
    '• Glatte, saubere Seiten',
    '  werden besser erkannt.',
    '• Helles Licht hilft,',
    '  Spiegelungen stören.',
  ]);
  // Maßstab
  const my = ay + 7 * fs * 1.35 + 6;
  s += zeilen(rechts, my, ['Diese Linie muss', 'genau 5 cm lang sein:']);
  const ml = my + 2 * fs * 1.35 + 1;
  s += `<line x1="${rechts}" y1="${ml}" x2="${rechts + 50}" y2="${ml}" stroke="#000" stroke-width="0.6"/>`;
  s += `<line x1="${rechts}" y1="${ml - 1.5}" x2="${rechts}" y2="${ml + 1.5}" stroke="#000" stroke-width="0.4"/>`;
  s += `<line x1="${rechts + 50}" y1="${ml - 1.5}" x2="${rechts + 50}" y2="${ml + 1.5}" stroke="#000" stroke-width="0.4"/>`;
  // Fußzeile
  s += `<text x="${W / 2}" y="${H - 6}" font-size="2.6" fill="#555" text-anchor="middle">${esc(CONFIG.name)}-Würfel · Vorlage gemeinfrei (CC0 1.0)</text>`;
  s += '</svg>';
  return s;
}

const vorlagen = [
  { k: 54, datei: 'wuerfelwelt-wuerfel.pdf' },
  { k: 64, datei: 'wuerfelwelt-wuerfel-gross.pdf' },
];

const s = await openPage('tools/erkennungsdaten.html', { viewport: { width: 1000, height: 1000 } });
try {
  await s.page.waitForFunction(() => window.WW_TOOL);
  const printDir = join(ROOT, 'print');
  mkdirSync(printDir, { recursive: true });

  for (const v of vorlagen) {
    const pdfPage = await s.browser.newPage();
    await pdfPage.setContent(`<!DOCTYPE html><html><head><style>@page{size:210mm 297mm;margin:0}html,body{margin:0}svg{display:block}</style></head><body>${vorlageSVG(v.k)}</body></html>`);
    await pdfPage.pdf({ path: join(printDir, v.datei), width: '210mm', height: '297mm', printBackground: true, preferCSSPageSize: true });
    // Vorschau als PNG (für die Doku)
    if (v.k === 54) {
      await pdfPage.setViewportSize({ width: 794, height: 1123 });
      await pdfPage.setContent(`<html><body style="margin:0">${vorlageSVG(v.k).replace('width="210mm" height="297mm"', 'width="794" height="1123"')}</body></html>`);
      mkdirSync(join(ROOT, 'docs', 'bilder'), { recursive: true });
      await pdfPage.screenshot({ path: join(ROOT, 'docs', 'bilder', 'wuerfelwelt-vorlage.png') });
    }
    await pdfPage.close();
    console.log(`• Bastelvorlage (${v.k} mm) → print/${v.datei}`);
  }

  if (!ohneMind) {
    // Bildziele: nur der Bereich innerhalb des Rands, 512 × 512
    const pngs = [];
    const z = await s.browser.newPage({ viewport: { width: 512, height: 512 } });
    for (const svg of svgs) {
      const inner = svg.replace(/viewBox="[^"]*" width="\d+" height="\d+"/, `viewBox="${RAND} ${RAND} ${GROESSE - 2 * RAND} ${GROESSE - 2 * RAND}" width="512" height="512"`);
      await z.setContent(`<html><body style="margin:0">${inner}</body></html>`);
      pngs.push('data:image/png;base64,' + (await z.screenshot({ clip: { x: 0, y: 0, width: 512, height: 512 } })).toString('base64'));
    }
    await z.close();
    console.log('• Kompiliere Erkennungsdaten …');
    const erg = await s.page.evaluate(async (urls) => {
      const imgs = await window.WW_TOOL.ladeBilder(urls);
      const { daten, merkmale } = await window.WW_TOOL.kompiliere(imgs);
      return { daten: Array.from(daten), merkmale };
    }, pngs);
    const ziel = join(ROOT, WUERFEL.ziel);
    writeFileSync(ziel, Buffer.from(erg.daten));
    console.log(`• Erkennungsdaten → ${WUERFEL.ziel} (${(erg.daten.length / 1024).toFixed(0)} KB)`);
    erg.merkmale.forEach((m, i) => console.log(`  ${faces[i].name.padEnd(7)} Erkennungsmerkmale: ${m.punkte}, Verfolgungspunkte: ${m.verfolgung}`));
  }
} finally {
  await s.close();
}
