// Schichten („Abschalungen“): Bei Modellen mit einer Liste `schichten` in catalog.json lassen sich Teile
// Schicht für Schicht ausblenden, z. B. beim Auge erst die Lederhaut, dann die Aderhaut, dann die Netzhaut.
//
// Eine Schicht nennt die Materialien, die zu sehen sind: { name, text?, zeigen: ['lederhaut', …] }.
// Alle anderen Teile werden ausgeblendet. Gebaut werden solche Modelle mit tools/schichten/.

/** Hat das Modell mindestens zwei Schichten? */
export const hatSchichten = (m) => Array.isArray(m?.schichten) && m.schichten.length > 1;

// zuletzt gewählte Schicht je Modell, damit Modellseite und AR-Ansicht dieselbe zeigen
const gewaehlt = new Map();
export const gewaehlteSchicht = (m) => Math.min(gewaehlt.get(m.id) ?? 0, m.schichten.length - 1);
export const merkeSchicht = (m, i) => gewaehlt.set(m.id, i);

/** three.js (AR-Ansicht): Teile ein- und ausblenden */
export function zeigeSchichtThree(wurzel, schicht) {
  const zeigen = new Set(schicht.zeigen);
  wurzel.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    o.visible = mats.some((m) => zeigen.has(m.name));
  });
}

/**
 * model-viewer (Modellseite): Die Teile lassen sich dort nur über ihr Material ändern. Ausgeblendete
 * Materialien werden ganz durchsichtig, die ursprünglichen Werte bleiben gemerkt.
 */
export function zeigeSchichtModelViewer(mv, schicht) {
  const zeigen = new Set(schicht.zeigen);
  for (const mat of mv.model?.materials ?? []) {
    const pbr = mat.pbrMetallicRoughness;
    mat.wwUrsprung ??= { modus: mat.getAlphaMode(), farbe: [...pbr.baseColorFactor] };
    const { modus, farbe } = mat.wwUrsprung;
    const an = zeigen.has(mat.name);
    mat.setAlphaMode(an ? modus : 'BLEND');
    pbr.setBaseColorFactor(an ? farbe : [farbe[0], farbe[1], farbe[2], 0]);
  }
}
