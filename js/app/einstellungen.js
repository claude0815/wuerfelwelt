// Einstellungen: Bastelvorlagen, Offline-Speicher, QR-Codes, Über diese App.
// (Eine Würfelwahl gibt es nicht mehr: Die AR-Ansicht erkennt den Würfel von selbst.)

import { CONFIG } from '../../config.js';
import { esc, fachName } from './katalog.js';
import { symbol } from './symbole.js';
import {
  weitererWuerfelMoeglich, weitererWuerfelName, weiterenWuerfelSpeichern, weiterenWuerfelLoeschen, WuerfelDateiFehler,
} from './weiterer-wuerfel.js';
import {
  offlineMoeglich, gespeicherteAdressen, istGespeichert, speichere, loesche, loescheAlleModelle,
  belegterSpeicher, mb, SpeicherVoll,
} from './offline.js';

export class EinstellungsSeite {
  /**
   * @param {HTMLElement} root
   * @param {{katalog: object, onGespeichert?: () => void, onWuerfel?: () => void}} p
   */
  constructor(root, { katalog, onGespeichert = () => {}, onWuerfel = () => {} }) {
    this.root = root;
    this.katalog = katalog;
    this.onGespeichert = onGespeichert;
    this.onWuerfel = onWuerfel;
    this.laufend = null; // AbortController beim Speichern
  }

