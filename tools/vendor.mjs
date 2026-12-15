#!/usr/bin/env node
// Kopiert alle Bibliotheken, die die App zur Laufzeit braucht, nach vendor/.
// Die Ergebnisse werden eingecheckt – die App lädt nie etwas von einem CDN.
//
// Aufruf (einmalig nach `npm install` bzw. nach einem Versions-Update):
//   npm run vendor
//
// three.js:  wird mit esbuild zu EINER Datei gebündelt (inkl. der benötigten Addons).
//            Vorteil: keine Import-Maps nötig (funktioniert auch auf älterem Safari).
// MindAR:    wird per `npm pack` geholt (nicht per npm install, weil das Paket
//            native Node-Abhängigkeiten mitzieht, die wir nicht brauchen).
// model-viewer: ebenfalls per `npm pack` (das Paket verlangt eine ältere three.js-Version
//            als Abhängigkeit). Verwendet wird die fertige Einzeldatei, die three.js
//            schon enthält. Die Decoder-Adressen setzt die App auf lokale Dateien
//            (js/app/modellseite.js), damit nichts von einem CDN geladen wird.
// qrcode-generator: per `npm pack`, verwendet wird das ES-Modul (QR-Codes für Modelle).
//
// Nur einzelne Bibliotheken neu holen:  npm run vendor -- qrcode   (three, mindar, model-viewer, qrcode)

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = join(ROOT, 'vendor');
const TMP = join(ROOT, '.tmp', 'vendor');
const require = createRequire(import.meta.url);

const MINDAR_VERSION = '1.2.5';
const MODEL_VIEWER_VERSION = '4.4.0';
const QRCODE_VERSION = '2.0.4';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function log(...a) { console.log('•', ...a); }

async function vendorThree() {
  const esbuild = require('esbuild');
  const threeDir = join(ROOT, 'node_modules', 'three');
  const threePkg = JSON.parse(readFileSync(join(threeDir, 'package.json'), 'utf8'));
  const out = join(VENDOR, 'three');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  // Einstiegspunkt: alles, was die App von three.js braucht
  const entry = join(TMP, 'three-entry.js');
  mkdirSync(TMP, { recursive: true });
  writeFileSync(entry, [
    "export * from 'three';",
    "export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';",
    "export { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';",
    "export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';",
    "export { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';",
    '',
  ].join('\n'));

  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    minify: true,
    target: ['safari15'],
    outfile: join(out, 'three.bundle.min.js'),
    nodePaths: [join(ROOT, 'node_modules')],
    legalComments: 'eof',
    logLevel: 'warning',
  });
  copyFileSync(join(threeDir, 'LICENSE'), join(out, 'LICENSE'));
  writeFileSync(join(out, 'VERSION'), `three ${threePkg.version}\n`);

  // Draco-Decoder (falls Modelle Draco-komprimiert sind) – wird nur bei Bedarf geladen
  const dracoSrc = join(threeDir, 'examples/jsm/libs/draco/gltf');
  mkdirSync(join(out, 'draco'), { recursive: true });
  for (const f of ['draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
    copyFileSync(join(dracoSrc, f), join(out, 'draco', f));
  }
  // Draco steht unter der Apache-Lizenz 2.0: Lizenztext beilegen (Text aus playwright-core,
  // das ebenfalls unter Apache 2.0 steht – nur der allgemeine Lizenzteil bis „END OF TERMS“)
  const apache = readFileSync(join(ROOT, 'node_modules', 'playwright-core', 'LICENSE'), 'utf8');
  const ende = apache.indexOf('END OF TERMS AND CONDITIONS');
  writeFileSync(join(out, 'draco', 'LICENSE'),
    'Draco 3D Data Compression – https://github.com/google/draco\n' +
    'Copyright Google LLC. Lizenz: Apache License 2.0\n' +
    'Dateien aus three.js (examples/jsm/libs/draco/gltf), unverändert.\n\n' +
    apache.slice(0, ende + 'END OF TERMS AND CONDITIONS'.length) + '\n');
  log(`three.js ${threePkg.version} → vendor/three/`);
}

