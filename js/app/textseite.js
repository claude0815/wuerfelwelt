// Textseiten: „Datenschutz“ und „Impressum“ (vom Betreiber der Seite auszufüllen, siehe README –
// solange noch Platzhalter darin sind, steht oben ein Hinweis) und „Mehr Modelle finden“.
// Die Texte stehen in texte/*.html.

import { symbol } from './symbole.js';

export const TEXTE = {
  datenschutz: { datei: 'texte/datenschutz.html', titel: 'Datenschutz' },
  impressum: { datei: 'texte/impressum.html', titel: 'Impressum' },
  'modelle-finden': { datei: 'texte/modelle-finden.html', titel: 'Mehr Modelle finden', zurueck: ['#/', 'Alle Modelle'] },
};

export async function zeigeText(root, name) {
  const t = TEXTE[name];
  const [ziel, wort] = t.zurueck || ['#/einstellungen', 'Einstellungen'];
  const kopf = `<nav class="seitenkopf"><a class="zurueck" href="${ziel}">${symbol('zurueck')}<span>${wort}</span></a></nav>`;
  root.innerHTML = `${kopf}<h1 tabindex="-1">${t.titel}</h1><p aria-live="polite">Wird geladen …</p>`;
  try {
    const antwort = await fetch(t.datei);
    if (!antwort.ok) throw new Error(String(antwort.status));
    const html = await antwort.text();
    if (location.hash !== `#/${name}`) return; // inzwischen weitergeblättert
    // Der Text kommt von der eigenen Adresse (vom Betreiber geschrieben). Skripte darin würden nicht
    // ausgeführt (innerHTML und Content-Security-Policy).
    root.innerHTML = kopf + html;
    if (root.querySelector('.platzhalter')) {
      root.querySelector('h1')?.insertAdjacentHTML('afterend', `
        <p class="vorlage-hinweis" role="note"><strong>Vorlage – noch nicht ausgefüllt.</strong> Die markierten
          Stellen muss der Betreiber dieser Seite in <code>${t.datei}</code> ergänzen (siehe README).</p>`);
    }
  } catch (e) {
    console.error(e);
    root.innerHTML = `${kopf}<h1 tabindex="-1">${t.titel}</h1>
      <p class="fehlermeldung">Der Text konnte nicht geladen werden. Bitte die Seite neu laden.</p>`;
  }
}
