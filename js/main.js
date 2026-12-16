// WürfelWelt – Steuerung der Seiten: Katalog (Start), Modellseite, Quellen & Lizenzen, AR-Ansicht.
//
// Adressen (Hash-Routing, funktioniert auf GitHub Pages ohne Server-Einstellungen):
//   #/                 Katalog
//   #/modell/<id>      Modellseite, z. B. #/modell/herz-mensch (auch als direkter Link/QR-Code)
//   #/lizenzen         Quellen & Lizenzen
//   #/eigenes          eigenes Modell (GLB vom Gerät, nur solange die Seite offen ist)
//   #/einstellungen    Einstellungen (#/einstellungen/offline springt zum Offline-Speicher)
//   #/modelle-finden   Linksammlung: wo es weitere kostenlose Modelle gibt (texte/modelle-finden.html)
//   #/ar               AR-Ansicht (nur nach Tippen erreichbar, weil die Kamera eine Geste braucht)
//
// URL-Parameter: ?debug (Testanzeige in der AR-Ansicht), ?nosw (ohne Offline-Speicher/Service Worker),
// ?wuerfel=eigen bzw. ?wuerfel=weiterer (nur diesen Würfel suchen), weitere für die AR-Ansicht siehe
// js/ar/optionen.js

import { CONFIG } from '../config.js';
import { KatalogSeite, ladeKatalog } from './app/katalog.js';
import { ModellSeite } from './app/modellseite.js';
import { zeigeLizenzen } from './app/lizenzen.js';
import { EinstellungsSeite } from './app/einstellungen.js';
import { zeigeText, TEXTE } from './app/textseite.js';
import { serviceWorkerAnmelden } from './app/aktualisierung.js';
import { gespeicherteAdressen, istGespeichert } from './app/offline.js';
import { eigenesModell, eigenesModellFreigeben, DateiFehler } from './app/eigenes-modell.js';
import { weitererWuerfel } from './app/weiterer-wuerfel.js';
import { symbol } from './app/symbole.js';
import { arOptionen } from './ar/optionen.js';

const SPEICHER_MODELL = 'wuerfelwelt.modell';
const SPEICHER_KAMERABILD = 'wuerfelwelt.kamerabild';
const params = new URLSearchParams(location.search);
const debug = params.has('debug');

const lies = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const merke = (k, v) => { try { localStorage.setItem(k, v); } catch { /* privater Modus */ } };

// ---------- Grundgerüst ----------

document.title = CONFIG.name;
document.querySelectorAll('[data-text]').forEach((el) => { el.textContent = CONFIG[el.dataset.text]; });
document.documentElement.style.setProperty('--primaer', CONFIG.farben.primaer);
document.querySelectorAll('[data-symbol]').forEach((el) => { el.insertAdjacentHTML('afterbegin', symbol(el.dataset.symbol)); });
// Läuft als App vom Home-Bildschirm? Dann braucht es z. B. die Anleitung zum Installieren nicht.
if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) document.documentElement.classList.add('als-app');

const seiten = {
  katalog: document.getElementById('katalog'),
  modell: document.getElementById('modell'),
  lizenzen: document.getElementById('lizenzen'),
  einstellungen: document.getElementById('einstellungen'),
  text: document.getElementById('text'),
};
const arRoot = document.getElementById('ar');

// ---------- Würfel ----------
// Die App sucht den Würfel aus config.js und, falls in den Einstellungen geladen, einen weiteren
// gleichzeitig und nimmt den, den sie zuerst erkennt.
// Für Tests und die Fehlersuche beschränkt ?wuerfel=eigen bzw. ?wuerfel=weiterer die Suche auf einen.

const nurWuerfel = params.get('wuerfel');
let wuerfelStand = 0; // zählt hoch, wenn in den Einstellungen ein Würfel geladen oder entfernt wurde

async function wuerfelAuswahl() {
  const stand = wuerfelStand;
  const alle = { ...CONFIG.wuerfel };
  const weiterer = await weitererWuerfel();
  if (weiterer) alle.weiterer = weiterer;
  const einer = nurWuerfel && Object.hasOwn(alle, nurWuerfel) ? nurWuerfel : null;
  return { cubes: einer ? [alle[einer]] : Object.values(alle), cubeKey: `${einer ?? 'alle'}-${stand}` };
}
try { localStorage.removeItem('wuerfelwelt.wuerfel'); } catch { /* frühere Würfelwahl (bis 0.6), wird nicht mehr gebraucht */ }

// „Bastelvorlagen“ springt zum Abschnitt weiter unten (ohne die Adresse zu ändern)
document.querySelector('[data-springe]')?.addEventListener('click', (e) => {
  const ziel = document.getElementById(e.currentTarget.dataset.springe);
  ziel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  ziel?.querySelector('h2')?.setAttribute('tabindex', '-1');
  ziel?.querySelector('h2')?.focus({ preventScroll: true });
});

const debugLink = document.getElementById('debug-link');
debugLink.innerHTML = debug
  ? 'Debug-Anzeige ist an. <a href="./">Ohne Debug-Anzeige</a>'
  : '<a href="?debug">Mit Debug-Anzeige (für Tests)</a>';

