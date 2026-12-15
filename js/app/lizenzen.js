// Seite „Quellen & Lizenzen“ – wird bei jedem Aufruf aus catalog.json erzeugt.

import { CONFIG } from '../../config.js';
import { esc, fachName } from './katalog.js';
import { symbol } from './symbole.js';

const BIBLIOTHEKEN = [
  { name: 'three.js', zweck: '3D-Darstellung in der AR-Ansicht', lizenz: 'MIT', datei: 'vendor/three/LICENSE', url: 'https://threejs.org/' },
  { name: 'MindAR', zweck: 'Erkennung der Würfelseiten', lizenz: 'MIT', datei: 'vendor/mind-ar/LICENSE', url: 'https://github.com/hiukim/mind-ar-js' },
  { name: 'model-viewer', zweck: '3D-Vorschau auf der Modellseite (enthält three.js)', lizenz: 'Apache 2.0', datei: 'vendor/model-viewer/LICENSE', url: 'https://modelviewer.dev/' },
  { name: 'Draco-Decoder', zweck: 'Entpacken komprimierter Modelle', lizenz: 'Apache 2.0', datei: 'vendor/three/draco/LICENSE', url: 'https://github.com/google/draco' },
  { name: 'qrcode-generator', zweck: 'QR-Codes zu den Modellen', lizenz: 'MIT', datei: 'vendor/qrcode/LICENSE', url: 'https://github.com/kazuhikoarase/qrcode-generator' },
];

export function zeigeLizenzen(root, katalog) {
  const modelle = [...katalog.modelle].sort((a, b) =>
    CONFIG.faecher.findIndex((f) => f.id === a.fach) - CONFIG.faecher.findIndex((f) => f.id === b.fach)
    || a.titel.localeCompare(b.titel, 'de'));
  root.innerHTML = `
    <nav class="seitenkopf"><a class="zurueck" href="#/">${symbol('zurueck')}<span>Alle Modelle</span></a></nav>
    <h1 tabindex="-1">Quellen und Lizenzen</h1>
    <p>Alle 3D-Modelle stammen aus frei nutzbaren Sammlungen. Hier steht, wer sie gemacht hat und
      unter welcher Lizenz sie stehen. Wer ein Modell herunterlädt und weitergibt, nennt bitte
      Urheber, Quelle und Lizenz.</p>

    <h2>3D-Modelle (${modelle.length})</h2>
    <ul class="lizenzliste">
      ${modelle.map((m) => `
        <li>
          <h3><a href="#/modell/${encodeURIComponent(m.id)}">${esc(m.titel)}</a> <span class="klein">(${esc(fachName(m.fach))})</span></h3>
          <dl>
            <dt>Urheber</dt><dd>${esc(m.urheber)}</dd>
            <dt>Quelle</dt><dd><a href="${esc(m.quelle_url)}" target="_blank" rel="noopener noreferrer">${esc(m.quelle)}</a></dd>
            <dt>Lizenz</dt><dd><a href="${esc(m.lizenz_url)}" target="_blank" rel="noopener noreferrer">${esc(m.lizenz)}</a></dd>
            ${m.bearbeitung ? `<dt>Bearbeitung</dt><dd>${esc(m.bearbeitung)}</dd>` : ''}
          </dl>
        </li>`).join('')}
    </ul>
    <p class="klein">Zu den Modellen der NASA: Medien der NASA sind in den USA in der Regel nicht
      urheberrechtlich geschützt; die NASA bittet um die Quellenangabe. Das NASA-Logo darf nicht
      verwendet und eine Unterstützung durch die NASA nicht behauptet werden
      (<a href="https://www.nasa.gov/nasa-brand-center/images-and-media/" target="_blank" rel="noopener noreferrer">Nutzungsbedingungen der NASA</a>).</p>

    <h2>Programmbibliotheken</h2>
    <ul class="lizenzliste">
      ${BIBLIOTHEKEN.map((b) => `
        <li>
          <h3>${esc(b.name)}</h3>
          <dl>
            <dt>Wofür</dt><dd>${esc(b.zweck)}</dd>
            <dt>Lizenz</dt><dd>${esc(b.lizenz)} – <a href="${esc(b.datei)}">Lizenztext</a></dd>
            <dt>Projekt</dt><dd><a href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">${esc(b.url.replace(/^https:\/\//, '').replace(/\/$/, ''))}</a></dd>
          </dl>
        </li>`).join('')}
    </ul>

    <h2>WürfelWelt selbst</h2>
    <p>Der Programmcode von ${esc(CONFIG.name)} steht unter der MIT-Lizenz (<a href="LICENSE">Lizenztext</a>).
      Die Bastelvorlage für den WürfelWelt-Würfel ist eine eigene Gestaltung.</p>`;
}