function vendorMindAR() {
  const esbuild = require('esbuild');
  const out = join(VENDOR, 'mind-ar');
  const work = join(TMP, 'mind-ar');
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  execFileSync(npm, ['pack', `mind-ar@${MINDAR_VERSION}`, '--silent'], { cwd: work, stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32' });
  const tgz = `mind-ar-${MINDAR_VERSION}.tgz`;
  execFileSync('tar', ['xzf', tgz], { cwd: work });
  const dist = join(work, 'package', 'dist');

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  // mindar-image.prod.js und alle Dateien, die es (rekursiv) importiert
  const queue = ['mindar-image.prod.js'];
  const done = new Set();
  while (queue.length) {
    const f = queue.shift();
    if (done.has(f)) continue;
    done.add(f);
    const src = readFileSync(join(dist, f), 'utf8');
    for (const m of src.matchAll(/from\s*["']\.\/([^"']+)["']/g)) queue.push(m[1]);
    // verkleinern (Eigenschafts- und Methodennamen bleiben erhalten)
    const min = esbuild.transformSync(src, { minify: true, format: 'esm', target: 'safari15', legalComments: 'eof' });
    writeFileSync(join(out, f), min.code);
  }
  copyFileSync(join(work, 'package', 'LICENSE'), join(out, 'LICENSE'));
  writeFileSync(join(out, 'VERSION'), `mind-ar ${MINDAR_VERSION}\n`);
  log(`MindAR ${MINDAR_VERSION} → vendor/mind-ar/ (${[...done].join(', ')})`);
}

function vendorModelViewer() {
  const out = join(VENDOR, 'model-viewer');
  const work = join(TMP, 'model-viewer');
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  execFileSync(npm, ['pack', `@google/model-viewer@${MODEL_VIEWER_VERSION}`, '--silent'], { cwd: work, stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32' });
  execFileSync('tar', ['xzf', `google-model-viewer-${MODEL_VIEWER_VERSION}.tgz`], { cwd: work });
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const js = readFileSync(join(work, 'package', 'dist', 'model-viewer.min.js'), 'utf8')
    .replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n');
  writeFileSync(join(out, 'model-viewer.min.js'), js);
  copyFileSync(join(work, 'package', 'LICENSE'), join(out, 'LICENSE'));
  // model-viewer bringt den Meshopt-Decoder selbst mit, lädt aber vorher ein Skript von der
  // eingestellten Adresse (sonst ein CDN). Diese lokale Datei muss nur vorhanden sein.
  writeFileSync(join(out, 'meshopt-decoder.js'),
    '// Platzhalter: model-viewer enthält den Meshopt-Decoder bereits und lädt diese Datei nur,\n' +
    '// um den Decoder freizuschalten (siehe tools/vendor.mjs).\n');
  writeFileSync(join(out, 'VERSION'), `@google/model-viewer ${MODEL_VIEWER_VERSION} (dist/model-viewer.min.js, enthält three.js)\n`);
  log(`model-viewer ${MODEL_VIEWER_VERSION} → vendor/model-viewer/`);
}

function vendorQrcode() {
  const out = join(VENDOR, 'qrcode');
  const work = join(TMP, 'qrcode');
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  execFileSync(npm, ['pack', `qrcode-generator@${QRCODE_VERSION}`, '--silent'], { cwd: work, stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32' });
  execFileSync('tar', ['xzf', `qrcode-generator-${QRCODE_VERSION}.tgz`], { cwd: work });
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  copyFileSync(join(work, 'package', 'dist', 'qrcode.mjs'), join(out, 'qrcode.mjs'));
  // Das Paket enthält keine eigene Lizenzdatei; die Lizenz steht im Kopf von qrcode.mjs (MIT).
  writeFileSync(join(out, 'LICENSE'), `MIT License

Copyright (c) 2009 Kazuhiko Arase

URL: http://www.d-project.com/

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

The word "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
`);
  writeFileSync(join(out, 'VERSION'), `qrcode-generator ${QRCODE_VERSION} (dist/qrcode.mjs)\n`);
  log(`qrcode-generator ${QRCODE_VERSION} → vendor/qrcode/`);
}

const auswahl = process.argv.slice(2);
const soll = (name) => !auswahl.length || auswahl.includes(name);
mkdirSync(VENDOR, { recursive: true });
if (soll('three')) await vendorThree();
if (soll('mindar')) vendorMindAR();
if (soll('model-viewer')) vendorModelViewer();
if (soll('qrcode')) vendorQrcode();
rmSync(TMP, { recursive: true, force: true });
log('Fertig.');