// ---------- Katalog ----------

let katalog;
try {
  katalog = await ladeKatalog();
} catch (e) {
  console.error(e);
  seiten.katalog.querySelector('.kacheln').innerHTML = '<li class="fehlermeldung">Der Katalog konnte nicht geladen werden. Bitte die Seite neu laden.</li>';
  throw e;
}
const finde = (id) => katalog.modelle.find((m) => m.id === id);
const katalogSeite = new KatalogSeite(seiten.katalog, katalog);
seiten.katalog.querySelector('.nichts button').addEventListener('click', () => katalogSeite.filterZuruecksetzen());

/** Häkchen „offline gespeichert“ auf den Kacheln */
async function offlineMarken() {
  const adressen = await gespeicherteAdressen();
  katalogSeite.markiereOffline((m) => istGespeichert(m, adressen));
}
offlineMarken();

// Ohne Internet: Hinweis, dass nur gespeicherte Modelle gehen
const offlineHinweis = document.getElementById('offline-hinweis');
const onlineStatus = () => { offlineHinweis.hidden = navigator.onLine !== false; };
window.addEventListener('online', onlineStatus);
window.addEventListener('offline', onlineStatus);
onlineStatus();

function startModell() {
  return finde(params.get('modell')) || finde(lies(SPEICHER_MODELL)) || katalog.modelle[0];
}
function zeigeStartModell() {
  const m = startModell();
  document.getElementById('start-modell').textContent = m ? `mit: ${m.titel}` : '';
}
zeigeStartModell();

// ---------- AR-Ansicht ----------

let arModul = null;
let ar = null;
let arStart = null; // Modell, mit dem die AR-Ansicht geöffnet wurde
let arModell = null; // Modell, das gerade in der AR-Ansicht zu sehen ist
let nachAR = null; // nach dem Schließen: Modellseite dieses Modells zeigen (falls gewechselt)

/** Modelle, zwischen denen in der AR-Ansicht gewechselt wird: alle des gleichen Fachs */
const arListe = (modell) => (modell.eigen ? [modell] : katalog.modelle.filter((m) => m.fach === modell.fach));

async function oeffneAR(modell) {
  if (!modell) return;
  if (!modell.eigen) merke(SPEICHER_MODELL, modell.id);
  zeigeStartModell();
  arStart = arModell = modell;
  arModul ??= import('./ar/ar-view.js');
  const [{ ARView }, wuerfel] = await Promise.all([arModul, wuerfelAuswahl()]);
  ar?.setWuerfel(wuerfel.cubes, wuerfel.cubeKey);
  if (!ar) {
    ar = new ARView(arRoot, {
      ...wuerfel,
      options: arOptionen(params),
      debug,
      onClose: () => schliesseAR(true),
      onWechsel: (m) => {
        arModell = m;
        if (!m.eigen) merke(SPEICHER_MODELL, m.id);
      },
      kamerabild: lies(SPEICHER_KAMERABILD) !== 'aus',
      onKamerabild: (an) => merke(SPEICHER_KAMERABILD, an ? 'an' : 'aus'),
    });
    if (debug) arRoot.classList.add('debug');
    window.__ww = ar; // für Tests und die Fehlersuche
  }
  // 3D-Vorschau der Modellseite freigeben, damit Safari genug Speicher für die AR-Ansicht hat
  modellSeite.leeren();
  if (location.hash !== '#/ar') history.pushState({ ar: true }, '', '#/ar');
  for (const s of Object.values(seiten)) s.hidden = true;
  arRoot.hidden = false;
  await ar.open(modell, arListe(modell));
}

async function schliesseAR(perKnopf = false) {
  // Wurde in der AR-Ansicht gewechselt, danach die Seite des zuletzt gezeigten Modells zeigen
  nachAR = arModell && arModell !== arStart && !arModell.eigen ? arModell.id : null;
  arStart = arModell = null;
  if (ar?.offen) await ar.close();
  arRoot.hidden = true;
  if (perKnopf && location.hash === '#/ar') history.back(); // zurück zur vorherigen Seite
  else route();
}

function arFehler(e) {
  console.error(e);
  alert(`Die AR-Ansicht konnte nicht gestartet werden: ${e.message}`);
}

document.getElementById('start-ar').addEventListener('click', () => oeffneAR(startModell()).catch(arFehler));

// ---------- Seiten ----------

const modellSeite = new ModellSeite(seiten.modell, {
  onWuerfel: (m) => oeffneAR(m).catch(arFehler),
  onDateiWaehlen: () => dateiWaehlen(),
  onGespeichert: () => offlineMarken(),
});

const einstellungen = new EinstellungsSeite(seiten.einstellungen, {
  katalog,
  onGespeichert: () => offlineMarken(),
  onWuerfel: () => { wuerfelStand += 1; },
});

// ---------- Eigenes Modell (bleibt auf dem Gerät) ----------

let eigenes = null;
const dateiFeld = document.getElementById('eigene-datei');

