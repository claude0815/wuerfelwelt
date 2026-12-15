// GLB-Modelle laden, auf Würfelgröße bringen und wieder vollständig freigeben.

import * as THREE from '../../vendor/three/three.bundle.min.js';

let loader = null;
function getLoader() {
  if (loader) return loader;
  loader = new THREE.GLTFLoader();
  loader.setMeshoptDecoder(THREE.MeshoptDecoder);
  const draco = new THREE.DRACOLoader();
  draco.setDecoderPath(new URL('../../vendor/three/draco/', import.meta.url).href);
  loader.setDRACOLoader(draco);
  return loader;
}

/**
 * Lädt ein GLB aus einer URL oder einem ArrayBuffer (eigene Datei).
 * @returns {Promise<{scene: THREE.Object3D, animations: THREE.AnimationClip[]}>}
 */
export async function loadGLB(quelle, { onProgress } = {}) {
  const l = getLoader();
  if (quelle instanceof ArrayBuffer) {
    const gltf = await l.parseAsync(quelle, '');
    return { scene: gltf.scene, animations: gltf.animations || [] };
  }
  const gltf = await l.loadAsync(quelle, (e) => {
    if (onProgress && e.lengthComputable) onProgress(e.loaded / e.total);
  });
  return { scene: gltf.scene, animations: gltf.animations || [] };
}

/**
 * Setzt das Modell in eine Hülle, die es auf Würfelgröße skaliert und platziert.
 * Würfelkoordinaten: Kantenlänge 1, Mittelpunkt im Ursprung, y zeigt nach oben (Oberseite).
 * @param {THREE.Object3D} scene
 * @param {{skalierung?:number, rotation?:number[], hoehe?:number}} wuerfel  aus catalog.json
 *   hoehe: zusätzliche Verschiebung nach oben in Würfelkanten
 * @param {number} grundgroesse  größte Ausdehnung in Würfelkanten (Standard 1.0); lässt sich später
 *   über userData.platzierung.grund ändern (z. B. mit deckendeGroesse ausgerechnet)
 * @param {'oben'|'mitte'} platz  'mitte': Modell sitzt im Würfelmittelpunkt und verdeckt den Würfel
 *   (Standard, siehe config.js), 'oben': Modell steht mittig auf der Oberseite des Würfels
 */
export function fitToCube(scene, wuerfel = {}, grundgroesse = 1.0, platz = 'mitte') {
  const drehung = new THREE.Group();
  const [rx = 0, ry = 0, rz = 0] = wuerfel.rotation || [];
  drehung.rotation.set(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(ry), THREE.MathUtils.degToRad(rz));
  drehung.add(scene);
  drehung.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(drehung);
  const groesse = box.getSize(new THREE.Vector3());
  const mitte = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(groesse.x, groesse.y, groesse.z) || 1;
  const s = 1 / maxDim; // größte Ausdehnung 1; skalierung aus dem Katalog wirkt erst in zoomeModell

  const huelle = new THREE.Group();
  huelle.name = 'modell';
  huelle.add(drehung);
  drehung.position.copy(mitte).multiplyScalar(-1);
  const aussen = new THREE.Group();
  aussen.add(huelle);
  huelle.scale.setScalar(s);
  aussen.userData.platzierung = {
    platz, halbeHoehe: (groesse.y * s) / 2, hoehe: wuerfel.hoehe ?? 0, grund: grundgroesse, skalierung: wuerfel.skalierung ?? 1,
  };
  zoomeModell(aussen, 1);
  return aussen;
}

/**
 * Vergrößert oder verkleinert ein mit fitToCube platziertes Modell um seinen Mittelpunkt.
 * Bei 'oben' bleibt die Unterkante dabei auf der Oberseite des Würfels (y = 0,5).
 */
export function zoomeModell(aussen, zoom) {
  const p = aussen.userData.platzierung;
  if (!p) return;
  const k = p.grund * p.skalierung * zoom;
  aussen.scale.setScalar(k);
  // versatz: dieser Punkt des Modells soll im Würfelmittelpunkt sitzen (siehe deckendeGroesse)
  const v = p.platz === 'mitte' && p.versatz ? p.versatz : null;
  aussen.position.set(v ? -v.x * k : 0, (v ? -v.y * k : p.platz === 'mitte' ? 0 : 0.5 + p.halbeHoehe * k) + p.hoehe, v ? -v.z * k : 0);
}

/** Gleichmäßig auf der Kugel verteilte Blickrichtungen (Fibonacci-Kugel) */
function richtungen(n) {
  const r = [];
  const gold = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const rad = Math.sqrt(1 - y * y);
    r.push(new THREE.Vector3(Math.cos(gold * i) * rad, y, Math.sin(gold * i) * rad));
  }
  return r;
}

