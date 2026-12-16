#!/usr/bin/env node
// Baut das Auge mit Augenmuskeln aus Z-Anatomy (CC BY-SA 4.0) in Schichten auf: erst mit Muskeln und
// Tränenapparat, dann nur die Augenmuskeln, dann der Augapfel mit Sehnerv und zuletzt aufgeschnitten.
//
//   1. Mit Blender aus Z-Anatomy herauslösen (siehe tools/z-anatomy/organe-exportieren.py):
//      python tools/z-anatomy/organe-exportieren.py -- Startup.blend auge .tmp/auge-za.glb
//   2. node tools/schichten/auge-muskeln.mjs .tmp/auge-za.glb .tmp/auge-muskeln.glb
//   3. npm run modell -- .tmp/auge-muskeln.glb --id auge-muskeln --fach biologie
//   4. Die ausgegebene Liste „schichten“ in den Eintrag von catalog.json übernehmen.
//
// Linkes Auge, Blickrichtung +z, +x zeigt zur Schläfe, +y nach oben.

import { oeffne, inWeltkoordinaten, schneide, schichtenListe, entferneUngezeigte, speichere } from '../lib/schichten.mjs';
import { getBounds } from '@gltf-transform/core';

const [quelle, ziel] = process.argv.slice(2);
if (!quelle || !ziel) {
  console.error('Aufruf: node tools/schichten/auge-muskeln.mjs <auge-za.glb> <ziel.glb>');
  process.exit(1);
}

const AUGAPFEL = ['lederhaut', 'hornhaut', 'vorderkammer', 'iris', 'linse', 'netzhaut', 'glaskoerper'];
const STUFEN = [
  {
    name: 'Muskeln und Tränendrüse',
    text: 'Das Auge liegt in der Augenhöhle. Muskeln bewegen es, der Lidheber hebt das obere Augenlid. Die Tränendrüse bildet Tränenflüssigkeit. Sie fließt über die Tränenwege in die Nase ab.',
    zeigen: ['lederhaut', 'hornhaut', 'vorderkammer', 'iris', 'augenmuskel', 'lidheber', 'sehne', 'sehnerv', 'traenendruese', 'traenenwege'],
  },
  {
    name: 'Augenmuskeln',
    text: 'Vier gerade und zwei schräge Muskeln drehen das Auge nach oben, unten, links und rechts. Der obere schräge Muskel läuft über eine kleine Rolle aus Knorpel.',
    zeigen: ['lederhaut', 'hornhaut', 'vorderkammer', 'iris', 'augenmuskel', 'sehne', 'sehnerv'],
  },
  {
    name: 'Augapfel mit Sehnerv',
    text: 'Der Sehnerv verlässt das Auge hinten. Er leitet die Signale der Netzhaut zum Gehirn.',
    zeigen: ['lederhaut', 'hornhaut', 'vorderkammer', 'iris', 'sehnerv'],
  },
  {
    name: 'Aufgeschnitten',
    text: 'Ein Viertel ist herausgeschnitten: außen die Lederhaut, innen die Netzhaut, in der Mitte der Glaskörper und vorne die Linse.',
    schnitt: true,
    zeigen: [...AUGAPFEL, 'sehnerv'],
  },
];

const { io, doc } = await oeffne(quelle);
await inWeltkoordinaten(doc);
for (const m of doc.getRoot().listMaterials()) m.setName(m.getName().replace(/^ww-/, ''));

const lederhaut = doc.getRoot().listNodes().find((n) => n.getMesh()?.listPrimitives().some((p) => p.getMaterial()?.getName() === 'lederhaut'));
const b = getBounds(lederhaut);
const mitte = b.min.map((x, i) => (x + b.max[i]) / 2);
const schnitt = schneide(doc, { mitte, normalen: [[1, 0, 0], [0, 1, 0]], nur: AUGAPFEL });
console.log('Aufgeschnitten:', [...schnitt.geschnitten].join(', ') || '–', '· ganz weggeschnitten:', [...schnitt.weg].join(', ') || '–');
const schichten = schichtenListe(STUFEN, schnitt);
const entfernt = entferneUngezeigte(doc, schichten);
if (entfernt.length) console.log('In keiner Schicht, daher entfernt:', entfernt.join(', '));
await speichere(io, doc, ziel);
console.log(`Gespeichert: ${ziel}`);
console.log('\n"schichten": ' + JSON.stringify(schichten, null, 2));
