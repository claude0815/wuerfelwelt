// QR-Codes für Modelle. Der Code enthält die vollständige Adresse der veröffentlichten Seite;
// die Basis wird aus der aktuellen Adresse ermittelt, deshalb funktioniert es ohne Anpassung auf
// GitHub Pages (auch im Unterpfad) und auf einem lokalen Testserver.

import qrcode from '../../vendor/qrcode/qrcode.mjs';

/** Basisadresse der App (Ordner von index.html), ohne Parameter und #-Teil */
export function appBasis(von = location.href, stufen = './') {
  return new URL(stufen, von).href;
}

/** Direkter Link zu einem Modell, z. B. https://…/#/modell/herz-mensch */
export function modellAdresse(id, basis = appBasis()) {
  return `${basis}#/modell/${encodeURIComponent(id)}`;
}

/**
 * QR-Code als SVG-Text (schwarz auf weiß, mit Ruhezone).
 * @param {string} text
 * @param {{beschriftung?: string, rand?: number}} [o]  beschriftung: für VoiceOver
 */
export function qrSvg(text, { beschriftung = '', rand = 4 } = {}) {
  const qr = qrcode(0, 'M'); // Fehlerkorrektur M: verträgt etwas Knick oder Schmutz auf dem Papier
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      let l = 1; // waagrechte Läufe zusammenfassen → kleinere Datei
      while (c + l < n && qr.isDark(r, c + l)) l++;
      d += `M${c + rand} ${r + rand}h${l}v1h-${l}z`;
      c += l - 1;
    }
  }
  const g = n + 2 * rand;
  const aria = beschriftung
    ? `role="img" aria-label="${beschriftung.replace(/[&<>"]/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[z]))}"`
    : 'aria-hidden="true"';
  return `<svg class="qr" viewBox="0 0 ${g} ${g}" ${aria} shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg"><rect width="${g}" height="${g}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
