// Erzeugt die 6 Seitenbilder des WürfelWelt-Würfels als SVG (1000 × 1000).
//
// Gestaltungsregeln (Erkennbarkeit hat Vorrang):
// – viele kontrastreiche Formen mit schwarzer Kontur auf hellem Grund,
// – Füllfarben mit sehr unterschiedlicher Helligkeit (die Erkennung sieht nur Graustufen),
// – zufällige, nicht symmetrische Anordnung (Ausrichtung eindeutig),
// – jede Seite hat ein großes, kindgerechtes Motiv und eine eigene Grundfarbe,
// – ein schmaler Rand (RAND) bleibt frei, weil Falzkanten nie ganz exakt sind.
//
// Der Zufall ist „gesät“ (fester Startwert): dieselbe Eingabe ergibt immer dieselben Bilder.
// Lizenz der erzeugten Grafiken: CC0.

export const GROESSE = 1000;
export const RAND = 30; // entspricht abdeckung = 0.94 in config.js

const SCHWARZ = '#141414';
const PALETTE = [
  '#ffd23f', // gelb (hell)
  '#ee4266', // rot-pink (mittel)
  '#3bceac', // türkis (mittel-hell)
  '#540d6e', // lila (dunkel)
  '#0b8a4f', // grün (mittel-dunkel)
  '#1b4dd9', // blau (dunkel)
  '#ff8c42', // orange (mittel-hell)
  '#ffffff', // weiß
  SCHWARZ, // schwarz
];

