// Katalog: Daten aus catalog.json und die Startseite mit Kacheln, Filtern und Suche.

import { CONFIG } from '../../config.js';
import { symbol } from './symbole.js';

const SPEICHER_FILTER = 'wuerfelwelt.filter';

/** Text sicher in HTML einsetzen */
export function esc(t) {
  return String(t ?? '').replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));
}

export const fachName = (id) => CONFIG.faecher.find((f) => f.id === id)?.name || id;
export const stufeName = (id) => CONFIG.stufen.find((s) => s.id === id)?.name || id;

export async function ladeKatalog() {
  const res = await fetch('catalog.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('catalog.json konnte nicht geladen werden');
  const k = await res.json();
  // Unvollständige Einträge überspringen (npm run pruefen meldet sie)
  k.modelle = (k.modelle || []).filter((m) => m && m.id && m.datei);
  return k;
}

/** Vergleichbare Schreibweise für die Suche: klein, ohne Umlaute/Akzente */
function normal(t) {
  return String(t || '').toLowerCase()
    .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export class KatalogSeite {
  /**
   * @param {HTMLElement} root  Element der Startseite
   * @param {{modelle: object[]}} katalog
   */
  constructor(root, katalog) {
    this.root = root;
    this.katalog = katalog;
    this.filter = { fach: 'alle', stufe: 'alle', suche: '' };
    try {
      Object.assign(this.filter, JSON.parse(sessionStorage.getItem(SPEICHER_FILTER) || '{}'));
    } catch { /* ungültig – Standard */ }
    this._baueFilter();
    this._baueKacheln();
    this.anwenden();
  }

  _baueFilter() {
    const fachKnoepfe = [{ id: 'alle', name: 'Alle Fächer' }, ...CONFIG.faecher].map((f) => `
      <button type="button" class="chip" data-fach="${esc(f.id)}" aria-pressed="false">
        ${symbol(f.id === 'alle' ? 'alle' : f.id)}<span>${esc(f.name)}</span>
      </button>`).join('');
    const stufeKnoepfe = [{ id: 'alle', name: 'Alle Stufen' }, ...CONFIG.stufen].map((s) => `
      <button type="button" class="chip" data-stufe="${esc(s.id)}" aria-pressed="false"><span>${esc(s.name)}</span></button>`).join('');
    const filter = this.root.querySelector('.filter');
    filter.innerHTML = `
      <label class="suche">
        ${symbol('suche')}
        <span class="nur-vorlesen">Modelle suchen</span>
        <input type="search" placeholder="Suchen, z. B. Herz" autocomplete="off" enterkeyhint="search">
      </label>
      <div class="chips" role="group" aria-label="Fach">${fachKnoepfe}</div>
      <div class="chips" role="group" aria-label="Stufe">${stufeKnoepfe}</div>`;
    this.suchfeld = filter.querySelector('input');
    this.suchfeld.value = this.filter.suche;
    this.suchfeld.addEventListener('input', () => { this.filter.suche = this.suchfeld.value; this.anwenden(); });
    filter.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.fach) this.filter.fach = b.dataset.fach;
      if (b.dataset.stufe) this.filter.stufe = b.dataset.stufe;
      this.anwenden();
    });
  }

  _baueKacheln() {
    const liste = this.root.querySelector('.kacheln');
    liste.innerHTML = this.katalog.modelle.map((m) => `
      <li data-id="${esc(m.id)}">
        <a class="kachel" href="#/modell/${encodeURIComponent(m.id)}" data-fach="${esc(m.fach)}">
          <span class="kachel-bild">${m.vorschau ? `<img src="${esc(m.vorschau)}" alt="" loading="lazy" decoding="async" width="512" height="512">` : symbol(m.fach, 'symbol gross')}</span>
          <span class="kachel-titel">${esc(m.titel)}</span>
          <span class="kachel-fach">${symbol(m.fach)}<span>${esc(fachName(m.fach))}</span></span>
        </a>
      </li>`).join('');
    this.kacheln = [...liste.children];
  }

  anwenden() {
    const { fach, stufe } = this.filter;
    const woerter = normal(this.filter.suche).split(/\s+/).filter(Boolean);
    let n = 0;
    for (const li of this.kacheln) {
      const m = this.katalog.modelle.find((x) => x.id === li.dataset.id);
      const text = normal(`${m.titel} ${m.kurztext} ${fachName(m.fach)}`);
      const passt = (fach === 'alle' || m.fach === fach)
        && (stufe === 'alle' || (m.stufen || []).includes(stufe))
        && woerter.every((w) => text.includes(w));
      li.hidden = !passt;
      if (passt) n++;
    }
    for (const b of this.root.querySelectorAll('.chip[data-fach]')) b.setAttribute('aria-pressed', String(b.dataset.fach === fach));
    for (const b of this.root.querySelectorAll('.chip[data-stufe]')) b.setAttribute('aria-pressed', String(b.dataset.stufe === stufe));
    const anzahl = this.root.querySelector('.anzahl');
    anzahl.textContent = n === 0 ? 'Kein Modell gefunden.' : n === 1 ? '1 Modell' : `${n} Modelle`;
    this.root.querySelector('.nichts').hidden = n > 0;
    try { sessionStorage.setItem(SPEICHER_FILTER, JSON.stringify(this.filter)); } catch { /* privat */ }
  }

  /** Häkchen auf den Kacheln der Modelle, die offline gespeichert sind */
  markiereOffline(gespeichert) {
    for (const li of this.kacheln) {
      const m = this.katalog.modelle.find((x) => x.id === li.dataset.id);
      const bild = li.querySelector('.kachel-bild');
      const marke = bild.querySelector('.kachel-offline');
      if (gespeichert(m) && !marke) {
        bild.insertAdjacentHTML('beforeend', `<span class="kachel-offline" title="Offline gespeichert">${symbol('haken')}<span class="nur-vorlesen">, offline gespeichert</span></span>`);
      } else if (!gespeichert(m) && marke) marke.remove();
    }
  }

  filterZuruecksetzen() {
    this.filter = { fach: 'alle', stufe: 'alle', suche: '' };
    this.suchfeld.value = '';
    this.anwenden();
  }
}
