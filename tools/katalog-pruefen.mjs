#!/usr/bin/env node
// Prüft catalog.json und die Modelldateien, bevor etwas veröffentlicht wird.
//
//   npm run pruefen
//
// Fehler (✗) müssen behoben werden, Warnungen (!) sind Hinweise.
// Geprüft wird:
//   – Pflichtfelder vorhanden und sinnvoll ausgefüllt, keine doppelten IDs
//   – Fach und Stufen bekannt (siehe config.js)
//   – Modelldatei und Vorschaubild vorhanden, Größe im Rahmen (Ziel 10 MB, höchstens 20 MB)
//   – Lizenz aus der erlaubten Liste (docs/ANFORDERUNGEN.md, Lizenzregeln)
//   – Modell lädt nichts aus dem Internet nach, Texturen höchstens 2048 px
//   – Gesamtgröße aller Modelle höchstens 300 MB
//   – Schichten: jede Schicht hat einen Namen, und alle Materialien unter "zeigen" gibt es im Modell
//   – Dateien im Ordner models/, die nicht im Katalog stehen
//   – Offline-Dateiliste in sw.js aktuell (sonst: npm run offline)

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from './lib/browser.mjs';
import { huellenDateien, huellenStand, swAbschnitt, swAbschnittLesen } from './lib/huelle.mjs';
import { CONFIG } from '../config.js';

const require = createRequire(import.meta.url);

const MB = (b) => (b / 1e6).toFixed(1).replace('.', ',') + ' MB';
const PFLICHT = ['id', 'titel', 'fach', 'stufen', 'kurztext', 'datei', 'vorschau', 'quelle', 'quelle_url',
  'urheber', 'lizenz', 'lizenz_url', 'animation'];

// Erlaubte Lizenzen (Anfang der Angabe im Feld "lizenz")
const ERLAUBT = [
  /^CC0\b/i,
  /^(Public Domain|gemeinfrei)/i,
  /^CC BY [1-4]\.0\b/i,
  /^CC BY-SA [1-4]\.0\b/i,
  /^NASA-Nutzungsbedingungen/i,
];
// Nur nach Rückfrage erlaubt (nicht kommerziell)
const NUR_NACH_RUECKFRAGE = [/^CC BY-NC(-SA)? [1-4]\.0\b/i];
// Nie erlaubt: keine Bearbeitung (Komprimieren ist eine Bearbeitung)
const VERBOTEN = [/\bND\b/i, /NoDerivs|keine Bearbeitung/i];

const fehler = [];
const warnungen = [];
const f = (wo, text) => fehler.push(`✗ ${wo}: ${text}`);
const w = (wo, text) => warnungen.push(`! ${wo}: ${text}`);
const leer = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const platzhalter = (v) => typeof v === 'string' && /BITTE AUSFÜLLEN|TODO/i.test(v);

/** Liest den JSON-Teil einer GLB-Datei und die Größen der eingebetteten Bilder. */
async function glbInfo(pfad) {
  const buf = readFileSync(pfad);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('keine gültige GLB-Datei');
  const jsonLaenge = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLaenge).toString('utf8'));
  const binStart = 20 + jsonLaenge + 8;
  const bilder = [];
  const sharp = require('sharp');
  for (const img of json.images || []) {
    if (img.uri !== undefined) { bilder.push({ uri: img.uri }); continue; }
    const bv = json.bufferViews?.[img.bufferView];
    if (!bv) continue;
    const daten = buf.subarray(binStart + (bv.byteOffset || 0), binStart + (bv.byteOffset || 0) + bv.byteLength);
    try {
      const m = await sharp(daten).metadata();
      bilder.push({ breite: m.width, hoehe: m.height });
    } catch {
      bilder.push({ unbekannt: true });
    }
  }
  return {
    animationen: (json.animations || []).length,
    externe: [...(json.buffers || []), ...(json.images || [])].filter((x) => x.uri !== undefined && !x.uri.startsWith('data:')).map((x) => x.uri),
    bilder,
    erweiterungen: json.extensionsRequired || [],
    materialien: (json.materials || []).map((x) => x.name ?? ''),
  };
}

