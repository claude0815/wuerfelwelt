#!/usr/bin/env node
// Bereitet ein neues 3D-Modell für WürfelWelt vor:
//   1. verkleinert die Datei (Geometrie mit Meshopt, Texturen als WebP, höchstens 1024 px),
//   2. speichert sie als models/<fach>/<id>.glb,
//   3. erzeugt ein Vorschaubild models/<fach>/<id>.webp,
//   4. gibt einen Katalogeintrag als Vorlage aus (zum Einfügen in catalog.json).
//
// Aufruf:
//   npm run modell -- <datei.glb> --id <id> --fach <fach> [Optionen]
//
// Beispiel:
//   npm run modell -- ~/Downloads/heart.glb --id herz-mensch --fach biologie
//
// Optionen:
//   --titel "…"          Titel für die Katalogvorlage
//   --textur 2048        größte Texturkante in Pixeln (Standard 1024, höchstens 2048)
//   --dreiecke 100000    Geometrie vereinfachen, bis höchstens so viele Dreiecke übrig sind
//   --drehen 0,90,0      Modell drehen (um x, y, z in Grad), damit es nach vorne schaut und aufrecht steht
//   --blick 30,15        Blickrichtung für das Vorschaubild (Drehung, Neigung in Grad)
//   --info               nur anzeigen, was in der Datei steckt (Größe, Dreiecke, Texturen,
//                        Animationen); es wird nichts gespeichert. --id und --fach sind dann nicht nötig.
//   --schicht 2          Modell mit Schichten: das Vorschaubild zeigt diese Schicht (Eintrag muss in catalog.json stehen)
//   --nur-vorschau       nur das Vorschaubild neu erzeugen (Modell liegt schon in models/)
//   --ohne-vorschau      kein Vorschaubild erzeugen
//
// Ausführliche Anleitung: docs/MODELL-HINZUFUEGEN.md

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, openPage } from './lib/browser.mjs';
import { CONFIG } from '../config.js';

const require = createRequire(import.meta.url);

// ---------- Aufruf auswerten ----------

function hilfe(fehler) {
  if (fehler) console.error(`\nFehler: ${fehler}\n`);
  console.error('Aufruf: npm run modell -- <datei.glb> --id <id> --fach <fach> [--titel "…"] [--textur 1024]');
  console.error('        [--dreiecke 100000] [--blick 30,15] [--nur-vorschau] [--ohne-vorschau]');
  console.error(`Fächer: ${CONFIG.faecher.map((f) => f.id).join(', ')}`);
  console.error('Mehr dazu in docs/MODELL-HINZUFUEGEN.md');
  process.exit(1);
}

const args = process.argv.slice(2);
const opt = { textur: 1024, blick: '30,15' };
const frei = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--info') opt.info = true;
  else if (a === '--nur-vorschau') opt.nurVorschau = true;
  else if (a === '--ohne-vorschau') opt.ohneVorschau = true;
  else if (a.startsWith('--')) {
    const wert = args[++i];
    if (wert === undefined) hilfe(`Bei ${a} fehlt der Wert.`);
    opt[a.slice(2)] = wert;
  } else frei.push(a);
}
const eingabe = frei[0];
const id = opt.id;
const fach = opt.fach;
const MB = (b) => (b / 1e6).toFixed(1).replace('.', ',') + ' MB';
const zahl = (n) => Math.round(n).toLocaleString('de-DE');

