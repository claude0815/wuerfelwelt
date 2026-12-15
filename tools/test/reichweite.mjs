#!/usr/bin/env node
// Reichweitentest mit virtueller Kamera: Bis zu welchem Abstand wird der Würfel erkannt?
//
//   node tools/test/reichweite.mjs [kante=5.4] [abstaende=30,40,50,60] [weitere URL-Parameter]
//   z. B. node tools/test/reichweite.mjs kante=6.4 abstaende=40,50,60,70 proc=960
//
// Für jeden Abstand wird ein Standbild-Video erzeugt (Würfel schräg gehalten, Gier 25°,
// Nicken 20°, Kamera wie in config.js: 1280×960, Sichtfeld 58° über die lange Seite) und die App
// 8 Sekunden damit gestartet. Gemessen: Zeit bis zur ersten Erkennung, Anteil der Zeit mit
// Würfel, Winkelfehler (Median) und Zahl der erkannten Seiten.

import { openSync, writeSync, closeSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, startServer, loadPlaywright } from '../lib/browser.mjs';

const args = process.argv.slice(2);
const key = 'eigen';
const wert = (n, d) => { const a = args.find((x) => x.startsWith(n + '=')); return a ? a.slice(n.length + 1) : d; };
const kanteCm = Number(wert('kante', '5.4'));
const abstaende = wert('abstaende', '30,40,50,60').split(',').map(Number);
const extra = args.filter((a) => a.includes('=') && !/^(kante|abstaende)=/.test(a)).join('&');
const LAGE = { yaw: 25, pitch: 20, roll: 0 };
const TMP = join(ROOT, '.tmp', 'reichweite');
mkdirSync(TMP, { recursive: true });

const { chromium } = loadPlaywright();
const { CONFIG } = await import('../../config.js');
const LAUNCH = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const srv = await startServer(ROOT);
const THREE = await import('../../vendor/three/three.bundle.min.js');

async function erzeugeVideo(distKanten) {
  const browser = await chromium.launch({ args: LAUNCH });
  const page = await browser.newPage();
  await page.goto(`${srv.url}/tools/test/testvideo.html`);
  await page.waitForFunction(() => window.TESTVIDEO_BEREIT && window.WW_TOOL);
  const cube = CONFIG.wuerfel[key];
  const bilder = await page.evaluate(async ({ cube, lage, n }) => {
    const namen = cube.seiten.map((s, i) => `../wuerfel/seiten/${i + 1}-${s.name}.svg`);
    const imgs = await window.WW_TOOL.ladeBilder(namen);
    const bilder = imgs.map((img) => { const c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').drawImage(img, 0, 0, 1024, 1024); return c; });
    window.TESTVIDEO.init(cube, bilder);
    const out = [];
    for (let i = 0; i < n; i++) out.push(window.TESTVIDEO.bildMitLage(i, lage));
    return out;
  }, { cube, lage: { ...LAGE, dist: distKanten }, n: 60 });
  await browser.close();
  const pfad = join(TMP, `${key}-${distKanten.toFixed(2)}.mjpeg`);
  const fd = openSync(pfad, 'w');
  for (const b of bilder) writeSync(fd, Buffer.from(b.split(',')[1], 'base64'));
  closeSync(fd);
  return pfad;
}

async function messe(video) {
  const browser = await chromium.launch({
    args: [...LAUNCH, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`],
  });
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
  await page.goto(`${srv.url}/index.html?debug&wuerfel=${key}${extra ? '&' + extra : ''}`);
  await page.click('#start-ar');
  await page.waitForFunction(() => window.__ww?.tracker?.running, null, { timeout: 60000 });
  await page.evaluate(() => {
    const tr = window.__ww.tracker;
    window.__m = [];
    const t0 = performance.now();
    const orig = tr._fuse.bind(tr);
    tr._fuse = (e, now) => {
      orig(e, now);
      window.__m.push({ t: now - t0, v: tr.output.visible, m: Array.from(tr.output.matrix.elements), s: tr.seiten.filter((s) => s.tracking).length });
    };
  });
  await page.waitForTimeout(8000);
  const m = await page.evaluate(() => window.__m);
  await browser.close();
  return m;
}

const d = Math.PI / 180;
const qWahr = new THREE.Quaternion().setFromEuler(new THREE.Euler(LAGE.pitch * d, LAGE.yaw * d, LAGE.roll * d, 'YXZ'));
console.log(`Reichweite ${CONFIG.wuerfel[key].name}, Kante ${kanteCm} cm${extra ? ` (${extra})` : ''}`);
console.log('Abstand   Würfel im Bild   erste Erkennung   sichtbar   Winkelfehler   Seiten');
for (const cm of abstaende) {
  const dist = cm / kanteCm;
  // ungefähre Größe des Würfels im Verarbeitungsbild (kurze Seite 720 → Faktor 0,75)
  const f = 1280 / 2 / Math.tan((58 * d) / 2);
  const pxKamera = (f / dist);
  const video = await erzeugeVideo(dist);
  const m = await messe(video);
  const sicht = m.filter((x) => x.v);
  const erst = sicht[0]?.t;
  const fehler = sicht.map((x) => {
    const M = new THREE.Matrix4().fromArray(x.m);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    M.decompose(p, q, s);
    return (2 * Math.acos(Math.min(1, Math.abs(q.dot(qWahr)))) * 180) / Math.PI;
  }).sort((a, b) => a - b);
  const seiten = sicht.length ? Math.max(...sicht.map((x) => x.s)) : 0;
  console.log(`${String(cm).padStart(4)} cm   ${pxKamera.toFixed(0).padStart(5)} px Kante   ${erst !== undefined ? (erst / 1000).toFixed(1).padStart(6) + ' s' : '     –  '}        ${((100 * sicht.length) / Math.max(1, m.length)).toFixed(0).padStart(4)} %   ${fehler.length ? fehler[Math.floor(fehler.length / 2)].toFixed(1).padStart(8) + '°' : '        –'}      ${seiten}`);
}
await srv.close();
