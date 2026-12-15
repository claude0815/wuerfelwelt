// WürfelWelt – Service Worker: macht die App offline nutzbar.
//
// • App-Hülle (HTML, CSS, JavaScript, Bibliotheken, Erkennungsdaten, Symbole, Bastelvorlagen):
//   wird beim ersten Besuch vollständig gespeichert, im Cache „wuerfelwelt-huelle-<Stand>“.
//   Eine neue Version hat einen neuen Stand. Sie wird im Hintergrund geladen, die App zeigt
//   „Neue Version verfügbar – neu laden“. Danach wird der alte Cache gelöscht. Unveränderte
//   Dateien werden dabei nicht neu heruntergeladen.
// • Modelle und Vorschaubilder (models/…): werden beim Ansehen gespeichert, im Cache
//   „wuerfelwelt-modelle“ (bleibt bei Updates erhalten). Im Hintergrund wird geprüft, ob sich
//   die Datei auf dem Server geändert hat.
// • catalog.json, config.js, texte/: kommen sofort aus dem Speicher und werden im Hintergrund
//   aktualisiert. So kommen Änderungen, die direkt auf GitHub gemacht wurden,
//   beim nächsten Öffnen an.
// • Anfragen an andere Adressen gibt es nicht (Datenschutz). Sie würden nicht angefasst.
//
// Die Dateiliste und der Stand werden mit `npm run offline` erzeugt. `npm run pruefen` meldet,
// wenn sie veraltet ist.

/* ---- automatisch erzeugt (npm run offline) – nicht von Hand ändern ---- */
const STAND = '0.8.0-9a8e594b';
const HUELLE = {
  "LICENSE": '647ee575f7',
  "catalog.json": '',
  "config.js": '',
  "css/app.css": '3c56975e75',
  "icons/apple-touch-icon.png": '1c5e63f32d',
  "icons/favicon-32.png": 'f59754e8c2',
  "icons/icon-192.png": '069cc010a3',
  "icons/icon-512.png": 'dddaef199c',
  "icons/icon-maskable-512.png": '126bc6f177',
  "icons/icon.svg": '144a408eba',
  "index.html": 'd014a24213',
  "js/app/aktualisierung.js": '8365fe1b48',
  "js/app/eigenes-modell.js": '4ae9fcc223',
  "js/app/einstellungen.js": 'f7d4ca237e',
  "js/app/katalog.js": '30b8f61728',
  "js/app/lizenzen.js": 'ce1e93652f',
  "js/app/modellseite.js": '8d5cefcd20',
  "js/app/offline.js": '8625a2e52f',
  "js/app/qr-druckseite.js": 'f4b70a3521',
  "js/app/qr.js": '7a4c060353',
  "js/app/symbole.js": '45ac4f7baa',
  "js/app/textseite.js": 'cc538fbb40',
  "js/app/weiterer-wuerfel.js": '2308b5a93a',
  "js/ar/ar-view.js": '856dafb7c6',
  "js/ar/camera.js": 'f4263e7c78',
  "js/ar/cube-geometry.js": '2ec60c614b',
  "js/ar/cube-tracker.js": '5eb2c33267',
  "js/ar/debug-panel.js": '4f53e7e4cf',
  "js/ar/mind-format.js": '797ca8fc16',
  "js/ar/model-loader.js": '2e7aeb1a1b',
  "js/ar/one-euro.js": '5bd98c17b6',
  "js/ar/optionen.js": '314be2bb2b',
  "js/ar/pose-refine.js": '20d271900b',
  "js/main.js": '060b961f11',
  "manifest.webmanifest": 'ecb041e197',
  "print/qr.html": '62cb2dd88b',
  "print/wuerfelwelt-wuerfel-gross.pdf": 'e35c1eec4b',
  "print/wuerfelwelt-wuerfel.pdf": 'c9ab31999d',
  "targets/wuerfelwelt.mind": '8eebbc6020',
  "texte/datenschutz.html": '',
  "texte/impressum.html": '',
  "texte/modelle-finden.html": '',
  "vendor/mind-ar/LICENSE": '4f3aa5215a',
  "vendor/mind-ar/controller-mGt1s8dJ.js": 'ed168cf980',
  "vendor/mind-ar/mindar-image.prod.js": 'a64f3805e6',
  "vendor/mind-ar/ui-fBadYuor.js": '74f62f3ba2',
  "vendor/model-viewer/LICENSE": 'cfc7749b96',
  "vendor/model-viewer/meshopt-decoder.js": '8793dfffc4',
  "vendor/model-viewer/model-viewer.min.js": '9fc5a8ed24',
  "vendor/qrcode/LICENSE": '93ce4e63ea',
  "vendor/qrcode/qrcode.mjs": 'ea91d7118a',
  "vendor/three/LICENSE": '8b378ebe60',
  "vendor/three/draco/LICENSE": '2260d58dda',
  "vendor/three/draco/draco_decoder.wasm": 'a680d927be',
  "vendor/three/draco/draco_wasm_wrapper.js": '8bb2952d2b',
  "vendor/three/three.bundle.min.js": 'a040260268',
};
/* ---- Ende ---- */