  zeige(abschnitt) {
    if (this.laufend && this.root.firstElementChild) {
      // Speichern läuft noch: Seite mit Fortschritt so lassen, wie sie ist
      this.springe(abschnitt);
      return;
    }
    const eigen = CONFIG.wuerfel.eigen;
    const faecher = CONFIG.faecher.filter((f) => this.katalog.modelle.some((m) => m.fach === f.id));

    this.root.innerHTML = `
      <nav class="seitenkopf"><a class="zurueck" href="#/">${symbol('zurueck')}<span>Alle Modelle</span></a></nav>
      <h1 tabindex="-1">Einstellungen</h1>

      <section class="karte" id="einstellungen-vorlagen" aria-labelledby="ev-titel">
        <h2 id="ev-titel">Würfel</h2>
        <p>Die App erkennt den Würfel von selbst: einfach vor die Kamera halten. Eine Bastelvorlage zum
          Ausdrucken, Ausschneiden, Falten und Kleben:</p>
        <ul class="links">
          <li><a href="${esc(eigen.vorlage)}" download>${esc(eigen.name)} (5,4 cm)</a></li>
          <li><a href="print/wuerfelwelt-wuerfel-gross.pdf" download>${esc(eigen.name)}, größer (6,4 cm)</a></li>
        </ul>
        ${weitererWuerfelMoeglich() ? `
        <details class="gut-zu-wissen weiterer-wuerfel">
          <summary>Weiteren Würfel verwenden</summary>
          <p>Die App kann zusätzlich einen anderen Würfel erkennen. Dafür braucht sie dessen Erkennungsdaten als
            <strong>.mind</strong>-Datei. Die Datei bleibt auf diesem Gerät, nichts wird hochgeladen. Verwende nur
            Würfelbilder, die du dafür nutzen darfst.</p>
          <p class="ww-stand" role="status"></p>
          <p class="fehlermeldung ww-fehler" role="alert" hidden></p>
          <input type="file" class="nur-vorlesen ww-datei" tabindex="-1" aria-hidden="true">
          <div class="knopfreihe">
            <button type="button" class="knopf zweit" data-w="laden">${symbol('datei')}<span>Datei auswählen</span></button>
            <button type="button" class="knopf zweit" data-w="entfernen" hidden>Entfernen</button>
          </div>
        </details>` : ''}
      </section>

      <section class="karte" id="einstellungen-offline" aria-labelledby="eo-titel">
        <h2 id="eo-titel">Offline-Speicher</h2>
        ${offlineMoeglich() ? `
        <p>Gespeicherte Modelle funktionieren auch ohne Internet, zum Beispiel im Klassenraum ohne WLAN.
          Modelle, die du angesehen hast, werden automatisch gespeichert.</p>
        <p class="speicher-belegt" aria-live="polite">Belegter Speicher wird berechnet …</p>
        <ul class="offline-faecher">
          ${faecher.map((f) => `
          <li data-fach="${esc(f.id)}">
            <div class="offline-fach-kopf">
              <span class="offline-fach-name">${symbol(f.id)}<strong>${esc(f.name)}</strong></span>
              <span class="offline-fach-stand"></span>
            </div>
            <div class="offline-fortschritt" hidden>
              <progress max="1" value="0"></progress>
              <span class="offline-fortschritt-text" aria-live="polite"></span>
            </div>
            <div class="knopfreihe">
              <button type="button" class="knopf" data-a="speichern">${symbol('offline')}<span>Ganzes Fach offline speichern</span></button>
              <button type="button" class="knopf zweit" data-a="abbrechen" hidden>Abbrechen</button>
              <button type="button" class="knopf zweit" data-a="loeschen">Löschen</button>
            </div>
          </li>`).join('')}
        </ul>
        <p class="fehlermeldung offline-fehler" role="alert" hidden></p>
        <div class="knopfreihe">
          <button type="button" class="knopf zweit" data-a="alles-loeschen">Alle gespeicherten Modelle löschen</button>
        </div>
        <details class="gut-zu-wissen">
          <summary>Gut zu wissen: Wann löscht das iPad den Speicher?</summary>
          <p>iPadOS kann die gespeicherten Daten einer Website von selbst löschen, wenn sie in Safari einige
            Zeit (etwa eine Woche) nicht geöffnet wurde oder wenn der Speicher des iPads knapp wird.
            Dann lädt die App die Dateien beim nächsten Mal einfach neu – dafür braucht es aber Internet.</p>
          <p><strong>Tipp:</strong> Die App über das Teilen-Symbol mit <strong>„Zum Home-Bildschirm“</strong> als
            App installieren und von dort öffnen. Dann bleibt der Speicher viel zuverlässiger erhalten. Vor einer
            Stunde ohne Internet die Modelle hier speichern und die App einmal kurz öffnen.</p>
        </details>` : `
        <p>In diesem Browser kann die App nichts offline speichern (das geht nur über eine sichere
          https-Adresse).</p>`}
      </section>

      <section class="karte" aria-labelledby="eq-titel">
        <h2 id="eq-titel">QR-Codes</h2>
        <p>Für Arbeitsblätter und Stationen: Jedes Modell hat einen QR-Code, der es direkt öffnet.</p>
        <p><a class="knopf zweit" href="print/qr.html">${symbol('drucken')}<span>QR-Codes drucken</span></a></p>
      </section>

      <section class="karte" id="einstellungen-ueber" aria-labelledby="eu-titel">
        <h2 id="eu-titel">Über diese App</h2>
        <p><strong>${esc(CONFIG.name)}</strong> – ${esc(CONFIG.untertitel)}. Version ${esc(CONFIG.version)}.</p>
        <p>Halte einen Papierwürfel vor die Kamera des iPads: Auf dem Bildschirm erscheint an seiner Stelle ein
          3D-Modell, das du von allen Seiten ansehen kannst. Die App braucht kein Konto, zeigt keine Werbung
          und lädt nur Dateien von ihrer eigenen Adresse. Das Kamerabild wird nur auf diesem Gerät verarbeitet.</p>
        <p>Programmcode: MIT-Lizenz. Eigene Würfelvorlage und Grafiken: CC0 (gemeinfrei). Die 3D-Modelle
          behalten ihre jeweilige Lizenz.</p>
        <ul class="links">
          <li><a href="#/modelle-finden">Mehr Modelle finden</a></li>
          <li><a href="#/lizenzen">Quellen und Lizenzen</a></li>
          <li><a href="https://svscoding.de/datenschutz/" target="_blank" rel="noopener">Datenschutz</a></li>
          <li><a href="https://svscoding.de/impressum/" target="_blank" rel="noopener">Impressum</a></li>
        </ul>
      </section>`;

    this.root.querySelector('.offline-faecher')?.addEventListener('click', (e) => {
      const knopf = e.target.closest('button[data-a]');
      const li = knopf?.closest('li[data-fach]');
      if (!li) return;
      if (knopf.dataset.a === 'speichern') this.fachSpeichern(li);
      else if (knopf.dataset.a === 'abbrechen') this.laufend?.abort();
      else if (knopf.dataset.a === 'loeschen') this.fachLoeschen(li);
    });
    this.root.querySelector('[data-a="alles-loeschen"]')?.addEventListener('click', () => this.allesLoeschen());
    if (offlineMoeglich()) this.aktualisieren();
    this.weitererWuerfelEinrichten();
    this.springe(abschnitt);
  }