// ---------- Katalog lesen ----------

let katalog;
try {
  katalog = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));
} catch (e) {
  console.error(`✗ catalog.json lässt sich nicht lesen: ${e.message}`);
  console.error('  Häufige Ursache: ein fehlendes oder überzähliges Komma, oder ein Anführungszeichen fehlt.');
  process.exit(1);
}
if (!Array.isArray(katalog.modelle)) {
  console.error('✗ catalog.json: Die Liste "modelle" fehlt.');
  process.exit(1);
}

const faecher = new Set(CONFIG.faecher.map((x) => x.id));
const stufen = new Set(CONFIG.stufen.map((x) => x.id));
const ids = new Set();
const genutzteDateien = new Set();
let gesamt = 0;

for (const [nr, m] of katalog.modelle.entries()) {
  const wo = m?.id ? `„${m.id}“` : `Eintrag Nr. ${nr + 1}`;
  if (typeof m !== 'object' || !m) { f(wo, 'ist kein gültiger Eintrag'); continue; }

  for (const feld of PFLICHT) {
    if (leer(m[feld])) f(wo, `Feld "${feld}" fehlt oder ist leer`);
    else if (platzhalter(m[feld])) f(wo, `Feld "${feld}" ist noch nicht ausgefüllt`);
  }

  if (m.id) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id)) f(wo, 'id darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten (z. B. herz-mensch)');
    if (ids.has(m.id)) f(wo, 'id kommt doppelt vor');
    ids.add(m.id);
  }
  if (m.fach && !faecher.has(m.fach)) f(wo, `unbekanntes Fach "${m.fach}" (erlaubt: ${[...faecher].join(', ')})`);
  if (!Array.isArray(m.stufen) || m.stufen.length === 0) f(wo, '"stufen" muss eine Liste sein, z. B. ["grundschule", "sek1"]');
  else for (const s of m.stufen) if (!stufen.has(s)) f(wo, `unbekannte Stufe "${s}" (erlaubt: ${[...stufen].join(', ')})`);
  if (typeof m.animation !== 'boolean' && !leer(m.animation)) f(wo, '"animation" muss true oder false sein (ohne Anführungszeichen)');

  for (const feld of ['quelle_url', 'lizenz_url']) {
    if (m[feld] && !platzhalter(m[feld]) && !/^https:\/\//.test(m[feld])) f(wo, `"${feld}" muss mit https:// beginnen`);
  }

  if (m.kurztext && !platzhalter(m.kurztext)) {
    const saetze = m.kurztext.split(/(?<![0-9]|z\. B|bzw)[.!?](?:\s|$)/).filter((x) => x && x.trim()).length;
    if (saetze > 4 || m.kurztext.length > 450) w(wo, 'Kurztext ist lang (gewünscht: 2–4 kurze Sätze)');
  }

  if (m.lizenz && !platzhalter(m.lizenz)) {
    if (VERBOTEN.some((r) => r.test(m.lizenz))) f(wo, `Lizenz "${m.lizenz}" erlaubt keine Bearbeitung (ND) und darf nicht aufgenommen werden`);
    else if (NUR_NACH_RUECKFRAGE.some((r) => r.test(m.lizenz))) w(wo, `Lizenz "${m.lizenz}" ist nicht kommerziell – nur aufnehmen, wenn das abgesprochen ist`);
    else if (!ERLAUBT.some((r) => r.test(m.lizenz))) f(wo, `Lizenz "${m.lizenz}" ist nicht in der erlaubten Liste (CC0, gemeinfrei, CC BY x.0, CC BY-SA x.0, NASA-Nutzungsbedingungen)`);
  }

  if (m.schichten !== undefined) {
    if (!Array.isArray(m.schichten) || m.schichten.length < 2) f(wo, '"schichten" muss eine Liste mit mindestens zwei Schichten sein');
    else {
      for (const [i, s] of m.schichten.entries()) {
        const wos = `${wo}, Schicht ${i + 1}`;
        if (typeof s !== 'object' || !s) { f(wos, 'ist kein gültiger Eintrag'); continue; }
        if (leer(s.name) || typeof s.name !== 'string') f(wos, 'Feld "name" fehlt oder ist leer');
        if (s.text !== undefined && typeof s.text !== 'string') f(wos, '"text" muss ein Text sein');
        if (!Array.isArray(s.zeigen) || s.zeigen.length === 0 || !s.zeigen.every((x) => typeof x === 'string' && x)) {
          f(wos, '"zeigen" muss eine Liste mit Materialnamen sein, z. B. ["lederhaut", "iris"]');
        }
      }
    }
  }

  if (m.wuerfel !== undefined) {
    const wf = m.wuerfel;
    if (typeof wf !== 'object' || !wf) f(wo, '"wuerfel" muss ein Objekt sein');
    else {
      if (wf.skalierung !== undefined && !(typeof wf.skalierung === 'number' && wf.skalierung > 0)) f(wo, 'wuerfel.skalierung muss eine Zahl größer 0 sein');
      if (wf.rotation !== undefined && !(Array.isArray(wf.rotation) && wf.rotation.length === 3 && wf.rotation.every((x) => typeof x === 'number'))) f(wo, 'wuerfel.rotation muss drei Zahlen enthalten, z. B. [0, 90, 0]');
      if (wf.hoehe !== undefined && typeof wf.hoehe !== 'number') f(wo, 'wuerfel.hoehe muss eine Zahl sein');
    }
  }

  // Dateien
  if (m.datei && !platzhalter(m.datei)) {
    const pfad = join(ROOT, m.datei);
    genutzteDateien.add(m.datei);
    if (!m.datei.startsWith('models/') || !m.datei.endsWith('.glb')) f(wo, '"datei" muss im Ordner models/ liegen und auf .glb enden');
    if (m.fach && m.datei.startsWith('models/') && !m.datei.startsWith(`models/${m.fach}/`)) w(wo, `Datei liegt nicht im Ordner models/${m.fach}/`);
    if (!existsSync(pfad)) f(wo, `Modelldatei fehlt: ${m.datei}`);
    else {
      const groesse = statSync(pfad).size;
      gesamt += groesse;
      if (groesse > 20e6) f(wo, `Modell ist ${MB(groesse)} groß (höchstens 20 MB)`);
      else if (groesse > 10e6) w(wo, `Modell ist ${MB(groesse)} groß (Ziel: höchstens 10 MB)`);
      try {
        const info = await glbInfo(pfad);
        if (info.externe.length) f(wo, `Modell lädt Dateien nach (${info.externe.join(', ')}). Bitte mit npm run modell zu einer einzigen GLB-Datei machen.`);
        const gross = info.bilder.filter((b) => b.breite > 2048 || b.hoehe > 2048);
        if (gross.length) w(wo, `${gross.length} Textur(en) größer als 2048 px – npm run modell verkleinert sie`);
        if (info.erweiterungen.includes('KHR_draco_mesh_compression')) w(wo, 'Modell ist mit Draco komprimiert; npm run modell nutzt Meshopt (lädt schneller)');
        if (m.animation === true && info.animationen === 0) w(wo, '"animation" ist true, aber das Modell hat keine Animation');
        if (m.animation === false && info.animationen > 0) w(wo, '"animation" ist false, aber das Modell hat eine Animation (sie wird trotzdem abgespielt)');
        if (Array.isArray(m.schichten)) {
          const vorhanden = new Set(info.materialien);
          const gezeigt = new Set(m.schichten.flatMap((s) => (Array.isArray(s?.zeigen) ? s.zeigen : [])));
          const fehlen = [...gezeigt].filter((x) => !vorhanden.has(x));
          if (fehlen.length) f(wo, `Schichten nennen Materialien, die es im Modell nicht gibt: ${fehlen.join(', ')}`);
          const doppelt = info.materialien.filter((x, i, a) => a.indexOf(x) !== i);
          if (doppelt.length) f(wo, `Materialnamen kommen im Modell doppelt vor (${[...new Set(doppelt)].join(', ')}); Schichten brauchen eindeutige Namen`);
          const nie = info.materialien.filter((x) => !gezeigt.has(x));
          if (nie.length) w(wo, `Diese Materialien zeigt keine Schicht: ${nie.join(', ')}`);
        }
      } catch (e) {
        f(wo, `Modelldatei ist beschädigt oder keine GLB-Datei (${e.message})`);
      }
    }
  }
  if (m.vorschau && !platzhalter(m.vorschau)) {
    genutzteDateien.add(m.vorschau);
    if (!/\.(webp|jpg|jpeg|png)$/i.test(m.vorschau)) f(wo, 'Vorschaubild muss .webp, .jpg oder .png sein');
    if (!existsSync(join(ROOT, m.vorschau))) f(wo, `Vorschaubild fehlt: ${m.vorschau}`);
    else {
      gesamt += statSync(join(ROOT, m.vorschau)).size;
      if (statSync(join(ROOT, m.vorschau)).size > 300e3) w(wo, 'Vorschaubild ist größer als 300 KB');
    }
  }
}

