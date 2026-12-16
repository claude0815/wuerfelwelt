// Textseiten wie „Mehr Modelle finden“. Die Texte stehen in texte/*.html.
// Impressum und Datenschutzhinweis liegen zentral auf der Startseite (Links in Fußzeile und Einstellungen).

import { symbol } from './symbole.js';

export const TEXTE = {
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
  } catch (e) {
    console.error(e);
    root.innerHTML = `${kopf}<h1 tabindex="-1">${t.titel}</h1>
      <p class="fehlermeldung">Der Text konnte nicht geladen werden. Bitte die Seite neu laden.</p>`;
  }
}