if (opt.info) {
  if (!frei[0] || !existsSync(resolve(frei[0]))) hilfe('Die Eingabedatei fehlt oder wurde nicht gefunden.');
  const { io } = await werkzeuge();
  const doc = await io.read(resolve(frei[0]));
  zeige(frei[0], statistik(doc), statSync(resolve(frei[0])).size);
  const r = doc.getRoot();
  const anims = r.listAnimations().map((a) => {
    const t = a.listSamplers().map((sm) => sm.getInput()?.getMax([])?.[0] ?? 0);
    return `${a.getName() || '(ohne Name)'} ${Math.max(0, ...t).toFixed(1).replace('.', ',')} s`;
  });
  if (anims.length) console.log(`  Animationen: ${anims.slice(0, 12).join(' · ')}${anims.length > 12 ? ' …' : ''}`);
  console.log(`  Materialien: ${r.listMaterials().map((m) => m.getName() || '(ohne Name)').slice(0, 15).join(', ')}`);
  console.log(`  Teile (Meshes): ${r.listMeshes().length}, Morph-Ziele: ${r.listMeshes().some((m) => m.listPrimitives().some((pr) => pr.listTargets().length)) ? 'ja' : 'nein'}`);
  process.exit(0);
}
if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) hilfe('--id fehlt oder ist ungültig (nur Kleinbuchstaben, Ziffern und Bindestriche, z. B. herz-mensch).');
if (!CONFIG.faecher.some((f) => f.id === fach)) hilfe(`--fach fehlt oder ist unbekannt.`);
const maxTextur = Number(opt.textur);
if (!(maxTextur >= 64 && maxTextur <= 2048)) hilfe('--textur muss zwischen 64 und 2048 liegen.');
const zielDreiecke = opt.dreiecke ? Number(opt.dreiecke) : 0;
if (opt.dreiecke && !(zielDreiecke >= 1000)) hilfe('--dreiecke muss mindestens 1000 sein.');
if (!/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(opt.blick)) hilfe('--blick erwartet zwei Zahlen, z. B. 30,15');
const drehen = opt.drehen ? opt.drehen.split(',').map(Number) : null;
if (drehen && (drehen.length !== 3 || drehen.some((w) => !Number.isFinite(w)))) hilfe('--drehen erwartet drei Zahlen, z. B. 0,90,0');

const ziel = join(ROOT, 'models', fach, `${id}.glb`);
const zielVorschau = join(ROOT, 'models', fach, `${id}.webp`);
const relZiel = relative(ROOT, ziel).replaceAll('\\', '/');
const relVorschau = relative(ROOT, zielVorschau).replaceAll('\\', '/');


// ---------- Modell verkleinern ----------

async function werkzeuge() {
  const { NodeIO, Logger } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const fn = await import('@gltf-transform/functions');
  const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await import('meshoptimizer');
  const draco3d = require('draco3dgltf');
  const sharp = require('sharp');
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });
  io.setLogger(new Logger(Logger.Verbosity.WARN));
  return { io, fn, sharp, MeshoptEncoder, MeshoptSimplifier };
}

/** Kennzahlen eines glTF-Dokuments (Dreiecke je Mesh, nicht je Verwendung) */
function statistik(doc) {
  const root = doc.getRoot();
  let dreiecke = 0;
  let ecken = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      ecken += pos ? pos.getCount() : 0;
      if (prim.getMode() === 4) dreiecke += (idx ? idx.getCount() : pos ? pos.getCount() : 0) / 3;
    }
  }
  const texturen = root.listTextures().map((t) => {
    const s = t.getSize();
    return `${s ? s.join('×') : '?'} ${t.getMimeType().replace('image/', '')}`;
  });
  return {
    dreiecke,
    ecken,
    texturen,
    animationen: root.listAnimations().length,
    erweiterungen: root.listExtensionsUsed().map((e) => e.extensionName),
  };
}

function zeige(titel, s, bytes) {
  console.log(`\n${titel}: ${MB(bytes)}`);
  console.log(`  Dreiecke: ${zahl(s.dreiecke)} · Eckpunkte: ${zahl(s.ecken)} · Animationen: ${s.animationen}`);
  console.log(`  Texturen: ${s.texturen.length ? s.texturen.join(', ') : 'keine'}`);
  if (s.erweiterungen.length) console.log(`  Erweiterungen: ${s.erweiterungen.join(', ')}`);
}

/**
 * Entfernt „Animationen“, die nichts bewegen (viele Exporte schreiben pro Objekt eine Animation
 * mit nur einem Schlüsselbild). Ein solcher fester Wert wird in das Objekt übernommen, damit sich
 * am Aussehen nichts ändert. Sonst würde die App das Modell fälschlich als animiert behandeln.
 */
