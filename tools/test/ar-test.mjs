#!/usr/bin/env node
// Automatischer Test der Würfelerkennung mit einer „virtuellen Kamera“.
//
// 1. Ein virtueller Würfel (eigener oder weiterer) wird gerendert und dreht sich, kippt, verlässt das Bild und wird schnell hin- und hergeschoben (24 s)
//    (ruhig, ganz herum, nach oben kippen, aus dem Bild und zurück). Daraus wird ein
//    MJPEG-Video, das Chromium als Kamera benutzt.
// 2. Die App läuft unverändert im Headless-Chromium. Für jede Messung wird die erkannte
//    Würfellage mit der echten Lage verglichen.
// 3. Zusätzlich werden alle geladenen Adressen protokolliert (Nachweis: nur eigene Domain).
//
// Aufruf:  npm run test:ar                 (beide Würfel)
//          npm run test:ar -- eigen        (nur eigener Würfel)
//          npm run test:ar -- weiterer     (weiterer Würfel, wird wie von Hand in den Einstellungen geladen)
//          npm run test:ar -- eigen "fusion=beste&maxTrack=1"
//          npm run test:ar -- eigen --hand   (Finger halten den Würfel, Bewegungsunschärfe)
//          npm run test:ar -- eigen --hand --schnell   (dazu dreifaches Tempo)
//          npm run test:ar -- eigen --auto  (beide Würfel sind geladen und werden gleichzeitig gesucht)
//
// Als weiterer Würfel dienen die gespiegelten Bilder des eigenen Würfels. Einen anderen prüfen:
//          npm run test:ar -- weiterer bilder=private/wuerfel [mind=private/wuerfel.mind]
// (Ordner mit 6 PNG-Bildern 1.png … 6.png, Reihenfolge wie in config.js, ohne Rand; ohne mind= werden
// die Erkennungsdaten daraus berechnet)
//
// Hinweis: Headless-Chromium rechnet ohne Grafikkarte (Software). Die Bildraten hier sagen
// nichts über das iPad aus – dafür gibt es den Debug-Modus auf dem Gerät.

import { writeFileSync, mkdirSync, existsSync, openSync, writeSync, closeSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, startServer, loadPlaywright } from '../lib/browser.mjs';

const { CONFIG } = await import('../../config.js');
const args = process.argv.slice(2);
const WUERFEL = { eigen: CONFIG.wuerfel.eigen, weiterer: { ...CONFIG.wuerfel.eigen, name: 'Weiterer Würfel', ziel: 'weiterer' } };
const wuerfelListe = WUERFEL[args[0]] ? [args[0]] : Object.keys(WUERFEL);
const pfadAngabe = (n) => args.find((a) => a.startsWith(`${n}=`))?.slice(n.length + 1);
const BILDER = pfadAngabe('bilder');
const MIND = pfadAngabe('mind');
const extraParams = args.find((a) => a.includes('=') && !/^(bilder|mind)=/.test(a)) || '';
const HAND = args.includes('--hand'); // Finger verdecken Teile des Würfels, Bewegungsunschärfe
const TEMPO = args.includes('--schnell') ? 3 : 1; // Bewegung dreimal so schnell
const AUTO = args.includes('--auto'); // wie in der App: alle Würfel suchen, nicht nur den gezeigten
const variante = (key) => `${key}${HAND ? '-hand' : ''}${TEMPO > 1 ? '-schnell' : ''}`; // Dateinamen
const berichtName = (key) => `${variante(key)}${AUTO ? '-auto' : ''}`;
const TMP = join(ROOT, '.tmp', 'test');
mkdirSync(TMP, { recursive: true });

const { chromium } = loadPlaywright();
const LAUNCH = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

// ---------------- Video erzeugen ----------------

