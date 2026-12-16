// AR-Einstellungen aus config.js, zum Testen per URL-Parameter überschreibbar
// (z. B. ?debug&maxTrack=1&fusion=beste – siehe docs/TESTEN-AUF-DEM-IPAD.md).

import { CONFIG } from '../../config.js';

export function arOptionen(params = new URLSearchParams(location.search)) {
  const o = structuredClone(CONFIG.ar);
  const zahl = (name, feld) => {
    if (params.has(name) && Number.isFinite(Number(params.get(name)))) o[feld] = Number(params.get(name));
  };
  zahl('maxTrack', 'maxTrack');
  zahl('proc', 'verarbeitungKurzeSeite');
  zahl('fov', 'sichtfeldLangeSeite');
  zahl('dpr', 'maxPixelRatio');
  zahl('fps', 'maxRenderFps');
  zahl('detect', 'erkennungJedesNteBild');
  zahl('halte', 'haltezeitMs');
  zahl('warmup', 'warmupFrames');
  if (params.has('gemeinsam')) o.gemeinsamVerfolgen = params.get('gemeinsam') !== '0';
  if (params.get('platz') === 'mitte' || params.get('platz') === 'oben') o.modellPlatz = params.get('platz');
  if (params.get('groesse') === 'auto') o.modellGroesse = 'auto';
  else zahl('groesse', 'modellGroesse');
  if (params.has('maxGroesse')) o.abdecken.max = Number(params.get('maxGroesse')) || o.abdecken.max;
  if (params.has('groessenFaktor')) o.abdecken.faktor = Number(params.get('groessenFaktor')) || o.abdecken.faktor;
  if (params.has('verdecken')) o.verdecken = params.get('verdecken') !== '0';
  zahl('maxWinkel', 'maxSeitenWinkel');
  zahl('vorhersage', 'vorhersage');
  zahl('minAnteil', 'minAnteil');
  zahl('kamerafps', 'kameraFps');
  if (params.has('wieder')) o.wiederaufnahme = params.get('wieder') !== '0';
  if (params.has('weiterbewegen')) o.weiterbewegen = params.get('weiterbewegen') !== '0';
  if (params.has('sync')) o.synchron = params.get('sync') !== '0';
  if (params.get('fusion') === 'beste' || params.get('fusion') === 'gewichtet') o.fusion = params.get('fusion');
  if (params.has('minCutoff')) o.filter.minCutoff = Number(params.get('minCutoff'));
  if (params.has('beta')) o.filter.beta = Number(params.get('beta'));
  if (params.has('betaRot')) o.filter.betaRot = Number(params.get('betaRot'));
  if (params.has('dCutoff')) o.filter.dCutoff = Number(params.get('dCutoff'));
  zahl('uebergang', 'uebergangMaxGrad');
  zahl('nachfuehren', 'nachfuehrenMs');
  zahl('sprungKanten', 'sprungKanten');
  zahl('weiterMs', 'weiterbewegenMs');
  if (params.has('sofort')) o.sofortSuchen = params.get('sofort') !== '0';
  return o;
}
