// „Offline speichern“: Modelle und Vorschaubilder im Speicher des Geräts ablegen.
//
// Benutzt denselben Speicher (Cache „wuerfelwelt-modelle“) wie der Service Worker (sw.js), der
// Modelle schon beim Ansehen speichert. Die App-Hülle selbst speichert nur der Service Worker.

export const MODELL_CACHE = 'wuerfelwelt-modelle';
const PREFIX = 'wuerfelwelt-';

export const offlineMoeglich = () => 'caches' in window && window.isSecureContext;

const adresse = (pfad) => new URL(pfad, document.baseURI).href;
/** Dateien eines Modells: das Modell selbst und (falls vorhanden) das Vorschaubild */
const dateienVon = (m) => [m.datei, m.vorschau].filter(Boolean).map(adresse);

export class SpeicherVoll extends Error {}

/** Adressen aller gespeicherten Modelldateien */
export async function gespeicherteAdressen() {
  if (!offlineMoeglich()) return new Set();
  try {
    const cache = await caches.open(MODELL_CACHE);
    return new Set((await cache.keys()).map((r) => r.url));
  } catch {
    return new Set();
  }
}

/** Ist das Modell offline verfügbar? (Das Vorschaubild ist dafür nicht nötig.) */
export const istGespeichert = (m, adressen) => !m.eigen && adressen.has(adresse(m.datei));

/** Bittet den Browser, den Speicher nicht von selbst zu löschen (wirkt v. a. als App vom Home-Bildschirm) */
export async function dauerhaftBitten() {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}

/**
 * Speichert Modelle samt Vorschaubild.
 * @param {object[]} modelle
 * @param {{onFortschritt?: (p: {fertig: number, gesamt: number, anteil: number, modell: object}) => void, signal?: AbortSignal}} p
 *   anteil: 0…1 über alle Modelle (auch innerhalb einer Datei)
 */
export async function speichere(modelle, { onFortschritt = () => {}, signal } = {}) {
  const cache = await caches.open(MODELL_CACHE);
  const vorhanden = await gespeicherteAdressen();
  const offen = modelle.filter((m) => !m.eigen && dateienVon(m).some((u) => !vorhanden.has(u)));
  dauerhaftBitten();
  const melde = (fertig, teil, modell) => onFortschritt({ fertig, gesamt: offen.length, anteil: offen.length ? (fertig + teil) / offen.length : 1, modell });
  for (let i = 0; i < offen.length; i++) {
    const m = offen[i];
    melde(i, 0, m);
    const dateien = dateienVon(m).filter((u) => !vorhanden.has(u)).reverse(); // Vorschaubild zuerst (klein)
    for (const [j, url] of dateien.entries()) {
      const istModell = j === dateien.length - 1;
      // cache: 'no-store' → der Service Worker lässt die Anfrage durch, gespeichert wird hier
      const antwort = await fetch(url, { cache: 'no-store', signal });
      if (!antwort.ok) throw new Error(`${m.titel}: Datei nicht gefunden (${antwort.status})`);
      const inhalt = await lesen(antwort, (t) => { if (istModell) melde(i, t, m); }, signal);
      const kopf = new Headers(antwort.headers);
      kopf.set('Content-Length', String(inhalt.size));
      kopf.delete('Content-Encoding');
      try {
        await cache.put(url, new Response(inhalt, { status: 200, headers: kopf }));
      } catch (e) {
        if (e?.name === 'QuotaExceededError') throw new SpeicherVoll('Auf dem Gerät ist nicht genug Speicher frei.');
        throw e;
      }
    }
  }
  melde(offen.length, 0, null);
  return offen.length;
}

/** Liest eine Antwort und meldet dabei den Anteil (0…1), soweit die Größe bekannt ist */
async function lesen(antwort, onTeil, signal) {
  const gesamt = Number(antwort.headers.get('Content-Length')) || 0;
  if (!antwort.body || !gesamt || antwort.headers.get('Content-Encoding')) return antwort.blob();
  const leser = antwort.body.getReader();
  const teile = [];
  let geladen = 0;
  for (;;) {
    if (signal?.aborted) { leser.cancel(); throw new DOMException('Abgebrochen', 'AbortError'); }
    const { done, value } = await leser.read();
    if (done) break;
    teile.push(value);
    geladen += value.byteLength;
    onTeil(Math.min(1, geladen / gesamt));
  }
  return new Blob(teile, { type: antwort.headers.get('Content-Type') || '' });
}

/** Löscht die gespeicherten Dateien dieser Modelle */
export async function loesche(modelle) {
  const cache = await caches.open(MODELL_CACHE);
  await Promise.all(modelle.flatMap(dateienVon).map((u) => cache.delete(u)));
}

/** Löscht alle gespeicherten Modelle (die App selbst bleibt offline nutzbar) */
export async function loescheAlleModelle() {
  await caches.delete(MODELL_CACHE);
}

/** Größe einer gespeicherten Antwort, ohne große Dateien unnötig zu lesen */
async function groesse(antwort) {
  const laenge = Number(antwort.headers.get('Content-Length'));
  if (laenge && !antwort.headers.get('Content-Encoding')) return laenge;
  return (await antwort.blob()).size;
}

/**
 * Belegter Speicher in Bytes: Modelle und App (Hülle), dazu die Schätzung des Browsers.
 * @returns {Promise<{modelle: number, app: number, browser: {usage: number, quota: number}|null}>}
 */
export async function belegterSpeicher() {
  let modelle = 0;
  let app = 0;
  if (offlineMoeglich()) {
    for (const name of await caches.keys()) {
      if (!name.startsWith(PREFIX)) continue;
      const cache = await caches.open(name);
      for (const anfrage of await cache.keys()) {
        const antwort = await cache.match(anfrage);
        const n = antwort ? await groesse(antwort) : 0;
        if (name === MODELL_CACHE) modelle += n;
        else app += n;
      }
    }
  }
  let browser = null;
  try { browser = (await navigator.storage?.estimate?.()) || null; } catch { /* nicht verfügbar */ }
  return { modelle, app, browser };
}

export const mb = (bytes) => `${(bytes / 1048576).toLocaleString('de-DE', { minimumFractionDigits: bytes && bytes < 10485760 ? 1 : 0, maximumFractionDigits: 1 })} MB`;
