// Erzeugt Bilder eines virtuellen, sich bewegenden Würfels als „Kamerabild“ für den
// automatischen Test (tools/test/ar-test.mjs). Läuft im Headless-Chromium.
//
// In jedes Bild wird oben links die Bildnummer als Binärcode (16 Felder) eingezeichnet,
// damit der Test jede Messung der App dem richtigen Bild und damit der echten Lage zuordnen kann.

import * as THREE from '../../vendor/three/three.bundle.min.js';
import { foldCube } from '../../js/ar/cube-geometry.js';

export const BREITE = 1280;
export const HOEHE = 960;
export const FPS = 30;
export const SICHTFELD_LANG = 58; // Grad über die lange Seite – wie in config.js angenommen
export const CODE_BITS = 16;
export const CODE_FELD = 28; // Pixel je Codefeld

let renderer, scene, camera, wuerfel, ausgabe, ctx, rauschen;
let unschaerfe = false;
let tempo = 1; // Bewegung schneller abspielen (2 = doppelt so schnell)

function zufall(seed) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function hintergrund() {
  const c = document.createElement('canvas');
  c.width = BREITE; c.height = HOEHE;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, HOEHE);
  grad.addColorStop(0, '#c9c3b6'); grad.addColorStop(0.55, '#a79f90'); grad.addColorStop(1, '#6f6658');
  g.fillStyle = grad; g.fillRect(0, 0, BREITE, HOEHE);
  const r = zufall(7);
  // „Zimmer“: Regal, Fenster, Poster, Kram – damit es auch störende Merkmale gibt
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `hsl(${Math.floor(r() * 360)}, ${20 + r() * 40}%, ${25 + r() * 50}%)`;
    g.globalAlpha = 0.35 + r() * 0.5;
    const w = 30 + r() * 240, h = 20 + r() * 200;
    g.fillRect(r() * BREITE, r() * HOEHE, w, h);
  }
  g.globalAlpha = 1;
  g.font = 'bold 40px sans-serif';
  g.fillStyle = '#333';
  g.fillText('Klasse 3b', 80, 120);
  return new THREE.CanvasTexture(c);
}

/**
 * Eine Hand, die den Würfel hält (Kantenlänge 1 ≙ 5,4 cm): Daumen vorn, Finger rechts, hinten
 * und links, Handfläche unten. Sie bewegt sich mit dem Würfel und verdeckt Teile der Seiten.
 */
function hand() {
  const haut = new THREE.MeshStandardMaterial({ color: 0xd9a07f, roughness: 0.55 });
  const g = new THREE.Group();
  const finger = (r, laenge, pos, achse, winkel) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, laenge, 6, 16), haut);
    m.position.set(...pos);
    m.quaternion.setFromAxisAngle(new THREE.Vector3(...achse).normalize(), winkel);
    g.add(m);
  };
  const d = Math.PI / 180;
  finger(0.17, 0.45, [-0.18, -0.28, 0.62], [0, 0, 1], -50 * d); // Daumen schräg über „vorne“
  finger(0.15, 0.8, [0.62, -0.22, 0.05], [1, 0, 0], 90 * d); // Zeigefinger quer über „rechts“
  finger(0.15, 0.8, [0.08, -0.12, -0.62], [0, 0, 1], 80 * d); // Mittelfinger über „hinten“
  finger(0.14, 0.7, [-0.62, -0.32, -0.1], [1, 0, 0], 95 * d); // Ringfinger über „links“
  const handflaeche = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.3, 1.3), haut);
  handflaeche.position.set(0, -0.68, 0);
  g.add(handflaeche);
  return g;
}

/**
 * @param {object} cube   Würfeldefinition aus config.js
 * @param {(HTMLCanvasElement|HTMLImageElement)[]} bilder  volle Seitenbilder (ohne Rand-Zuschnitt) in Reihenfolge cube.seiten
 * @param {{hand?: boolean, unschaerfe?: boolean, tempo?: number}} [optionen]  Finger am Würfel,
 *   Bewegungsunschärfe, Abspieltempo der Bewegung
 */
export function init(cube, bilder, optionen = {}) {
  unschaerfe = !!optionen.unschaerfe;
  tempo = optionen.tempo || 1;
  const canvas = document.createElement('canvas');
  canvas.width = BREITE; canvas.height = HOEHE;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(BREITE, HOEHE, false);
  scene = new THREE.Scene();
  scene.background = hintergrund();
  scene.background.colorSpace = THREE.SRGBColorSpace;
  const vfov = (2 * Math.atan(Math.tan((SICHTFELD_LANG * Math.PI) / 360) * (HOEHE / BREITE)) * 180) / Math.PI;
  camera = new THREE.PerspectiveCamera(vfov, BREITE / HOEHE, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666655, 2.2));
  const sonne = new THREE.DirectionalLight(0xffffff, 1.6);
  sonne.position.set(-2, 3, 4);
  scene.add(sonne);

  wuerfel = new THREE.Group();
  foldCube(cube).forEach((f, i) => {
    const tex = new THREE.CanvasTexture(bilder[i]);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.right), new THREE.Vector3(...f.up), new THREE.Vector3(...f.normal));
    m.quaternion.setFromRotationMatrix(basis);
    m.position.set(...f.center);
    wuerfel.add(m);
  });
  if (optionen.hand) wuerfel.add(hand());
  scene.add(wuerfel);

  ausgabe = document.createElement('canvas');
  ausgabe.width = BREITE; ausgabe.height = HOEHE;
  ctx = ausgabe.getContext('2d');
  rauschen = document.createElement('canvas');
  rauschen.width = 256; rauschen.height = 256;
  const rg = rauschen.getContext('2d');
  const id = rg.createImageData(256, 256);
  const r = zufall(3);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 20; }
  rg.putImageData(id, 0, 0);
}

