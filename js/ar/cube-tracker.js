// Ganzwürfel-Tracking auf Basis von MindAR.
//
// MindAR erkennt und verfolgt einzelne Bildziele (hier: die 6 Würfelseiten). Daraus
// berechnen wir die Lage des ganzen Würfels. Ablauf je Kamerabild (_loop):
//   1. Erkennung: neue Seiten suchen (MindAR-Merkmalsvergleich); bereits verfolgte Seiten
//      werden dabei zur Gegenprobe mit erkannt.
//   2. Vorhersage: Jede verfolgte Seite wird mit ihrer bisherigen Bewegung ins neue Bild
//      fortgeschrieben (MindAR sucht Punkte nur ±10 Pixel um die erwartete Stelle).
//      Bei mehreren Seiten: die Kombination der Kipp-Lösungen wählen, die zur Würfelform passt.
//   3. Verfolgen: MindAR sucht die Merkmalspunkte jeder Seite im neuen Bild.
//   4. Einpassen (eigene robuste Lageschätzung, pose-refine.js): mehrere Seiten gemeinsam als
//      ganzer Würfel, eine einzelne Seite zusätzlich gespiegelt (Kipp-Mehrdeutigkeit).
//   5. Gegenprobe: Weicht die Erkennung ab und passen dort deutlich mehr Punkte, gilt sie.
//   6. Seiten mit zu wenig passenden Punkten oder zu steilem Blickwinkel loslassen.
//      Wiederaufnahme: Weitere sichtbare Seiten werden direkt aus der bekannten Würfellage
//      verfolgt (ohne langsame Erkennung) – auch kurz nachdem der Würfel verloren ging,
//      z. B. weil Finger ihn verdeckt haben.
//   7. Fusion (_fuse): Jede Seite liefert eine Würfellage (über die feste Transformation
//      „Seite → Würfelmittelpunkt“ aus dem Faltnetz). Diese werden gewichtet gemittelt
//      (frontal sichtbare und gut passende Seiten zählen mehr) oder die beste genommen.
//      Teilweise verdeckte Seiten zählen nur, solange sie zur bisherigen Lage passen.
//      Geht der Würfel kurz verloren, bewegt sich das Modell mit abklingender Geschwindigkeit
//      weiter (statt stehen zu bleiben und dann hinterherzuspringen);
//      kleine Sprünge beim Seitenwechsel werden sanft abgebaut, ein One-Euro-Filter glättet.
//
// Mehrere Würfel (automatische Wahl): Die Erkennungsdaten aller Würfel werden zu einer Liste
// von Bildzielen verbunden (verbindeErkennungsdaten). Gesucht wird nach den Seiten aller Würfel;
// sobald eine Seite erkannt ist, gilt ihr Würfel als „aktiv“ und nur noch dessen Seiten werden
// verfolgt und gesucht. Erst wenn er eine Weile (wiederaufnahmeMs) nicht mehr zu sehen war,
// kommen wieder alle Würfel in Frage.
//
// Statt MindARs eigener Verarbeitungsschleife nutzen wir eine eigene Schleife über die
// Bausteine des MindAR-Controllers. Vorteile: Verarbeitung nur bei neuem Kamerabild
// (spart Akku), Erkennung neuer Seiten nur jedes n-te Bild, Messwerte für den Debug-Modus.
// Genutzte Interna von MindAR 1.2.5 (bei einem Update prüfen): inputLoader.loadInput,
// _detectAndMatch, tracker.track, tracker.trackingKeyframeList, _glModelViewMatrix,
// projectionTransform, markerDimensions, dummyRun.

import * as THREE from '../../vendor/three/three.bundle.min.js';
import { Controller } from '../../vendor/mind-ar/mindar-image.prod.js';
import { foldCube } from './cube-geometry.js';
import { OneEuroVec } from './one-euro.js';
import { verfeinereLage } from './pose-refine.js';

const { Matrix4, Vector3, Quaternion } = THREE;
const IDENT_Q = new Quaternion();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const winkelGrad = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180) / Math.PI;

/** Drehgeschwindigkeit (rad/s, als Vektor) von q1 nach q2 in dt Sekunden */
function drehgeschwindigkeit(q1, q2, dt) {
  const d = q2.clone().multiply(q1.clone().invert()).normalize();
  if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
  const s = Math.sqrt(Math.max(0, 1 - d.w * d.w));
  if (s < 1e-6 || !(dt > 0)) return new Vector3();
  const winkel = 2 * Math.acos(Math.min(1, d.w));
  return new Vector3(d.x / s, d.y / s, d.z / s).multiplyScalar(winkel / dt);
}

/** q um die Drehgeschwindigkeit w (rad/s) für dt Sekunden weiterdrehen */
function dreheUm(q, w, dt) {
  const l = w.length();
  if (l < 1e-6) return q.clone();
  return new Quaternion().setFromAxisAngle(w.clone().divideScalar(l), Math.min(l * dt, Math.PI / 4)).multiply(q).normalize();
}

/**
 * Umkehrung von MindARs _glModelViewMatrix: OpenGL-Weltmatrix → Modelview-Transform (3×4).
 * W = C · mvt · D mit C = diag(1,−1,−1), D = [[1,0,0,0],[0,−1,0,h],[0,0,−1,0],[0,0,0,1]]
 * ⇒ mvt = C · W · D (C und D sind ihre eigenen Inversen).
 */
function mvtAusGl(W, h) {
  const C = new Matrix4().makeScale(1, -1, -1);
  const D = new Matrix4().set(1, 0, 0, 0, 0, -1, 0, h, 0, 0, -1, 0, 0, 0, 0, 1);
  const m = C.multiply(W).multiply(D).elements;
  return [0, 1, 2].map((r) => [m[r], m[4 + r], m[8 + r], m[12 + r]]);
}

/** Modelview-Transform (3×4) ↔ Matrix4 */
const m4AusMvt = (m) => new Matrix4().set(...m[0], ...m[1], ...m[2], 0, 0, 0, 1);
function mvtAusM4(M) {
  const a = M.elements;
  return [0, 1, 2].map((r) => [a[r], a[4 + r], a[8 + r], a[12 + r]]);
}

/**
 * Mehrere .mind-Dateien zu einer verbinden, damit MindAR die Seiten aller Würfel kennt.
 * Eine .mind-Datei ist MessagePack: {v: Version, dataList: [Bildziel, …]} – genau diese beiden
 * Einträge in dieser Reihenfolge, die Liste also am Schluss. Verbunden wird ohne Entpacken:
 * Kopf der ersten Datei, neue Länge der Liste, dann die Bildziele aller Dateien hintereinander.
 * @param {Uint8Array[]} teile
 * @returns {ArrayBuffer}
 */
export function verbindeErkennungsdaten(teile) {
  // 0x82: Tabelle mit 2 Einträgen · 0xa1 'v' · (Version) · 0xa8 'dataList'
  const kopf = [0x82, 0xa1, 0x76, null, 0xa8, ...[...'dataList'].map((c) => c.charCodeAt(0))];
  let anzahl = 0;
  const listen = teile.map((b, k) => {
    if (kopf.some((x, j) => x !== null && b[j] !== x) || b[3] !== teile[0][3]) {
      throw new Error(`Die Erkennungsdaten Nr. ${k + 1} haben ein unbekanntes Format.`);
    }
    let p = kopf.length;
    if ((b[p] & 0xf0) === 0x90) { anzahl += b[p] & 0x0f; p += 1; } // kurze Liste (bis 15)
    else if (b[p] === 0xdc) { anzahl += (b[p + 1] << 8) | b[p + 2]; p += 3; } // Liste bis 65535
    else throw new Error(`Die Erkennungsdaten Nr. ${k + 1} haben ein unbekanntes Format.`);
    return b.subarray(p);
  });
  const laenge = anzahl < 16 ? [0x90 | anzahl] : [0xdc, anzahl >> 8, anzahl & 0xff];
  const neu = new Uint8Array(kopf.length + laenge.length + listen.reduce((n, l) => n + l.length, 0));
  neu.set(teile[0].subarray(0, kopf.length), 0);
  neu.set(laenge, kopf.length);
  let p = kopf.length + laenge.length;
  for (const l of listen) { neu.set(l, p); p += l.length; }
  return neu.buffer;
}

