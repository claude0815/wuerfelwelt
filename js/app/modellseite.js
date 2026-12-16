// Modellseite: drehbare 3D-Vorschau (model-viewer), Kurztext, Quelle/Lizenz und Knöpfe.

import { esc, fachName, stufeName } from './katalog.js';
import { symbol } from './symbole.js';
import { qrSvg, modellAdresse } from './qr.js';
import { offlineMoeglich, gespeicherteAdressen, istGespeichert, speichere, SpeicherVoll } from './offline.js';
import { hatSchichten, gewaehlteSchicht, merkeSchicht, zeigeSchichtModelViewer } from './schichten.js';

let modelViewerGeladen = null;

/**
 * Lädt model-viewer (lokale Kopie in vendor/) erst, wenn eine Modellseite geöffnet wird.
 * Die Adressen der Decoder zeigen auf lokale Dateien – sonst würde model-viewer sie von
 * Google-Servern laden (Datenschutz, siehe docs/ANFORDERUNGEN.md).
 */
export function ladeModelViewer() {
  if (!modelViewerGeladen) {
    const basis = new URL('./', document.baseURI);
    const lokal = (pfad) => new URL(pfad, basis).href;
    self.ModelViewerElement = Object.assign(self.ModelViewerElement || {}, {
      dracoDecoderLocation: lokal('vendor/three/draco/'),
      meshoptDecoderLocation: lokal('vendor/model-viewer/meshopt-decoder.js'),
      // KTX2-Texturen und Lottie nutzen unsere Modelle nicht; die Adressen zeigen trotzdem
      // auf die eigene Seite, damit nie ein fremder Server angefragt wird.
      ktx2TranscoderLocation: lokal('vendor/model-viewer/basis/'),
      lottieLoaderLocation: lokal('vendor/model-viewer/lottie.js'),
    });
    modelViewerGeladen = import('../../vendor/model-viewer/model-viewer.min.js');
  }
  return modelViewerGeladen;
}

/** Dateiname für den Download: Titel ohne Zeichen, die Dateisysteme nicht mögen */
function dateiname(titel) {
  return `${String(titel).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Modell'}.glb`;
}

export class ModellSeite {
  /**
   * @param {HTMLElement} root
   * @param {{onWuerfel: (modell: object) => void, onDateiWaehlen?: () => void, onGespeichert?: () => void}} p
   *   onDateiWaehlen: „Andere Datei wählen“ bei einem eigenen Modell
   *   onGespeichert: ein Modell wurde offline gespeichert
   */
  constructor(root, { onWuerfel, onDateiWaehlen = () => {}, onGespeichert = () => {} }) {
    this.root = root;
    this.onWuerfel = onWuerfel;
    this.onDateiWaehlen = onDateiWaehlen;
    this.onGespeichert = onGespeichert;
    this.modell = null;
  }