function entferneStandbilder(doc) {
  let entfernt = 0;
  for (const anim of doc.getRoot().listAnimations()) {
    for (const kanal of anim.listChannels()) {
      const s = kanal.getSampler();
      const ein = s?.getInput()?.getArray();
      const aus = s?.getOutput()?.getArray();
      const knoten = kanal.getTargetNode();
      const pfad = kanal.getTargetPath();
      if (!ein || !aus || !knoten || pfad === 'weights') continue;
      const k = aus.length / ein.length;
      const n = s.getInterpolation() === 'CUBICSPLINE' ? 3 : 1;
      const wert = Array.from(aus.slice((n === 3 ? k / 3 : 0), (n === 3 ? k / 3 : 0) + k / n));
      let fest = true;
      for (let j = 0; j < ein.length && fest; j++) {
        const o = j * k + (n === 3 ? k / 3 : 0);
        for (let c = 0; c < k / n; c++) if (Math.abs(aus[o + c] - wert[c]) > 1e-5) { fest = false; break; }
      }
      if (!fest) continue;
      if (pfad === 'translation') knoten.setTranslation(wert);
      else if (pfad === 'rotation') knoten.setRotation(wert);
      else if (pfad === 'scale') knoten.setScale(wert);
      kanal.dispose();
      if (s.listParents().length <= 1) s.dispose();
    }
    if (anim.listChannels().length === 0) { anim.dispose(); entfernt++; }
  }
  return entfernt;
}

/**
 * Viele Modelle (z. B. Maschinen) haben pro beweglichem Teil eine eigene Animation. Die App spielt
 * nur die erste ab. Bewegen die Animationen verschiedene Teile, werden sie deshalb zu einer
 * zusammengefasst, damit sich alles gleichzeitig bewegt. Animationen, die dieselben Teile bewegen
 * (z. B. „Gehen“ und „Rennen“ einer Figur), bleiben getrennt.
 */
function fasseAnimationenZusammen(doc) {
  const anims = doc.getRoot().listAnimations();
  if (anims.length < 2) return false;
  const ziele = new Set();
  for (const a of anims) {
    for (const k of a.listChannels()) {
      const schluessel = `${k.getTargetNode()?.getName()}#${doc.getRoot().listNodes().indexOf(k.getTargetNode())}.${k.getTargetPath()}`;
      if (ziele.has(schluessel)) return false;
      ziele.add(schluessel);
    }
  }
  const erste = anims[0];
  erste.setName('Alle Bewegungen');
  for (const a of anims.slice(1)) {
    for (const s of a.listSamplers()) erste.addSampler(s);
    for (const k of a.listChannels()) erste.addChannel(k);
    a.dispose();
  }
  return true;
}

/** Berechnet glatte Normalen (flächengewichtet) für alle Teile ohne Normalen. */
function glatteNormalen(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos || prim.getAttribute('NORMAL') || prim.getMode() !== 4) continue;
      const n = pos.getCount();
      const idx = prim.getIndices();
      const index = idx ? idx.getArray() : Uint32Array.from({ length: n }, (_, i) => i);
      const p = new Float32Array(n * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < n; i++) { pos.getElement(i, v); p.set(v, i * 3); }
      const nrm = new Float32Array(n * 3);
      for (let t = 0; t + 2 < index.length; t += 3) {
        const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
        const wx = p[c] - p[a], wy = p[c + 1] - p[a + 1], wz = p[c + 2] - p[a + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        for (const k of [a, b, c]) { nrm[k] += nx; nrm[k + 1] += ny; nrm[k + 2] += nz; }
      }
      for (let i = 0; i < n * 3; i += 3) {
        const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
        nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l;
      }
      prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nrm).setBuffer(pos.getBuffer()));
    }
  }
}