function neueSeite() {
  return {
    tracking: false, // MindAR verfolgt diese Seite gerade
    mvt: null, // Modelview-Transform von MindAR
    count: 0, // Anzahl erfolgreich verfolgter Bilder in Folge
    usableSince: null, // seit wann die Seite zur Lage beiträgt (für sanftes Einblenden)
    quality: 0, // Anteil gut verfolgter Punkte (0–1)
    cos: 0, // wie frontal die Seite zur Kamera steht (1 = frontal)
    weight: 0, // Gewicht in der Mittelung
    used: false,
    hist: [], // die letzten beiden Lagen {M, t} für die Bewegungsvorhersage
  };
}

class Mittel {
  constructor(n = 30) { this.n = n; this.v = []; }
  add(x) { this.v.push(x); if (this.v.length > this.n) this.v.shift(); }
  get wert() { return this.v.length ? this.v.reduce((a, b) => a + b, 0) / this.v.length : 0; }
}

export class CubeTracker {
  /**
   * @param {{video: HTMLVideoElement, cubes: object[], options: object}} p
   *   cubes   – Würfeldefinitionen aus config.js (ziel oder daten, seiten, basis, abdeckung); bei mehreren
   *             wird automatisch der erkannte Würfel genommen
   *   options – CONFIG.ar (ggf. durch URL-Parameter überschrieben)
   */
  constructor({ video, cubes, options }) {
    this.video = video;
    this.cubes = cubes;
    this.opt = { ...options };
    // Seiten aller Würfel hintereinander; wuerfelVon[i] = Würfel (Index in cubes) der Seite i
    this.faces = cubes.flatMap((c) => foldCube(c));
    this.wuerfelVon = cubes.flatMap((c, k) => c.seiten.map(() => k));
    this.aktiverWuerfel = -1; // zuletzt erkannter Würfel (-1: noch keiner)
    this.buffer = null;
    this.controllers = new Map();
    this.running = false;
    this.gen = 0;
    this.frameNo = 0;
    this.seiten = this.faces.map(() => neueSeite());

    const f = this.opt.filter;
    this.posFilter = new OneEuroVec({ minCutoff: f.minCutoff, beta: f.beta, dCutoff: f.dCutoff });
    this.rotFilter = new OneEuroVec({ minCutoff: f.minCutoff, beta: f.betaRot ?? f.beta, dCutoff: f.dCutoff });
    this.offP = new Vector3();
    this.offQ = new Quaternion();
    this.prevOut = null;
    this.prevRaw = null;
    this.offMs = undefined;
    this.prevSet = '';
    this.besteSeite = -1;
    this.lastFuse = 0;
    this.lastFilteredQ = null;

    /** Ergebnis für die Darstellung */
    this.output = {
      hasPose: false, // es gab schon einmal eine Lage
      visible: false, // im letzten verarbeiteten Bild erkannt
      matrix: new Matrix4(), // Würfel (Kante 1, Mitte 0) → Kamera
      lastSeen: -Infinity, // performance.now() der letzten Erkennung
      tempoGrad: 0, // Drehgeschwindigkeit (Grad/s) beim letzten Erkennen
      tempoKanten: 0, // Geschwindigkeit (Würfelkanten/s) beim letzten Erkennen
      lostSince: null,
    };

    /** Messwerte für den Debug-Modus */
    this.stats = {
      procW: 0, procH: 0, f: 0,
      verarbeitungFps: 0,
      schleifeMs: new Mittel(), ladenMs: new Mittel(), erkennungMs: new Mittel(), verfolgungMs: new Mittel(), einpassenMs: new Mittel(),
      abweichungGrad: 0, abweichungKante: 0, maxAbweichungGrad: 0,
      seitenwechsel: 0,
      bildzeiten: [],
    };
    this.onStatus = () => {};
    this.onBild = null; // wird mit jedem verarbeiteten Kamerabild aufgerufen (vor der Erkennung)
    this.onLage = null; // … und wenn die Lage für dieses Bild fertig ist
  }

  /** Erkennungsdaten laden (einmal) */
  async load() {
    if (this.buffer) return;
    const teile = await Promise.all(this.cubes.map(async (c) => {
      if (c.daten) return c.daten; // weiterer Würfel vom Gerät
      const res = await fetch(c.ziel);
      if (!res.ok) throw new Error(`Erkennungsdaten fehlen (${c.ziel}, HTTP ${res.status})`);
      return new Uint8Array(await res.arrayBuffer());
    }));
    this.buffer = teile.length === 1 && !this.cubes[0].daten ? teile[0].buffer : verbindeErkennungsdaten(teile);
  }

  /**
   * Größe des Bildes, das an die Erkennung geht: kurze Seite = verarbeitungKurzeSeite, lange Seite
   * höchstens 4/3 davon. Ein Breitbild (16:9) wird also nicht größer gerechnet als ein 4:3-Bild
   * gleicher Breite – gleiche Reichweite, weniger Rechenzeit.
   */
  procSize(vw, vh) {
    const kurz = Math.min(vw, vh), lang = Math.max(vw, vh);
    const ziel = Math.min(this.opt.verarbeitungKurzeSeite, kurz);
    const s = Math.min(ziel / kurz, (ziel * 4) / 3 / lang);
    return [Math.round(vw * s), Math.round(vh * s)];
  }

  /** MindAR-Controller für die aktuelle Kameraauflösung (Hoch-/Querformat werden zwischengespeichert) */
  _controllerFor(vw, vh) {
    const [pw, ph] = this.procSize(vw, vh);
    const key = `${pw}x${ph}`;
    let e = this.controllers.get(key);
    if (e) return e;

    const ctrl = new Controller({
      inputWidth: pw,
      inputHeight: ph,
      maxTrack: 6,
      warmupTolerance: 0,
      missTolerance: 0,
      filterMinCF: 1e6, // MindAR-eigene Glättung aus – wir glätten am ganzen Würfel
      filterBeta: 0,
    });
    // Kameramodell: Sichtfeld über die lange Bildseite (statt MindARs fester 45° über die Höhe),
    // damit Hoch- und Querformat dieselbe Kamera beschreiben.
    const fovLang = (this.opt.sichtfeldLangeSeite * Math.PI) / 180;
    const f = Math.max(pw, ph) / 2 / Math.tan(fovLang / 2);
    ctrl.projectionTransform = [[f, 0, pw / 2], [0, f, ph / 2], [0, 0, 1]];
    ctrl.addImageTargetsFromBuffer(this.buffer);

    const dims = ctrl.markerDimensions;
    if (dims.length !== this.faces.length) {
      throw new Error(`Die Erkennungsdaten enthalten ${dims.length} Bilder, erwartet werden ${this.faces.length}.`);
    }
    // Würfel-Koordinaten → Markerkoordinaten (MindAR/OpenGL) je Seite
    const cubeToMarker = this.faces.map((face, i) => {
      const [w, h] = dims[i];
      const post = new Matrix4().compose(new Vector3(w / 2, h / 2, 0), new Quaternion(), new Vector3(w, w, w));
      const ab = this.cubes[this.wuerfelVon[i]].abdeckung;
      const s = new Matrix4().makeScale(1 / ab, 1 / ab, 1 / ab);
      const r = new Matrix4().makeBasis(new Vector3(...face.right), new Vector3(...face.up), new Vector3(...face.normal));
      const faceFromCube = r.clone().transpose().setPosition(0, 0, -0.5);
      return post.multiply(s).multiply(faceFromCube);
    });

    e = {
      key, ctrl, pw, ph, f, dims, cubeToMarker,
      trackTotal: ctrl.tracker.trackingKeyframeList.map((k) => k.points.length),
      warm: false,
    };
    this.controllers.set(key, e);
    return e;
  }

  /** Bereitet die Erkennung für die aktuelle Kameraauflösung vor (GPU-Programme übersetzen). */
  prepare() {
    const v = this.video;
    if (!v.videoWidth) return null;
    const e = this._controllerFor(v.videoWidth, v.videoHeight);
    v.width = e.pw; // MindAR liest Breite/Höhe des Eingabebildes aus diesen Attributen
    v.height = e.ph;
    if (!e.warm) {
      e.ctrl.dummyRun(v);
      e.warm = true;
    }
    Object.assign(this.stats, { procW: e.pw, procH: e.ph, f: e.f });
    return e;
  }