// Dateien in models/, die nicht im Katalog stehen
function alleDateien(ordner) {
  const out = [];
  for (const e of readdirSync(join(ROOT, ordner), { withFileTypes: true })) {
    const rel = `${ordner}/${e.name}`;
    if (e.isDirectory()) out.push(...alleDateien(rel));
    else if (!e.name.startsWith('.')) out.push(rel);
  }
  return out;
}
if (existsSync(join(ROOT, 'models'))) {
  for (const d of alleDateien('models')) {
    if (!genutzteDateien.has(d)) w(d, 'steht nicht in catalog.json (wird nicht angezeigt, belegt aber Platz)');
  }
}

if (gesamt > 300e6) f('Gesamt', `Alle Modelle zusammen sind ${MB(gesamt)} groß (höchstens 300 MB)`);

// ---------- Offline-Dateiliste (Service Worker) ----------

{
  const dateien = huellenDateien();
  const erwartet = swAbschnitt(dateien, huellenStand(dateien, CONFIG.version));
  const vorhanden = existsSync(join(ROOT, 'sw.js')) ? swAbschnittLesen() : null;
  if (!vorhanden) f('sw.js', 'fehlt oder die Markierungen für die Dateiliste fehlen');
  else if (vorhanden !== erwartet) {
    f('sw.js', 'Die Offline-Dateiliste ist veraltet (Dateien oder Version haben sich geändert). Bitte `npm run offline` ausführen und sw.js mit einchecken – sonst bekommen installierte Apps die Änderung nicht.');
  }
}

// ---------- Ergebnis ----------

console.log(`Katalog: ${katalog.modelle.length} Modelle, zusammen ${MB(gesamt)} (Grenze 300 MB)`);
for (const fach of CONFIG.faecher) {
  const n = katalog.modelle.filter((m) => m.fach === fach.id).length;
  console.log(`  ${fach.name}: ${n}`);
}
if (warnungen.length) console.log(`\nHinweise:\n${warnungen.join('\n')}`);
if (fehler.length) {
  console.log(`\nFehler:\n${fehler.join('\n')}`);
  console.log(`\n${fehler.length} Fehler – bitte beheben. Anleitung: docs/MODELL-HINZUFUEGEN.md`);
  process.exit(1);
}
console.log('\n✓ Alles in Ordnung.');