  zeige(modell) {
    this.leeren();
    this.modell = modell;
    if (!modell) {
      this.root.innerHTML = `
        <nav class="seitenkopf"><a class="zurueck" href="#/">${symbol('zurueck')}<span>Alle Modelle</span></a></nav>
        <h1 tabindex="-1">Modell nicht gefunden</h1>
        <p>Dieses Modell gibt es nicht (mehr). Vielleicht wurde der Link falsch abgetippt.</p>
        <p><a class="knopf gross" href="#/">Zu allen Modellen</a></p>`;
      return;
    }
    const m = modell;
    const mb = (b) => `${(b / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
    const stufen = (m.stufen || []).map((s) => `<span class="marke">${esc(stufeName(s))}</span>`).join('');
    const marken = m.eigen
      ? `<span class="marke fach" data-fach="alle">${symbol('datei')}Eigenes Modell · ${mb(m.groesse || 0)}</span>`
      : `<span class="marke fach" data-fach="${esc(m.fach)}">${symbol(m.fach)}${esc(fachName(m.fach))}</span>${stufen}`;
    const dritterKnopf = m.eigen
      ? `<button type="button" class="knopf gross zweit" data-a="datei">${symbol('datei')}<span>Andere Datei wählen</span></button>`
      : `<a class="knopf gross zweit" href="${esc(m.datei)}" download="${esc(dateiname(m.titel))}">${symbol('herunterladen')}<span>Herunterladen</span></a>
         <button type="button" class="knopf gross zweit" data-a="qr" aria-haspopup="dialog">${symbol('qr')}<span>QR-Code</span></button>
         <button type="button" class="knopf gross zweit" data-a="offline" hidden>${symbol('offline')}<span>Offline speichern</span></button>`;
    const unten = m.eigen
      ? '<p class="klein download-hinweis">Die Datei bleibt auf diesem Gerät. Nichts wird hochgeladen.</p>'
      : `<p class="offline-status" aria-live="polite" hidden></p>
          <p class="klein download-hinweis">Beim Weitergeben der Datei bitte Urheber und Lizenz nennen (siehe unten).</p>
          <section class="quelle" aria-labelledby="q-titel">
            <h2 id="q-titel">Quelle und Lizenz</h2>
            <dl>
              <dt>Quelle</dt><dd><a href="${esc(m.quelle_url)}" target="_blank" rel="noopener noreferrer">${esc(m.quelle)}</a></dd>
              <dt>Urheber</dt><dd>${esc(m.urheber)}</dd>
              <dt>Lizenz</dt><dd><a href="${esc(m.lizenz_url)}" target="_blank" rel="noopener noreferrer">${esc(m.lizenz)}</a></dd>
              ${m.bearbeitung ? `<dt>Bearbeitung</dt><dd>${esc(m.bearbeitung)}</dd>` : ''}
            </dl>
          </section>`;
    this.root.innerHTML = `
      <nav class="seitenkopf"><a class="zurueck" href="#/">${symbol('zurueck')}<span>Alle Modelle</span></a></nav>
      <div class="modell-raster">
        <div class="vorschau-flaeche" data-fach="${esc(m.eigen ? 'alle' : m.fach)}">
          <model-viewer
            src="${esc(m.datei)}"
            ${m.vorschau ? `poster="${esc(m.vorschau)}"` : ''}
            alt="3D-Modell: ${esc(m.titel)}. Mit dem Finger drehen, mit zwei Fingern vergrößern."
            camera-controls touch-action="pan-y" interaction-prompt="none"
            auto-rotate auto-rotate-delay="3000" rotation-per-second="18deg"
            autoplay shadow-intensity="0.8" tone-mapping="neutral"
            ar ar-modes="quick-look">
            <button slot="ar-button" hidden></button>
            <div slot="progress-bar" class="ladebalken"><span></span></div>
          </model-viewer>
          <p class="vorschau-hinweis">Zum Drehen wischen, mit zwei Fingern vergrößern.</p>
          ${hatSchichten(m) ? `
          <div class="schichten" role="group" aria-labelledby="schichten-titel">
            <p class="schichten-titel" id="schichten-titel">${symbol('schichten')}<span>Schichten</span></p>
            <div class="schichten-knoepfe">
              ${m.schichten.map((s, i) => `<button type="button" class="schicht" data-schicht="${i}" aria-pressed="false">${esc(s.name)}</button>`).join('')}
            </div>
            <p class="schicht-text" aria-live="polite"></p>
          </div>` : ''}
        </div>
        <div class="modell-text">
          <h1 tabindex="-1">${esc(m.titel)}</h1>
          <p class="marken">${marken}</p>
          <p class="kurztext">${esc(m.kurztext)}</p>
          <p class="fehlermeldung datei-fehler" role="alert" hidden></p>
          <div class="knopfreihe">
            <button type="button" class="knopf gross" data-a="wuerfel">${symbol('wuerfel')}<span>Auf den Würfel</span></button>
            <button type="button" class="knopf gross zweit" data-a="raum" hidden>${symbol('raum')}<span>Im Raum ansehen</span></button>
            ${dritterKnopf}
          </div>
          ${unten}
        </div>
      </div>`;

    this.root.querySelector('[data-a="wuerfel"]').addEventListener('click', () => this.onWuerfel(m));
    this.root.querySelector('[data-a="datei"]')?.addEventListener('click', () => this.onDateiWaehlen());
    this.root.querySelector('[data-a="qr"]')?.addEventListener('click', () => this.zeigeQr());
    this.root.querySelector('[data-a="offline"]')?.addEventListener('click', () => this.offlineSpeichern());
    if (!m.eigen) this.offlineStand();
    const raum = this.root.querySelector('[data-a="raum"]');
    const mv = this.root.querySelector('model-viewer');
    this.mv = mv;
    mv.addEventListener('progress', (e) => {
      const balken = mv.querySelector('.ladebalken');
      balken.style.setProperty('--fortschritt', String(e.detail.totalProgress));
      balken.hidden = e.detail.totalProgress >= 1;
    });
    mv.addEventListener('load', () => {
      // „Im Raum ansehen“ nur zeigen, wo AR Quick Look (iPad/iPhone) verfügbar ist
      raum.hidden = !mv.canActivateAR;
      // Beim Ansehen speichert der Service Worker das Modell – kurz danach den Stand neu zeigen
      if (!m.eigen) setTimeout(() => { if (this.modell === m) this.offlineStand(); }, 1500);
    });
    mv.addEventListener('error', () => {
      const f = document.createElement('p');
      f.className = 'fehlermeldung';
      f.textContent = m.eigen
        ? 'Dieses Modell konnte nicht geladen werden. Vielleicht ist die Datei beschädigt oder braucht Zusatzdateien.'
        : navigator.onLine === false
          ? 'Keine Internetverbindung, und dieses Modell ist nicht offline gespeichert.'
          : 'Das Modell konnte nicht geladen werden. Bitte die Seite neu laden.';
      mv.after(f);
    });
    raum.addEventListener('click', () => mv.activateAR());
    if (hatSchichten(m)) this.schichtenEinrichten(m, mv);
    ladeModelViewer().catch((e) => {
      console.error(e);
      mv.replaceWith(Object.assign(document.createElement('p'), { className: 'fehlermeldung', textContent: 'Die 3D-Vorschau konnte nicht gestartet werden.' }));
    });
  }

  /** Knöpfe für die Schichten: Teile ein- und ausblenden, Text zur Schicht zeigen */
  schichtenEinrichten(m, mv) {
    const text = this.root.querySelector('.schicht-text');
    const knoepfe = [...this.root.querySelectorAll('[data-schicht]')];
    const waehle = (i) => {
      merkeSchicht(m, i);
      knoepfe.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
      text.textContent = m.schichten[i].text || '';
      if (mv.loaded) zeigeSchichtModelViewer(mv, m.schichten[i]);
    };
    this.root.querySelector('.schichten-knoepfe').addEventListener('click', (e) => {
      const b = e.target.closest('[data-schicht]');
      if (b) waehle(Number(b.dataset.schicht));
    });
    mv.addEventListener('load', () => zeigeSchichtModelViewer(mv, m.schichten[gewaehlteSchicht(m)]));
    waehle(gewaehlteSchicht(m));
  }

  /** Zeigt, ob das Modell offline gespeichert ist („Offline speichern“ bzw. Häkchen) */
  async offlineStand(text) {
    const m = this.modell;
    const knopf = this.root.querySelector('[data-a="offline"]');
    const status = this.root.querySelector('.offline-status');
    if (!m || !knopf || !status || !offlineMoeglich()) return;
    const gespeichert = istGespeichert(m, await gespeicherteAdressen());
    if (this.modell !== m) return;
    const fach = `<a href="#/einstellungen/offline">Ganzes Fach offline speichern</a>`;
    knopf.hidden = gespeichert;
    knopf.disabled = false;
    status.hidden = false;
    status.classList.toggle('gespeichert', gespeichert);
    status.innerHTML = gespeichert
      ? `${symbol('haken')}<span>Offline gespeichert – geht auch ohne Internet. · ${fach}</span>`
      : `<span>${text ? `${esc(text)} · ` : ''}${fach}</span>`;
  }

  async offlineSpeichern() {
    const m = this.modell;
    const knopf = this.root.querySelector('[data-a="offline"]');
    const status = this.root.querySelector('.offline-status');
    if (!m || !knopf) return;
    knopf.disabled = true;
    status.hidden = false;
    status.textContent = 'Wird gespeichert …';
    try {
      await speichere([m], {
        onFortschritt: ({ anteil }) => { if (this.modell === m) status.textContent = `Wird gespeichert … ${Math.round(anteil * 100)} %`; },
      });
      this.onGespeichert();
      if (this.modell === m) this.offlineStand();
    } catch (e) {
      console.error(e);
      if (this.modell !== m) return;
      this.offlineStand(e instanceof SpeicherVoll ? e.message
        : navigator.onLine === false ? 'Keine Internetverbindung.' : 'Das Speichern hat nicht geklappt.');
    }
  }

  /** Großer QR-Code, der direkt zu diesem Modell führt (zum Zeigen oder Abfotografieren) */
  zeigeQr() {
    const m = this.modell;
    if (!m || m.eigen) return;
    const adresse = modellAdresse(m.id);
    const dlg = document.createElement('dialog');
    dlg.className = 'qr-dialog';
    dlg.setAttribute('aria-labelledby', 'qr-titel');
    dlg.innerHTML = `
      <h2 id="qr-titel">${esc(m.titel)}</h2>
      ${qrSvg(adresse, { beschriftung: `QR-Code für ${m.titel}` })}
      <p class="klein qr-adresse">${esc(adresse)}</p>
      <div class="knopfreihe">
        <a class="knopf gross zweit" href="print/qr.html?fach=${encodeURIComponent(m.fach)}">${symbol('drucken')}<span>QR-Codes für ${esc(fachName(m.fach))} drucken</span></a>
        <button type="button" class="knopf gross" data-a="zu">Schließen</button>
      </div>`;
    document.body.append(dlg);
    const zu = () => dlg.close();
    dlg.querySelector('[data-a="zu"]').addEventListener('click', zu);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) zu(); }); // Tipp neben das Fenster
    dlg.addEventListener('close', () => { dlg.remove(); this.root.querySelector('[data-a="qr"]')?.focus(); });
    dlg.showModal();
  }

  /** Vorschau entfernen, damit Safari Grafikspeicher freigibt (wichtig vor der AR-Ansicht) */
  leeren() {
    if (this.mv) {
      this.mv.removeAttribute('src');
      this.mv.remove();
      this.mv = null;
    }
    this.root.textContent = '';
    this.modell = null;
  }
}