  start() {
    if (this.running) return;
    this.running = true;
    const gen = ++this.gen;
    this._loop(gen).catch((err) => {
      console.error(err);
      this.running = false;
      this.onStatus({ fehler: err });
    });
  }

  stop() {
    this.running = false;
    this.gen++;
  }

  /** Alle verfolgten Seiten vergessen (z. B. nach Formatwechsel) */
  resetTracking() {
    this.seiten.forEach((s) => Object.assign(s, neueSeite()));
    this.letzteLage = null;
    this._resetFilter();
  }

  _resetFilter() {
    this.posFilter.reset();
    this.rotFilter.reset();
    this.offP.set(0, 0, 0);
    this.offQ.identity();
    this.prevOut = null;
    this.prevRaw = null;
    this.offMs = undefined;
    this.prevSet = '';
    this.besteSeite = -1;
    this.lastFilteredQ = null;
    this.sprungBilder = 0;
    this.letzteAusgabe = null;
  }

  dispose() {
    this.stop();
    for (const e of this.controllers.values()) {
      try { e.ctrl.dispose(); } catch { /* egal */ }
    }
    this.controllers.clear();
  }

  _nextFrame() {
    const v = this.video;
    return new Promise((ok) => {
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback((t) => ok(t));
      else requestAnimationFrame((t) => ok(t));
    });
  }

  async _loop(gen) {
    let letzterKey = '';
    let zaehler = 0;
    let fpsStart = performance.now();
    while (this.running && gen === this.gen) {
      const tBild = await this._nextFrame(); // Zeitpunkt des Kamerabildes
      if (!this.running || gen !== this.gen) break;
      const v = this.video;
      if (v.readyState < 2 || !v.videoWidth) continue;

      const t0 = performance.now();
      const e = this.prepare();
      if (!e) continue;
      if (e.key !== letzterKey) {
        if (letzterKey) this.resetTracking(); // Format gewechselt
        letzterKey = e.key;
      }
      const ctrl = e.ctrl;
      this.trackTotal = e.trackTotal;
      this.frameNo++;

      const inputT = ctrl.inputLoader.loadInput(v);
      this.onBild?.(); // Darstellung übernimmt genau dieses Kamerabild (synchrones Zeichnen)
      const t1 = performance.now();
      try {
        // 1) neue Seiten suchen – und zur Kontrolle bereits verfolgte Seiten neu erkennen.
        //    Die Erkennung prüft die Seiten der Reihe nach und hört beim ersten Treffer auf:
        //    neue Seiten stehen deshalb vorn, verfolgte Seiten (Gegenprobe) hinten.
        const nTracking = this.seiten.reduce((n, s) => n + (s.tracking ? 1 : 0), 0);
        const nMax = clamp(this.opt.maxTrack | 0, 1, 6);
        const jedesNte = Math.max(1, this.opt.erkennungJedesNteBild);
        const pruefNte = Math.max(1, this.opt.pruefenJedesNteBild ?? 4);
        const kandidaten = [];
        if (nTracking < nMax && (nTracking === 0 || this.frameNo % jedesNte === 0)) {
          kandidaten.push(...this._suchSeiten(nTracking, tBild));
        }
        if (nTracking > 0 && this.opt.gegenprobe !== false && (kandidaten.length || this.frameNo % pruefNte === 0)) {
          this.seiten.forEach((s, i) => { if (s.tracking) kandidaten.push(i); });
        }
        if (kandidaten.length) {
          // MindARs Erkennung sucht in jedem Bild nur in einem 256er-Ausschnitt, der über die
          // Bildmitte wandert. Ist der Würfel gerade erst verloren gegangen, dort suchen, wo er
          // inzwischen sein müsste.
          const ziel = nTracking === 0 ? this._zielImBild(e, tBild) : null;
          const { targetIndex, modelViewTransform } = ziel
            ? await this._erkenneBei(e, inputT, kandidaten, ziel.u, ziel.v)
            : await ctrl._detectAndMatch(inputT, kandidaten);
          if (gen !== this.gen) break;
          if (targetIndex !== -1) {
            const s = this.seiten[targetIndex];
            if (!s.tracking) {
              this._wuerfelErkannt(this.wuerfelVon[targetIndex]);
              // Lagen von vor dem Verlust behalten (für die Vorhersage): Bei schnellem Verschieben
              // ist der Würfel im nächsten Bild sonst schon außerhalb des Suchbereichs.
              const alt = s.hist;
              Object.assign(s, neueSeite(), { tracking: true, mvt: modelViewTransform, frisch: true });
              if (alt.length && tBild - alt[alt.length - 1].t < 250) s.hist = alt;
            }
            else s.erkanntMvt = modelViewTransform; // Gegenprobe, wird beim Verfolgen bewertet
          }
        }
        const t2 = performance.now();

        // 2) Bewegung vorhersagen; bei mehreren Seiten Kipp-Mehrdeutigkeit über die Würfelform
        //    auflösen (siehe _gekippt)
        this._vorhersagen(e, tBild);
        this._waehleKippung(e);

        // 3) verfolgte Seiten im neuen Bild suchen (Punktzuordnungen je Seite)
        const spuren = [], verloren = [];
        for (let i = 0; i < this.seiten.length; i++) {
          const s = this.seiten[i];
          if (!s.tracking) continue;
          const r = this._spur(e, inputT, s.mvt, i);
          if (r.worldCoords.length >= 4) spuren.push({ i, r });
          else verloren.push(i);
        }
        // Bei schnellem Verschieben läuft der Würfel aus dem kleinen Suchbereich der Verfolgung:
        // im selben Bild rund um die erwartete Stelle neu erkennen und lückenlos weiterverfolgen.
        if (verloren.length && this.opt.sofortSuchen !== false) {
          const haupt = verloren.reduce((a, b) => (this.seiten[b].weight > this.seiten[a].weight ? b : a));
          const m = this._bildMitte(e, this.seiten[haupt].mvt, haupt);
          if (m) {
            const { targetIndex, modelViewTransform } = await this._erkenneBei(e, inputT, verloren, m.u, m.v);
            if (gen !== this.gen) break;
            if (targetIndex !== -1) {
              const r = this._spur(e, inputT, modelViewTransform, targetIndex);
              if (r.worldCoords.length >= 4) {
                this.seiten[targetIndex].mvt = modelViewTransform;
                spuren.push({ i: targetIndex, r });
                verloren.splice(verloren.indexOf(targetIndex), 1);
                this.stats.sofortGefunden = (this.stats.sofortGefunden || 0) + 1;
              }
            }
          }
        }
        for (const i of verloren) { this._verliere(i); this._zaehleVerlust('spur'); }

        // 4) Lage nachführen: bei mehreren Seiten gemeinsam (ganzer Würfel), sonst je Seite.
        //    Eine einzelne Seite wird zusätzlich gespiegelt eingepasst (Kipp-Mehrdeutigkeit).
        let gemeinsam = false;
        const tE = performance.now();
        if (spuren.length >= 2 && this.opt.gemeinsamVerfolgen !== false) {
          gemeinsam = this._gemeinsamVerfeinern(e, spuren);
        }
        if (!gemeinsam) {
          for (const sp of spuren) this._einzelnVerfeinern(e, sp, spuren.length === 1);
        }
        if (spuren.length) this.stats.einpassenMs.add(performance.now() - tE);
        if (gen !== this.gen) break;
        this.stats.gemeinsam = gemeinsam;

        // 5) Gegenprobe: neu erkannte Lage einer verfolgten Seite bewerten
        for (const sp of spuren) {
          const s = this.seiten[sp.i];
          if (s.tracking && s.erkanntMvt) this._gegenprobe(e, sp.i, inputT);
          s.erkanntMvt = null;
          if (gen !== this.gen) break;
        }
        if (gen !== this.gen) break;

        // 6) Seiten mit zu wenig passenden Punkten loslassen
        for (const sp of spuren) {
          const s = this.seiten[sp.i];
          if (!s.tracking) continue;
          if (s.punkte < (this.opt.minPunkte ?? 6) || s.passung < (this.opt.minPassung ?? 0.5)) {
            this._zaehleVerlust(s.punkte < (this.opt.minPunkte ?? 6) ? 'punkte' : 'passung');
            this._verliere(sp.i);
            this.stats.verworfen = (this.stats.verworfen || 0) + 1;
          }
        }
        this._steileSeitenAbgeben(e);

        // 7) weitere sichtbare Seiten aus der Würfellage aufnehmen
        this._wiederaufnehmen(e, inputT, tBild);
        const t3 = performance.now();

        this._fuse(e, t3, tBild);
        this._merkeVerlauf(e, tBild);
        this.onLage?.(); // Lage zu diesem Kamerabild ist fertig

        this.stats.ladenMs.add(t1 - t0);
        this.stats.erkennungMs.add(t2 - t1);
        this.stats.verfolgungMs.add(t3 - t2);
        this.stats.schleifeMs.add(t3 - t0);
      } finally {
        inputT.dispose();
      }

      zaehler++;
      const jetzt = performance.now();
      if (jetzt - fpsStart > 1000) {
        this.stats.verarbeitungFps = (zaehler * 1000) / (jetzt - fpsStart);
        zaehler = 0;
        fpsStart = jetzt;
      }
    }
  }

