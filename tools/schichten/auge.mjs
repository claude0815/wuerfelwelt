#!/usr/bin/env node
// Baut das Auge mit Schichten aus dem Augenmodell des Human Reference Atlas (NIH 3D, CC BY 4.0):
// eigene Farben je Schicht, dazu eine aufgeschnittene Fassung (das obere äußere Viertel fehlt).
//
//   1. Original laden: https://3d.nih.gov/entries/3DPX-020998 → „3d-vh-m-eye-l.glb“ (27 MB)
//   2. node tools/schichten/auge.mjs <3d-vh-m-eye-l.glb> .tmp/auge-schichten.glb
//   3. npm run modell -- .tmp/auge-schichten.glb --id auge --fach biologie --blick 35,25
//   4. Die ausgegebene Liste „schichten“ in den Eintrag von catalog.json übernehmen.
//
// Linkes Auge, Blickrichtung +z, +x zeigt zur Schläfe, +y nach oben.

import { oeffne, inWeltkoordinaten, vereinfache, faerbe, schneide, schichtenListe, entferneUngezeigte, speichere } from '../lib/schichten.mjs';
import { getBounds } from '@gltf-transform/core';

const [quelle, ziel] = process.argv.slice(2);
if (!quelle || !ziel) {
  console.error('Aufruf: node tools/schichten/auge.mjs <3d-vh-m-eye-l.glb> <ziel.glb>');
  process.exit(1);
}

const teil = (...namen) => (n) => namen.some((x) => n === `VH_M_${x}_L`);
const GRUPPEN = {
  lederhaut: { farbe: '#f3efe6', rauheit: 0.5, teile: teil('sclera', 'corneo_scleral_junction') },
  hornhaut: { farbe: '#bfe3f2', alpha: 0.3, rauheit: 0.1, teile: teil('cornea') },
  kammerwasser: { farbe: '#d6eef8', alpha: 0.15, rauheit: 0.1, teile: teil('aqueous_humor') },
  'schlemm-kanal': { farbe: '#4f74c4', teile: teil('schlemms_canal', 'trabecular_meshwork') },
  iris: { farbe: '#6e4a2a', teile: teil('iris') },
  pupille: { farbe: '#0d0d0d', rauheit: 0.3, teile: teil('pupil') },
  linse: { farbe: '#f1e6ad', alpha: 0.85, rauheit: 0.15, teile: teil('lens') },
  zonulafasern: { farbe: '#e4e1da', teile: teil('suspensory_ligament_of_lens') },
  ziliarkoerper: { farbe: '#b8604f', teile: teil('ciliary_body', 'ciliary_muscle', 'ciliary_processes') },
  aderhaut: { farbe: '#8c2b37', teile: teil('optic_choroid') },
  netzhaut: { farbe: '#ef9f5c', teile: teil('retina', 'ora_serrata_of_retina') },
  'gelber-fleck': { farbe: '#f3d22e', teile: teil('macula_lutea', 'fovea') },
  'blinder-fleck': { farbe: '#fff4d8', teile: teil('optic_disc') },
  glaskoerper: { farbe: '#dcecf3', alpha: 0.22, rauheit: 0.1, teile: teil('vitreous_humor') },
  // nicht übernommen: Bindehaut (liegt ohne Lider als dünne Schale vor dem Auge)
};

const STUFEN = [
  {
    name: 'Augapfel',
    text: 'Außen schützt die weiße Lederhaut das Auge. Vorne wölbt sie sich zur durchsichtigen Hornhaut. Dahinter liegt die Regenbogenhaut (Iris) mit der Pupille.',
    zeigen: ['lederhaut', 'hornhaut', 'kammerwasser', 'iris', 'pupille'],
  },
  {
    name: 'Aufgeschnitten',
    text: 'Ein Viertel ist herausgeschnitten. Die Wand des Auges hat drei Schichten: außen die Lederhaut, dann die Aderhaut, innen die Netzhaut. Innen liegen Linse und Glaskörper.',
    schnitt: true,
    zeigen: ['lederhaut', 'hornhaut', 'kammerwasser', 'schlemm-kanal', 'iris', 'linse', 'zonulafasern', 'ziliarkoerper',
      'aderhaut', 'netzhaut', 'gelber-fleck', 'blinder-fleck', 'glaskoerper'],
  },
  {
    name: 'Aderhaut',
    text: 'Ohne Lederhaut und Hornhaut: Die Aderhaut ist voller Blutgefäße und versorgt die Netzhaut. Vorne geht sie in den Ziliarkörper und die Iris über.',
    zeigen: ['aderhaut', 'ziliarkoerper', 'iris', 'linse', 'zonulafasern'],
  },
  {
    name: 'Netzhaut',
    text: 'Ohne Aderhaut: Die Netzhaut enthält die Sehzellen. Im gelben Fleck sieht man am schärfsten. Am blinden Fleck verlässt der Sehnerv das Auge, dort gibt es keine Sehzellen.',
    zeigen: ['netzhaut', 'gelber-fleck', 'blinder-fleck', 'ziliarkoerper', 'iris', 'linse', 'zonulafasern'],
  },
  {
    name: 'Glaskörper und Linse',
    text: 'Ohne Netzhaut: Der Glaskörper ist ein durchsichtiges Gel und füllt das Auge aus. Vorne sitzt die Linse.',
    zeigen: ['glaskoerper', 'linse', 'zonulafasern', 'ziliarkoerper', 'iris'],
  },
  {
    name: 'Linse',
    text: 'Die Linse hängt an feinen Fasern (Zonulafasern) am Ziliarkörper. Sein Muskel verändert die Form der Linse. So stellt das Auge scharf.',
    zeigen: ['linse', 'zonulafasern', 'ziliarkoerper'],
  },
];

const { io, doc } = await oeffne(quelle);
await inWeltkoordinaten(doc);
const { ohne } = faerbe(doc, GRUPPEN);
console.log('Nicht übernommen:', ohne.join(', ') || '–');
await vereinfache(doc, 0.3);

const lederhaut = doc.getRoot().listNodes().find((n) => n.getName() === 'VH_M_sclera_L');
const b = getBounds(lederhaut);
const mitte = b.min.map((x, i) => (x + b.max[i]) / 2);
const schnitt = schneide(doc, { mitte, normalen: [[1, 0, 0], [0, 1, 0]] });
console.log('Aufgeschnitten:', [...schnitt.geschnitten].join(', ') || '–', '· ganz weggeschnitten:', [...schnitt.weg].join(', ') || '–');
const schichten = schichtenListe(STUFEN, schnitt);
const entfernt = entferneUngezeigte(doc, schichten);
if (entfernt.length) console.log('In keiner Schicht, daher entfernt:', entfernt.join(', '));
await speichere(io, doc, ziel);

let dreiecke = 0;
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) dreiecke += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
console.log(`Gespeichert: ${ziel} (${Math.round(dreiecke).toLocaleString('de-DE')} Dreiecke)`);
console.log('\n"schichten": ' + JSON.stringify(schichten, null, 2));
