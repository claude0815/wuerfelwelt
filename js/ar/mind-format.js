// Aufbau der .mind-Dateien (Erkennungsdaten von MindAR) prüfen.
// Eine .mind-Datei ist MessagePack: {v: Version, dataList: [Bildziel, …]}.

export const MIND_VERSION = 2;
const KOPF = [0x82, 0xa1, 0x76, null, 0xa8, ...[...'dataList'].map((c) => c.charCodeAt(0))];

/**
 * Prüft Kopf, Version, Zahl der Bildziele und ob die Datei vollständig ist.
 * @param {Uint8Array} b
 * @param {number} seiten  erwartete Zahl der Bildziele
 * @throws {Error} mit einer verständlichen Meldung
 */
export function pruefeErkennungsdaten(b, seiten) {
  if (b.length < KOPF.length + 1 || KOPF.some((x, j) => x !== null && b[j] !== x)) {
    throw new Error('Es ist keine .mind-Datei mit Erkennungsdaten.');
  }
  if (b[3] !== MIND_VERSION) throw new Error('Die Erkennungsdaten haben eine andere Version.');
  const p = KOPF.length;
  const anzahl = (b[p] & 0xf0) === 0x90 ? b[p] & 0x0f : b[p] === 0xdc ? (b[p + 1] << 8) | b[p + 2] : -1;
  if (anzahl !== seiten) throw new Error(`Es müssen genau ${seiten} Würfelseiten enthalten sein.`);
  let ende;
  try { ende = ueberspringe(b, p); } catch { ende = -1; }
  if (ende !== b.length) throw new Error('Die Datei ist unvollständig oder beschädigt.');
}

/** Geht einen MessagePack-Wert ab `p` durch (ohne ihn aufzubauen) und gibt die Stelle dahinter zurück */
function ueberspringe(b, start) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = start;
  let offen = 1; // so viele Werte müssen noch kommen
  while (offen > 0) {
    const t = dv.getUint8(p); // hinter dem Ende: RangeError
    p += 1;
    offen -= 1;
    if (t <= 0x7f || t >= 0xe0 || t === 0xc0 || t === 0xc2 || t === 0xc3) continue; // kleine Zahl, null, wahr/falsch
    if (t <= 0x8f) offen += 2 * (t & 0x0f);
    else if (t <= 0x9f) offen += t & 0x0f;
    else if (t <= 0xbf) p += t & 0x1f;
    else if (t === 0xc4 || t === 0xd9) p += 1 + dv.getUint8(p);
    else if (t === 0xc5 || t === 0xda) p += 2 + dv.getUint16(p);
    else if (t === 0xc6 || t === 0xdb) p += 4 + dv.getUint32(p);
    else if (t === 0xc7) p += 2 + dv.getUint8(p);
    else if (t === 0xc8) p += 3 + dv.getUint16(p);
    else if (t === 0xc9) p += 5 + dv.getUint32(p);
    else if (t === 0xcc || t === 0xd0) p += 1;
    else if (t === 0xcd || t === 0xd1) p += 2;
    else if (t === 0xca || t === 0xce || t === 0xd2) p += 4;
    else if (t === 0xcb || t === 0xcf || t === 0xd3) p += 8;
    else if (t >= 0xd4 && t <= 0xd8) p += 1 + (1 << (t - 0xd4));
    else if (t === 0xdc) { offen += dv.getUint16(p); p += 2; }
    else if (t === 0xdd) { offen += dv.getUint32(p); p += 4; }
    else if (t === 0xde) { offen += 2 * dv.getUint16(p); p += 2; }
    else if (t === 0xdf) { offen += 2 * dv.getUint32(p); p += 4; }
    else throw new Error('unbekannter Wert');
  }
  return p;
}
