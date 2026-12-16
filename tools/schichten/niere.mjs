#!/usr/bin/env node
// Baut die Niere mit Schichten aus zwei Modellen des Human Reference Atlas (NIH 3D, CC BY 4.0):
// linke Niere sowie Harnleiter mit Nierenbecken und Nierenkelchen. Eigene Farben, Harnleiter gekürzt,
// dazu ein Längsschnitt durch den Nierenhilus.
//
//   1. Originale laden:
//      https://3d.nih.gov/entries/3DPX-021001 → „VH_M_Kidney_L.glb“
//      https://3d.nih.gov/entries/3DPX-021023 → „VH_M_Ureter_L.glb“ (enthält auch Nierenbecken und -kelche)
//   2. node tools/schichten/niere.mjs <VH_M_Kidney_L.glb> <VH_M_Ureter_L.glb> .tmp/niere-schichten.glb
//   3. npm run modell -- .tmp/niere-schichten.glb --id niere-schichten --fach biologie --schicht 2
//   4. Die ausgegebene Liste „schichten“ in den Eintrag von catalog.json übernehmen.
//
// Beide Modelle liegen im selben Körper-Koordinatensystem: +y oben, +z vorne (Bauchseite).

import { oeffne, inWeltkoordinaten, vereinfache, faerbe, schneide, schichtenListe, entferneUngezeigte, speichere } from '../lib/schichten.mjs';
import { getBounds } from '@gltf-transform/core';
import { mergeDocuments } from '@gltf-transform/functions';

const [quelleNiere, quelleHarnleiter, ziel] = process.argv.slice(2);
if (!ziel) {
  console.error('Aufruf: node tools/schichten/niere.mjs <VH_M_Kidney_L.glb> <VH_M_Ureter_L.glb> <ziel.glb>');
  process.exit(1);
}
const HARNLEITER_CM = 3; // so viel Harnleiter bleibt unterhalb der Niere

const teil = (...namen) => (n) => namen.some((x) => n === `VH_M_${x}_L`);
const GRUPPEN = {
  nierenkapsel: { farbe: '#9c4a3e', rauheit: 0.45, teile: teil('kidney_capsule') },
  nierenrinde: { farbe: '#d98c6f', teile: teil('outer_cortex_of_kidney', 'renal_column') },
  markpyramiden: { farbe: '#a8463f', teile: (n) => /^VH_M_renal_pyramid_L_[a-z]$/.test(n) },
  papillen: { farbe: '#e9b25a', teile: (n) => /^VH_M_renal_papilla_L_[a-z]$/.test(n) },
  nierenhilus: { farbe: '#efdcae', teile: teil('hilum_of_kidney') },
  nierenkelche: { farbe: '#f6eab8', teile: (n) => /^VH_M_(major|minor)_calyx_L_[a-z]$/.test(n) },
  nierenbecken: { farbe: '#f3e3a0', teile: teil('renal_pelvis') },
  harnleiter: { farbe: '#e6d38c', teile: teil('ureter') },
};

const STUFEN = [
  {
    name: 'Niere',
    text: 'Die beiden Nieren liegen links und rechts der Wirbelsäule. Jede ist etwa 11 cm lang und bohnenförmig. Sie filtern das Blut und bilden daraus Harn. Der Harnleiter führt den Harn zur Harnblase.',
    zeigen: ['nierenkapsel', 'nierenhilus', 'nierenkelche', 'nierenbecken', 'harnleiter'],
  },
  {
    name: 'Aufgeschnitten',
    text: 'Im Längsschnitt sieht man außen die helle Nierenrinde und innen das Nierenmark mit den kegelförmigen Markpyramiden. Ihre Spitzen, die Papillen, ragen in die Nierenkelche.',
    schnitt: true,
    zeigen: ['nierenkapsel', 'nierenrinde', 'markpyramiden', 'papillen', 'nierenhilus', 'nierenkelche', 'nierenbecken', 'harnleiter'],
  },
  {
    name: 'Nierenrinde',
    text: 'Ohne Kapsel: In der Rinde liegen etwa eine Million winziger Filter, die Nierenkörperchen. Beide Nieren zusammen filtern am Tag rund 180 Liter Vorharn aus dem Blut.',
    zeigen: ['nierenrinde', 'nierenhilus', 'nierenkelche', 'nierenbecken', 'harnleiter'],
  },
  {
    name: 'Markpyramiden',
    text: 'Ohne Rinde: In den Markpyramiden wird dem Vorharn fast das ganze Wasser wieder entzogen und zurück ins Blut gegeben. Übrig bleiben etwa 1,5 Liter Harn am Tag.',
    zeigen: ['markpyramiden', 'papillen', 'nierenkelche', 'nierenbecken', 'harnleiter'],
  },
  {
    name: 'Nierenbecken',
    text: 'Aus den Papillen tropft der Harn in die Nierenkelche und sammelt sich im Nierenbecken. Von dort fließt er durch den Harnleiter zur Harnblase.',
    zeigen: ['papillen', 'nierenkelche', 'nierenbecken', 'harnleiter'],
  },
];