async function erzeugeVideo(key, srv) {
  const videoPfad = join(TMP, `${variante(key)}.mjpeg`);
  const gtPfad = join(TMP, `${variante(key)}-lage.json`);
  if (!BILDER && existsSync(videoPfad) && existsSync(gtPfad) && statSync(videoPfad).mtimeMs > statSync(join(ROOT, 'tools/test/testvideo.js')).mtimeMs) {
    return { videoPfad, gt: JSON.parse(readFileSync(gtPfad, 'utf8')) };
  }
  console.log(`• Erzeuge Testvideo für „${variante(key)}“ …`);
  const browser = await chromium.launch({ args: LAUNCH });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('[Video]', e.message));
  await page.goto(`${srv.url}/tools/test/testvideo.html`);
  await page.waitForFunction(() => window.TESTVIDEO_BEREIT && window.WW_TOOL);
  const cube = WUERFEL[key];
  const eigeneBilder = key === 'weiterer' && BILDER
    ? cube.seiten.map((_, i) => `data:image/png;base64,${readFileSync(join(BILDER, `${i + 1}.png`)).toString('base64')}`) : null;
  const info = await page.evaluate(async ({ key, cube, eigeneBilder, HAND, TEMPO }) => {
    const imgs = await window.WW_TOOL.ladeBilder(eigeneBilder ?? cube.seiten.map((s, i) => `../wuerfel/seiten/${i + 1}-${s.name}.svg`));
    const bilder = imgs.map((img) => {
      const c = document.createElement('canvas');
      c.width = c.height = 1024;
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 1024, 1024);
      // Bilder ohne Rand (wie für die Erkennungsdaten) auf die ganze Seite legen, gespiegelte füllen sie schon
      const rand = eigeneBilder ? (1024 * (1 - cube.abdeckung)) / 2 : 0;
      if (key === 'weiterer' && !eigeneBilder) { g.translate(1024, 0); g.scale(-1, 1); }
      g.drawImage(img, rand, rand, 1024 - 2 * rand, 1024 - 2 * rand);
      return c;
    });
    window.TESTVIDEO.init(cube, bilder, { hand: HAND, unschaerfe: HAND, tempo: TEMPO });
    return { n: window.TESTVIDEO.DAUER * window.TESTVIDEO.FPS };
  }, { key, cube, eigeneBilder, HAND, TEMPO });

  const fd = openSync(videoPfad, 'w');
  const gt = [];
  const block = 30;
  for (let start = 0; start < info.n; start += block) {
    const teil = await page.evaluate(({ start, block, n }) => {
      const out = [];
      for (let i = start; i < Math.min(n, start + block); i++) out.push({ jpg: window.TESTVIDEO.bild(i), lage: window.TESTVIDEO.lage(i / window.TESTVIDEO.FPS) });
      return out;
    }, { start, block, n: info.n });
    for (const b of teil) {
      writeSync(fd, Buffer.from(b.jpg.split(',')[1], 'base64'));
      gt.push(b.lage);
    }
  }
  closeSync(fd);
  writeFileSync(gtPfad, JSON.stringify(gt));
  await browser.close();
  console.log(`  ${info.n} Bilder → ${videoPfad} (${(statSync(videoPfad).size / 1e6).toFixed(0)} MB)`);
  return { videoPfad, gt };
}

/** Erkennungsdaten des weiteren Würfels: angegebene Datei oder aus den Bildern berechnet */
async function weitererMind(srv) {
  if (MIND) return MIND;
  const pfad = join(TMP, 'weiterer.mind');
  if (!BILDER && existsSync(pfad)) return pfad;
  console.log('• Berechne Erkennungsdaten des weiteren Würfels …');
  const browser = await chromium.launch({ args: LAUNCH });
  const page = await browser.newPage();
  await page.goto(`${srv.url}/tools/test/testvideo.html`);
  await page.waitForFunction(() => window.WW_TOOL);
  const cube = WUERFEL.weiterer;
  const adressen = BILDER
    ? cube.seiten.map((_, i) => `data:image/png;base64,${readFileSync(join(BILDER, `${i + 1}.png`)).toString('base64')}`)
    : cube.seiten.map((s, i) => `../wuerfel/seiten/${i + 1}-${s.name}.svg`);
  const daten = await page.evaluate(async ({ adressen, spiegeln, abdeckung }) => {
    const imgs = await window.WW_TOOL.ladeBilder(adressen);
    const bilder = imgs.map((img) => {
      const n = window.WW_TOOL.ZIEL_PIXEL;
      const c = document.createElement('canvas');
      c.width = c.height = n;
      const g = c.getContext('2d');
      if (spiegeln) { g.translate(n, 0); g.scale(-1, 1); }
      const gross = spiegeln ? n / abdeckung : n; // SVG-Seiten haben einen Rand, er wird abgeschnitten
      g.drawImage(img, (n - gross) / 2, (n - gross) / 2, gross, gross);
      return c;
    });
    return Array.from((await window.WW_TOOL.kompiliere(bilder)).daten);
  }, { adressen, spiegeln: !BILDER, abdeckung: cube.abdeckung });
  await browser.close();
  writeFileSync(pfad, Buffer.from(daten));
  return pfad;
}

// ---------------- App mit virtueller Kamera laufen lassen ----------------

