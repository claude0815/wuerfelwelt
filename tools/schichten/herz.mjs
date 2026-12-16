#!/usr/bin/env node
// Baut das Herz mit Schichten aus dem Herzmodell des Human Reference Atlas (NIH 3D, CC BY 4.0):
// eigene Farben (rechte Herzhälfte blau, linke rot), dazu eine aufgeschnittene Fassung.
//
//   1. Original laden: https://3d.nih.gov/entries/3DPX-021000 → „VH_M_Heart.glb“ (4 MB)
//   2. node tools/schichten/herz.mjs <VH_M_Heart.glb> .tmp/herz-schichten.glb
//   3. npm run modell -- .tmp/herz-schichten.glb --id herz-schichten --fach biologie --schicht 2
//   4. Die ausgegebene Liste „schichten“ in den Eintrag von catalog.json übernehmen.

import { oeffne, inWeltkoordinaten, vereinfache, faerbe, schneide, schichtenListe, entferneUngezeigte, speichere } from '../lib/schichten.mjs';
import { getBounds } from '@gltf-transform/core';

const [quelle, ziel, modus] = process.argv.slice(2);
if (!quelle || !ziel) {
  console.error('Aufruf: node tools/schichten/herz.mjs <VH_M_Heart.glb> <ziel.glb>');
  process.exit(1);
}

const teil = (...namen) => (n) => namen.some((x) => n === `VH_M_${x}`);
const papillar = (...namen) => teil(...namen.map((x) => `papillary_muscle_of_heart_${x}`));
// Rechte Herzhälfte blau (sauerstoffarmes Blut), linke rot (sauerstoffreiches Blut)
const GRUPPEN = {
  'vorhof-rechts': { farbe: '#6f8fd2', teile: teil('right_cardiac_atrium') },
  'kammer-rechts': { farbe: '#4a6cb8', teile: teil('heart_right_ventricle') },
  'vorhof-links': { farbe: '#de776c', teile: teil('left_cardiac_atrium') },
  'kammer-links': { farbe: '#bf4a42', teile: teil('heart_left_ventricle') },
  scheidewand: { farbe: '#a8545a', teile: teil('interventricular_septum') },
  trikuspidalklappe: { farbe: '#f3e6bf', teile: teil('tricuspid_valve') },
  mitralklappe: { farbe: '#f6e2b0', teile: teil('mitral_valve') },
  pulmonalklappe: { farbe: '#f2cd6b', teile: teil('pulmonary_valve') },
  aortenklappe: { farbe: '#f4c35a', teile: teil('aortic_valve') },
  // Papillarmuskeln: anterior, posterior und medial (septal) in der rechten Kammer, anterolateral und posteromedial in der linken
  'papillarmuskeln-rechts': { farbe: '#9fb4e6', teile: papillar('anterior', 'posterior', 'medial') },
  'papillarmuskeln-links': { farbe: '#ec9e90', teile: papillar('anterolateral', 'posteromedial') },
};

const RECHTS = ['vorhof-rechts', 'kammer-rechts', 'trikuspidalklappe', 'pulmonalklappe', 'papillarmuskeln-rechts'];
const LINKS = ['vorhof-links', 'kammer-links', 'mitralklappe', 'aortenklappe', 'papillarmuskeln-links'];
// Die Klappen bleiben auch im Schnitt ganz: Sie zeigen, wo das Blut in die Kammern hinein- und herausfließt.
const WAENDE = ['vorhof-rechts', 'kammer-rechts', 'vorhof-links', 'kammer-links', 'scheidewand', 'papillarmuskeln-rechts', 'papillarmuskeln-links'];
const KLAPPEN = ['trikuspidalklappe', 'mitralklappe', 'pulmonalklappe', 'aortenklappe', 'papillarmuskeln-rechts', 'papillarmuskeln-links'];