  weitererWuerfelEinrichten() {
    const feld = this.root.querySelector('.weiterer-wuerfel');
    if (!feld) return;
    const datei = feld.querySelector('.ww-datei');
    const stand = feld.querySelector('.ww-stand');
    const fehler = feld.querySelector('.ww-fehler');
    const entfernen = feld.querySelector('[data-w="entfernen"]');
    const zeige = async () => {
      const name = await weitererWuerfelName();
      stand.textContent = name ? `Geladen: ${name}` : 'Zurzeit ist kein weiterer Würfel geladen.';
      entfernen.hidden = !name;
      if (name) feld.open = true;
    };
    feld.querySelector('[data-w="laden"]').addEventListener('click', () => { datei.value = ''; datei.click(); });
    datei.addEventListener('change', async () => {
      if (!datei.files?.[0]) return;
      fehler.hidden = true;
      try {
        await weiterenWuerfelSpeichern(datei.files[0]);
        this.onWuerfel();
      } catch (e) {
        if (!(e instanceof WuerfelDateiFehler)) console.error(e);
        fehler.textContent = e instanceof WuerfelDateiFehler ? e.message : 'Die Datei konnte nicht gespeichert werden.';
        fehler.hidden = false;
      }
      await zeige();
    });
    entfernen.addEventListener('click', async () => {
      await weiterenWuerfelLoeschen();
      this.onWuerfel();
      fehler.hidden = true;
      await zeige();
      feld.querySelector('[data-w="laden"]').focus();
    });
    zeige();
  }

  /** z. B. #/einstellungen/offline → zum Abschnitt „Offline-Speicher“ */
  springe(abschnitt) {
    const ziel = abschnitt && this.root.querySelector(`#einstellungen-${CSS.escape(abschnitt)}`);
    if (ziel) requestAnimationFrame(() => ziel.scrollIntoView({ block: 'start' }));
    else window.scrollTo(0, 0);
  }

  /** Würfelwahl von außen geändert (Startseite) */
  modelleVon(fach) { return this.katalog.modelle.filter((m) => m.fach === fach); }