const PREFIX = 'wuerfelwelt-';
const HUELLEN_CACHE = `${PREFIX}huelle-${STAND}`;
const MODELL_CACHE = `${PREFIX}modelle`;
const STAND_DATEI = '__stand.json'; // Prüfsummen der Hülle, im Cache neben den Dateien
const BASIS = new URL('./', self.location.href); // Ordner, in dem sw.js liegt
const DATEIEN = new Map(Object.entries(HUELLE));
const PRUEF_ABSTAND_MS = 60 * 60 * 1000; // ein Modell höchstens einmal pro Stunde auf Änderungen prüfen
const geprueft = new Map();

const adresse = (pfad) => new URL(pfad, BASIS).href;
const immerAktuell = (pfad) => pfad === 'catalog.json' || pfad === 'config.js' || pfad.startsWith('texte/');

// ---------- Installieren: Hülle speichern ----------

self.addEventListener('install', (event) => {
  event.waitUntil(huelleSpeichern());
});

/** Letzter vollständig gespeicherter Stand (für Dateien, die sich nicht geändert haben) */
async function vorherigeHuelle() {
  for (const name of (await caches.keys()).reverse()) {
    if (!name.startsWith(`${PREFIX}huelle-`) || name === HUELLEN_CACHE) continue;
    const cache = await caches.open(name);
    const liste = await cache.match(adresse(STAND_DATEI));
    if (liste) {
      try { return { cache, summen: await liste.json() }; } catch { /* beschädigt: weitersuchen */ }
    }
  }
  return null;
}

/** Safari verwendet umgeleitete Antworten nicht für Seitenaufrufe – daher eine saubere Kopie */
async function ohneUmleitung(antwort) {
  if (!antwort.redirected) return antwort;
  return new Response(await antwort.blob(), { status: antwort.status, statusText: antwort.statusText, headers: antwort.headers });
}

async function huelleSpeichern() {
  const cache = await caches.open(HUELLEN_CACHE);
  const vorher = await vorherigeHuelle();
  const offen = [...DATEIEN];
  const arbeiter = Array.from({ length: 6 }, async () => {
    while (offen.length) {
      const [pfad, summe] = offen.shift();
      const url = adresse(pfad);
      // unverändert (gleiche Prüfsumme): aus dem alten Stand übernehmen statt neu herunterladen.
      // catalog.json, config.js und texte/ haben keine Prüfsumme und werden immer neu geladen.
      if (summe && vorher && vorher.summen[pfad] === summe) {
        const alt = await vorher.cache.match(url);
        if (alt) { await cache.put(url, alt); continue; }
      }
      const antwort = await fetch(url, { cache: 'reload' });
      if (!antwort.ok) throw new Error(`${pfad} konnte nicht geladen werden (${antwort.status})`);
      await cache.put(url, await ohneUmleitung(antwort));
    }
  });
  await Promise.all(arbeiter);
  // zuletzt: erst damit gilt der Stand als vollständig
  await cache.put(adresse(STAND_DATEI), new Response(JSON.stringify(HUELLE), { headers: { 'Content-Type': 'application/json' } }));
}

// ---------- Aktivieren: alte Stände löschen ----------

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(`${PREFIX}huelle-`) && name !== HUELLEN_CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