async function verkleinern() {
  if (!eingabe) hilfe('Die Eingabedatei fehlt.');
  const quelle = resolve(eingabe);
  if (!existsSync(quelle)) hilfe(`Datei nicht gefunden: ${quelle}`);
  if (!/\.(glb|gltf)$/i.test(quelle)) hilfe('Die Datei muss eine .glb- oder .gltf-Datei sein.');

  const { io, fn, sharp, MeshoptEncoder, MeshoptSimplifier } = await werkzeuge();
  const doc = await io.read(quelle);
  const vorher = statistik(doc);
  zeige('Eingabe', vorher, statSync(quelle).size);

  // Externe Verweise (Bilder/Daten per Internetadresse) wären zur Laufzeit Anfragen an fremde Server
  for (const t of doc.getRoot().listTextures()) {
    if (/^https?:/i.test(t.getURI()) && !t.getImage()) throw new Error(`Textur verweist auf eine Internetadresse: ${t.getURI()}`);
  }
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'KHR_texture_basisu')) {
    console.warn('\nHinweis: Das Modell nutzt KTX2-Texturen. Diese werden nicht umgewandelt; bitte eine Fassung mit PNG/JPG-Texturen verwenden.');
  }
  // Vorhandene Draco-Kompression entfernen – das Modell wird neu mit Meshopt komprimiert
  for (const e of doc.getRoot().listExtensionsUsed()) {
    if (e.extensionName === 'KHR_draco_mesh_compression') e.dispose();
  }
  if (drehen) {
    // Drehung fest ins Modell übernehmen: neuer Wurzelknoten über allen Teilen
    const [x, y, z] = drehen.map((w) => (w * Math.PI) / 360);
    const q = [ // Euler XYZ → Quaternion
      Math.sin(x) * Math.cos(y) * Math.cos(z) + Math.cos(x) * Math.sin(y) * Math.sin(z),
      Math.cos(x) * Math.sin(y) * Math.cos(z) - Math.sin(x) * Math.cos(y) * Math.sin(z),
      Math.cos(x) * Math.cos(y) * Math.sin(z) + Math.sin(x) * Math.sin(y) * Math.cos(z),
      Math.cos(x) * Math.cos(y) * Math.cos(z) - Math.sin(x) * Math.sin(y) * Math.sin(z),
    ];
    for (const szene of doc.getRoot().listScenes()) {
      const wurzel = doc.createNode('Ausrichtung').setRotation(q);
      for (const kind of szene.listChildren()) wurzel.addChild(kind);
      szene.addChild(wurzel);
    }
    console.log(`\nModell gedreht um ${drehen.join('°, ')}° (x, y, z).`);
  }
  const leer = entferneStandbilder(doc);
  if (leer) console.log(`\n${leer} Animation(en) ohne Bewegung entfernt.`);
  const anzahl = doc.getRoot().listAnimations().length;
  if (fasseAnimationenZusammen(doc)) console.log(`${anzahl} Animationen bewegen verschiedene Teile: zu einer zusammengefasst.`);

  const schritte = [
    // Gleiche Materialien mit verschiedenen Namen nicht zusammenlegen: Modelle mit Schichten
    // (catalog.json, „schichten“) blenden Teile über den Materialnamen ein und aus.
    fn.dedup({ keepUniqueNames: true }),
    fn.instance({ min: 5 }),
    ...(vorher.erweiterungen.includes('KHR_materials_pbrSpecularGlossiness') ? [fn.metalRough()] : []),
    fn.flatten(),
    fn.join(),
    fn.weld(),
  ];
  if (zielDreiecke && vorher.dreiecke > zielDreiecke) {
    const ratio = zielDreiecke / vorher.dreiecke;
    console.log(`\nVereinfache die Geometrie auf etwa ${Math.round(ratio * 100)} % …`);
    // Viele Modelle bestehen aus losen Dreiecken (jede Ecke mehrfach, mit eigener Flächennormale).
    // Die lassen sich nicht vereinfachen. Daher: Normalen entfernen, gleiche Ecken verbinden,
    // vereinfachen und die Normalen danach neu (glatt) berechnen.
    schritte.push(
      (d) => {
        for (const mesh of d.getRoot().listMeshes()) {
          for (const prim of mesh.listPrimitives()) {
            if (prim.listTargets().length === 0) prim.setAttribute('NORMAL', null);
          }
        }
      },
      fn.weld(),
      fn.simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 }),
      glatteNormalen,
    );
  }
  schritte.push(
    fn.resample(),
    fn.prune(),
    fn.sparse(),
    fn.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [maxTextur, maxTextur], quality: 85 }),
    fn.meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  console.log('\nVerkleinere … (das kann bei großen Modellen eine Minute dauern)');
  await doc.transform(...schritte);

  mkdirSync(join(ROOT, 'models', fach), { recursive: true });
  await io.write(ziel, doc);
  const groesse = statSync(ziel).size;
  const nachher = statistik(doc);
  zeige(`Ergebnis ${relZiel}`, nachher, groesse);

  if (groesse > 20e6) console.error(`\nFEHLER: Die Datei ist größer als 20 MB. Bitte mit --dreiecke vereinfachen oder --textur verkleinern.`);
  else if (groesse > 10e6) console.warn(`\nWarnung: Die Datei ist größer als 10 MB (Ziel). Möglich: --dreiecke 100000 oder --textur 1024.`);
  if (nachher.dreiecke > 300000) console.warn(`Warnung: Sehr viele Dreiecke (${zahl(nachher.dreiecke)}). Auf älteren iPads kann das ruckeln; z. B. --dreiecke 150000.`);
  return { animation: nachher.animationen > 0 };
}