/**
 * Rechnet aus, wie groß ein Modell sein muss und wo es sitzen muss, damit es den Würfel verdeckt.
 *
 * 1. Das Modell (mit fitToCube platziert, größte Ausdehnung 1) wird aus vielen Richtungen als
 *    Schattenriss in ein kleines Bild gezeichnet.
 * 2. Aus den Schattenrissen wird der Körper grob nachgebaut (ein Rasterpunkt gehört dazu, wenn er
 *    in jedem Schattenriss liegt – „Silhouetten-Hülle“).
 * 3. Darin wird der größte achsenparallele Würfel gesucht. Liegt der echte Würfel dort, ist er aus
 *    jeder Richtung hinter dem Modell versteckt. Das Modell wird so vergrößert, dass dieser Würfel
 *    genau die Größe des echten Würfels hat, und so verschoben, dass er im echten Würfel sitzt
 *    (der Würfel steckt also im „dicksten“ Teil des Modells, z. B. im Körper des Fuchses).
 *
 * Dauert auf dem iPad einige zehn Millisekunden. Grenzen: Schlanke Modelle (Rakete, Skelett) oder
 * Modelle mit Lücken (DNA, Bronchien) müssten riesig werden – dafür gibt es die Obergrenze max; dort
 * bleibt der Würfel teilweise sichtbar. Er sitzt dann dort, wo das Modell bei dieser Größe im
 * Mittel über alle Blickrichtungen am meisten von ihm verdeckt (beim Skelett hinter dem Brustkorb
 * statt im kleinen, aber massiven Schädel).
 *
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Object3D} aussen  Rückgabe von fitToCube (noch nicht in der Szene)
 * @returns {{groesse: number, roh: number, gedeckelt: boolean, versatz: THREE.Vector3}}
 *   versatz: Mittelpunkt des verdeckenden Würfels in Modellkoordinaten (größte Ausdehnung 1)
 */
