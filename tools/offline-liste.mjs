#!/usr/bin/env node
// Schreibt die Liste der Offline-Dateien („App-Hülle“) und den Stand in sw.js.
//
//   npm run offline
//
// Nach jeder Änderung an HTML, CSS, JavaScript, Bibliotheken, Erkennungsdaten oder Symbolen
// ausführen und sw.js mit einchecken. Sonst bekommen Geräte, die die App schon offline gespeichert
// haben, die Änderung nicht. `npm run pruefen` meldet, wenn die Liste veraltet ist.

import { readFileSync, writeFileSync } from 'node:fs';
import { huellenDateien, huellenStand, huellenGroesse, swAbschnitt, swAbschnittLesen, SW_DATEI } from './lib/huelle.mjs';

const { CONFIG } = await import(`../config.js?${Date.now()}`);
const dateien = huellenDateien();
const stand = huellenStand(dateien, CONFIG.version);
const text = readFileSync(SW_DATEI, 'utf8');
const alt = swAbschnittLesen(text);
if (!alt) throw new Error('sw.js: Markierungen für die Dateiliste fehlen');
const neu = swAbschnitt(dateien, stand);
if (alt === neu) {
  console.log(`✓ sw.js ist aktuell (Stand ${stand})`);
} else {
  writeFileSync(SW_DATEI, text.replace(alt, neu));
  console.log(`✓ sw.js aktualisiert: Stand ${stand}`);
}
console.log(`  ${Object.keys(dateien).length} Dateien, ${(huellenGroesse(dateien) / 1048576).toFixed(1)} MB werden beim ersten Besuch gespeichert`);
