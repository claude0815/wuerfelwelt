// Meldet den Service Worker (sw.js) an und zeigt „Neue Version verfügbar – neu laden“.
//
// Mit ?nosw in der Adresse wird kein Service Worker benutzt und ein vorhandener abgemeldet
// (für Tests und die Fehlersuche; danach einmal neu laden).

const PRUEFEN_ALLE_MS = 30 * 60 * 1000; // beim Zurückkehren in die App höchstens alle 30 min nach Updates sehen

let leiste = null;

function zeigeLeiste(text, onNeuLaden) {
  leiste?.remove();
  leiste = document.createElement('div');
  leiste.className = 'update-leiste';
  leiste.setAttribute('role', 'status');
  leiste.innerHTML = `
    <p></p>
    <button type="button" class="knopf" data-a="laden">Neu laden</button>
    <button type="button" class="textknopf" data-a="spaeter">Später</button>`;
  leiste.querySelector('p').textContent = text;
  leiste.querySelector('[data-a="laden"]').addEventListener('click', (e) => {
    e.currentTarget.disabled = true;
    onNeuLaden();
  });
  leiste.querySelector('[data-a="spaeter"]').addEventListener('click', () => { leiste.remove(); leiste = null; });
  document.body.append(leiste);
}

/**
 * @param {{aus?: boolean}} p  aus: keinen Service Worker benutzen (?nosw)
 * @returns {Promise<ServiceWorkerRegistration|null>}
 */
export async function serviceWorkerAnmelden({ aus = false } = {}) {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return null;
  const sw = navigator.serviceWorker;
  if (aus) {
    for (const r of await sw.getRegistrations()) await r.unregister();
    return null;
  }

  const hatteController = !!sw.controller;
  let neuLaden = false;
  sw.addEventListener('controllerchange', () => {
    if (neuLaden) location.reload();
    // in einem anderen Fenster der App wurde aktualisiert: dieses Fenster hat noch alte Dateien
    else if (hatteController) zeigeLeiste('Die App wurde aktualisiert.', () => location.reload());
  });

  const reg = await sw.register('sw.js', { updateViaCache: 'none' });

  const neueVersion = (worker) => {
    if (!worker || !sw.controller) return; // erste Installation: nichts zu melden
    zeigeLeiste('Neue Version verfügbar.', () => {
      neuLaden = true;
      if (reg.waiting) reg.waiting.postMessage({ typ: 'aktualisieren' });
      else location.reload();
    });
  };
  if (reg.waiting) neueVersion(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed') neueVersion(w); });
  });

  // Als App vom Home-Bildschirm bleibt die Seite oft tagelang offen: beim Zurückkehren nachsehen
  let zuletzt = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - zuletzt < PRUEFEN_ALLE_MS) return;
    zuletzt = Date.now();
    reg.update().catch(() => { /* offline */ });
  });
  return reg;
}
