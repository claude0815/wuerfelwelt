// Würfel-Geometrie aus dem Faltnetz berechnen.
//
// Das Netz besteht aus 6 Zellen [Spalte, Zeile]. Die bedruckte Seite zeigt nach außen.
// Wir „falten“ das Netz rechnerisch: Ausgehend von der Basiszelle (Vorderseite) wird jede
// Nachbarzelle um 90° nach hinten geklappt. Ergebnis pro Seite:
//   right  – Richtung „Bild nach rechts“ im Würfel-Koordinatensystem
//   down   – Richtung „Bild nach unten“
//   normal – nach außen zeigende Flächennormale
// Würfel-Koordinaten: Mittelpunkt = (0,0,0), Kantenlänge = 1, x rechts, y oben, z zur Kamera
// (wenn man auf die Vorderseite schaut und die Zelle über der Basis „oben“ ist).
//
// Dieses Modul hat keine Abhängigkeiten, damit es auch in den Node-Werkzeugen läuft.

const neg = (v) => [-v[0], -v[1], -v[2]];
const key = (c) => `${c[0]},${c[1]}`;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
const round = (v) => v.map((x) => Math.round(x * 1e6) / 1e6 + 0);

const STEPS = [
  { name: 'right', d: [1, 0] },
  { name: 'left', d: [-1, 0] },
  { name: 'down', d: [0, 1] },
  { name: 'up', d: [0, -1] },
];

// Klappt eine Seite über die Kante in Richtung `step` (im Netz) nach hinten.
function foldStep(f, step) {
  switch (step) {
    case 'right': return { right: neg(f.normal), down: f.down, normal: f.right };
    case 'left': return { right: f.normal, down: f.down, normal: neg(f.right) };
    case 'down': return { right: f.right, down: neg(f.normal), normal: f.down };
    case 'up': return { right: f.right, down: f.normal, normal: neg(f.down) };
    default: throw new Error(step);
  }
}

/**
 * @param {{seiten: {name:string, zelle:[number,number]}[], basis:[number,number]}} cube
 * @returns {{name:string, zelle:number[], right:number[], down:number[], up:number[], normal:number[], center:number[]}[]}
 *          in der Reihenfolge von cube.seiten
 */
export function foldCube(cube) {
  const cells = new Map(cube.seiten.map((s) => [key(s.zelle), s]));
  if (cells.size !== 6) throw new Error('Das Faltnetz braucht genau 6 verschiedene Zellen.');
  if (!cells.has(key(cube.basis))) throw new Error('Die Basiszelle ist keine Seite des Netzes.');

  const frames = new Map();
  frames.set(key(cube.basis), { right: [1, 0, 0], down: [0, -1, 0], normal: [0, 0, 1] });
  const queue = [cube.basis];
  while (queue.length) {
    const c = queue.shift();
    const f = frames.get(key(c));
    for (const s of STEPS) {
      const n = [c[0] + s.d[0], c[1] + s.d[1]];
      if (!cells.has(key(n)) || frames.has(key(n))) continue;
      frames.set(key(n), foldStep(f, s.name));
      queue.push(n);
    }
  }
  if (frames.size !== 6) throw new Error('Das Faltnetz ist nicht zusammenhängend.');

  const result = cube.seiten.map((s) => {
    const f = frames.get(key(s.zelle));
    return {
      name: s.name,
      zelle: s.zelle,
      right: round(f.right),
      down: round(f.down),
      up: round(neg(f.down)),
      normal: round(f.normal),
      center: round(scale(f.normal, 0.5)),
    };
  });
  const normals = new Set(result.map((r) => key3(r.normal)));
  if (normals.size !== 6) throw new Error('Das Netz faltet sich nicht zu einem Würfel (Seiten überlappen).');
  return result;
}

const key3 = (v) => v.map((x) => Math.round(x)).join(',');

/**
 * Außenkanten des Netzes und welche davon beim Falten zusammentreffen (Klebekanten).
 * @returns {{a:{face:number, side:string}, b:{face:number, side:string}}[]}  side ∈ top,right,bottom,left
 */
export function seams(cube) {
  const faces = foldCube(cube);
  const cells = new Set(cube.seiten.map((s) => key(s.zelle)));
  const sideDefs = [
    { side: 'top', d: [0, -1], dir: (f) => f.up },
    { side: 'right', d: [1, 0], dir: (f) => f.right },
    { side: 'bottom', d: [0, 1], dir: (f) => f.down },
    { side: 'left', d: [-1, 0], dir: (f) => neg(f.right) },
  ];
  const outer = [];
  faces.forEach((f, i) => {
    for (const s of sideDefs) {
      const n = [f.zelle[0] + s.d[0], f.zelle[1] + s.d[1]];
      if (cells.has(key(n))) continue;
      const mid = add(f.center, scale(s.dir(f), 0.5));
      outer.push({ face: i, side: s.side, mid: key3(scale(mid, 2)) });
    }
  });
  const pairs = [];
  const used = new Set();
  for (let i = 0; i < outer.length; i++) {
    if (used.has(i)) continue;
    for (let j = i + 1; j < outer.length; j++) {
      if (used.has(j) || outer[i].mid !== outer[j].mid) continue;
      used.add(i); used.add(j);
      pairs.push({ a: { face: outer[i].face, side: outer[i].side }, b: { face: outer[j].face, side: outer[j].side } });
      break;
    }
  }
  if (pairs.length !== 7) throw new Error('Unerwartete Anzahl Klebekanten: ' + pairs.length);
  return pairs;
}

/**
 * Um wie viel Grad (im Uhrzeigersinn, 0/90/180/270) muss ein Motiv auf der Seite gedreht
 * werden, damit es am gefalteten Würfel aufrecht steht? (Nur für Seitenflächen sinnvoll;
 * für oben/unten wird die Richtung zur Vorderseite als „unten“ verwendet.)
 */
export function uprightRotation(face) {
  // gewünschte „oben“-Richtung im Würfel
  let want = [0, 1, 0];
  if (Math.abs(face.normal[1]) > 0.5) want = face.normal[1] > 0 ? [0, 0, -1] : [0, 0, 1];
  // Bildrichtungen nach Drehung um k·90° im Uhrzeigersinn: oben → rechts → unten → links
  const dirs = [face.up, face.right, face.down, neg(face.right)];
  for (let k = 0; k < 4; k++) {
    // Drehen wir das Motiv um k·90° im Uhrzeigersinn, zeigt sein „oben“ in Bildrichtung dirs[k]
    if (key3(dirs[k]) === key3(want)) return k * 90;
  }
  return 0;
}