const STUFEN = [
  {
    name: 'Herz',
    text: 'Das Herz ist ein Hohlmuskel, etwa so groß wie eine Faust. Die rechte Hälfte (blau) pumpt sauerstoffarmes Blut zur Lunge, die linke Hälfte (rot) sauerstoffreiches Blut in den Körper. Die Öffnungen oben führen zu den großen Blutgefäßen.',
    zeigen: [...RECHTS, ...LINKS, 'scheidewand'],
  },
  {
    name: 'Aufgeschnitten',
    text: 'Der vordere Teil ist weggeschnitten. Man sieht die vier Räume: oben zwei Vorhöfe, unten zwei Kammern. Die Scheidewand trennt die rechte von der linken Hälfte. Die Wand der linken Kammer ist am dicksten, denn sie pumpt das Blut durch den ganzen Körper.',
    schnitt: true,
    zeigen: [...RECHTS, ...LINKS, 'scheidewand'],
  },
  {
    name: 'Rechte Herzhälfte',
    text: 'Lungenkreislauf: Sauerstoffarmes Blut aus dem Körper kommt in den rechten Vorhof. Durch die Trikuspidalklappe gelangt es in die rechte Kammer. Sie pumpt es durch die Pulmonalklappe zur Lunge.',
    schnitt: true,
    zeigen: [...RECHTS, 'scheidewand'],
  },
  {
    name: 'Linke Herzhälfte',
    text: 'Körperkreislauf: Sauerstoffreiches Blut aus der Lunge kommt in den linken Vorhof. Durch die Mitralklappe gelangt es in die linke Kammer. Sie pumpt es durch die Aortenklappe in die Hauptschlagader und damit in den ganzen Körper.',
    schnitt: true,
    zeigen: [...LINKS, 'scheidewand'],
  },
  {
    name: 'Herzklappen',
    text: 'Die Herzklappen arbeiten wie Ventile: Das Blut fließt nur in eine Richtung. Die Segelklappen (Trikuspidal- und Mitralklappe) sind über Sehnenfäden an den Papillarmuskeln befestigt. Die Taschenklappen (Pulmonal- und Aortenklappe) sitzen am Ausgang der Kammern.',
    zeigen: KLAPPEN,
  },
];

const { io, doc } = await oeffne(quelle);
await inWeltkoordinaten(doc);
const { ohne } = faerbe(doc, GRUPPEN);
console.log('Nicht übernommen:', ohne.join(', ') || '–');
await vereinfache(doc, 0.5);

// Vierkammerblick: Schnittebene durch die Mitte von Mitral- und Trikuspidalklappe und die Herzspitze,
// weggeschnitten wird die vordere Seite.
const knoten = (mat) => doc.getRoot().listNodes().filter((n) => n.getMesh()?.listPrimitives().some((p) => p.getMaterial()?.getName() === mat));
const mittelpunkt = (mat) => {
  const bs = knoten(mat).map((n) => getBounds(n));
  const min = [0, 1, 2].map((i) => Math.min(...bs.map((x) => x.min[i])));
  const max = [0, 1, 2].map((i) => Math.max(...bs.map((x) => x.max[i])));
  return min.map((x, i) => (x + max[i]) / 2);
};
const mitral = mittelpunkt('mitralklappe');
const trikuspidal = mittelpunkt('trikuspidalklappe');
let spitze = mitral, weiteste = 0;
for (const n of knoten('kammer-links')) {
  for (const p of n.getMesh().listPrimitives()) {
    const pos = p.getAttribute('POSITION'), v = [];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v);
      const d = Math.hypot(v[0] - mitral[0], v[1] - mitral[1], v[2] - mitral[2]);
      if (d > weiteste) { weiteste = d; spitze = [...v]; }
    }
  }
}
const minus = (a, c) => a.map((x, i) => x - c[i]);
const kreuz = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
let normale = kreuz(minus(trikuspidal, mitral), minus(spitze, mitral));
const laenge = Math.hypot(...normale);
normale = normale.map((x) => x / laenge);
if (normale[2] < 0) normale = normale.map((x) => -x); // nach vorne (+z) zeigen lassen
console.log('Schnittebene: Normale', normale.map((x) => x.toFixed(2)).join(', '));
const schnitt = modus === 'ungeschnitten' ? { geschnitten: new Set(), weg: new Set() } : schneide(doc, { mitte: mitral, normalen: [normale], nur: WAENDE });
console.log('Aufgeschnitten:', [...schnitt.geschnitten].join(', ') || '–', '· ganz weggeschnitten:', [...schnitt.weg].join(', ') || '–');
const schichten = schichtenListe(STUFEN, schnitt);
const entfernt = entferneUngezeigte(doc, schichten);
if (entfernt.length) console.log('In keiner Schicht, daher entfernt:', entfernt.join(', '));
await speichere(io, doc, ziel);
console.log(`Gespeichert: ${ziel}`);
console.log('\n"schichten": ' + JSON.stringify(schichten, null, 2));
