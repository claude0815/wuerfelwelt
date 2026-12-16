// Debug-Anzeige für Tests auf dem iPad (URL-Parameter ?debug).
// Zeigt Bildraten, Rechenzeiten, erkannte Seiten und deren Erkennungsqualität.

import { CONFIG } from '../../config.js';

export class DebugPanel {
  constructor(parent, { tracker, view }) {
    this.tracker = tracker;
    this.view = view;
    this.el = document.createElement('div');
    this.el.className = 'ar-debug';
    this.el.innerHTML = `
      <pre class="ar-debug-text" aria-live="off"></pre>
      <div class="ar-debug-knoepfe">
        <button type="button" data-a="fusion"></button>
        <button type="button" data-a="maxtrack"></button>
        <button type="button" data-a="gitter"></button>
        <button type="button" data-a="klein">−</button>
      </div>`;
    parent.append(this.el);
    this.text = this.el.querySelector('pre');
    this.el.addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (!a) return;
      const o = this.tracker.opt;
      if (a === 'fusion') o.fusion = o.fusion === 'gewichtet' ? 'beste' : 'gewichtet';
      if (a === 'maxtrack') o.maxTrack = (o.maxTrack % 3) + 1;
      if (a === 'gitter') this.view.setDebugGitter(!this.view.debugGitter);
      if (a === 'klein') this.el.classList.toggle('klein');
      this.knoepfe();
    });
    this.knoepfe();
    this.timer = setInterval(() => this.update(), 250);
  }

  knoepfe() {
    const o = this.tracker.opt;
    const b = (a) => this.el.querySelector(`[data-a="${a}"]`);
    b('fusion').textContent = `Fusion: ${o.fusion}`;
    b('maxtrack').textContent = `Seiten gleichzeitig: ${o.maxTrack}`;
    b('gitter').textContent = `Gitter: ${this.view.debugGitter ? 'an' : 'aus'}`;
  }

  update() {
    if (this.el.classList.contains('klein')) {
      this.text.textContent = `${CONFIG.version} · ${this.view.stats.renderFps.toFixed(0)} fps · Erkennung ${this.tracker.stats.verarbeitungFps.toFixed(0)}/s`;
      return;
    }
    const t = this.tracker, s = t.stats, v = this.view, vid = v.video;
    const z = [];
    const wuerfel = t.cubes.length > 1 ? `automatisch: ${t.wuerfelName ?? 'noch keiner erkannt'}` : t.cubes[0].name;
    z.push(`Version ${CONFIG.version} · ${wuerfel} · Fusion ${t.opt.fusion} · max. ${t.opt.maxTrack} Seiten`);
    z.push(`Zeichnen ${v.stats.renderFps.toFixed(1)} fps (${v.stats.zeichnenMs.toFixed(1)} ms) · ${v.synchron ? `mit Kamerabild (kopieren ${v.stats.bildMs.toFixed(1)} ms)` : 'über Live-Video'}`);
    z.push(`Erkennung ${s.verarbeitungFps.toFixed(1)} Bilder/s · Schleife ${s.schleifeMs.wert.toFixed(1)} ms`);
    z.push(`  (Laden ${s.ladenMs.wert.toFixed(1)}, Suche ${s.erkennungMs.wert.toFixed(1)}, Verfolgen ${s.verfolgungMs.wert.toFixed(1)})`);
    const kfps = v.stream?.getVideoTracks?.()[0]?.getSettings?.().frameRate;
    z.push(`Kamera ${vid.videoWidth}×${vid.videoHeight}${kfps ? ` @ ${Math.round(kfps)} fps` : ''} · Verarbeitung ${s.procW}×${s.procH} · f ${s.f.toFixed(0)}`);
    z.push(`Pixeldichte ${v.renderer.getPixelRatio().toFixed(2)} (Gerät ${devicePixelRatio}) · Fläche ${v.renderer.domElement.width}×${v.renderer.domElement.height}`);
    z.push('Seite    Status   Punkte   Fehler  Winkel  Gewicht');
    t.faces.forEach((f, i) => {
      if (t.wuerfelVon[i] !== Math.max(0, t.aktiverWuerfel)) return; // nur die Seiten des erkannten Würfels
      const st = t.seiten[i];
      const status = st.tracking ? (st.count < t.opt.warmupFrames ? 'gefunden' : st.used ? (st.verdeckt ? 'verdeckt' : 'genutzt') : 'verfolgt') : '–';
      if (!st.tracking) { z.push(`${f.name.padEnd(8)} ${status}`); return; }
      const winkel = `${((Math.acos(Math.min(1, st.cos)) * 180) / Math.PI).toFixed(0)}°`;
      const punkte = `${st.punkte ?? 0}/${t.trackTotal?.[i] ?? '?'}`;
      const fehler = Number.isFinite(st.fehlerPx) ? `${st.fehlerPx.toFixed(1)} px` : '–';
      z.push(`${f.name.padEnd(8)} ${status.padEnd(8)} ${punkte.padStart(6)} ${fehler.padStart(8)}  ${winkel.padStart(5)}   ${st.weight.toFixed(2)}`);
    });
    z.push(`Einpassen: ${s.gemeinsam ? 'ganzer Würfel (gemeinsam)' : 'je Seite'} · ${s.einpassenMs.wert.toFixed(2)} ms`);
    z.push(`Korrekturen: Gegenprobe ${s.korrekturen || 0} von ${s.gegenproben || 0} · Kippen ${s.kippKorrekturen || 0} · verworfen ${s.verworfen || 0}`);
    const vl = s.verluste || {};
    z.push(`Verloren: Spur ${vl.spur || 0} · Punkte ${vl.punkte || 0} · Passung ${vl.passung || 0} · steil ${vl.steil || 0}`);
    z.push(`Wieder aufgenommen ${s.wiederaufnahmen || 0} · sofort wiedergefunden ${s.sofortGefunden || 0} von ${s.gezielteSuchen || 0} · nachgeführt ${s.nachgefuehrt || 0} · Sprünge übergangen ${s.spruengeGehalten || 0}`);
    z.push(`Abweichung zw. Seiten vor dem Einpassen: ${s.abweichungGrad.toFixed(1)}° / ${(s.abweichungKante * 100).toFixed(0)} % Kante (Spitze ${s.maxAbweichungGrad.toFixed(1)}°)`);
    const gr = v.groesse;
    z.push(`Modell: Grundgröße ${(v.modell?.userData.platzierung?.grund ?? 0).toFixed(2)} Kanten${gr ? ` (berechnet ${gr.roh.toFixed(2)}${gr.gedeckelt ? ', begrenzt' : ''}${gr.faktor && gr.faktor !== 1 ? `, × ${gr.faktor}` : ''}, ${gr.ms.toFixed(0)} ms)` : ''} · Zoom ${v.zoom.toFixed(2)}`);
    const out = t.output;
    const seit = performance.now() - out.lastSeen;
    const zusatz = seit > t.opt.haltezeitMs ? ' (Modell wird ausgeblendet)' : out.weiterbewegt ? ' (Modell bewegt sich weiter)' : '';
    const weg = out.visible ? 'sichtbar' : out.hasPose ? `verloren seit ${(seit / 1000).toFixed(1)} s${zusatz}` : 'noch nicht erkannt';
    z.push(`Würfel: ${weg} · Tempo ${(out.tempoGrad || 0).toFixed(0)}°/s, ${(out.tempoKanten || 0).toFixed(1)} Kanten/s · Wechsel ${s.seitenwechsel}${t.cubes.length > 1 ? ` · Würfelwechsel ${s.wuerfelwechsel || 0}` : ''}`);
    this.text.textContent = z.join('\n');
  }

  dispose() {
    clearInterval(this.timer);
    this.el.remove();
  }
}