  /** Merkmalspunkte einer Seite im Bild suchen (MindAR: nur ±10 Pixel um die erwartete Stelle) */
  _spur(e, inputT, mvt, i) {
    return e.ctrl.tracker.track(inputT, mvt, i);
  }

  /** Mitte einer Seite im Verarbeitungsbild (Pixel) */
  _bildMitte(e, mvt, i) {
    const P = e.ctrl.projectionTransform, m = mvt;
    const [w, h] = e.dims[i];
    const X = m[0][0] * w / 2 + m[0][1] * h / 2 + m[0][3];
    const Y = m[1][0] * w / 2 + m[1][1] * h / 2 + m[1][3];
    const Z = m[2][0] * w / 2 + m[2][1] * h / 2 + m[2][3];
    if (!(Z > 0)) return null;
    const u = (P[0][0] * X + P[0][1] * Y + P[0][2] * Z) / Z;
    const v = (P[1][0] * X + P[1][1] * Y + P[1][2] * Z) / Z;
    return Number.isFinite(u) && Number.isFinite(v) ? { u, v } : null;
  }

  /** Erkennung in einem Ausschnitt um (u, v) statt im wandernden Ausschnitt von MindAR */
  async _erkenneBei(e, inputT, kandidaten, u, v) {
    const cd = e.ctrl.cropDetector, cs = cd.cropSize;
    const x = clamp(Math.round(u - cs / 2), 0, Math.max(0, e.pw - cs - 1));
    const y = clamp(Math.round(v - cs / 2), 0, Math.max(0, e.ph - cs - 1));
    const { featurePoints } = cd._detect(inputT, x, y);
    this.stats.gezielteSuchen = (this.stats.gezielteSuchen || 0) + 1;
    return e.ctrl._workerMatch(featurePoints, kandidaten);
  }

  /** Wo der gerade verlorene Würfel jetzt im Bild sein müsste (Mitte der zuletzt besten Seite) */
  _zielImBild(e, t) {
    const L = this.letzteLage;
    if (!L || t - L.t > (this.opt.wiederaufnahmeMs ?? 1000) || this.opt.sofortSuchen === false) return null;
    const B = this._bewegungSeitAusgabe(t);
    const M = B ? B.multiply(L.M.clone()) : L.M;
    return this._bildMitte(e, mvtAusM4(M), L.a);
  }

  /**
   * Welche Seiten die Erkennung suchen soll: alle noch nicht verfolgten. Bei mehreren Würfeln nur
   * die des aktiven, solange er verfolgt wird oder eben erst verloren ging – sonst die aller
   * Würfel, die des zuletzt erkannten zuerst (die Erkennung nimmt den ersten Treffer).
   */
  _suchSeiten(nTracking, t) {
    const frei = [];
    this.seiten.forEach((s, i) => { if (!s.tracking) frei.push(i); });
    const k = this.aktiverWuerfel;
    if (this.cubes.length === 1 || k < 0) return frei;
    const eigene = frei.filter((i) => this.wuerfelVon[i] === k);
    const ebenNoch = this.letzteLage && t - this.letzteLage.t <= (this.opt.wiederaufnahmeMs ?? 1000);
    if (nTracking > 0 || ebenNoch) return eigene;
    return [...eigene, ...frei.filter((i) => this.wuerfelVon[i] !== k)];
  }

  /** Eine Seite von Würfel k wurde neu erkannt. Ist es ein anderer Würfel als bisher: neu anfangen. */
  _wuerfelErkannt(k) {
    if (k === this.aktiverWuerfel) return;
    if (this.aktiverWuerfel >= 0) {
      // Lage, Verlauf und Glättung gehören zum alten Würfel (er wird gerade nicht verfolgt)
      this.seiten.forEach((s) => { s.hist = []; });
      this.letzteLage = null;
      this._resetFilter();
      this.stats.wuerfelwechsel = (this.stats.wuerfelwechsel || 0) + 1;
    }
    this.aktiverWuerfel = k;
  }

  /** Name des zuletzt erkannten Würfels (für die Debug-Anzeige) */
  get wuerfelName() {
    return this.cubes[this.aktiverWuerfel]?.name ?? null;
  }

  _verliere(i) {
    Object.assign(this.seiten[i], neueSeite(), { hist: this.seiten[i].hist }); // Verlauf bleibt für die Vorhersage
  }

  /** Gründe, warum Seiten verloren gehen (für Debug-Anzeige und Tests) */
  _zaehleVerlust(grund) {
    this.stats.verluste ??= { spur: 0, punkte: 0, passung: 0, steil: 0 };
    this.stats.verluste[grund]++;
  }

  /**
   * Wie gut passt eine Lage (mvt) zu den verfolgten Bildpunkten r einer Seite?
   * gut = Zahl der Punkte mit weniger als passungPx Abstand, mittel = deren mittlerer Abstand.
   */
  _passung(e, mvt, r) {
    const P = e.ctrl.projectionTransform;
    const m = mvt;
    const grenze = (this.opt.passungPx ?? 3) * (Math.min(e.pw, e.ph) / 720);
    let gut = 0, summe = 0;
    const n = r.worldCoords.length;
    for (let k = 0; k < n; k++) {
      const w = r.worldCoords[k];
      const z = w.z || 0;
      const X = m[0][0] * w.x + m[0][1] * w.y + m[0][2] * z + m[0][3];
      const Y = m[1][0] * w.x + m[1][1] * w.y + m[1][2] * z + m[1][3];
      const Z = m[2][0] * w.x + m[2][1] * w.y + m[2][2] * z + m[2][3];
      if (Z <= 0) continue;
      const u = (P[0][0] * X + P[0][1] * Y + P[0][2] * Z) / Z;
      const v = (P[1][0] * X + P[1][1] * Y + P[1][2] * Z) / Z;
      const d = Math.hypot(u - r.screenCoords[k].x, v - r.screenCoords[k].y);
      if (d < grenze) { gut++; summe += d; }
    }
    return { gut, n, mittel: gut ? summe / gut : Infinity };
  }

  _setzePassung(i, f, e) {
    const s = this.seiten[i];
    s.punkte = f.gut;
    s.passung = f.n ? f.gut / f.n : 0;
    s.fehlerPx = f.mittel;
    s.quality = f.gut / (e.trackTotal[i] || 1);
  }

  /** Eine Seite für sich einpassen; optional auch die gespiegelte (gekippte) Lösung prüfen. */
  _einzelnVerfeinern(e, sp, mitKippe) {
    const { i, r } = sp;
    const s = this.seiten[i];
    const K = e.ctrl.projectionTransform;
    let best = verfeinereLage(K, s.mvt, r.worldCoords, r.screenCoords);
    if (mitKippe && this.opt.kippPruefen !== false) {
      const W2 = this._gekippt(e, i, new Matrix4().fromArray(e.ctrl._glModelViewMatrix(s.mvt, i)));
      if (W2) {
        const alt = verfeinereLage(K, mvtAusGl(W2, e.dims[i][1]), r.worldCoords, r.screenCoords);
        // Wechsel nur, wenn die gespiegelte Lösung deutlich besser passt (sonst Flackern).
        // (Einzelne falsche Wechsel bei wenigen Punkten fängt die Sprungsperre in _fuse ab.)
        if (alt && (!best || alt.kosten < 0.8 * best.kosten - 0.005)) {
          if (best) this.stats.kippKorrekturen = (this.stats.kippKorrekturen || 0) + 1;
          best = alt;
          s.hist = [];
        }
      }
    }
    if (!best) { this._verliere(i); return; }
    s.mvt = best.mvt;
    s.count++;
    this._setzePassung(i, this._passung(e, best.mvt, r), e);
  }

