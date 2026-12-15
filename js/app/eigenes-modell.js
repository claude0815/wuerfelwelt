// Eigenes Modell öffnen: GLB-Datei vom Gerät prüfen und als Modell bereitstellen.
// Die Datei bleibt auf dem Gerät – sie wird nie hochgeladen. Die App liest sie nur über eine
// lokale blob:-Adresse, die verschwindet, sobald die Seite geschlossen oder neu geladen wird.

import { CONFIG } from '../../config.js';

export class DateiFehler extends Error {}

const MB = 1024 * 1024;
const zahl = (x) => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const ANDERE_FORMATE = /\.(stl|obj|fbx|usdz|dae|3ds|blend|ply|3mf|step|stp|skp)$/i;
const EXPORT_TIPP = 'Speichere das Modell im 3D-Programm als GLB-Datei (oft: Exportieren → „glTF Binary“ bzw. „.glb“).';

/**
 * Prüft die gewählte Datei und gibt einen Modell-Eintrag zurück (wie in catalog.json, mit eigen: true).
 * @param {File} datei
 * @throws {DateiFehler} mit einer verständlichen Meldung
 */
export async function eigenesModell(datei) {
  if (!datei) throw new DateiFehler('Es wurde keine Datei ausgewählt.');
  const maxMB = CONFIG.eigenesModellMaxMB || 50;
  const name = datei.name || 'Eigenes Modell';
  if (datei.size === 0) throw new DateiFehler('Die Datei ist leer.');
  if (datei.size > maxMB * MB) {
    throw new DateiFehler(`Die Datei ist zu groß (${zahl(datei.size / MB)} MB). Es gehen höchstens ${maxMB} MB, sonst kann das iPad abstürzen.`);
  }
  let kopf;
  try {
    kopf = new DataView(await datei.slice(0, 12).arrayBuffer());
  } catch {
    throw new DateiFehler('Die Datei konnte nicht gelesen werden.');
  }
  const magisch = kopf.byteLength >= 12 && kopf.getUint32(0, true) === 0x46546c67; // „glTF“
  if (!magisch) {
    const erstes = kopf.byteLength ? String.fromCharCode(kopf.getUint8(0)) : '';
    if (/\.gltf$/i.test(name) || erstes === '{') {
      throw new DateiFehler(`Das ist eine GLTF-Datei in Textform. Die App braucht eine GLB-Datei, in der alles in einer Datei steckt. ${EXPORT_TIPP}`);
    }
    const endung = name.match(ANDERE_FORMATE)?.[1];
    if (endung) throw new DateiFehler(`Dateien im Format „.${endung.toLowerCase()}“ kann die App nicht öffnen. ${EXPORT_TIPP}`);
    throw new DateiFehler(`Das ist keine GLB-Datei. Die App kann nur 3D-Modelle im Format GLB öffnen. ${EXPORT_TIPP}`);
  }
  if (kopf.getUint32(4, true) !== 2) {
    throw new DateiFehler(`Diese GLB-Datei hat ein veraltetes Format. ${EXPORT_TIPP}`);
  }
  if (kopf.getUint32(8, true) > datei.size) {
    throw new DateiFehler('Die Datei ist unvollständig oder beschädigt. Bitte noch einmal speichern oder herunterladen.');
  }
  return {
    eigen: true,
    id: 'eigenes',
    titel: name.replace(/\.glb$/i, '').trim() || 'Eigenes Modell',
    kurztext: 'Dieses Modell kommt von deinem Gerät. Es wird nicht hochgeladen und ist wieder weg, wenn du die Seite schließt oder neu lädst.',
    datei: URL.createObjectURL(datei),
    groesse: datei.size,
  };
}

/** Lokale Adresse eines eigenen Modells wieder freigeben */
export function eigenesModellFreigeben(modell) {
  if (modell?.eigen && modell.datei?.startsWith('blob:')) URL.revokeObjectURL(modell.datei);
}