// Beide Dateien zu einer zusammenführen
const { io, doc } = await oeffne(quelleNiere);
mergeDocuments(doc, (await oeffne(quelleHarnleiter)).doc);
const [szene, ...andere] = doc.getRoot().listScenes();
for (const s of andere) {
  for (const kind of s.listChildren()) szene.addChild(kind);
  s.dispose();
}
for (const puffer of doc.getRoot().listBuffers().slice(1)) {
  for (const a of doc.getRoot().listAccessors()) if (a.getBuffer() === puffer) a.setBuffer(doc.getRoot().listBuffers()[0]);
  puffer.dispose();
}
await inWeltkoordinaten(doc);
const { ohne } = faerbe(doc, GRUPPEN);
console.log('Nicht übernommen:', ohne.join(', ') || '–');
await vereinfache(doc, 0.6);

// Harnleiter unterhalb der Niere kürzen: nur die gekürzte Kopie behalten und wieder „harnleiter“ nennen
const knoten = (mat) => doc.getRoot().listNodes().filter((n) => n.getMesh()?.listPrimitives().some((p) => p.getMaterial()?.getName() === mat));
const grenzen = (namen) => {
  const bs = namen.flatMap(knoten).map((n) => getBounds(n));
  return {
    min: [0, 1, 2].map((i) => Math.min(...bs.map((x) => x.min[i]))),
    max: [0, 1, 2].map((i) => Math.max(...bs.map((x) => x.max[i]))),
  };
};
const niere = grenzen(['nierenkapsel']);
const alt = knoten('harnleiter');
schneide(doc, { mitte: [0, niere.min[1] - HARNLEITER_CM / 100, 0], normalen: [[0, -1, 0]], nur: ['harnleiter'] });
for (const n of alt) n.dispose();
for (const m of doc.getRoot().listMaterials()) if (m.getName() === 'harnleiter-schnitt') m.setName('harnleiter');

// Längsschnitt durch den Hilus: Die Ebene steht senkrecht, geht durch die Mitte der Niere und die Mitte des
// Nierenbeckens; weggeschnitten wird die vordere Seite.
const mitte = niere.min.map((x, i) => (x + niere.max[i]) / 2);
const becken = grenzen(['nierenbecken']);
const beckenMitte = becken.min.map((x, i) => (x + becken.max[i]) / 2);
const dx = beckenMitte[0] - mitte[0], dz = beckenMitte[2] - mitte[2];
let normale = [dz, 0, -dx].map((x) => x / Math.hypot(dx, dz));
if (normale[2] < 0) normale = normale.map((x) => -x);
console.log('Schnittebene: Normale', normale.map((x) => x.toFixed(2)).join(', '));
const schnitt = schneide(doc, { mitte, normalen: [normale] });
console.log('Aufgeschnitten:', [...schnitt.geschnitten].join(', ') || '–', '· ganz weggeschnitten:', [...schnitt.weg].join(', ') || '–');
const schichten = schichtenListe(STUFEN, schnitt);
const entfernt = entferneUngezeigte(doc, schichten);
if (entfernt.length) console.log('In keiner Schicht, daher entfernt:', entfernt.join(', '));
await speichere(io, doc, ziel);
console.log(`Gespeichert: ${ziel}`);
console.log('\n"schichten": ' + JSON.stringify(schichten, null, 2));