  /**
   * Gegenprobe: Eine bereits verfolgte Seite wurde in diesem Bild auch neu erkannt.
   * Weicht die Erkennung deutlich ab, wird auch von dort aus verfolgt und eingepasst;
   * gewinnt die Lage, zu der mehr Bildpunkte besser passen. So werden falsche
   * Kipp-Lösungen und abgerutschte Verfolgungen korrigiert.
   */
  _gegenprobe(e, i, inputT) {
    const s = this.seiten[i];
    const mvtNeu = s.erkanntMvt;
    const qa = new Quaternion().setFromRotationMatrix(new Matrix4().fromArray(e.ctrl._glModelViewMatrix(s.mvt, i)));
    const qn = new Quaternion().setFromRotationMatrix(new Matrix4().fromArray(e.ctrl._glModelViewMatrix(mvtNeu, i)));
    const abw = winkelGrad(qa, qn);
    s.gegenprobeGrad = abw;
    this.stats.gegenproben = (this.stats.gegenproben || 0) + 1;
    if (abw < (this.opt.gegenprobeGrad ?? 8)) return;
    const r = this._spur(e, inputT, mvtNeu, i);
    if (r.worldCoords.length < 4) return;
    const neu = verfeinereLage(e.ctrl.projectionTransform, mvtNeu, r.worldCoords, r.screenCoords);
    if (!neu) return;
    const m = neu.mvt;
    const f = this._passung(e, m, r);
    // Nur bei deutlich mehr passenden Punkten wechseln. (Der mittlere Fehler taugt hier nicht
    // als Maß: Beide Lagen wurden mit verschiedenen Punkten eingepasst, und die Erkennung
    // schwankt bei kleinen, fast frontalen Seiten um bis zu 60°.)
    const gutJetzt = s.punkte ?? 0;
    if (f.gut >= gutJetzt + Math.max(3, 0.2 * gutJetzt)) {
      s.mvt = m;
      s.hist = []; // Sprung, keine Bewegung
      this._setzePassung(i, f, e);
      this.stats.korrekturen = (this.stats.korrekturen || 0) + 1;
      this.prevSet = ''; // wie ein Seitenwechsel: Sprung sanft abbauen
    }
  }

  /** Würfellage (Kamera ← Würfel) aus der Lage einer Seite */
  _kandidat(e, i, W, gekippt) {
    const M = new Matrix4().multiplyMatrices(W, e.cubeToMarker[i]);
    const p = new Vector3(), q = new Quaternion(), sc = new Vector3();
    M.decompose(p, q, sc);
    // Wie frontal ist die Seite? Normale der Seite gegen Blickrichtung zur Seitenmitte
    const n = new Vector3().setFromMatrixColumn(W, 2).normalize();
    const c = new Vector3(e.dims[i][0] / 2, e.dims[i][1] / 2, 0).applyMatrix4(W).normalize().negate();
    return { W, p, q, k: sc.x, cos: clamp(n.dot(c), 0, 1), gekippt };
  }