function dateiWaehlen() {
  dateiFeld.value = ''; // dieselbe Datei nochmal wählen können
  dateiFeld.click();
}
document.getElementById('eigenes-oeffnen').addEventListener('click', dateiWaehlen);

dateiFeld.addEventListener('change', async () => {
  const datei = dateiFeld.files?.[0];
  if (!datei) return;
  const meldung = document.querySelector('main:not([hidden]) .datei-fehler');
  if (meldung) meldung.hidden = true;
  try {
    const neu = await eigenesModell(datei);
    eigenesModellFreigeben(eigenes);
    eigenes = neu;
    if (location.hash === '#/eigenes') route();
    else location.hash = '#/eigenes';
  } catch (e) {
    if (!(e instanceof DateiFehler)) console.error(e);
    const text = e instanceof DateiFehler ? e.message : 'Die Datei konnte nicht geöffnet werden.';
    if (meldung) {
      meldung.textContent = text;
      meldung.hidden = false;
      meldung.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else {
      alert(text);
    }
  }
});

let aktuell = null;
let katalogScroll = 0;

function zeigeSeite(name, modell) {
  if (aktuell === 'katalog' && name !== 'katalog') katalogScroll = window.scrollY;
  if (aktuell === 'modell' && name !== 'modell') modellSeite.leeren();
  if (aktuell === 'einstellungen' && name !== 'einstellungen') einstellungen.leeren();
  for (const [k, el] of Object.entries(seiten)) el.hidden = k !== name;

  if (name === 'modell') {
    modellSeite.zeige(modell);
    document.title = modell ? `${modell.titel} – ${CONFIG.name}` : CONFIG.name;
    window.scrollTo(0, 0);
  } else if (name === 'lizenzen') {
    zeigeLizenzen(seiten.lizenzen, katalog);
    document.title = `Quellen und Lizenzen – ${CONFIG.name}`;
    window.scrollTo(0, 0);
  } else if (name === 'einstellungen') {
    einstellungen.zeige(modell); // hier: Abschnitt, z. B. 'offline'
    document.title = `Einstellungen – ${CONFIG.name}`;
  } else if (name === 'text') {
    document.title = `${TEXTE[modell].titel} – ${CONFIG.name}`;
    window.scrollTo(0, 0);
    zeigeText(seiten.text, modell).then(() => {
      if (aktuell === 'text') seiten.text.querySelector('h1')?.focus({ preventScroll: true });
    });
  } else {
    offlineMarken();
    document.title = CONFIG.name;
    zeigeStartModell();
    requestAnimationFrame(() => window.scrollTo(0, katalogScroll));
  }
  // Für VoiceOver: Fokus auf die Überschrift der neuen Seite (nicht beim ersten Laden)
  if (aktuell !== null && aktuell !== name) seiten[name].querySelector('h1')?.focus({ preventScroll: true });
  aktuell = name;
}

function route() {
  const hash = location.hash || '#/';
  if (hash === '#/ar') {
    // Direkt aufgerufen (Lesezeichen, Neuladen): Die Kamera darf erst nach Tippen starten
    if (!ar?.offen) {
      history.replaceState(null, '', location.pathname + location.search + '#/');
      route();
    }
    return;
  }
  if (ar?.offen) { schliesseAR(false); return; }
  arRoot.hidden = true;
  const [teil, id] = hash.replace(/^#\/?/, '').split('/');
  if (teil === 'modell' && nachAR && nachAR !== decodeURIComponent(id || '')) {
    // Aus der AR-Ansicht zurück, dort wurde gewechselt → Seite des zuletzt gezeigten Modells
    const neu = nachAR;
    nachAR = null;
    history.replaceState(null, '', `#/modell/${encodeURIComponent(neu)}`);
    zeigeSeite('modell', finde(neu));
    return;
  }
  nachAR = null;
  if (teil === 'eigenes' && !eigenes) {
    // Nach dem Neuladen ist die Datei weg (sie wird nirgends gespeichert)
    history.replaceState(null, '', location.pathname + location.search + '#/');
    zeigeSeite('katalog');
  } else if (teil === 'eigenes') zeigeSeite('modell', eigenes);
  else if (teil === 'modell') zeigeSeite('modell', finde(decodeURIComponent(id || '')));
  else if (teil === 'lizenzen') zeigeSeite('lizenzen');
  else if (teil === 'einstellungen') zeigeSeite('einstellungen', id);
  else if (TEXTE[teil]) zeigeSeite('text', teil);
  else zeigeSeite('katalog');
}

window.addEventListener('hashchange', route);
route();

// AR-Modul im Hintergrund vorladen, damit „Würfel starten“ schnell geht
const vorladen = () => { arModul ??= import('./ar/ar-view.js'); };
if ('requestIdleCallback' in window) requestIdleCallback(vorladen, { timeout: 3000 });
else setTimeout(vorladen, 1500);

// Offline-Speicher (Service Worker) erst nach dem Laden anmelden, damit der Start nicht wartet
const anmelden = () => serviceWorkerAnmelden({ aus: params.has('nosw') }).catch((e) => console.warn('Service Worker:', e));
if (document.readyState === 'complete') anmelden();
else window.addEventListener('load', anmelden, { once: true });
