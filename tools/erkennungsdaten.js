// Werkzeug: Erkennungsdaten (.mind) für einen Würfel erzeugen.
// Läuft komplett lokal im Browser. Wird von tools/erkennungsdaten.html (zum Klicken)
// und von den Node-Skripten (automatisch über Playwright) benutzt.

import { Compiler } from '../vendor/mind-ar/mindar-image.prod.js';

export const ZIEL_PIXEL = 512; // Kantenlänge der Bildziele in Pixeln

/** Lädt Bilder (URLs oder Data-URLs) als <img>. */
export function ladeBilder(urls) {
  return Promise.all(urls.map((u) => new Promise((ok, err) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => err(new Error('Bild konnte nicht geladen werden: ' + String(u).slice(0, 80)));
    img.src = u;
  })));
}

/** Skaliert ein Bild auf ZIEL_PIXEL × ZIEL_PIXEL. */
export function aufZielgroesse(bild) {
  const c = document.createElement('canvas');
  c.width = c.height = ZIEL_PIXEL;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bild, 0, 0, ZIEL_PIXEL, ZIEL_PIXEL);
  return c;
}

/**
 * Kompiliert Bildziele mit dem MindAR-Compiler.
 * @param {(HTMLCanvasElement|HTMLImageElement)[]} bilder
 * @returns {Promise<{daten: Uint8Array, merkmale: {name:number, punkte:number, verfolgung:number}[]}>}
 */
export async function kompiliere(bilder, onFortschritt = () => {}) {
  const compiler = new Compiler();
  const roh = await compiler.compileImageTargets(bilder, (p) => onFortschritt(p));
  const daten = compiler.exportData();
  // Kennzahlen: Anzahl Merkmale für die Erkennung und für die Verfolgung je Seite
  const merkmale = roh.map((d, i) => ({
    index: i,
    punkte: d.matchingData.reduce((s, k) => s + k.maximaPoints.length + k.minimaPoints.length, 0),
    verfolgung: d.trackingData[1]?.points?.length ?? 0,
  }));
  return { daten, merkmale };
}

export function herunterladen(daten, dateiname) {
  const blob = new Blob([daten], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = dateiname;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Für die Node-Skripte (Playwright) global verfügbar machen
window.WW_TOOL = { ladeBilder, aufZielgroesse, kompiliere, ZIEL_PIXEL };