/** Bewegungsablauf: liefert Lage des Würfels (Kantenlänge 1) zur Zeit t (Sekunden). */
export function lage(t) {
  t = abschnittsZeit(t);
  const deg = Math.PI / 180;
  let yaw = 0, pitch = 0, roll = 0, abstand = 6, x = 0, y = 0;
  if (t < 2.5) {
    // ruhig von vorne (Zittern messen)
    yaw = 8 * deg; pitch = 6 * deg; abstand = 5.8;
  } else if (t < 14.5) {
    // einmal ganz herumdrehen, dabei nicken → alle Seiten kommen vor
    const u = (t - 2.5) / 12;
    yaw = 8 * deg + u * 2 * Math.PI;
    pitch = 6 * deg + 32 * deg * Math.sin(u * 2 * Math.PI * 2);
    roll = 10 * deg * Math.sin(u * 2 * Math.PI * 1.3);
    abstand = 5.8 + 1.6 * Math.sin(u * Math.PI * 2);
    x = 0.6 * Math.sin(u * Math.PI * 3);
    y = 0.4 * Math.sin(u * Math.PI * 2.2);
  } else if (t < 16.5) {
    // nach oben kippen (Oberseite), dann wieder zurück
    const u = (t - 14.5) / 2;
    yaw = 8 * deg; pitch = 6 * deg + 70 * deg * Math.sin(u * Math.PI); abstand = 5.8;
  } else if (t < 18) {
    // aus dem Bild heraus und wieder zurück (Verlieren testen)
    const u = (t - 16.5) / 1.5;
    yaw = 8 * deg; pitch = 6 * deg; abstand = 5.8;
    x = 6 * Math.sin(u * Math.PI);
  } else if (t >= 19.5 && t < 23.5) {
    // schnell hin- und herschieben, ohne zu drehen (bis etwa 8 Kanten/s ≈ 60 cm/s);
    // die Hand beschleunigt am Anfang und bremst am Ende (Hüllkurve über je 0,5 s)
    const s = t - 19.5;
    const glatt = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
    const huelle = glatt(s / 0.5) * glatt((4 - s) / 0.5);
    yaw = 8 * deg; pitch = 6 * deg; abstand = 5.8;
    x = 1.3 * huelle * Math.sin(2 * Math.PI * 0.75 * s);
    y = 0.5 * huelle * Math.sin(2 * Math.PI * 1.5 * s);
  } else {
    yaw = 8 * deg; pitch = 6 * deg; abstand = 5.8;
  }
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
  return { q: [q.x, q.y, q.z, q.w], p: [x, y, -abstand] };
}

export const DAUER = 24; // Sekunden

/** Zeit im Bewegungsablauf (bei tempo > 1 läuft der Ablauf mehrmals im Video durch) */
export function abschnittsZeit(t) {
  return (t * tempo) % DAUER;
}

/** Rendert Bild Nummer n und gibt es als JPEG-Data-URL zurück. */
export function bild(n) {
  // Mit Bewegungsunschärfe: drei Teilbilder über eine Belichtungszeit von 1/60 s mitteln
  const teile = unschaerfe ? [0, -0.25, 0.25] : [0];
  teile.forEach((dn, k) => {
    const { q, p } = lage((n + dn) / FPS);
    wuerfel.quaternion.set(...q);
    wuerfel.position.set(...p);
    renderer.render(scene, camera);
    ctx.globalAlpha = 1 / (k + 1);
    ctx.drawImage(renderer.domElement, 0, 0);
  });
  ctx.globalAlpha = 1;
  // leichtes Rauschen wie bei einer echten Kamera
  const r = (n * 7919) % 200;
  ctx.globalCompositeOperation = 'overlay';
  for (let yy = -r; yy < HOEHE; yy += 256) for (let xx = -r; xx < BREITE; xx += 256) ctx.drawImage(rauschen, xx, yy);
  ctx.globalCompositeOperation = 'source-over';
  // Bildnummer als Code
  for (let b = 0; b < CODE_BITS; b++) {
    ctx.fillStyle = (n >> b) & 1 ? '#fff' : '#000';
    ctx.fillRect(b * CODE_FELD, 0, CODE_FELD, CODE_FELD);
  }
  return ausgabe.toDataURL('image/jpeg', 0.9);
}

window.TESTVIDEO = { init, bild, lage, abschnittsZeit, bildMitLage, DAUER, FPS, BREITE, HOEHE, CODE_BITS, CODE_FELD };

/** Für Einzeltests: Bild mit fester Lage (Grad, Kantenlängen), mit Kamerarauschen */
export function bildMitLage(n, { yaw = 0, pitch = 0, roll = 0, dist = 6, x = 0, y = 0 }) {
  const d = Math.PI / 180;
  wuerfel.quaternion.setFromEuler(new THREE.Euler(pitch * d, yaw * d, roll * d, 'YXZ'));
  wuerfel.position.set(x, y, -dist);
  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 0);
  const r = (n * 7919) % 200;
  ctx.globalCompositeOperation = 'overlay';
  for (let yy = -r; yy < HOEHE; yy += 256) for (let xx = -r; xx < BREITE; xx += 256) ctx.drawImage(rauschen, xx, yy);
  ctx.globalCompositeOperation = 'source-over';
  for (let b = 0; b < CODE_BITS; b++) {
    ctx.fillStyle = (n >> b) & 1 ? '#fff' : '#000';
    ctx.fillRect(b * CODE_FELD, 0, CODE_FELD, CODE_FELD);
  }
  return ausgabe.toDataURL('image/jpeg', 0.92);
}
