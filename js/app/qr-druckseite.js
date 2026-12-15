// Druckseite print/qr.html: alle Modelle eines Fachs als QR-Karten auf A4 (6 Karten je Blatt).

import { CONFIG } from '../../config.js';
import { esc, fachName } from './katalog.js';
import { qrSvg, modellAdresse, appBasis } from './qr.js';

const basis = appBasis(location.href, '../'); // print/ liegt einen Ordner unter der App
const auswahl = document.getElementById('fach');
const karten = document.getElementById('karten');
const params = new URLSearchParams(location.search);

const res = await fetch('../catalog.json', { cache: 'no-cache' });
const modelle = ((await res.json()).modelle || []).filter((m) => m && m.id && m.datei);

auswahl.innerHTML = [{ id: 'alle', name: 'Alle Fächer' }, ...CONFIG.faecher]
  .map((f) => `<option value="${esc(f.id)}">${esc(f.name)} (${modelle.filter((m) => f.id === 'alle' || m.fach === f.id).length})</option>`)
  .join('');
auswahl.value = CONFIG.faecher.some((f) => f.id === params.get('fach')) ? params.get('fach') : 'alle';

function zeige() {
  const fach = auswahl.value;
  const liste = modelle.filter((m) => fach === 'alle' || m.fach === fach);
  const karte = (m) => {
    const adresse = modellAdresse(m.id, basis);
    return `
      <article class="qr-karte" data-fach="${esc(m.fach)}">
        ${qrSvg(adresse, { beschriftung: `QR-Code für ${m.titel}` })}
        <div class="qr-karte-text">
          ${m.vorschau ? `<img src="../${esc(m.vorschau)}" alt="" width="512" height="512">` : ''}
          <h2>${esc(m.titel)}</h2>
          <p class="qr-karte-fach">${esc(fachName(m.fach))} · ${esc(CONFIG.name)}</p>
        </div>
      </article>`;
  };
  // je 6 Karten ein Blatt (2 × 3) – ein eigener Block je Blatt bricht auch in Safari sauber um
  const blaetter = [];
  for (let i = 0; i < liste.length; i += 6) blaetter.push(`<section class="qr-blatt">${liste.slice(i, i + 6).map(karte).join('')}</section>`);
  karten.innerHTML = blaetter.join('');
  document.title = `QR-Codes ${fach === 'alle' ? '' : `${fachName(fach)} `}– ${CONFIG.name}`;
  document.getElementById('druck-hinweis').textContent =
    `${liste.length} ${liste.length === 1 ? 'Karte' : 'Karten'} · ${Math.ceil(liste.length / 6)} ${Math.ceil(liste.length / 6) === 1 ? 'Blatt' : 'Blätter'} A4 · Die Codes führen zu ${basis}`;
  const url = new URL(location.href);
  if (fach === 'alle') url.searchParams.delete('fach'); else url.searchParams.set('fach', fach);
  history.replaceState(null, '', url);
}

auswahl.addEventListener('change', zeige);
document.getElementById('drucken').addEventListener('click', () => window.print());
zeige();