  /**
   * Kipp-Mehrdeutigkeit ebener Bildziele: Ist eine Seite klein im Bild, sieht sie um +θ
   * gekippt fast genauso aus wie um −θ gekippt (Drehung um eine Achse quer zur Blickrichtung).
   * MindAR landet manchmal in der falschen Lösung und bleibt beim Verfolgen dort.
   * Liefert die gespiegelte Alternative (gleiche Seitenmitte) oder null, wenn die Seite
   * fast frontal ist (dann sind beide Lösungen praktisch gleich).
   */
  _gekippt(e, i, W) {
    const [w, h] = e.dims[i];
    const c = new Vector3(w / 2, h / 2, 0).applyMatrix4(W);
    const zurKamera = c.clone().normalize().negate();
    const n = new Vector3().setFromMatrixColumn(W, 2).normalize();
    const theta = n.angleTo(zurKamera);
    if (theta < (6 * Math.PI) / 180 || theta > (85 * Math.PI) / 180) return null;
    const achse = new Vector3().crossVectors(zurKamera, n).normalize();
    const R = new Matrix4().makeRotationAxis(achse, -2 * theta);
    return new Matrix4().makeTranslation(c.x, c.y, c.z).multiply(R)
      .multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z)).multiply(W);
  }

  /**
   * Vor dem Verfolgen (nur bei mehreren Seiten): Für jede Seite gibt es die bisherige Lage und
   * ihre gekippte Alternative. Gewählt wird die Kombination, bei der alle Seiten denselben
   * Würfel beschreiben. (Bei nur einer Seite entscheidet _einzelnVerfeinern über die Passung.)
   */
  _waehleKippung(e) {
    const kand = [];
    for (let i = 0; i < this.seiten.length; i++) {
      const s = this.seiten[i];
      if (!s.tracking) continue;
      const W = new Matrix4().fromArray(e.ctrl._glModelViewMatrix(s.mvt, i));
      const optionen = [this._kandidat(e, i, W, false)];
      const W2 = this._gekippt(e, i, W);
      if (W2) optionen.push(this._kandidat(e, i, W2, true));
      kand.push({ i, s, optionen, wahl: optionen[0] });
    }
    const STRAFE = 4; // Grad: im Zweifel die ursprüngliche Lösung behalten
    if (kand.length >= 2) {
      let beste = null;
      const kombi = (idx, gewaehlt) => {
        if (idx === kand.length) {
          let kosten = 0;
          for (let a = 0; a < gewaehlt.length; a++) {
            kosten += gewaehlt[a].gekippt ? STRAFE : 0;
            for (let b = a + 1; b < gewaehlt.length; b++) kosten += winkelGrad(gewaehlt[a].q, gewaehlt[b].q);
          }
          if (!beste || kosten < beste.kosten) beste = { kosten, gewaehlt: [...gewaehlt] };
          return;
        }
        for (const o of kand[idx].optionen) { gewaehlt.push(o); kombi(idx + 1, gewaehlt); gewaehlt.pop(); }
      };
      kombi(0, []);
      kand.forEach((k, j) => { k.wahl = beste.gewaehlt[j]; });
      // Abweichung zwischen den Seiten vor dem gemeinsamen Einpassen (Debug-Anzeige):
      // zeigt, ob Würfel und Faltnetz zusammenpassen
      let maxW = 0, maxP = 0;
      for (let a = 0; a < kand.length; a++) {
        for (let b = a + 1; b < kand.length; b++) {
          maxW = Math.max(maxW, winkelGrad(kand[a].wahl.q, kand[b].wahl.q));
          maxP = Math.max(maxP, kand[a].wahl.p.distanceTo(kand[b].wahl.p) / kand[a].wahl.k);
        }
      }
      this.stats.abweichungGrad = maxW;
      this.stats.abweichungKante = maxP;
      this.stats.maxAbweichungGrad = Math.max(this.stats.maxAbweichungGrad * 0.995, maxW);
    } else {
      this.stats.abweichungGrad = 0;
      this.stats.abweichungKante = 0;
    }
    for (const k of kand) {
      if (k.wahl.gekippt) {
        // MindAR auf der richtigen Lösung weiterverfolgen lassen
        k.s.mvt = mvtAusGl(k.wahl.W, e.dims[k.i][1]);
        k.s.hist = [];
        this.stats.kippKorrekturen = (this.stats.kippKorrekturen || 0) + 1;
      }
    }
    this.letzteKandidaten = kand; // für Tests/Fehlersuche
  }

  /** Abbildung Markerkoordinaten (MindAR) der Seite i → Markerkoordinaten der Seite a */
  _markerZuMarker(e, a, i) {
    e.m2m ??= new Map();
    const key = a * 16 + i;
    let T = e.m2m.get(key);
    if (!T) {
      const D = (h) => new Matrix4().set(1, 0, 0, 0, 0, -1, 0, h, 0, 0, -1, 0, 0, 0, 0, 1);
      T = D(e.dims[a][1]).multiply(e.cubeToMarker[a]).multiply(e.cubeToMarker[i].clone().invert()).multiply(D(e.dims[i][1]));
      e.m2m.set(key, T);
    }
    return T;
  }

  /**
   * Ganzwürfel-Verfolgung: Die Punkte aller verfolgten Seiten werden in das Koordinatensystem
   * einer Ankerseite umgerechnet (sie liegen dann räumlich, nicht mehr in einer Ebene) und
   * gemeinsam eingepasst. Das legt die Lage viel besser fest als eine einzelne kleine Seite
   * (kein Kippen, kein Wegdriften). Danach werden alle Seiten aus der Ankerlage abgeleitet.
   */
  _gemeinsamVerfeinern(e, spuren) {
    const a = spuren.reduce((x, y) => (y.r.worldCoords.length > x.r.worldCoords.length ? y : x));
    const worldCoords = [], screenCoords = [];
    const v = new Vector3();
    for (const sp of spuren) {
      const T = this._markerZuMarker(e, a.i, sp.i);
      sp.r.worldCoords.forEach((w, k) => {
        v.set(w.x, w.y, w.z || 0).applyMatrix4(T);
        worldCoords.push({ x: v.x, y: v.y, z: v.z });
        screenCoords.push(sp.r.screenCoords[k]);
      });
    }
    const erg = verfeinereLage(e.ctrl.projectionTransform, this.seiten[a.i].mvt, worldCoords, screenCoords);
    if (!erg) return false;
    const mvtA = erg.mvt;
    const MA = m4AusMvt(mvtA);
    for (const sp of spuren) {
      const s = this.seiten[sp.i];
      s.mvt = mvtAusM4(MA.clone().multiply(this._markerZuMarker(e, a.i, sp.i)));
      s.count++;
      this._setzePassung(sp.i, this._passung(e, s.mvt, sp.r), e);
    }
    return true;
  }

  /**
   * Bewegungsvorhersage: Jede verfolgte Seite wird mit ihrer Bewegung zwischen den letzten
   * beiden Bildern ins neue Bild fortgeschrieben (Drehung um die Seitenmitte, Verschiebung der
   * Mitte). MindAR sucht die Merkmalspunkte nur in einem kleinen Fenster um die erwartete
   * Stelle; ohne Vorhersage reißt die Verfolgung bei schnellen Bewegungen ab.
   */
  _vorhersagen(e, t) {
    const a = this.opt.vorhersage ?? 0.8;
    if (!(a > 0)) return;
    const c1 = new Vector3(), c2 = new Vector3();
    const R1 = new Matrix4(), R2 = new Matrix4();
    const dq = new Quaternion(), q1 = new Quaternion(), q2 = new Quaternion();
    for (let i = 0; i < this.seiten.length; i++) {
      const s = this.seiten[i];
      const frisch = s.frisch; // gerade in diesem Bild erkannt: Lage stimmt schon
      s.frisch = false;
      if (!s.tracking || s.hist.length < 2 || frisch) continue;
      const [h2, h1] = s.hist; // älter, neuer
      const dtAlt = h1.t - h2.t, dtNeu = t - h1.t;
      if (!(dtAlt > 0) || dtAlt > 150 || !(dtNeu > 0) || dtNeu > 150) continue;
      const f = clamp((a * dtNeu) / dtAlt, 0, 1.5);
      const [w, h] = e.dims[i];
      c1.set(w / 2, h / 2, 0).applyMatrix4(h1.M);
      c2.set(w / 2, h / 2, 0).applyMatrix4(h2.M);
      q1.setFromRotationMatrix(R1.extractRotation(h1.M));
      q2.setFromRotationMatrix(R2.extractRotation(h2.M));
      dq.copy(q1).multiply(q2.invert()).normalize(); // Drehung von Bild zu Bild
      if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
      const winkel = 2 * Math.acos(Math.min(1, dq.w));
      if ((winkel * f * 180) / Math.PI > 25) continue; // unplausibel schnell: nicht raten
      const sinH = Math.sqrt(Math.max(0, 1 - dq.w * dq.w));
      const dR = new Matrix4();
      if (sinH > 1e-6) dR.makeRotationAxis(new Vector3(dq.x / sinH, dq.y / sinH, dq.z / sinH), winkel * f);
      const cNeu = c1.clone().addScaledVector(c1.clone().sub(c2), f);
      const M = new Matrix4().makeTranslation(cNeu.x, cNeu.y, cNeu.z).multiply(dR)
        .multiply(new Matrix4().makeTranslation(-c1.x, -c1.y, -c1.z)).multiply(m4AusMvt(s.mvt));
      s.mvt = mvtAusM4(M);
    }
  }

  /** Nach jedem Bild: Lagen für die Vorhersage und die letzte sichere Würfellage merken. */
  _merkeVerlauf(e, t) {
    let beste = null;
    for (let i = 0; i < this.seiten.length; i++) {
      const s = this.seiten[i];
      if (!s.tracking) continue;
      s.hist.push({ M: m4AusMvt(s.mvt), t });
      if (s.hist.length > 2) s.hist.shift();
      if (s.used && (!beste || s.weight > beste.s.weight)) beste = { i, s };
    }
    if (beste && this.output.visible) this.letzteLage = { a: beste.i, M: m4AusMvt(beste.s.mvt), t };
  }

  /**
   * Wiederaufnahme ohne Erkennung: Aus der Lage einer verfolgten Seite ist bekannt, wo die
   * anderen Seiten im Bild liegen müssen. Sichtbare Seiten werden von dort aus direkt verfolgt
   * (wenige Millisekunden statt einer Erkennung mit ~20 ms, die bei Bewegung oft scheitert).
   * Ist gerade keine Seite verfolgt, dient kurze Zeit die letzte sichere Würfellage als
   * Ausgangspunkt – so kehrt das Modell sofort zurück, wenn Finger den Würfel wieder freigeben.
   */
  _wiederaufnehmen(e, inputT, t) {
    const opt = this.opt;
    if (opt.wiederaufnahme === false) return;
    const nMax = clamp(opt.maxTrack | 0, 1, 6);
    let nTracking = this.seiten.reduce((n, s) => n + (s.tracking ? 1 : 0), 0);
    if (nTracking >= nMax) return;

    let anker = null;
    for (let i = 0; i < this.seiten.length; i++) {
      const s = this.seiten[i];
      if (s.tracking && s.count >= 1 && (!anker || s.punkte > this.seiten[anker.a].punkte)) anker = { a: i, M: m4AusMvt(s.mvt) };
    }
    const ausGedaechtnis = !anker;
    if (ausGedaechtnis) {
      if (!this.letzteLage || t - this.letzteLage.t > (opt.wiederaufnahmeMs ?? 1000)) return;
      anker = this.letzteLage;
      // Hat sich der Würfel zuletzt bewegt, dort suchen, wo er inzwischen sein müsste
      const B = this._bewegungSeitAusgabe(t);
      if (B) anker = { a: anker.a, M: B.multiply(anker.M) };
    }

    const grenze = Math.cos(((opt.maxSeitenWinkel ?? 72) - 7) * Math.PI / 180);
    const kand = [];
    for (let i = 0; i < this.seiten.length; i++) {
      if (this.seiten[i].tracking || this.wuerfelVon[i] !== this.wuerfelVon[anker.a]) continue;
      const mvt = mvtAusM4(anker.M.clone().multiply(this._markerZuMarker(e, anker.a, i)));
      const k = this._kandidat(e, i, new Matrix4().fromArray(e.ctrl._glModelViewMatrix(mvt, i)), false);
      if (k.cos >= grenze) kand.push({ i, mvt, cos: k.cos, q: k.q });
    }
    kand.sort((x, y) => y.cos - x.cos);

    const K = e.ctrl.projectionTransform;
    const minGut = ausGedaechtnis ? 10 : 8;
    const maxGrad = ausGedaechtnis ? 15 : 10;
    for (const kd of kand) {
      if (nTracking >= nMax) break;
      const r = this._spur(e, inputT, kd.mvt, kd.i);
      if (r.worldCoords.length < minGut) continue;
      const erg = verfeinereLage(K, kd.mvt, r.worldCoords, r.screenCoords);
      if (!erg) continue;
      const q = this._kandidat(e, kd.i, new Matrix4().fromArray(e.ctrl._glModelViewMatrix(erg.mvt, kd.i)), false).q;
      if (winkelGrad(q, kd.q) > maxGrad) continue; // passt nicht zur bekannten Würfellage
      const f = this._passung(e, erg.mvt, r);
      if (f.gut < minGut || f.gut < 0.6 * f.n) continue;
      const s = this.seiten[kd.i];
      const warm = opt.warmupFrames | 0;
      const alt = s.hist;
      Object.assign(s, neueSeite(), { tracking: true, mvt: erg.mvt, count: ausGedaechtnis ? Math.max(0, warm - 1) : warm });
      if (alt.length && t - alt[alt.length - 1].t < 250) s.hist = alt; // Verlauf für die Vorhersage
      this._setzePassung(kd.i, f, e);
      s.cos = kd.cos;
      this.stats.wiederaufnahmen = (this.stats.wiederaufnahmen || 0) + 1;
      nTracking++;
    }
  }

  /** Seiten, die fast von der Kante gesehen werden, sind unzuverlässig → loslassen (macht Platz für andere) */
  _steileSeitenAbgeben(e) {
    const grenze = Math.cos((this.opt.maxSeitenWinkel ?? 72) * Math.PI / 180);
    for (let i = 0; i < this.seiten.length; i++) {
      const s = this.seiten[i];
      if (!s.tracking) continue;
      const W = new Matrix4().fromArray(e.ctrl._glModelViewMatrix(s.mvt, i));
      const k = this._kandidat(e, i, W, false);
      s.cos = k.cos;
      if (k.cos < grenze) { Object.assign(s, neueSeite()); this._zaehleVerlust('steil'); }
    }
  }

  /**
   * Letzte ausgegebene Lage mit abklingender Geschwindigkeit bis zur Zeit t weiterrechnen.
   * Liefert Lage (p in Kanten, q) und die Bewegung seit der letzten Ausgabe (dq um die
   * Würfelmitte, dpos) oder null.
   */
  _hochrechnen(t) {
    const L = this.letzteAusgabe;
    if (!L) return null;
    const dt = Math.max(0, (t - L.t) / 1000);
    const tau = Math.max(1, this.opt.weiterbewegenMs ?? 100) / 1000;
    const abkling = Math.exp(-dt / tau);
    const f = tau * (1 - abkling); // zurückgelegte Zeit bei abklingender Geschwindigkeit
    const dpos = L.v.clone().multiplyScalar(f);
    if (dpos.length() > 1) dpos.setLength(1); // höchstens eine Kante
    const wl = L.w.length();
    const dq = new Quaternion();
    if (wl > 1e-6) dq.setFromAxisAngle(L.w.clone().divideScalar(wl), Math.min(wl * f, Math.PI / 4));
    return { p: L.p.clone().add(dpos), q: dq.clone().multiply(L.q).normalize(), dq, dpos, abkling };
  }

  /**
   * Der Würfel ist gerade nicht zu sehen (meist Unschärfe bei schneller Bewegung): Das Modell
   * bewegt sich mit abklingender Geschwindigkeit weiter, statt stehen zu bleiben und beim
   * Wiederfinden hinterherzuspringen. Der Filter wird mitgeführt, damit es danach nahtlos weitergeht.
   */
  _weiterbewegen(t) {
    const out = this.output, L = this.letzteAusgabe;
    if (this.opt.weiterbewegen === false || !L || t - L.t > this.opt.haltezeitMs) return;
    const h = this._hochrechnen(t);
    out.matrix.compose(h.p.clone().multiplyScalar(L.k), h.q, new Vector3(L.k, L.k, L.k));
    out.weiterbewegt = true;
    this.posFilter.setze([h.p.x, h.p.y, h.p.z], L.dp.map((x) => x * h.abkling), t / 1000);
    this.rotFilter.setze([h.q.x, h.q.y, h.q.z, h.q.w], L.dq.map((x) => x * h.abkling), t / 1000);
    this.lastFilteredQ = h.q.clone();
    this.prevOut = { p: h.p.clone(), q: h.q.clone() };
  }

  /** Bewegung seit der letzten Ausgabe als Transformation für Modelview-Matrizen (MindAR-Kamerakoordinaten) */
  _bewegungSeitAusgabe(t) {
    const L = this.letzteAusgabe;
    const h = this.opt.weiterbewegen === false ? null : this._hochrechnen(t);
    if (!L || !h) return null;
    const c = L.p.clone().multiplyScalar(L.k); // Würfelmitte (OpenGL-Kamerakoordinaten)
    const ziel = c.clone().addScaledVector(h.dpos, L.k);
    const D = new Matrix4().makeTranslation(ziel.x, ziel.y, ziel.z)
      .multiply(new Matrix4().makeRotationFromQuaternion(h.dq))
      .multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    const C = new Matrix4().makeScale(1, -1, -1); // OpenGL ↔ MindAR-Kamera (y, z gespiegelt)
    return C.clone().multiply(D).multiply(C);
  }

  /** Aus allen verfolgten Seiten die Lage des Würfels berechnen. */
  _fuse(e, now, tBild = now) {
    const opt = this.opt;
    const obs = [];
    for (let i = 0; i < this.seiten.length; i++) {
      const s = this.seiten[i];
      s.used = false;
      s.weight = 0;
      s.verdeckt = false;
      if (!s.tracking || s.count < opt.warmupFrames) continue;
      const o = this._kandidat(e, i, new Matrix4().fromArray(e.ctrl._glModelViewMatrix(s.mvt, i)), false);
      s.cos = o.cos;
      if (s.quality < (opt.minAnteil ?? 0.3)) {
        // Nur ein kleiner Teil der Merkmalspunkte passt (z. B. Finger auf der Seite): Die Lage
        // zählt nur, wenn sie zur bisherigen Würfellage passt – sonst lieber nichts zeigen.
        if (!this.prevOut || now - this.lastFuse > 200) continue;
        const dp = o.p.clone().divideScalar(o.k).distanceTo(this.prevOut.p);
        if (winkelGrad(o.q, this.prevOut.q) > (opt.plausibelGrad ?? 12) || dp > 0.25) continue;
        s.verdeckt = true;
      }
      if (s.usableSince === null) s.usableSince = now;
      const ramp = clamp((now - s.usableSince) / Math.max(1, opt.einblendenMs), 0.05, 1);
      s.weight = ramp * Math.pow(Math.max(s.cos, 0.05), 2) * (0.3 + 0.7 * s.quality);
      obs.push({ i, p: o.p, q: o.q, k: o.k, weight: s.weight, score: s.cos * (0.3 + 0.7 * s.quality) });
    }

    const out = this.output;
    if (!obs.length) {
      out.visible = false;
      if (out.lostSince === null) out.lostSince = now;
      this._weiterbewegen(tBild);
      return;
    }

    // Würfel war länger weg als die Haltezeit → neu ansetzen statt hinzugleiten
    if (out.lostSince !== null && now - out.lostSince > opt.haltezeitMs) this._resetFilter();
    out.lostSince = null;

    // ---- Mitteln ----
    let k = 0;
    const pRaw = new Vector3();
    const qRaw = new Quaternion();
    let setKey;
    if (opt.fusion === 'beste') {
      let best = obs.reduce((a, b) => (b.score > a.score ? b : a));
      const aktuell = obs.find((o) => o.i === this.besteSeite);
      if (aktuell && best !== aktuell && best.score < aktuell.score * 1.15) best = aktuell; // Hysterese
      this.besteSeite = best.i;
      k = best.k;
      pRaw.copy(best.p).divideScalar(k);
      qRaw.copy(best.q);
      setKey = String(best.i);
      obs.forEach((o) => { this.seiten[o.i].used = o === best; });
    } else {
      const ref = obs.reduce((a, b) => (b.weight > a.weight ? b : a));
      let sw = 0, qx = 0, qy = 0, qz = 0, qw = 0;
      for (const o of obs) {
        const w = o.weight;
        const sgn = o.q.dot(ref.q) < 0 ? -1 : 1;
        qx += sgn * w * o.q.x; qy += sgn * w * o.q.y; qz += sgn * w * o.q.z; qw += sgn * w * o.q.w;
        pRaw.addScaledVector(o.p, w / o.k);
        k += w * o.k;
        sw += w;
        this.seiten[o.i].used = true;
      }
      pRaw.divideScalar(sw);
      k /= sw;
      qRaw.set(qx, qy, qz, qw).normalize();
      setKey = obs.map((o) => o.i).sort().join(',');
    }

    // ---- Sprungsperre: Ein großer Sprung zwischen zwei Bildern ist keine echte Bewegung
    // (25° in ~35 ms wären über 700°/s). Er gilt erst, wenn er sich in den folgenden Bildern
    // bestätigt (dann war die alte Lage falsch); ein einzelner Ausreißer wird übergangen.
    // Nur bei lückenloser Verfolgung: Nach einer Lücke ist der Würfel wirklich woanders.
    // Verglichen wird mit der letzten Messung, weitergerechnet um ihre Geschwindigkeit – mit den
    // Messungen selbst (vor Übergängen und Glättung), sonst hielte ein noch nachgleitendes Modell
    // die nächste Messung wieder für einen Sprung.
    // Verschieben erzeugt viel mehr Bildbewegung als Drehen; als Sprung gilt bei der Lage daher
    // erst mehr als sprungKanten (1,5 Kanten ≈ 11 cm in einem Bild). Während ein Sprung geprüft
    // wird, bewegt sich das Modell weiter, statt stehen zu bleiben.
    const lueckenlosVerfolgt = this.lastFuseFrame === this.frameNo - 1;
    this.lastFuseFrame = this.frameNo;
    const roh = this.prevRaw;
    const dtRoh = roh ? (tBild - roh.t) / 1000 : Infinity;
    let bestaetigterSprung = false;
    if (this.prevOut && lueckenlosVerfolgt && roh && dtRoh < 0.3) {
      const refP = roh.p.clone().addScaledVector(roh.v, dtRoh);
      const refQ = dreheUm(roh.q, roh.w, dtRoh);
      const sprung = winkelGrad(refQ, qRaw) > (opt.sprungGrad ?? 25) || refP.distanceTo(pRaw) > (opt.sprungKanten ?? 1.5);
      this.sprungBilder = sprung ? (this.sprungBilder || 0) + 1 : 0;
      if (sprung && this.sprungBilder < (opt.sprungBestaetigen ?? 3)) {
        this.stats.spruengeGehalten = (this.stats.spruengeGehalten || 0) + 1;
        this._weiterbewegen(tBild);
        out.visible = true;
        out.lastSeen = now;
        return;
      }
      bestaetigterSprung = sprung;
      this.sprungBilder = 0;
    } else this.sprungBilder = 0;
    // Geschwindigkeit der Messungen (für den Vergleich im nächsten Bild), leicht geglättet
    const vRoh = new Vector3(), wRoh = new Vector3();
    if (roh && dtRoh > 0 && dtRoh < 0.3 && !bestaetigterSprung) {
      vRoh.subVectors(pRaw, roh.p).divideScalar(dtRoh).lerp(roh.v, 0.5);
      wRoh.copy(drehgeschwindigkeit(roh.q, qRaw, dtRoh)).lerp(roh.w, 0.5);
    }
    this.prevRaw = { p: pRaw.clone(), q: qRaw.clone(), t: tBild, v: vRoh, w: wRoh };

    // ---- sanfte Übergänge: Sprung beim Wechsel der beteiligten Seiten abbauen ----
    const dt = this.lastFuse ? Math.max(0, now - this.lastFuse) : 0;
    this.lastFuse = now;
    const abbau = Math.exp(-dt / Math.max(1, this.offMs ?? opt.uebergangMs));
    this.offP.multiplyScalar(abbau);
    this.offQ.slerp(IDENT_Q, 1 - abbau);
    const gleitet = this.offMs === opt.nachfuehrenMs && (this.offP.length() > 0.01 || winkelGrad(this.offQ, IDENT_Q) > 0.5);
    if (this.prevOut && (!lueckenlosVerfolgt || bestaetigterSprung) && opt.nachfuehrenMs > 0) {
      // Wiedergefunden (oder bestätigter Sprung): Das Modell gleitet in kurzer Zeit von der
      // gezeigten (weitergerechneten) Lage zur gemessenen, statt zu springen – Lage und Drehung
      // gleich schnell, damit es nicht erst verrutscht und sich dann nachdreht.
      this.offP.copy(this.prevOut.p).sub(pRaw);
      this.offQ.copy(this.prevOut.q).multiply(qRaw.clone().invert()).normalize();
      this.offMs = opt.nachfuehrenMs;
      this.stats.nachgefuehrt = (this.stats.nachgefuehrt || 0) + 1;
    } else if (this.prevOut && setKey !== this.prevSet) {
      if (gleitet) {
        // Seitenwechsel während des Nachgleitens: einfach weitergleiten (der kleine Unterschied
        // zwischen den Seiten geht im Nachgleiten unter)
      } else {
        // Nur kleine Sprünge bei lückenloser Verfolgung sanft abbauen (z. B. kleine Bastel-
        // ungenauigkeiten beim Wechsel der Seiten). Große Sprünge oder Sprünge nach einer Lücke
        // sind echte Bewegung oder eine Korrektur – dort würde das Modell sonst hinterherhinken.
        const lueckenlos = dt < 150;
        const klein = winkelGrad(this.prevOut.q, qRaw) < (opt.uebergangMaxGrad ?? 10) && this.prevOut.p.distanceTo(pRaw) < 0.25;
        if (lueckenlos && klein) {
          this.offP.copy(this.prevOut.p).sub(pRaw);
          this.offQ.copy(this.prevOut.q).multiply(qRaw.clone().invert());
          this.offMs = opt.uebergangMs;
        } else {
          this.offP.set(0, 0, 0);
          this.offQ.identity();
        }
      }
      this.stats.seitenwechsel++;
    }
    this.prevSet = setKey;
    const pOut = pRaw.clone().add(this.offP);
    const qOut = this.offQ.clone().multiply(qRaw).normalize();
    this.prevOut = { p: pOut.clone(), q: qOut.clone() };

    // ---- Glättung ---- (Zeit des Kamerabildes: gleichmäßiger als das Ende der Verarbeitung,
    // die je nach Erkennung schwankt; das verfälschte sonst die Geschwindigkeitsschätzung)
    const t = tBild / 1000;
    if (this.lastFilteredQ && qOut.dot(this.lastFilteredQ) < 0) qOut.set(-qOut.x, -qOut.y, -qOut.z, -qOut.w);
    const pf = this.posFilter.filter([pOut.x, pOut.y, pOut.z], t);
    const qf = this.rotFilter.filter([qOut.x, qOut.y, qOut.z, qOut.w], t);
    const qF = new Quaternion(qf[0], qf[1], qf[2], qf[3]).normalize();
    this.lastFilteredQ = qF.clone();

    out.matrix.compose(new Vector3(pf[0] * k, pf[1] * k, pf[2] * k), qF, new Vector3(k, k, k));
    // Geschwindigkeit (aus der Ableitung des Filters): Drehung in Grad/s, Lage in Kanten/s
    const dq = this.rotFilter.dx, dp = this.posFilter.dx;
    out.tempoGrad = (2 * Math.hypot(dq[0], dq[1], dq[2], dq[3]) * 180) / Math.PI;
    out.tempoKanten = Math.hypot(dp[0], dp[1], dp[2]);
    out.weiterbewegt = false;
    // Winkelgeschwindigkeit (rad/s, Kamerakoordinaten): ω = 2 · (dq/dt · q⁻¹)
    const r = new Quaternion(dq[0], dq[1], dq[2], dq[3]).multiply(qF.clone().invert());
    this.letzteAusgabe = {
      p: new Vector3(pf[0], pf[1], pf[2]), q: qF.clone(), k, t: tBild,
      v: new Vector3(dp[0], dp[1], dp[2]), w: new Vector3(2 * r.x, 2 * r.y, 2 * r.z),
      dp: dp.slice(), dq: dq.slice(),
    };
    out.hasPose = true;
    out.visible = true;
    out.lastSeen = now;
  }
}