async function lasseAppLaufen(key, srv, videoPfad, sekunden) {
  const browser = await chromium.launch({
    args: [...LAUNCH, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${videoPfad}`],
  });
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await ctx.newPage();
  const anfragen = [];
  page.on('request', (r) => anfragen.push(r.url()));
  const fehler = [];
  page.on('pageerror', (e) => fehler.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') fehler.push(m.text()); });

  const query = `debug&nosw${AUTO ? '' : `&wuerfel=${key}`}${extraParams ? '&' + extraParams : ''}`;
  await page.goto(`${srv.url}/index.html?${query}`);
  if (key === 'weiterer' || AUTO) {
    // wie von Hand: Einstellungen → Weiteren Würfel verwenden → Datei auswählen
    const mind = await weitererMind(srv);
    await page.click('.kopf-knoepfe a[href="#/einstellungen"]');
    await page.click('.weiterer-wuerfel summary');
    await page.setInputFiles('.ww-datei', mind);
    await page.waitForFunction(() => /^Geladen/.test(document.querySelector('.ww-stand').textContent));
    await page.click('#einstellungen .zurueck');
  }
  await page.click('#start-ar');
  await page.waitForFunction(() => window.__ww?.tracker?.running, null, { timeout: 60000 });
  await page.evaluate((ziel) => {
    const tr = window.__ww.tracker;
    window.__messungen = [];
    window.__start = performance.now();
    const orig = tr._fuse.bind(tr);
    tr._fuse = (e, now) => {
      // Bildnummer aus dem Code oben links lesen (im Verarbeitungsbild der Erkennung)
      const c = e.ctrl.inputLoader.context;
      const sx = e.pw / 1280, sy = e.ph / 960;
      const zeile = c.getImageData(0, Math.floor(14 * sy), Math.ceil(16 * 28 * sx), 1).data;
      let n = 0;
      for (let b = 0; b < 16; b++) {
        const x = Math.floor((b + 0.5) * 28 * sx);
        if (zeile[x * 4] > 128) n |= 1 << b;
      }
      orig(e, now);
      const o = tr.output;
      window.__messungen.push({
        n, t: now - window.__start, sichtbar: o.visible,
        // Modell zu sehen: erkannt oder noch innerhalb der Haltezeit nach einem Verlust
        gezeigt: o.visible || (o.hasPose && now - o.lastSeen <= tr.opt.haltezeitMs),
        m: Array.from(o.matrix.elements),
        seiten: tr.seiten.map((s) => (s.tracking ? (s.used ? 2 : 1) : 0)),
        // verfolgte Seiten eines anderen Würfels als dem im Video (nur mit --auto möglich)
        falsch: tr.seiten.reduce((n, s, i) => n + (s.tracking && tr.cubes[tr.wuerfelVon[i]].ziel !== ziel ? 1 : 0), 0),
        abw: tr.stats.abweichungGrad,
        kand: (tr.letzteKandidaten || []).map((k) => ({ i: k.i, c: k.s.count, g: k.wahl.gekippt, q: k.wahl.q.toArray(), alt: k.optionen.map((o) => o.q.toArray()) })),
        // Seiten nach dem Verfolgen: Lage-Schätzung je Seite und Passung der Bildpunkte
        fl: tr.seiten.map((s, i) => {
          if (!s.tracking) return null;
          const W = new o.matrix.constructor().fromArray(e.ctrl._glModelViewMatrix(s.mvt, i));
          const k = tr._kandidat(e, i, W, false);
          return { i, c: s.count, q: k.q.toArray(), pa: s.passung, px: s.fehlerPx, pk: s.punkte, gp: s.gegenprobeGrad, cos: s.cos };
        }).filter(Boolean),
        st: { gem: tr.stats.gemeinsam, korr: tr.stats.korrekturen || 0, verw: tr.stats.verworfen || 0, gp: tr.stats.gegenproben || 0, wa: tr.stats.wiederaufnahmen || 0, ww: tr.stats.wuerfelwechsel || 0, sp: tr.stats.spruengeGehalten || 0, kp: tr.stats.kippKorrekturen || 0, vl: { ...(tr.stats.verluste || {}) } },
      });
    };
  }, WUERFEL[key].ziel);
  const bilder = [];
  for (let s = 0; s < sekunden; s++) {
    await page.waitForTimeout(1000);
    if (s === 3 || s === 9 || s === 15) {
      const p = join(TMP, `${variante(key)}-ansicht-${s}s.png`);
      await page.screenshot({ path: p });
      bilder.push(p);
    }
  }
  const ergebnis = await page.evaluate(() => ({
    messungen: window.__messungen,
    debug: document.querySelector('.ar-debug pre')?.textContent,
    renderFps: window.__ww.stats.renderFps,
  }));
  await browser.close();
  return { ...ergebnis, anfragen, fehler, bilder };
}

// ---------------- Auswertung ----------------

function quatAusMatrix(m) {
  // m: spaltenweise 4×4 mit Skalierung k
  const k = Math.hypot(m[0], m[1], m[2]);
  const r = [m[0] / k, m[1] / k, m[2] / k, m[4] / k, m[5] / k, m[6] / k, m[8] / k, m[9] / k, m[10] / k];
  const [m11, m21, m31, m12, m22, m32, m13, m23, m33] = r;
  const tr = m11 + m22 + m33;
  let x, y, z, w;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); w = 0.25 / s; x = (m32 - m23) * s; y = (m13 - m31) * s; z = (m21 - m12) * s; }
  else if (m11 > m22 && m11 > m33) { const s = 2 * Math.sqrt(1 + m11 - m22 - m33); w = (m32 - m23) / s; x = 0.25 * s; y = (m12 + m21) / s; z = (m13 + m31) / s; }
  else if (m22 > m33) { const s = 2 * Math.sqrt(1 + m22 - m11 - m33); w = (m13 - m31) / s; x = (m12 + m21) / s; y = 0.25 * s; z = (m23 + m32) / s; }
  else { const s = 2 * Math.sqrt(1 + m33 - m11 - m22); w = (m21 - m12) / s; x = (m13 + m31) / s; y = (m23 + m32) / s; z = 0.25 * s; }
  return { q: [x, y, z, w], p: [m[12] / k, m[13] / k, m[14] / k], k };
}
const winkel = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;
const abst = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const quantil = (arr, q) => { if (!arr.length) return NaN; const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const mittel = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : NaN);
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '–');
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '–');

const DAUER = 24; // wie DAUER in testvideo.js
const ABSCHNITTE = ['ruhig', 'drehen', 'kippen', 'raus', 'zurueck', 'schieben'];
function abschnitt(t) {
  t = (t * TEMPO) % DAUER; // wie abschnittsZeit() in testvideo.js
  if (t < 2.5) return 'ruhig';
  if (t < 14.5) return 'drehen';
  if (t < 16.5) return 'kippen';
  if (t < 18) return 'raus';
  if (t >= 19.5 && t < 23.5) return 'schieben';
  return 'zurueck';
}

function werteAus(key, gt, lauf, origin) {
  const fps = 30;
  const N = gt.length;
  // nur erste Runde des Videos auswerten (Code-Nummer steigt), danach wiederholt es sich
  // Das Video läuft in Schleife; jede Messung kennt ihre Bildnummer → alle Durchläufe auswerten
  const mess = lauf.messungen.filter((m) => m.n < N);
  const zeilen = [];
  const proAbschnitt = {};
  const luecke = []; // Winkelfehler des gezeigten Modells, während der Würfel verloren ist (Haltezeit)
  const lueckeP = []; // dasselbe für die Lage (Kanten) beim Schieben
  let erstErkannt = null;
  let falsch = 0; // Messungen, in denen Seiten eines anderen Würfels verfolgt wurden
  for (const m of mess) {
    const t = m.n / fps;
    const ab = abschnitt(t);
    proAbschnitt[ab] ??= { gesamt: 0, sichtbar: 0, gezeigt: 0, winkel: [], pos: [], seiten: new Set() };
    const a = proAbschnitt[ab];
    a.gesamt++;
    if (m.gezeigt) a.gezeigt++;
    // Im Abschnitt „raus“ ist der Würfel teilweise außerhalb des Bildes
    const g = gt[m.n];
    if (m.sichtbar) {
      a.sichtbar++;
      if (erstErkannt === null) erstErkannt = m;
      const e = quatAusMatrix(m.m);
      const fw = winkel(e.q, g.q);
      const fp = abst(e.p, g.p);
      a.winkel.push(fw);
      a.pos.push(fp);
      zeilen.push({ n: m.n, fw, fp, est: e, seiten: m.seiten });
    } else if (m.gezeigt && (ab === 'drehen' || ab === 'kippen')) {
      luecke.push(winkel(quatAusMatrix(m.m).q, g.q));
    } else if (m.gezeigt && ab === 'schieben') {
      lueckeP.push(abst(quatAusMatrix(m.m).p, g.p));
    }
    const namen = WUERFEL[key].seiten;
    m.seiten.forEach((s, i) => { if (s) a.seiten.add(namen[i % namen.length].name); });
    if (m.falsch) falsch++;
  }
  // Zittern im ruhigen Abschnitt (Würfel steht still): Änderung der geschätzten Lage von
  // Messung zu Messung (quadratisches Mittel), nur aufeinanderfolgende Messungen eines Durchlaufs
  const dW = [], dP = [];
  for (let i = 1; i < zeilen.length; i++) {
    const a = zeilen[i - 1], b = zeilen[i];
    const ta = ((a.n / fps) * TEMPO) % DAUER, tb = ((b.n / fps) * TEMPO) % DAUER; // Zeit im Ablauf
    if (b.n <= a.n || b.n - a.n > 6 || ta < 0.8 || tb >= 2.5 || tb < ta) continue;
    dW.push(winkel(a.est.q, b.est.q) ** 2);
    dP.push(abst(a.est.p, b.est.p) ** 2);
  }
  const zitterW = dW.length > 3 ? Math.sqrt(mittel(dW)) : NaN;
  const zitterP = dP.length > 3 ? Math.sqrt(mittel(dP)) : NaN;
  // Sprünge: größte Änderung zwischen zwei Messungen, die nicht durch echte Bewegung erklärt ist
  // Lage: Abweichung der gemessenen Verschiebung von der echten (Kanten) – auch über kurze Lücken
  let maxSprung = 0;
  const spruengeP = [];
  for (let i = 1; i < zeilen.length; i++) {
    const a = zeilen[i - 1], b = zeilen[i];
    if (b.n - a.n > 6 || b.n <= a.n) continue;
    const echt = winkel(gt[a.n].q, gt[b.n].q);
    const gemessen = winkel(a.est.q, b.est.q);
    maxSprung = Math.max(maxSprung, gemessen - echt);
    const dEcht = gt[b.n].p.map((v, j) => v - gt[a.n].p[j]);
    const dGem = b.est.p.map((v, j) => v - a.est.p[j]);
    spruengeP.push(abst(dEcht, dGem));
  }
  // Gezeigtes Modell (auch in Lücken) von Messung zu Messung beim Schieben: ruckt es?
  const ruckP = [];
  for (let i = 1; i < mess.length; i++) {
    const a = mess[i - 1], b = mess[i];
    if (!a.gezeigt || !b.gezeigt || b.n <= a.n || b.n - a.n > 6 || abschnitt(b.n / fps) !== 'schieben') continue;
    const pa = quatAusMatrix(a.m).p, pb = quatAusMatrix(b.m).p;
    const dEcht = gt[b.n].p.map((v, j) => v - gt[a.n].p[j]);
    ruckP.push(abst(pb.map((v, j) => v - pa[j]), dEcht));
  }
  const fremd = lauf.anfragen.filter((u) => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:'));

  console.log(`\n=== Ergebnis: ${WUERFEL[key].name}${HAND ? ' mit Fingern und Unschärfe' : ''}${TEMPO > 1 ? `, ${TEMPO}-faches Tempo` : ''} ${extraParams ? `(${extraParams})` : ''} ===`);
  console.log(`Messungen: ${mess.length} · erste Erkennung bei Bild ${erstErkannt?.n ?? '–'} (${f1((erstErkannt?.n ?? NaN) / fps)} s)`);
  console.log('Abschnitt  erkannt  gezeigt  Winkelfehler Median/90%   Lagefehler Median/90% (Kanten)  Seiten');
  for (const ab of ABSCHNITTE) {
    const a = proAbschnitt[ab];
    if (!a) { console.log(`${ab.padEnd(10)} –`); continue; }
    console.log(`${ab.padEnd(10)} ${((100 * a.sichtbar) / a.gesamt).toFixed(0).padStart(5)} %  ${((100 * a.gezeigt) / a.gesamt).toFixed(0).padStart(5)} %   ${f1(quantil(a.winkel, 0.5)).padStart(6)}° / ${f1(quantil(a.winkel, 0.9)).padStart(5)}°        ${f2(quantil(a.pos, 0.5)).padStart(6)} / ${f2(quantil(a.pos, 0.9)).padStart(5)}           ${[...a.seiten].join(', ')}`);
  }
  console.log(`Zittern in Ruhe (von Bild zu Bild): ${f2(zitterW)}° (Drehung), ${f2(zitterP * 100)} % Kante (Lage)`);
  console.log(`Größter unerklärter Sprung zwischen zwei Messungen: ${f1(maxSprung)}°`);
  console.log(`Größter unerklärter Lagesprung: ${f2(Math.max(0, ...spruengeP))} Kanten (99 %: ${f2(quantil(spruengeP, 0.99))})`);
  console.log(`Gezeigtes Modell in Lücken (Würfel kurz verloren, Drehen/Kippen): ${luecke.length} Messungen, Winkelfehler Median ${f1(quantil(luecke, 0.5))}° / 90 % ${f1(quantil(luecke, 0.9))}°`);
  console.log(`  … beim Schieben: ${lueckeP.length} Messungen, Lagefehler Median ${f2(quantil(lueckeP, 0.5))} / 90 % ${f2(quantil(lueckeP, 0.9))} Kanten`);
  console.log(`Ruckeln beim Schieben (gezeigtes Modell, Abweichung von der echten Bewegung je Messung): Median ${f2(quantil(ruckP, 0.5))} / 90 % ${f2(quantil(ruckP, 0.9))} / größter ${f2(Math.max(0, ...ruckP))} Kanten`);
  const st = lauf.messungen.at(-1)?.st || {};
  console.log(`Seiten verloren: ${JSON.stringify(st.vl || {})} (spur = Punkte nicht wiedergefunden, punkte/passung = Lage passt nicht, steil = Blickwinkel) · wieder aufgenommen ${st.wa ?? 0} · Sprünge übergangen ${st.sp ?? 0}`);
  if (AUTO) console.log(`Automatische Würfelwahl: falscher Würfel in ${falsch} von ${mess.length} Messungen · Würfelwechsel ${st.ww ?? 0}`);
  console.log(`Geladene Adressen: ${new Set(lauf.anfragen).size}, davon fremd: ${fremd.length}`);
  if (fremd.length) console.log('  FREMD:', fremd);
  if (lauf.fehler.length) console.log('Fehler in der Seite:', lauf.fehler.slice(0, 5));
  console.log('Letzte Debug-Anzeige:\n' + (lauf.debug || '').split('\n').map((z) => '  ' + z).join('\n'));

  const bericht = {
    wuerfel: key, params: extraParams, messungen: mess.length,
    ersteErkennungS: (erstErkannt?.n ?? NaN) / fps,
    abschnitte: Object.fromEntries(Object.entries(proAbschnitt).map(([k, a]) => [k, {
      erkanntProzent: (100 * a.sichtbar) / a.gesamt, gezeigtProzent: (100 * a.gezeigt) / a.gesamt, winkelMedian: quantil(a.winkel, 0.5), winkel90: quantil(a.winkel, 0.9), lageMedian: quantil(a.pos, 0.5), seiten: [...a.seiten],
    }])),
    zitternGrad: zitterW, zitternKante: zitterP, maxSprungGrad: maxSprung,
    lueckeMessungen: luecke.length, lueckeMedian: quantil(luecke, 0.5), luecke90: quantil(luecke, 0.9),
    maxLagesprung: Math.max(0, ...spruengeP), lueckeLageMedian: quantil(lueckeP, 0.5), lueckeLage90: quantil(lueckeP, 0.9),
    ruckelnMedian: quantil(ruckP, 0.5), ruckeln90: quantil(ruckP, 0.9), ruckelnMax: Math.max(0, ...ruckP),
    adressen: [...new Set(lauf.anfragen)].map((u) => u.replace(origin, '')), fremd,
    fehler: lauf.fehler, bilder: lauf.bilder,
    einzelwerte: zeilen.map((z) => ({ n: z.n, fw: +z.fw.toFixed(2), fp: +z.fp.toFixed(3), seiten: z.seiten.join('') })),
  };
  writeFileSync(join(TMP, `bericht-${berichtName(key)}.json`), JSON.stringify(bericht, null, 2));
  writeFileSync(join(TMP, `roh-${berichtName(key)}.json`), JSON.stringify(mess));
  return bericht;
}

// ---------------- Ablauf ----------------

const srv = await startServer(ROOT);
try {
  for (const key of wuerfelListe) {
    const { videoPfad, gt } = await erzeugeVideo(key, srv);
    console.log(`• Starte App mit virtueller Kamera („${key}“) …`);
    const lauf = await lasseAppLaufen(key, srv, videoPfad, Number(process.env.TESTDAUER || 45));
    werteAus(key, gt, lauf, srv.url);
  }
} finally {
  await srv.close();
}
