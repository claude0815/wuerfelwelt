// Liste der Dateien, die der Service Worker (sw.js) beim ersten Besuch speichert („App-Hülle“).
// Wird von tools/offline-liste.mjs geschrieben und von tools/katalog-pruefen.mjs geprüft.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './browser.mjs';

export const SW_DATEI = join(ROOT, 'sw.js');
const ANFANG = '/* ---- automatisch erzeugt (npm run offline) – nicht von Hand ändern ---- */';
const ENDE = '/* ---- Ende ---- */';

/** Einzelne Dateien und Ordner der Hülle. Modelle (models/) werden erst beim Ansehen gespeichert. */
const DATEIEN = ['index.html', 'manifest.webmanifest', 'config.js', 'catalog.json', 'LICENSE'];
const ORDNER = ['css', 'js', 'vendor', 'targets', 'icons', 'print', 'texte'];
// nicht nötig: Versionsvermerke der Bibliotheken und Startbildschirme (iPadOS speichert sie beim Installieren selbst)
const AUSNAHMEN = [/(^|\/)VERSION$/, /^icons\/start\//, /(^|\/)\./];

// Diese Dateien frischt der Service Worker bei jedem Öffnen im Hintergrund auf. Sie bekommen keine
// Prüfsumme und zählen nicht zum Stand – wer nur den Katalog, config.js oder die Texte ändert (z. B.
// direkt auf GitHub), muss also nicht `npm run offline` ausführen.
export const immerAktuell = (pfad) => pfad === 'catalog.json' || pfad === 'config.js' || pfad.startsWith('texte/');

function alle(ordner) {
  if (!existsSync(join(ROOT, ordner))) return [];
  const out = [];
  for (const e of readdirSync(join(ROOT, ordner), { withFileTypes: true })) {
    const rel = `${ordner}/${e.name}`;
    if (e.isDirectory()) out.push(...alle(rel));
    else out.push(rel);
  }
  return out;
}

/** Alle Dateien der Hülle mit Prüfsumme (sortiert) */
export function huellenDateien() {
  const pfade = [...DATEIEN.filter((d) => existsSync(join(ROOT, d))), ...ORDNER.flatMap(alle)]
    .filter((p) => !AUSNAHMEN.some((a) => a.test(p)))
    .sort();
  return Object.fromEntries(pfade.map((p) => [p, immerAktuell(p) ? '' : createHash('sha256').update(readFileSync(join(ROOT, p))).digest('hex').slice(0, 10)]));
}

/** Stand = Version + Prüfsumme über alle Dateien; ändert sich bei jeder Änderung der Hülle */
export function huellenStand(dateien, version) {
  const summe = createHash('sha256').update(Object.entries(dateien).filter(([p]) => !immerAktuell(p)).map(([p, s]) => `${p} ${s}`).join('\n')).digest('hex').slice(0, 8);
  return `${version}-${summe}`;
}

export function huellenGroesse(dateien) {
  return Object.keys(dateien).reduce((s, p) => s + statSync(join(ROOT, p)).size, 0);
}

/** Erzeugter Abschnitt in sw.js */
export function swAbschnitt(dateien, stand) {
  const zeilen = Object.entries(dateien).map(([p, s]) => `  ${JSON.stringify(p)}: '${s}',`);
  return `${ANFANG}\nconst STAND = '${stand}';\nconst HUELLE = {\n${zeilen.join('\n')}\n};\n${ENDE}`;
}

/** Liest den erzeugten Abschnitt aus sw.js (null, wenn die Markierungen fehlen) */
export function swAbschnittLesen(text = readFileSync(SW_DATEI, 'utf8')) {
  const a = text.indexOf(ANFANG);
  const e = text.indexOf(ENDE);
  return a < 0 || e < a ? null : text.slice(a, e + ENDE.length);
}