// ---------- Vorschaubild ----------

async function vorschau() {
  if (!existsSync(ziel)) hilfe(`Modell nicht gefunden: ${relZiel}`);
  console.log('\nErzeuge Vorschaubild …');
  const sharp = require('sharp');
  const groesse = 512;
  const rand = 24; // Abstand des Modells zum Bildrand
  let zeigen = '';
  if (opt.schicht) {
    const katalog = JSON.parse(readFileSync(join(ROOT, 'catalog.json'), 'utf8'));
    const schicht = katalog.modelle.find((m) => m.id === id)?.schichten?.[Number(opt.schicht) - 1];
    if (!schicht) hilfe(`--schicht ${opt.schicht}: In catalog.json hat „${id}“ keine solche Schicht.`);
    zeigen = `&zeigen=${encodeURIComponent(schicht.zeigen.join(','))}`;
    console.log(`  Schicht ${opt.schicht}: ${schicht.name}`);
  }
  const seite = await openPage(
    `tools/vorschau/vorschau.html?datei=${encodeURIComponent(relZiel)}&groesse=${groesse * 2}&blick=${encodeURIComponent(opt.blick)}${zeigen}`,
    { viewport: { width: groesse * 2, height: groesse * 2 } },
  );
  try {
    await seite.page.waitForFunction(() => window.__fertig || window.__fehler, null, { timeout: 180000 });
    const fehler = await seite.page.evaluate(() => window.__fehler);
    if (fehler) throw new Error(`Vorschau: ${fehler}`);
    const png = await seite.page.locator('canvas').screenshot({ omitBackground: true });
    // Leeren Rand abschneiden, damit auch schmale Modelle (Rakete) die Kachel füllen
    const zugeschnitten = await sharp(png).trim({ threshold: 0 }).toBuffer();
    // (sharp wendet pro Durchgang nur ein resize an, daher zwei Schritte)
    const innen = await sharp(zugeschnitten)
      .resize(groesse - 2 * rand, groesse - 2 * rand, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toBuffer();
    await sharp(innen)
      .extend({ top: rand, bottom: rand, left: rand, right: rand, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 82, alphaQuality: 90 })
      .toFile(zielVorschau);
  } finally {
    await seite.close();
  }
  console.log(`Vorschaubild: ${relVorschau} (${(statSync(zielVorschau).size / 1024).toFixed(0)} KB)`);
}

// ---------- Ablauf ----------

let animation = false;
if (!opt.nurVorschau) ({ animation } = await verkleinern());
if (!opt.ohneVorschau) await vorschau();

if (!opt.nurVorschau) {
  const eintrag = {
    id,
    titel: opt.titel || 'BITTE AUSFÜLLEN',
    fach,
    stufen: ['grundschule', 'sek1'],
    kurztext: 'BITTE AUSFÜLLEN: 2–4 einfache Sätze, die ein Grundschulkind versteht.',
    datei: relZiel,
    vorschau: opt.ohneVorschau ? '' : relVorschau,
    quelle: 'BITTE AUSFÜLLEN (z. B. NIH 3D)',
    quelle_url: 'BITTE AUSFÜLLEN (Adresse der Seite, von der das Modell stammt)',
    urheber: 'BITTE AUSFÜLLEN (Name wie auf der Quellseite)',
    lizenz: 'BITTE AUSFÜLLEN (z. B. CC BY 4.0)',
    lizenz_url: 'BITTE AUSFÜLLEN (z. B. https://creativecommons.org/licenses/by/4.0/)',
    bearbeitung: `Für WürfelWelt ${[
      zielDreiecke ? 'vereinfacht' : null,
      drehen ? 'gedreht' : null,
      'verkleinert',
      'komprimiert',
    ].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' und $1')}`,
    wuerfel: { skalierung: 1.0, rotation: [0, 0, 0], hoehe: 0.0 },
    animation,
  };
  console.log('\nVorlage für catalog.json (in die Liste "modelle" einfügen und ausfüllen):\n');
  console.log(JSON.stringify(eintrag, null, 2));
  console.log('\nDanach prüfen: npm run pruefen');
}
