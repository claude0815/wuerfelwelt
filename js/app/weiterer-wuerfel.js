// Weiterer Würfel: eine .mind-Datei vom Gerät laden, damit die App neben dem WürfelWelt-Würfel noch
// einen anderen Würfel erkennt. Die Datei bleibt im Speicher dieses Geräts, sie wird nie hochgeladen.
// Erzeugen lässt sie sich mit tools/erkennungsdaten.html (siehe docs/WUERFEL-ERKENNUNG-ERZEUGEN.md).

import { CONFIG } from '../../config.js';
import { pruefeErkennungsdaten } from '../ar/mind-format.js';

const CACHE = 'wuerfelwelt-wuerfel'; // bleibt bei Updates der App erhalten (sw.js löscht nur alte Hüllen)
const adresse = () => new URL('lokal/weiterer-wuerfel.mind', document.baseURI).href;

export class WuerfelDateiFehler extends Error {}

export const weitererWuerfelMoeglich = () => 'caches' in window && window.isSecureContext;

/** Prüft die Datei und legt sie auf dem Gerät ab (ersetzt eine frühere). */
export async function weiterenWuerfelSpeichern(datei) {
  const maxMB = CONFIG.weitererWuerfelMaxMB || 20;
  if (!datei?.size) throw new WuerfelDateiFehler('Die Datei ist leer.');
  if (datei.size > maxMB * 1024 * 1024) throw new WuerfelDateiFehler(`Die Datei ist zu groß. Es gehen höchstens ${maxMB} MB.`);
  const daten = new Uint8Array(await datei.arrayBuffer());
  try {
    pruefeErkennungsdaten(daten, CONFIG.wuerfel.eigen.seiten.length);
  } catch (e) {
    throw new WuerfelDateiFehler(`Diese Datei passt nicht: ${e.message}`);
  }
  const cache = await caches.open(CACHE);
  try {
    await cache.put(adresse(), new Response(daten, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(daten.length),
        'X-Dateiname': encodeURIComponent(datei.name || 'Würfel.mind'),
      },
    }));
  } catch (e) {
    if (e?.name === 'QuotaExceededError') throw new WuerfelDateiFehler('Auf dem Gerät ist nicht genug Speicher frei.');
    throw e;
  }
  navigator.storage?.persist?.().catch(() => {});
}

export async function weiterenWuerfelLoeschen() {
  await caches.delete(CACHE);
}

async function gespeichert() {
  if (!weitererWuerfelMoeglich() || !(await caches.has(CACHE))) return null;
  return (await (await caches.open(CACHE)).match(adresse())) ?? null;
}

/** Dateiname des geladenen Würfels (null: keiner) */
export async function weitererWuerfelName() {
  const antwort = await gespeichert().catch(() => null);
  return antwort ? decodeURIComponent(antwort.headers.get('X-Dateiname') || 'Würfel.mind') : null;
}

/** Würfeldefinition wie in config.js, mit den Daten statt einer Adresse (null: keiner geladen) */
export async function weitererWuerfel() {
  try {
    const antwort = await gespeichert();
    if (!antwort) return null;
    const daten = new Uint8Array(await antwort.arrayBuffer());
    const { basis, abdeckung, seiten } = CONFIG.wuerfel.eigen; // gleiches Faltnetz, gleiche Reihenfolge
    pruefeErkennungsdaten(daten, seiten.length);
    return { name: 'Weiterer Würfel', ziel: 'weiterer', daten, basis, abdeckung, seiten };
  } catch (e) {
    console.warn('Weiterer Würfel:', e); // der eigene Würfel funktioniert trotzdem
    return null;
  }
}