export const SEITEN_STIL = {
  vorne: { grund: '#fff3c4', motiv: 'rakete', seed: 101 },
  oben: { grund: '#dff0ff', motiv: 'sonne', seed: 202 },
  links: { grund: '#ffe1ea', motiv: 'fisch', seed: 303 },
  rechts: { grund: '#e2fbe6', motiv: 'blume', seed: 404 },
  unten: { grund: '#efe6ff', motiv: 'mond', seed: 505 },
  hinten: { grund: '#ffe9d6', motiv: 'baum', seed: 606 },
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n) => Math.round(n * 10) / 10;
const pts = (arr) => arr.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
const S = `stroke="${SCHWARZ}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"`;
const S7 = `stroke="${SCHWARZ}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;

function polygon(n, r, rot) {
  const p = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i * 2 * Math.PI) / n;
    p.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return p;
}
function star(n, r1, r2, rot) {
  const p = [];
  for (let i = 0; i < 2 * n; i++) {
    const a = rot + (i * Math.PI) / n;
    const r = i % 2 ? r2 : r1;
    p.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return p;
}

// ---------- Motive (zentriert um 0,0; Ausdehnung ca. Radius 240) ----------

const MOTIVE = {
  sonne(rnd) {
    let s = '';
    const n = 13;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI + 0.2;
      const len = 70 + rnd() * 55;
      const b = 0.17;
      const p = [
        [125 * Math.cos(a - b), 125 * Math.sin(a - b)],
        [(150 + len) * Math.cos(a), (150 + len) * Math.sin(a)],
        [125 * Math.cos(a + b), 125 * Math.sin(a + b)],
      ];
      s += `<polygon points="${pts(p)}" fill="${i % 2 ? '#ff8c42' : '#ffd23f'}" ${S}/>`;
    }
    s += `<circle r="140" fill="#ffd23f" ${S}/>`;
    s += `<circle cx="-48" cy="-35" r="18" fill="${SCHWARZ}"/><circle cx="52" cy="-35" r="18" fill="${SCHWARZ}"/>`;
    s += `<circle cx="-40" cy="-42" r="6" fill="#fff"/><circle cx="60" cy="-42" r="6" fill="#fff"/>`;
    s += `<circle cx="-85" cy="20" r="20" fill="#ee4266"/><circle cx="88" cy="20" r="20" fill="#ee4266"/>`;
    s += `<path d="M -62 30 Q 0 100 62 30" fill="none" stroke="${SCHWARZ}" stroke-width="13" stroke-linecap="round"/>`;
    return s;
  },
  rakete() {
    let s = '';
    s += `<path d="M -55 150 Q -40 235 -12 290 L 0 250 L 14 292 Q 42 235 55 150 Z" fill="#ff8c42" ${S}/>`;
    s += `<path d="M -28 150 Q -15 200 0 230 Q 15 200 28 150 Z" fill="#ffd23f" ${S7}/>`;
    s += `<path d="M -75 40 L -160 170 L -150 190 L -75 150 Z" fill="#ee4266" ${S}/>`;
    s += `<path d="M 75 40 L 160 170 L 150 190 L 75 150 Z" fill="#ee4266" ${S}/>`;
    s += `<path d="M -75 -110 Q 0 -290 75 -110 L 75 155 L -75 155 Z" fill="#ffffff" ${S}/>`;
    s += `<path d="M -75 -110 Q 0 -290 75 -110 Z" fill="#ee4266" ${S}/>`;
    s += `<rect x="-75" y="75" width="150" height="34" fill="#1b4dd9" ${S}/>`;
    s += `<circle cy="-30" r="48" fill="#3bceac" ${S}/>`;
    s += `<circle cx="-14" cy="-46" r="14" fill="#ffffff"/>`;
    s += `<path d="M 0 155 L 0 200" stroke="${SCHWARZ}" stroke-width="10"/>`;
    return s;
  },
  fisch(rnd) {
    let s = '';
    s += `<polygon points="${pts([[120, 0], [250, -110], [225, 0], [250, 110]])}" fill="#ff8c42" ${S}/>`;
    s += `<path d="M -40 -95 Q 10 -190 90 -80 Z" fill="#1b4dd9" ${S}/>`;
    s += `<ellipse rx="185" ry="112" fill="#3bceac" ${S}/>`;
    for (const [x, y] of [[-10, -30], [40, 10], [90, -30], [40, -70], [90, 50], [-10, 50]]) {
      s += `<path d="M ${x - 22} ${y - 18} Q ${x + 8} ${y} ${x - 22} ${y + 18}" fill="none" stroke="${SCHWARZ}" stroke-width="7" stroke-linecap="round"/>`;
    }
    s += `<path d="M 10 60 Q 40 120 90 70 Z" fill="#ee4266" ${S7}/>`;
    s += `<circle cx="-105" cy="-25" r="30" fill="#ffffff" ${S}/><circle cx="-112" cy="-25" r="14" fill="${SCHWARZ}"/>`;
    s += `<path d="M -175 30 Q -150 55 -125 40" fill="none" stroke="${SCHWARZ}" stroke-width="10" stroke-linecap="round"/>`;
    for (const [x, y, r] of [[-200, -150, 22], [-245, -215, 14], [-170, -230, 10]]) {
      s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" ${S7}/>`;
    }
    void rnd;
    return s;
  },
  blume() {
    let s = '';
    s += `<path d="M 0 60 Q -30 180 10 290" fill="none" stroke="${SCHWARZ}" stroke-width="30" stroke-linecap="round"/>`;
    s += `<path d="M 0 60 Q -30 180 10 290" fill="none" stroke="#0b8a4f" stroke-width="14" stroke-linecap="round"/>`;
    s += `<path d="M -10 200 Q -120 150 -150 220 Q -70 260 -10 200 Z" fill="#0b8a4f" ${S}/>`;
    s += `<path d="M 5 240 Q 100 190 130 245 Q 60 285 5 240 Z" fill="#3bceac" ${S}/>`;
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i * 360) / n;
      s += `<ellipse cx="0" cy="-105" rx="52" ry="88" transform="rotate(${f(a)})" fill="${i % 2 ? '#ee4266' : '#ffffff'}" ${S}/>`;
    }
    s += `<circle r="72" fill="#ffd23f" ${S}/>`;
    for (const [x, y] of [[-25, -20], [20, -30], [30, 15], [-15, 25], [0, 0]]) s += `<circle cx="${x}" cy="${y}" r="9" fill="${SCHWARZ}"/>`;
    return s;
  },
  mond() {
    let s = '';
    s += `<path d="M 40 -200 A 205 205 0 1 0 150 150 A 165 165 0 1 1 40 -200 Z" fill="#ffd23f" ${S}/>`;
    s += `<path d="M -120 -20 Q -95 0 -70 -20" fill="none" stroke="${SCHWARZ}" stroke-width="11" stroke-linecap="round"/>`;
    s += `<path d="M -110 60 Q -85 85 -55 65" fill="none" stroke="${SCHWARZ}" stroke-width="11" stroke-linecap="round"/>`;
    s += `<circle cx="-145" cy="25" r="16" fill="#ee4266"/>`;
    s += `<polygon points="${pts(star(5, 62, 26, -Math.PI / 2).map(([x, y]) => [x + 160, y - 140]))}" fill="#ffffff" ${S}/>`;
    s += `<polygon points="${pts(star(5, 40, 17, -Math.PI / 2).map(([x, y]) => [x + 205, y + 20]))}" fill="#1b4dd9" ${S}/>`;
    s += `<text x="70" y="-10" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="62" fill="${SCHWARZ}">z</text>`;
    s += `<text x="105" y="-55" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="44" fill="${SCHWARZ}">z</text>`;
    return s;
  },
  baum() {
    let s = '';
    s += `<path d="M -40 60 L -50 290 L 55 290 L 40 60 Z" fill="#8a4b20" ${S}/>`;
    s += `<path d="M 40 160 L 120 110" stroke="${SCHWARZ}" stroke-width="30" stroke-linecap="round"/><path d="M 40 160 L 120 110" stroke="#8a4b20" stroke-width="14" stroke-linecap="round"/>`;
    for (const [x, y, r, c] of [[-120, -30, 100, '#0b8a4f'], [110, -40, 105, '#3bceac'], [0, -150, 120, '#0b8a4f'], [-20, 30, 105, '#3bceac'], [150, 90, 50, '#0b8a4f']]) {
      s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${S}/>`;
    }
    for (const [x, y] of [[-140, -60], [-60, -170], [60, -120], [140, -10], [-40, 50], [70, 40], [-170, 20]]) {
      s += `<circle cx="${x}" cy="${y}" r="21" fill="#ee4266" ${S7}/>`;
    }
    s += `<ellipse cx="0" cy="190" rx="26" ry="34" fill="${SCHWARZ}"/>`;
    return s;
  },
};

// ---------- Konfetti-Formen ----------

function konfetti(rnd, x, y, r, fill) {
  const rot = rnd() * Math.PI * 2;
  const tr = `transform="translate(${f(x)} ${f(y)})"`;
  const stroke = fill === SCHWARZ ? '' : S7;
  const typ = Math.floor(rnd() * 9);
  switch (typ) {
    case 0: return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" ${stroke}/>`;
    case 1: return `<polygon ${tr} points="${pts(polygon(3, r * 1.1, rot))}" fill="${fill}" ${stroke}/>`;
    case 2: return `<polygon ${tr} points="${pts(polygon(4, r, rot))}" fill="${fill}" ${stroke}/>`;
    case 3: return `<polygon ${tr} points="${pts(star(5, r * 1.15, r * 0.5, rot))}" fill="${fill}" ${stroke}/>`;
    case 4: return `<polygon ${tr} points="${pts(polygon(6, r, rot))}" fill="${fill}" ${stroke}/>`;
    case 5: { // Ring
      const c = fill === '#ffffff' ? '#ee4266' : fill;
      return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.72)}" fill="none" stroke="${SCHWARZ}" stroke-width="${f(r * 0.55)}"/>` +
        `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.72)}" fill="none" stroke="${c}" stroke-width="${f(r * 0.3)}"/>`;
    }
    case 6: { // Zickzack
      const p = [];
      for (let i = 0; i <= 4; i++) p.push([-r + (i * r) / 2, i % 2 ? -r * 0.35 : r * 0.35]);
      return `<polyline transform="translate(${f(x)} ${f(y)}) rotate(${f((rot * 180) / Math.PI)})" points="${pts(p)}" fill="none" stroke="${SCHWARZ}" stroke-width="${f(Math.max(9, r * 0.28))}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    case 7: { // Plus
      const w = r * 0.38;
      const p = [[-w, -r], [w, -r], [w, -w], [r, -w], [r, w], [w, w], [w, r], [-w, r], [-w, w], [-r, w], [-r, -w], [-w, -w]];
      return `<polygon transform="translate(${f(x)} ${f(y)}) rotate(${f((rot * 180) / Math.PI)})" points="${pts(p)}" fill="${fill}" ${stroke}/>`;
    }
    default: { // Halbkreis
      const d = `M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0 Z`;
      return `<path transform="translate(${f(x)} ${f(y)}) rotate(${f((rot * 180) / Math.PI)})" d="${d}" fill="${fill}" ${stroke}/>`;
    }
  }
}

/**
 * @param {string} name  Seitenname (vorne, oben, …)
 * @param {number} drehung  Drehung des Motivs in Grad (damit es am Würfel aufrecht steht)
 */
export function seiteSVG(name, drehung = 0) {
  const stil = SEITEN_STIL[name];
  if (!stil) throw new Error('Unbekannte Seite: ' + name);
  const rnd = mulberry32(stil.seed);
  const G = GROESSE;
  const innen = [RAND + 18, G - RAND - 18];

  // Motiv leicht außermittig
  const mx = G / 2 + (rnd() - 0.5) * 110;
  const my = G / 2 + (rnd() - 0.5) * 110;
  const kipp = (rnd() - 0.5) * 16;
  const motivR = 255;

  const belegt = [{ x: mx, y: my, r: motivR }];
  let konf = '';
  let versuche = 0;
  let anzahl = 0;
  while (anzahl < 85 && versuche < 20000) {
    versuche++;
    const r = 17 + Math.pow(rnd(), 1.5) * 44;
    const x = innen[0] + r + rnd() * (innen[1] - innen[0] - 2 * r);
    const y = innen[0] + r + rnd() * (innen[1] - innen[0] - 2 * r);
    if (belegt.some((b) => Math.hypot(b.x - x, b.y - y) < b.r + r + 9)) continue;
    belegt.push({ x, y, r });
    const fill = PALETTE[Math.floor(rnd() * PALETTE.length)];
    konf += konfetti(rnd, x, y, r, fill);
    anzahl++;
  }

  const motiv = MOTIVE[stil.motiv](rnd);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${G} ${G}" width="${G}" height="${G}">` +
    `<rect width="${G}" height="${G}" fill="${stil.grund}"/>` +
    konf +
    `<g transform="translate(${f(mx)} ${f(my)}) rotate(${f(drehung + kipp)})">${motiv}</g>` +
    `</svg>`;
}