// Die App schickt „aktualisieren“, wenn auf „Neu laden“ getippt wurde
self.addEventListener('message', (event) => {
  if (event.data?.typ === 'aktualisieren') self.skipWaiting();
  if (event.data?.typ === 'stand') event.source?.postMessage({ typ: 'stand', stand: STAND });
});

// ---------- Anfragen beantworten ----------

self.addEventListener('fetch', (event) => {
  const anfrage = event.request;
  if (anfrage.method !== 'GET' || anfrage.headers.has('range')) return;
  const url = new URL(anfrage.url);
  if (url.origin !== BASIS.origin || !url.pathname.startsWith(BASIS.pathname)) return;
  let pfad;
  try { pfad = decodeURIComponent(url.pathname.slice(BASIS.pathname.length)); } catch { return; }

  if (anfrage.mode === 'navigate') {
    event.respondWith(seite(anfrage, pfad));
  } else if (pfad.startsWith('models/')) {
    // „Offline speichern“ der App lädt mit cache: 'no-store' und speichert selbst
    if (anfrage.cache !== 'no-store') event.respondWith(modell(event, url));
  } else if (DATEIEN.has(pfad)) {
    event.respondWith(huellenDatei(event, pfad));
  }
  // alles andere (z. B. eine neue Datei, die noch nicht in der Liste steht): normal aus dem Netz
});

async function ausHuelle(pfad) {
  return (await caches.open(HUELLEN_CACHE)).match(adresse(pfad));
}

/** Seitenaufruf (index.html, print/qr.html, auch mit ?…): aus der Hülle, sonst aus dem Netz */
async function seite(anfrage, pfad) {
  const datei = pfad === '' || pfad.endsWith('/') ? `${pfad}index.html` : pfad;
  if (DATEIEN.has(datei)) {
    const gespeichert = await ausHuelle(datei);
    if (gespeichert) return gespeichert;
  }
  try {
    return await fetch(anfrage);
  } catch {
    return new Response(
      `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline</title><body style="font:1.2rem system-ui,sans-serif;padding:2rem;max-width:36rem">
<h1>Keine Verbindung</h1><p>Diese Seite ist ohne Internet nicht verfügbar.</p>
<p><a href="${adresse('./')}">Zur Startseite</a></p></body></html>`,
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

/** Datei der Hülle: aus dem Speicher; catalog.json, config.js und texte/ zusätzlich im Hintergrund auffrischen */
async function huellenDatei(event, pfad) {
  const gespeichert = await ausHuelle(pfad);
  if (!immerAktuell(pfad)) return gespeichert || fetch(event.request);
  const neu = fetch(adresse(pfad), { cache: 'no-cache' }).then(async (antwort) => {
    if (antwort.ok) await (await caches.open(HUELLEN_CACHE)).put(adresse(pfad), antwort.clone());
    return antwort;
  });
  if (!gespeichert) return neu;
  event.waitUntil(neu.catch(() => {}));
  return gespeichert;
}

/** Modell oder Vorschaubild: aus dem Speicher, sonst laden und speichern */
async function modell(event, url) {
  const schluessel = url.origin + url.pathname;
  const cache = await caches.open(MODELL_CACHE);
  const gespeichert = await cache.match(schluessel, { ignoreVary: true });
  if (gespeichert) {
    event.waitUntil(auffrischen(cache, schluessel, gespeichert));
    return gespeichert;
  }
  const antwort = await fetch(event.request);
  if (antwort.status === 200) event.waitUntil(cache.put(schluessel, antwort.clone()).catch(() => { /* Speicher voll */ }));
  return antwort;
}

/** Fragt beim Server nach, ob sich die Datei geändert hat (kostet fast nichts, wenn nicht) */
async function auffrischen(cache, schluessel, gespeichert) {
  const jetzt = Date.now();
  if (jetzt - (geprueft.get(schluessel) || 0) < PRUEF_ABSTAND_MS) return;
  geprueft.set(schluessel, jetzt);
  const etag = gespeichert.headers.get('ETag');
  const geaendert = gespeichert.headers.get('Last-Modified');
  if (!etag && !geaendert) return;
  try {
    const antwort = await fetch(schluessel, {
      cache: 'no-store',
      headers: etag ? { 'If-None-Match': etag } : { 'If-Modified-Since': geaendert },
    });
    if (antwort.status === 200) await cache.put(schluessel, antwort);
  } catch { /* offline */ }
}