  /** Stand je Fach und belegten Speicher anzeigen */
  async aktualisieren() {
    const adressen = await gespeicherteAdressen();
    for (const li of this.root.querySelectorAll('.offline-faecher li[data-fach]')) {
      const modelle = this.modelleVon(li.dataset.fach);
      const n = modelle.filter((m) => istGespeichert(m, adressen)).length;
      const alle = n === modelle.length;
      li.querySelector('.offline-fach-stand').innerHTML = alle
        ? `${symbol('haken')}<span>${modelle.length === 1 ? 'Modell' : `Alle ${modelle.length} Modelle`} gespeichert</span>`
        : `<span>${n} von ${modelle.length} ${modelle.length === 1 ? 'Modell' : 'Modellen'} gespeichert</span>`;
      li.classList.toggle('komplett', alle);
      if (!this.laufend) {
        li.querySelector('[data-a="speichern"]').hidden = alle;
        li.querySelector('[data-a="loeschen"]').hidden = n === 0;
      }
    }
    const feld = this.root.querySelector('.speicher-belegt');
    if (!feld) return;
    try {
      const s = await belegterSpeicher();
      let text = `Belegt: Modelle ${mb(s.modelle)} · App ${mb(s.app)}`;
      if (s.browser?.quota) text += ` · frei für diese App: etwa ${mb(Math.max(0, s.browser.quota - s.browser.usage))}`;
      feld.textContent = text;
    } catch {
      feld.textContent = '';
    }
  }

  fehler(text) {
    const f = this.root.querySelector('.offline-fehler');
    if (!f) return;
    f.textContent = text || '';
    f.hidden = !text;
  }

  async fachSpeichern(li) {
    if (this.laufend) return;
    this.fehler('');
    const fach = li.dataset.fach;
    const fortschritt = li.querySelector('.offline-fortschritt');
    const balken = fortschritt.querySelector('progress');
    const text = fortschritt.querySelector('.offline-fortschritt-text');
    const knopf = (a) => li.querySelector(`[data-a="${a}"]`);
    this.laufend = new AbortController();
    for (const b of this.root.querySelectorAll('.offline-faecher [data-a="speichern"], .offline-faecher [data-a="loeschen"], [data-a="alles-loeschen"]')) b.disabled = true;
    knopf('abbrechen').hidden = false;
    fortschritt.hidden = false;
    try {
      const anzahl = await speichere(this.modelleVon(fach), {
        signal: this.laufend.signal,
        onFortschritt: ({ fertig, gesamt, anteil, modell }) => {
          balken.value = anteil;
          text.textContent = modell
            ? `${fertig + 1} von ${gesamt}: ${modell.titel} (${Math.round(anteil * 100)} %)`
            : 'Fertig.';
        },
      });
      text.textContent = anzahl ? `Fertig: ${anzahl} ${anzahl === 1 ? 'Modell' : 'Modelle'} gespeichert.` : 'Schon alles gespeichert.';
    } catch (e) {
      if (e?.name === 'AbortError') text.textContent = 'Abgebrochen.';
      else {
        console.error(e);
        fortschritt.hidden = true;
        this.fehler(e instanceof SpeicherVoll ? e.message
          : navigator.onLine === false ? 'Keine Internetverbindung. Bitte später nochmal versuchen.'
            : `Das Speichern hat nicht geklappt: ${e.message}`);
      }
    } finally {
      this.laufend = null;
      knopf('abbrechen').hidden = true;
      for (const b of this.root.querySelectorAll('button[disabled]')) b.disabled = false;
      await this.aktualisieren();
      this.onGespeichert();
    }
  }

  async fachLoeschen(li) {
    const name = fachName(li.dataset.fach);
    if (!confirm(`Die gespeicherten Modelle aus ${name} löschen? Ohne Internet lassen sie sich dann nicht mehr öffnen.`)) return;
    await loesche(this.modelleVon(li.dataset.fach));
    li.querySelector('.offline-fortschritt').hidden = true;
    await this.aktualisieren();
    this.onGespeichert();
  }

  async allesLoeschen() {
    if (!confirm('Alle gespeicherten Modelle löschen? Die App selbst bleibt offline nutzbar.')) return;
    await loescheAlleModelle();
    for (const f of this.root.querySelectorAll('.offline-fortschritt')) f.hidden = true;
    await this.aktualisieren();
    this.onGespeichert();
  }

  /** Beim Verlassen der Seite: laufendes Speichern läuft weiter, Anzeige wird nicht mehr gebraucht */
  leeren() {
    if (!this.laufend) this.root.textContent = '';
  }
}