export function deckendeGroesse(renderer, aussen, {
  richtungen: anzahl = 26, aufloesung = 96, raster = 56, zuschlag = 1.05, min = 1.5, max = 5,
} = {}) {
  const res = aufloesung;
  const H = 0.9; // halbe Bildbreite (das Modell mit Ausdehnung 1 passt immer hinein)
  const p = aussen.userData.platzierung;
  const alt = { parent: aussen.parent, pos: aussen.position.clone(), scale: aussen.scale.clone() };
  aussen.position.set(0, 0, 0);
  aussen.scale.setScalar(1); // Modell mit größter Ausdehnung 1 (ohne skalierung und Zoom)
  const szene = new THREE.Scene();
  szene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  szene.add(aussen);
  const ziel = new THREE.WebGLRenderTarget(res, res);
  const kam = new THREE.OrthographicCamera(-H, H, H, -H, 0.01, 20);
  const pixel = new Uint8Array(res * res * 4);
  const vorher = { ziel: renderer.getRenderTarget(), farbe: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
  const risse = []; // je Richtung: Achsen der Bildebene und Maske (1 = Modell)
  try {
    renderer.setRenderTarget(ziel);
    renderer.setClearColor(0x000000, 1);
    for (const d of richtungen(anzahl)) {
      kam.position.copy(d).multiplyScalar(5);
      kam.up.set(0, Math.abs(d.y) > 0.95 ? 0 : 1, Math.abs(d.y) > 0.95 ? 1 : 0);
      kam.lookAt(0, 0, 0);
      kam.updateMatrixWorld();
      renderer.clear();
      renderer.render(szene, kam);
      renderer.readRenderTargetPixels(ziel, 0, 0, res, res, pixel);
      const maske = new Uint8Array(res * res);
      for (let i = 0; i < maske.length; i++) maske[i] = pixel[i * 4] > 127 ? 1 : 0;
      const r = new THREE.Vector3().setFromMatrixColumn(kam.matrixWorld, 0);
      const u = new THREE.Vector3().setFromMatrixColumn(kam.matrixWorld, 1);
      risse.push({ rx: r.x, ry: r.y, rz: r.z, ux: u.x, uy: u.y, uz: u.z, maske });
    }
  } finally {
    renderer.setRenderTarget(vorher.ziel);
    renderer.setClearColor(vorher.farbe, vorher.alpha);
    szene.remove(aussen);
    if (alt.parent) alt.parent.add(aussen);
    aussen.position.copy(alt.pos);
    aussen.scale.copy(alt.scale);
    szene.overrideMaterial.dispose();
    ziel.dispose();
  }

  // Silhouetten-Hülle im Raster und größter Würfel darin (dynamische Programmierung)
  const N = raster;
  const pos = (i) => -0.5 + (i + 0.5) / N;
  const skal = res / (2 * H);
  const dp = new Uint16Array(N * N * N);
  const idx = (i, j, k) => (i * N + j) * N + k;
  let best = 0, bi = 0, bj = 0, bk = 0;
  for (let i = 0; i < N; i++) {
    const x = pos(i);
    for (let j = 0; j < N; j++) {
      const y = pos(j);
      for (let k = 0; k < N; k++) {
        const z = pos(k);
        let drin = 1;
        for (const q of risse) {
          const px = Math.floor((x * q.rx + y * q.ry + z * q.rz + H) * skal);
          const py = Math.floor((x * q.ux + y * q.uy + z * q.uz + H) * skal);
          if (px < 0 || py < 0 || px >= res || py >= res || !q.maske[py * res + px]) { drin = 0; break; }
        }
        if (!drin) continue;
        const m = i && j && k
          ? 1 + Math.min(dp[idx(i - 1, j, k)], dp[idx(i, j - 1, k)], dp[idx(i, j, k - 1)], dp[idx(i - 1, j - 1, k)],
            dp[idx(i - 1, j, k - 1)], dp[idx(i, j - 1, k - 1)], dp[idx(i - 1, j - 1, k - 1)])
          : 1;
        dp[idx(i, j, k)] = m;
        if (m > best) { best = m; bi = i; bj = j; bk = k; }
      }
    }
  }
  const kante = Math.max(0, best - 0.5) / N; // Kante des verdeckenden Würfels (Modellmaß)
  const mitte = (e) => pos(e - (best - 1) / 2);
  let versatz = best ? new THREE.Vector3(mitte(bi), mitte(bj), mitte(bk)) : new THREE.Vector3();
  const roh = kante > 0 ? zuschlag / kante : Infinity;
  const groesse = Math.min(max, Math.max(min, roh));
  if (roh > max) versatz = besterPlatz(risse, res, H, 1 / groesse) || versatz;
  if (p) { p.grund = groesse; p.versatz = versatz; }
  return { groesse, roh, gedeckelt: roh > max, versatz };
}

/**
 * Für Modelle, die den Würfel nicht ganz verdecken können: Sucht den Platz für einen Würfel mit
 * Kante kante (Modellmaß), an dem die Schattenrisse im Mittel den größten Teil seiner Fläche
 * abdecken. Die Würfelfläche wird je Richtung durch ein Quadrat mit der Kantenlänge angenähert,
 * gezählt wird über Summentabellen der Masken. Gibt den Mittelpunkt zurück (Modellkoordinaten).
 */
function besterPlatz(risse, res, H, kante, schritte = 28) {
  const R = res + 1;
  const summen = risse.map(({ maske }) => {
    const t = new Uint32Array(R * R);
    for (let y = 1; y <= res; y++) {
      let zeile = 0;
      for (let x = 1; x <= res; x++) {
        zeile += maske[(y - 1) * res + (x - 1)];
        t[y * R + x] = t[(y - 1) * R + x] + zeile;
      }
    }
    return t;
  });
  const skal = res / (2 * H);
  const halb = (kante / 2) * skal; // halbe Kante in Bildpunkten
  const klemm = (v) => Math.max(0, Math.min(res, Math.round(v)));
  let best = -1, bestAbstand = Infinity, bx = 0, by = 0, bz = 0;
  for (let a = 0; a <= schritte; a++) {
    const x = -0.5 + a / schritte;
    for (let b = 0; b <= schritte; b++) {
      const y = -0.5 + b / schritte;
      for (let c = 0; c <= schritte; c++) {
        const z = -0.5 + c / schritte;
        let summe = 0;
        for (let d = 0; d < risse.length; d++) {
          const q = risse[d];
          const px = (x * q.rx + y * q.ry + z * q.rz + H) * skal;
          const py = (x * q.ux + y * q.uy + z * q.uz + H) * skal;
          const x0 = klemm(px - halb), x1 = klemm(px + halb), y0 = klemm(py - halb), y1 = klemm(py + halb);
          if (x1 <= x0 || y1 <= y0) continue;
          const t = summen[d];
          summe += t[y1 * R + x1] - t[y0 * R + x1] - t[y1 * R + x0] + t[y0 * R + x0];
        }
        const abstand = x * x + y * y + z * z; // bei Gleichstand näher an der Mitte
        if (summe > best || (summe === best && abstand < bestAbstand)) {
          best = summe; bestAbstand = abstand; bx = x; by = y; bz = z;
        }
      }
    }
  }
  return best > 0 ? new THREE.Vector3(bx, by, bz) : null;
}

/** Gibt Geometrien, Materialien und Texturen frei, damit Safari den Speicher zurückbekommt. */
export function disposeObject(obj) {
  if (!obj) return;
  const texturen = new Set();
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v && v.isTexture) texturen.add(v);
      m.dispose();
    }
    if (o.skeleton) o.skeleton.dispose?.();
  });
  texturen.forEach((t) => t.dispose());
  obj.removeFromParent();
}
