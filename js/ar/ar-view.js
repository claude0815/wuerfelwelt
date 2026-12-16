// AR-Ansicht: Kamerabild im Vollbild, darüber das 3D-Modell auf dem Würfel.
//
// Synchrones Zeichnen (Standard): Die Erkennung braucht für jedes Kamerabild einige
// Millisekunden. Zeigte man das Live-Video und darüber das Modell, hinge das Modell immer
// ein Stück hinter dem Würfel her und ruckelte, weil Video (30 Bilder/s) und Erkennung
// (z. B. 27 Bilder/s) nicht im Takt sind. Deshalb wird genau das Kamerabild, für das die
// Lage berechnet wurde, zusammen mit dem Modell in die Zeichenfläche gemalt. Das Live-Video
// liegt darunter und ist nur zu sehen, solange kein Würfel erkannt ist.
//
// Bedienung: Pfeile links/rechts wechseln zum vorherigen/nächsten Modell des Fachs, unten
// gibt es den Foto-Auslöser und − / + zum Zoomen (auch mit zwei Fingern oder dem Mausrad).
// Oben rechts lässt sich das Kamerabild ausblenden: Der Würfel wird weiter erkannt und steuert
// das Modell, zu sehen ist aber nur das Modell vor einem ruhigen Hintergrund – auch während
// der Würfel gesucht wird.

import * as THREE from '../../vendor/three/three.bundle.min.js';
import { CONFIG } from '../../config.js';
import { CubeTracker } from './cube-tracker.js';
import { starteKamera, stoppeKamera, kameraLaeuft, KameraFehler } from './camera.js';
import { loadGLB, fitToCube, zoomeModell, deckendeGroesse, disposeObject } from './model-loader.js';
import { hatSchichten, gewaehlteSchicht, merkeSchicht, zeigeSchichtThree } from '../app/schichten.js';
import { DebugPanel } from './debug-panel.js';
import { symbol } from '../app/symbole.js';
import { esc } from '../app/katalog.js';

const KAMERA_HILFE = {
  verweigert: `
    <p><strong>Die App darf die Kamera noch nicht benutzen.</strong></p>
    <ol>
      <li>Öffne die App <strong>Einstellungen</strong> auf dem iPad.</li>
      <li>Tippe links auf <strong>Apps</strong> und dann auf <strong>Safari</strong>
        (bei älteren iPads direkt auf <strong>Safari</strong>).</li>
      <li>Tippe unten bei „Einstellungen für Websites“ auf <strong>Kamera</strong>.</li>
      <li>Wähle <strong>Fragen</strong> oder <strong>Erlauben</strong>.</li>
      <li>Komm zurück und tippe auf <strong>Nochmal versuchen</strong>.</li>
    </ol>`,
  unsicher: '<p>Die Seite muss über <strong>https://</strong> geöffnet werden, sonst gibt Safari die Kamera nicht frei.</p>',
  'keine-kamera': '<p>Dieses Gerät hat keine Kamera, die die App benutzen kann.</p>',
  belegt: '<p>Die Kamera wird gerade von einer anderen App benutzt. Schließe die andere App und versuche es nochmal.</p>',
  'nicht-unterstuetzt': '<p>Dieser Browser unterstützt keine Kamera im Web. Bitte Safari (iPad) oder Chrome verwenden.</p>',
  unbekannt: '<p>Die Kamera konnte nicht gestartet werden.</p>',
};

const trackerCache = new Map();
const groessenCache = new Map(); // ausgerechnete Grundgröße je Katalogmodell

/** Bereiche, in denen Wischen scrollt statt zu zoomen */
const SCROLLBEREICH = '.ar-info, .ar-foto, .ar-fehler, .ar-debug';

const abstand = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/** Dateiname für ein Foto, z. B. „WürfelWelt Menschliches Herz 2026-12-14 10-31-05.jpg“ */
function fotoName(titel) {
  const d = new Date();
  const z = (n) => String(n).padStart(2, '0');
  const zeit = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}`;
  const name = `${CONFIG.name} ${titel || ''}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return `${name} ${zeit}.jpg`;
}

/**
 * Standbild aus dem Kamera-Video. three.js lädt es wie eine Videotextur hoch (in voller
 * Kameraauflösung – die width/height-Attribute des Videos sind für MindAR auf die
 * Verarbeitungsgröße gesetzt und taugen dafür nicht), aber nur, wenn wir needsUpdate setzen –
 * nicht automatisch bei jedem neuen Videobild wie THREE.VideoTexture.
 */
class Kamerabild extends THREE.Texture {
  constructor(video) {
    super(video);
    this.isVideoTexture = true;
    this.generateMipmaps = false;
    this.minFilter = THREE.LinearFilter;
    this.magFilter = THREE.LinearFilter;
    this.colorSpace = THREE.SRGBColorSpace;
  }

  update() {} // three.js ruft das je gezeichnetem Bild auf; wir laden selbst (_bildUebernehmen)
}

export class ARView {
  /**
   * @param {HTMLElement} root  leeres Element, das die AR-Ansicht aufnimmt
   * @param {{cubes: object[], cubeKey: string, options: object, debug: boolean, onClose: Function,
   *   onWechsel?: (eintrag: object) => void, kamerabild?: boolean, onKamerabild?: (an: boolean) => void}} p
   *   cubes: Würfel, nach denen gesucht wird (mehrere: der erkannte wird genommen);
   *   cubeKey: Name dieser Auswahl (für den Zwischenspeicher der Erkennung);
   *   onWechsel: in der AR-Ansicht wurde ein anderes Modell gewählt;
   *   kamerabild: Kamerabild zeigen (false: nur das Modell vor ruhigem Hintergrund)
   */
  constructor(root, {
    cubes, cubeKey, options, debug = false, onClose = () => {}, onWechsel = () => {}, kamerabild = true, onKamerabild = () => {},
  }) {
    this.root = root;
    this.cubes = cubes;
    this.cubeKey = cubeKey;
    this.opt = options;
    this.debug = debug;
    this.debugGitter = debug;
    this.onClose = onClose;
    this.onWechsel = onWechsel;
    this.onKamerabild = onKamerabild;
    this.liste = [];
    this.zoom = 1;
    this.pinch = null;
    this.foto = null; // {datei, url} – aufgenommenes Foto in der Vorschau
    this.stream = null;
    this.offen = false;
    this.opacity = 0;
    this.stats = { renderFps: 0, frames: 0, fpsStart: performance.now(), bildMs: 0, zeichnenMs: 0 };
    this.modell = null;
    this.mixer = null;
    this.layoutKey = '';
    this.lastRender = 0;
    // Synchrones Zeichnen braucht requestVideoFrameCallback (Safari ab iPadOS 15.4)
    this.synchron = this.opt.synchron !== false && 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
    this.bildTex = []; // zwei Texturen im Wechsel: eine wird gezeigt, in die andere wird geladen
    this.bildIdx = 0;
    this.wartendesBild = null;
    this.neuesBild = null; // {tex, matrix} – Kamerabild mit passender Lage, noch nicht gezeichnet
    this.letztesBildZeit = 0;
    this._baueDOM();
    this._baueSzene();
    this.setKamerabild(kamerabild, false);
    this._frame = this._frame.bind(this);
    this._onVis = this._onVis.bind(this);
    this._onTaste = this._onTaste.bind(this);
  }

  _baueDOM() {
    this.root.classList.add('ar');
    this.root.innerHTML = `
      <video class="ar-video" playsinline muted autoplay aria-hidden="true"></video>
      <canvas class="ar-canvas" aria-label="3D-Modell"></canvas>
      <div class="ar-hinweis" hidden>
        <div class="ar-hinweis-wuerfel" aria-hidden="true"><span></span></div>
        <p>Halte den Würfel vor die Kamera</p>
      </div>
      <div class="ar-status" role="status"></div>
      <div class="ar-zoomanzeige" aria-hidden="true"></div>
      <div class="ar-oben">
        <button type="button" class="ar-knopf" data-a="schliessen" aria-label="AR-Ansicht schließen">${symbol('schliessen')}</button>
        <p class="ar-titel" aria-live="polite"><span class="ar-titel-name"></span><small class="ar-titel-zusatz"></small></p>
        <div class="ar-oben-rechts">
          <button type="button" class="ar-knopf" data-a="kamerabild"></button>
          <button type="button" class="ar-knopf" data-a="info" aria-label="Infos zum Modell" aria-expanded="false" aria-controls="ar-info">${symbol('info')}</button>
        </div>
      </div>
      <button type="button" class="ar-knopf ar-pfeil links" data-a="vorher" hidden>${symbol('zurueck')}</button>
      <button type="button" class="ar-knopf ar-pfeil rechts" data-a="weiter" hidden>${symbol('weiter')}</button>
      <div class="ar-schichten" role="group" aria-label="Schichten" hidden>
        <button type="button" class="ar-knopf" data-a="schicht-zurueck" aria-label="Vorige Schicht">${symbol('zurueck')}</button>
        <p class="ar-schicht-name" aria-live="polite"><strong></strong><small></small></p>
        <button type="button" class="ar-knopf" data-a="schicht-weiter" aria-label="Nächste Schicht">${symbol('weiter')}</button>
      </div>
      <div class="ar-unten">
        <button type="button" class="ar-knopf" data-a="kleiner" aria-label="Modell verkleinern">${symbol('minus')}</button>
        <button type="button" class="ar-knopf ar-ausloeser" data-a="foto" aria-label="Foto aufnehmen">${symbol('kamera')}</button>
        <button type="button" class="ar-knopf" data-a="groesser" aria-label="Modell vergrößern">${symbol('plus')}</button>
      </div>
      <div class="ar-info" id="ar-info" hidden></div>
      <div class="ar-blitz" aria-hidden="true"></div>
      <div class="ar-foto" role="dialog" aria-modal="true" aria-labelledby="ar-foto-titel" hidden>
        <h2 id="ar-foto-titel" class="nur-vorlesen">Dein Foto</h2>
        <img alt="Das aufgenommene Foto">
        <p class="ar-foto-hinweis"></p>
        <div class="knopfreihe">
          <button type="button" class="knopf gross" data-a="sichern">${symbol('teilen')}<span>Sichern</span></button>
          <button type="button" class="knopf gross zweit" data-a="verwerfen">${symbol('schliessen')}<span>Verwerfen</span></button>
        </div>
      </div>
      <div class="ar-fehler" hidden></div>`;
    const $ = (sel) => this.root.querySelector(sel);
    this.video = $('video');
    this.canvas = $('canvas');
    this.hinweis = $('.ar-hinweis');
    this.status = $('.ar-status');
    this.info = $('.ar-info');
    this.fehler = $('.ar-fehler');
    this.titelName = $('.ar-titel-name');
    this.titelZusatz = $('.ar-titel-zusatz');
    this.zoomAnzeige = $('.ar-zoomanzeige');
    this.blitz = $('.ar-blitz');
    this.fotoDialog = $('.ar-foto');
    this.schichtLeiste = $('.ar-schichten');
    this.schicht = 0;
    this.knopf = (a) => this.root.querySelector(`[data-a="${a}"]`);
    this.video.addEventListener('resize', () => this._layout(true)); // Hoch-/Querformat gewechselt

    this.root.addEventListener('click', (e) => {
      if (e.target.closest('.ar-fehler, .ar-debug')) return; // eigene Knöpfe
      const a = e.target.closest('button[data-a]')?.dataset.a;
      if (a === 'schliessen') this.onClose();
      else if (a === 'info') this._toggleInfo();
      else if (a === 'kamerabild') this.setKamerabild(!this.kamerabild);
      else if (a === 'vorher') this.wechsle(-1);
      else if (a === 'weiter') this.wechsle(1);
      else if (a === 'kleiner') this.setZoom(this.zoom / this._zoomOpt().schritt);
      else if (a === 'groesser') this.setZoom(this.zoom * this._zoomOpt().schritt);
      else if (a === 'schicht-zurueck') this.setSchicht(this.schicht - 1);
      else if (a === 'schicht-weiter') this.setSchicht(this.schicht + 1);
      else if (a === 'foto') this.fotoAufnehmen();
      else if (a === 'sichern') this._fotoSichern();
      else if (a === 'verwerfen') this._fotoSchliessen();
    });

    // Zoom mit zwei Fingern; sonst kein Zoomen/Scrollen der Seite in der AR-Ansicht
    this.root.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2 && !e.target.closest(SCROLLBEREICH)) this.pinch = { d: abstand(e.touches), z: this.zoom };
    }, { passive: true });
    this.root.addEventListener('touchmove', (e) => {
      if (!e.target.closest(SCROLLBEREICH)) e.preventDefault();
      if (this.pinch && e.touches.length === 2) this.setZoom((this.pinch.z * abstand(e.touches)) / Math.max(1, this.pinch.d));
    }, { passive: false });
    const pinchEnde = (e) => { if (e.touches.length < 2) this.pinch = null; };
    this.root.addEventListener('touchend', pinchEnde);
    this.root.addEventListener('touchcancel', pinchEnde);
    this.root.addEventListener('wheel', (e) => {
      if (e.target.closest(SCROLLBEREICH)) return;
      e.preventDefault();
      this.setZoom(this.zoom * Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    this.root.addEventListener('gesturestart', (e) => e.preventDefault());
    this.root.addEventListener('gesturechange', (e) => e.preventDefault());
    this.root.addEventListener('dblclick', (e) => e.preventDefault());
  }

  _baueSzene() {
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'default' });
    r.setClearColor(0x000000, 0);
    r.autoClear = false;

    // Hintergrund für synchrones Zeichnen: Kamerabild als bildschirmfüllendes Rechteck
    this.hgSzene = new THREE.Scene();
    this.hgKamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.hgMaterial = new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, depthWrite: false });
    this.hgSzene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.hgMaterial));
    r.toneMapping = THREE.NeutralToneMapping;
    this.renderer = r;
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.camera = new THREE.PerspectiveCamera(45, 1, 1, 100000);
    this.anker = new THREE.Group();
    this.anker.matrixAutoUpdate = false;
    this.scene.add(this.anker);

    // Unsichtbarer Würfel, der nur in den Tiefenpuffer schreibt: Teile des Modells hinter dem
    // echten Würfel werden so verdeckt (etwas kleiner, damit Lageungenauigkeiten nicht stören).
    const verdecker = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.97, 0.97), new THREE.MeshBasicMaterial({ colorWrite: false }));
    verdecker.renderOrder = -1;
    // Sitzt das Modell im Würfel (Standard), würde der Verdecker es von innen aushöhlen → aus
    verdecker.visible = this.opt.verdecken !== false && this.opt.modellPlatz === 'oben';
    this.verdecker = verdecker;
    this.anker.add(verdecker);

    // Debug: Drahtgitter genau in Würfelgröße + Achsen (x rot, y grün, z blau)
    const g = new THREE.Group();
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffd23f })));
    g.add(new THREE.AxesHelper(0.8));
    g.visible = this.debugGitter;
    this.gitter = g;
    this.anker.add(g);
  }

  /**
   * Kamerabild zeigen oder ausblenden. Die Erkennung läuft in beiden Fällen weiter.
   * @param {boolean} an
   * @param {boolean} [melden]  kurz anzeigen, was passiert ist, und die Wahl merken lassen
   */
  setKamerabild(an, melden = true) {
    this.kamerabild = !!an;
    this.root.classList.toggle('ohne-kamera', !this.kamerabild);
    const b = this.knopf('kamerabild');
    b.innerHTML = symbol(this.kamerabild ? 'bild-aus' : 'bild');
    b.setAttribute('aria-label', this.kamerabild ? 'Kamerabild ausblenden' : 'Kamerabild einblenden');
    // Ohne Kamerabild ist der Würfel nicht zu sehen – dann darf er auch nichts vom Modell verdecken
    this.verdecker.visible = this.kamerabild && this.opt.verdecken !== false && this.opt.modellPlatz === 'oben';
    if (!melden) return;
    this.onKamerabild(this.kamerabild);
    this._meldung(this.kamerabild ? 'Kamerabild an' : 'Kamerabild aus – der Würfel steuert das Modell weiter', 2200);
  }

  setDebugGitter(an) {
    this.debugGitter = an;
    this.gitter.visible = an;
  }

  _statusText(t) {
    this.status.textContent = t || '';
    this.status.hidden = !t;
  }

  /**
   * Öffnet die AR-Ansicht. Aus einem Tipp-Ereignis heraus aufrufen (Kamerafreigabe).
   * @param {object} eintrag  Modell aus catalog.json (oder eigenes Modell)
   * @param {object[]} [liste]  Modelle, zwischen denen mit den Pfeilen gewechselt wird
   */
  async open(eintrag, liste = eintrag ? [eintrag] : []) {
    this.offen = true;
    this.liste = liste;
    this.setZoom(1, false);
    this.fehler.hidden = true;
    this.root.hidden = false;
    this.eintrag = eintrag;
    this._titel();
    this._statusText('Kamera wird gestartet …');
    try {
      this.stream = await starteKamera(this.video, { fps: this.opt.kameraFps });
    } catch (e) {
      this._zeigeFehler(e);
      return false;
    }
    if (!this.offen) { stoppeKamera(this.stream); return false; }

    // Tracker (bleibt zwischengespeichert, damit ein erneutes Öffnen schnell geht)
    let tracker = trackerCache.get(this.cubeKey);
    if (!tracker) {
      tracker = new CubeTracker({ video: this.video, cubes: this.cubes, options: this.opt });
      trackerCache.set(this.cubeKey, tracker);
    }
    tracker.video = this.video;
    tracker.resetTracking();
    this.tracker = tracker;
    tracker.onStatus = ({ fehler }) => { if (fehler) this._statusText('Fehler bei der Erkennung: ' + fehler.message); };
    tracker.onBild = this.synchron ? () => this._bildUebernehmen() : null;
    tracker.onLage = this.synchron ? () => this._lageFertig() : null;
    this.neuesBild = null;

    this._statusText('Erkennung wird vorbereitet …');
    try {
      // Kann das Modell nicht geladen werden, läuft die Ansicht trotzdem (Meldung, Wechsel möglich)
      const modell = eintrag ? this.setModell(eintrag).catch((e) => this._ladefehler(eintrag, e)) : null;
      await Promise.all([tracker.load(), modell]);
      // GPU-Programme übersetzen (dauert beim ersten Mal 1–3 s)
      await new Promise((ok) => requestAnimationFrame(ok));
      tracker.prepare();
    } catch (e) {
      console.error(e);
      this._statusText('Fehler: ' + e.message);
      return false;
    }
    if (!this.offen) return false;
    if (!this.meldungTimer) this._statusText('');

    if (this.debug && !this.debugPanel) this.debugPanel = new DebugPanel(this.root, { tracker, view: this });
    document.addEventListener('visibilitychange', this._onVis);
    document.addEventListener('keydown', this._onTaste);
    tracker.start();
    this.renderer.setAnimationLoop(this._frame);
    this.hinweis.hidden = false;
    return true;
  }

  async close() {
    this.offen = false;
    document.removeEventListener('visibilitychange', this._onVis);
    document.removeEventListener('keydown', this._onTaste);
    this._fotoSchliessen(false);
    if (!this.info.hidden) this._toggleInfo();
    clearTimeout(this.meldungTimer);
    this.meldungTimer = null;
    this.pinch = null;
    this.renderer.setAnimationLoop(null);
    this.tracker?.stop();
    if (this.tracker) { this.tracker.onBild = null; this.tracker.onLage = null; }
    this.neuesBild = null;
    stoppeKamera(this.stream);
    this.stream = null;
    this.video.srcObject = null;
    this.debugPanel?.dispose();
    this.debugPanel = null;
    this._entferneModell();
    this.root.hidden = true;
  }

  /** Andere Würfel suchen (nur bei geschlossener Ansicht). Die Erkennung wird beim nächsten Öffnen neu vorbereitet. */
  setWuerfel(cubes, cubeKey) {
    if (cubeKey === this.cubeKey) return;
    const alt = trackerCache.get(this.cubeKey);
    if (alt) { alt.dispose(); trackerCache.delete(this.cubeKey); }
    this.tracker = null;
    this.cubes = cubes;
    this.cubeKey = cubeKey;
  }

  /** Alles freigeben */
  dispose() {
    this.close();
    this.bildTex.forEach((t) => t.dispose());
    this.bildTex = [];
    this.hgMaterial.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    const t = trackerCache.get(this.cubeKey);
    if (t) { t.dispose(); trackerCache.delete(this.cubeKey); }
    this.root.innerHTML = '';
  }

  _onVis() {
    if (!this.offen) return;
    if (document.hidden) {
      // Seite nicht sichtbar → nichts rechnen, nichts zeichnen
      this.tracker?.stop();
      this.renderer.setAnimationLoop(null);
    } else {
      if (!kameraLaeuft(this.stream)) {
        this._zeigeFehler(new KameraFehler('unbekannt', 'Die Kamera wurde angehalten.'), true);
        return;
      }
      this.video.play().catch(() => {});
      this.tracker?.start();
      this.renderer.setAnimationLoop(this._frame);
    }
  }

  _zeigeFehler(e, neustartMoeglich = true) {
    this._statusText('');
    const art = e instanceof KameraFehler ? e.art : 'unbekannt';
    this.fehler.innerHTML = `<div class="ar-fehler-box" role="alertdialog" aria-labelledby="ar-fehler-titel">
        <h2 id="ar-fehler-titel">Kamera</h2>
        ${KAMERA_HILFE[art] || KAMERA_HILFE.unbekannt}
        <p class="klein">${e.message}</p>
        <div class="knopfreihe">
          ${neustartMoeglich ? '<button type="button" class="knopf gross" data-a="nochmal">Nochmal versuchen</button>' : ''}
          <button type="button" class="knopf" data-a="zurueck">Zurück</button>
        </div></div>`;
    this.fehler.hidden = false;
    this.fehler.onclick = async (ev) => {
      const a = ev.target.closest('button')?.dataset.a;
      if (a === 'zurueck') this.onClose();
      if (a === 'nochmal') {
        const eintrag = this.eintrag, liste = this.liste;
        await this.close();
        this.open(eintrag, liste);
      }
    };
    this.fehler.querySelector('button')?.focus();
  }

  /** Modell wechseln; das alte wird vollständig freigegeben. */
  async setModell(eintrag) {
    this.eintrag = eintrag;
    this.schicht = hatSchichten(eintrag) ? gewaehlteSchicht(eintrag) : 0;
    this._schichtAnzeige();
    this._infoText();
    this._titel(true);
    if (!eintrag) return;
    const quelle = eintrag.buffer || eintrag.datei;
    let geladen;
    try {
      geladen = await loadGLB(quelle);
    } finally {
      if (this.eintrag === eintrag) this._titel(false);
    }
    const { scene, animations } = geladen;
    if (this.eintrag !== eintrag || !this.offen) { disposeObject(scene); return; }
    this._entferneModell();
    const huelle = fitToCube(scene, eintrag.wuerfel, 1, this.opt.modellPlatz);
    // Größe immer mit der ersten (äußersten) Schicht ausrechnen, dann die gewählte zeigen
    if (hatSchichten(eintrag)) zeigeSchichtThree(huelle, eintrag.schichten[0]);
    huelle.userData.platzierung.grund = this._grundgroesse(eintrag, huelle);
    if (hatSchichten(eintrag)) zeigeSchichtThree(huelle, eintrag.schichten[this.schicht]);
    zoomeModell(huelle, this.zoom);
    this.anker.add(huelle);
    this.modell = huelle;
    if (animations.length) {
      this.mixer = new THREE.AnimationMixer(scene);
      this.mixer.clipAction(animations[0]).play();
    }
  }

  /**
   * Größe des Modells vor dem Zoomen (größte Ausdehnung in Würfelkanten). Standard ('auto'): so
   * groß, dass das Modell den Würfel verdeckt – wird je Modell einmal ausgerechnet.
   */
  _grundgroesse(eintrag, huelle) {
    const g = this.opt.modellGroesse;
    if (typeof g === 'number' && g > 0) return g;
    if (this.opt.modellPlatz !== 'mitte') return 1;
    const faktor = this.opt.abdecken?.faktor ?? 1;
    const schluessel = eintrag.eigen ? null : `${eintrag.id}|${(eintrag.wuerfel?.rotation || []).join(',')}|${eintrag.wuerfel?.skalierung ?? 1}`;
    if (schluessel && groessenCache.has(schluessel)) {
      this.groesse = groessenCache.get(schluessel);
      return this.groesse.groesse * faktor;
    }
    const t0 = performance.now();
    try {
      const e = deckendeGroesse(this.renderer, huelle, this.opt.abdecken);
      this.groesse = { ...e, faktor, ms: performance.now() - t0 };
      delete this.groesse.jeRichtung;
      if (schluessel) groessenCache.set(schluessel, this.groesse);
      return e.groesse * faktor;
    } catch (err) {
      console.warn('Größe konnte nicht ausgerechnet werden', err);
      return 2 * faktor;
    }
  }

  /** Zum vorherigen (−1) oder nächsten (+1) Modell der Liste wechseln, ohne die Ansicht zu verlassen */
  wechsle(schritt) {
    const l = this.liste;
    if (!this.offen || l.length < 2) return;
    const i = Math.max(0, l.indexOf(this.eintrag));
    const neu = l[(i + schritt + l.length) % l.length];
    this.onWechsel(neu);
    this.setModell(neu).catch((e) => this._ladefehler(neu, e));
  }

  _ladefehler(eintrag, e) {
    console.error(e);
    if (this.eintrag !== eintrag) return;
    this._entferneModell();
    this._meldung(eintrag.eigen
      ? 'Dieses Modell konnte nicht geladen werden. Vielleicht ist die Datei beschädigt oder braucht Zusatzdateien.'
      : `„${eintrag.titel}“ konnte nicht geladen werden. Bitte später nochmal versuchen.`, 5000);
  }

  /** Kurze Meldung in der Bildmitte */
  _meldung(text, ms = 3000) {
    clearTimeout(this.meldungTimer);
    this._statusText(text);
    this.meldungTimer = setTimeout(() => { this.meldungTimer = null; this._statusText(''); }, ms);
  }

  _entferneModell() {
    if (this.mixer) { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.mixer.getRoot()); this.mixer = null; }
    if (this.modell) { disposeObject(this.modell); this.modell = null; }
  }

  /** Titel oben, Position in der Liste und Beschriftung der Pfeile */
  _titel(laedt = false) {
    const e = this.eintrag, l = this.liste;
    this.titelName.textContent = e?.titel || '';
    const i = l.indexOf(e);
    this.titelZusatz.textContent = laedt ? 'wird geladen …' : l.length > 1 && i >= 0 ? `${i + 1} von ${l.length}` : '';
    this.root.classList.toggle('laedt', laedt);
    const mehrere = l.length > 1;
    for (const [a, schritt, wort] of [['vorher', -1, 'Vorheriges'], ['weiter', 1, 'Nächstes']]) {
      const b = this.knopf(a);
      b.hidden = !mehrere;
      if (mehrere) b.setAttribute('aria-label', `${wort} Modell: ${l[(Math.max(0, i) + schritt + l.length) % l.length].titel}`);
    }
  }

  /** Schicht wählen (bei Modellen mit Schichten); läuft am Ende nicht im Kreis */
  setSchicht(i) {
    const e = this.eintrag;
    if (!hatSchichten(e)) return;
    this.schicht = Math.max(0, Math.min(e.schichten.length - 1, i));
    merkeSchicht(e, this.schicht);
    if (this.modell) zeigeSchichtThree(this.modell, e.schichten[this.schicht]);
    this._schichtAnzeige();
    this._infoText();
  }

  _schichtAnzeige() {
    const e = this.eintrag;
    const an = hatSchichten(e);
    this.schichtLeiste.hidden = !an;
    if (!an) return;
    const n = e.schichten.length;
    this.schichtLeiste.querySelector('strong').textContent = e.schichten[this.schicht].name;
    this.schichtLeiste.querySelector('small').textContent = `Schicht ${this.schicht + 1} von ${n}`;
    this.knopf('schicht-zurueck').disabled = this.schicht === 0;
    this.knopf('schicht-weiter').disabled = this.schicht === n - 1;
  }

  _infoText() {
    const e = this.eintrag;
    if (!e) { this.info.innerHTML = ''; return; }
    if (e.eigen) {
      this.info.innerHTML = `<h2>${esc(e.titel)}</h2><p>${esc(e.kurztext)}</p>`;
      return;
    }
    const link = (url, text) => (url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : esc(text || '–'));
    const schicht = hatSchichten(e) ? e.schichten[this.schicht] : null;
    this.info.innerHTML = `<h2>${esc(e.titel)}</h2><p>${esc(e.kurztext)}</p>
      ${schicht?.text ? `<p><strong>${esc(schicht.name)}:</strong> ${esc(schicht.text)}</p>` : ''}
      <dl class="klein">
        <dt>Quelle</dt><dd>${link(e.quelle_url, e.quelle)}</dd>
        <dt>Urheber</dt><dd>${esc(e.urheber || '–')}</dd>
        <dt>Lizenz</dt><dd>${link(e.lizenz_url, e.lizenz)}</dd>
      </dl>`;
  }

  _toggleInfo() {
    const b = this.knopf('info');
    this.info.hidden = !this.info.hidden;
    b.setAttribute('aria-expanded', String(!this.info.hidden));
  }

  // ---------- Zoom ----------

  _zoomOpt() {
    return { min: 0.25, max: 3, schritt: 1.25, ...this.opt.zoom };
  }

  /** Zoomfaktor setzen (1 = Standardgröße aus config.js); anzeigen: Faktor kurz einblenden */
  setZoom(z, anzeigen = true) {
    const { min, max } = this._zoomOpt();
    const neu = Math.min(max, Math.max(min, z));
    if (!Number.isFinite(neu)) return;
    this.zoom = neu;
    if (this.modell) zoomeModell(this.modell, neu);
    this.knopf('kleiner').disabled = neu <= min + 1e-6;
    this.knopf('groesser').disabled = neu >= max - 1e-6;
    if (!anzeigen) return;
    this.zoomAnzeige.textContent = `${neu.toFixed(1).replace('.', ',')} ×`;
    this.zoomAnzeige.classList.add('an');
    clearTimeout(this.zoomTimer);
    this.zoomTimer = setTimeout(() => this.zoomAnzeige.classList.remove('an'), 900);
  }

  _onTaste(e) {
    if (!this.offen || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input, textarea')) return;
    if (e.key === 'Escape') {
      if (this.foto) this._fotoSchliessen();
      else if (!this.info.hidden) this._toggleInfo();
      else this.onClose();
    } else if (this.foto || !this.fehler.hidden) {
      return;
    } else if (e.key === 'ArrowLeft') this.wechsle(-1);
    else if (e.key === 'ArrowRight') this.wechsle(1);
    else if (e.key === 'ArrowDown' && hatSchichten(this.eintrag)) this.setSchicht(this.schicht + 1);
    else if (e.key === 'ArrowUp' && hatSchichten(this.eintrag)) this.setSchicht(this.schicht - 1);
    else if (e.key === '+' || e.key === '=') this.setZoom(this.zoom * this._zoomOpt().schritt);
    else if (e.key === '-') this.setZoom(this.zoom / this._zoomOpt().schritt);
    else return;
    e.preventDefault();
  }

  // ---------- Foto ----------

  /**
   * Nimmt das aktuelle Bild auf: Kamerabild + Modell, so wie es auf dem Bildschirm zu sehen ist,
   * mit einer Zeile zu Quelle und Lizenz. Das Foto bleibt auf dem Gerät.
   */
  async fotoAufnehmen() {
    if (!this.offen || this.fotoLaeuft || this.foto || !this.video.videoWidth) return;
    this.fotoLaeuft = true;
    try {
      const bild = this._fotoZeichnen();
      this.blitz.classList.remove('an');
      void this.blitz.offsetWidth; // Animation neu starten
      this.blitz.classList.add('an');
      const blob = await new Promise((ok, fehler) => bild.toBlob((b) => (b ? ok(b) : fehler(new Error('Bild konnte nicht erzeugt werden'))), 'image/jpeg', 0.9));
      bild.width = bild.height = 0; // Speicher sofort freigeben
      if (!this.offen) return;
      this._fotoZeigen(new File([blob], fotoName(this.eintrag?.titel), { type: 'image/jpeg', lastModified: Date.now() }));
    } catch (e) {
      console.error(e);
      this._meldung('Das Foto hat leider nicht geklappt.');
    } finally {
      this.fotoLaeuft = false;
    }
  }

  /** Setzt das Foto in einer 2D-Zeichenfläche zusammen (synchron, direkt nach dem Zeichnen lesen) */
  _fotoZeichnen() {
    const v = this.video;
    const cw = this.root.clientWidth, ch = this.root.clientHeight;
    const pr = this.renderer.getPixelRatio();
    const W = Math.round(cw * pr), H = Math.round(ch * pr);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    if (this.kamerabild) {
      // 1. Live-Kamerabild, zugeschnitten wie auf dem Bildschirm (object-fit: cover)
      const s = Math.max(W / v.videoWidth, H / v.videoHeight);
      const sw = W / s, sh = H / s;
      ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, W, H);
    } else {
      // 1. ohne Kamerabild: derselbe ruhige Hintergrund wie auf dem Bildschirm (siehe app.css)
      const css = getComputedStyle(this.root);
      const aussen = css.getPropertyValue('--ar-hg-aussen').trim() || '#1a1f2e';
      const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.hypot(W / 2, H * 0.55)); // bis zur fernsten Ecke
      g.addColorStop(0, css.getPropertyValue('--ar-hg-innen').trim() || '#56627f');
      g.addColorStop(0.6, aussen);
      g.addColorStop(1, aussen);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    // 2. Modell frisch zeichnen (beim synchronen Zeichnen samt passendem Kamerabild) und
    //    sofort übernehmen – danach darf der Browser den Inhalt der WebGL-Fläche verwerfen.
    const mitModell = this.modell && this.opacity > 0.02;
    if (mitModell) {
      this._zeichne();
      ctx.drawImage(this.canvas, 0, 0, W, H);
    }
    if (mitModell) this._quellenZeile(ctx, W, H);
    return c;
  }

  /** Quelle, Urheber und Lizenz unten ins Foto schreiben (CC BY verlangt die Namensnennung) */
  _quellenZeile(ctx, W, H) {
    const e = this.eintrag;
    if (!e || e.eigen) return;
    const text = [e.titel, e.urheber, e.quelle, e.lizenz].filter(Boolean).join(' · ');
    const px = Math.max(12, Math.round(Math.min(W, H) * 0.024));
    const rand = Math.round(px * 0.6);
    ctx.font = `600 ${px}px -apple-system, system-ui, "Segoe UI", Roboto, sans-serif`;
    ctx.textBaseline = 'middle';
    const maxB = W - 4 * rand;
    const b = Math.min(ctx.measureText(text).width, maxB);
    const h = Math.round(px * 1.7);
    const x = 2 * rand, y = H - 2 * rand - h;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x - rand, y, b + 2 * rand, h, h / 2); ctx.fill(); }
    else ctx.fillRect(x - rand, y, b + 2 * rand, h);
    ctx.fillStyle = '#fff';
    ctx.fillText(text, x, y + h / 2, maxB);
  }

  _fotoZeigen(datei) {
    const url = URL.createObjectURL(datei);
    this.foto = { datei, url };
    this.fotoDialog.querySelector('img').src = url;
    const teilen = !!navigator.canShare?.({ files: [datei] });
    this.fotoDialog.querySelector('.ar-foto-hinweis').textContent = teilen
      ? 'Tippe auf „Sichern“ und dann auf „Bild sichern“ – so kommt das Foto in die Fotos-App.'
      : 'Mit „Sichern“ wird das Foto als Datei heruntergeladen.';
    this.fotoDialog.hidden = false;
    this.knopf('sichern').focus();
  }

  async _fotoSichern() {
    const f = this.foto?.datei;
    if (!f) return;
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f] }); // nur die Datei – mit Text fehlt auf dem iPad „Bild sichern“
        this._fotoSchliessen();
        return;
      } catch (e) {
        if (e.name === 'AbortError') return; // Teilen-Fenster ohne Auswahl geschlossen
        console.warn('Teilen nicht möglich, Foto wird heruntergeladen', e);
      }
    }
    const a = document.createElement('a');
    a.href = this.foto.url;
    a.download = f.name;
    document.body.append(a);
    a.click();
    a.remove();
    const url = this.foto.url;
    this.foto.url = null; // erst später freigeben, sonst bricht der Download ab
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    this._fotoSchliessen();
    this._meldung('Das Foto wurde heruntergeladen.');
  }

  _fotoSchliessen(fokus = true) {
    if (!this.foto) return;
    if (this.foto.url) URL.revokeObjectURL(this.foto.url);
    this.foto = null;
    this.fotoDialog.hidden = true;
    this.fotoDialog.querySelector('img').removeAttribute('src');
    if (fokus) this.knopf('foto').focus();
  }

  /** Zeichenfläche und Kameraprojektion an Bildschirm und Kamerabild anpassen */
  _layout(erzwingen = false) {
    const cw = this.root.clientWidth, ch = this.root.clientHeight;
    const s = this.tracker?.stats;
    const key = `${cw}x${ch}|${s?.procW}x${s?.procH}|${s?.f}`;
    if (!erzwingen && key === this.layoutKey) return;
    this.layoutKey = key;
    if (!cw || !ch) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.opt.maxPixelRatio));
    this.renderer.setSize(cw, ch, false);
    if (s?.procW) {
      // Das Video füllt den Bildschirm (object-fit: cover) → Brennweite in CSS-Pixeln
      const skal = Math.max(cw / s.procW, ch / s.procH);
      const fCss = s.f * skal;
      this.camera.fov = (2 * Math.atan(ch / 2 / fCss) * 180) / Math.PI;
    }
    this.camera.aspect = cw / ch;
    this.camera.updateProjectionMatrix();
    this._hintergrundAusschnitt();
  }

  /** Kamerabild wie das Video (object-fit: cover) zuschneiden */
  _hintergrundAusschnitt() {
    const v = this.video;
    const cw = this.root.clientWidth, ch = this.root.clientHeight;
    if (!v.videoWidth || !cw || !ch) return;
    const va = v.videoWidth / v.videoHeight, ca = cw / ch;
    for (const t of this.bildTex) {
      if (va > ca) { t.repeat.set(ca / va, 1); t.offset.set((1 - ca / va) / 2, 0); }
      else { t.repeat.set(1, va / ca); t.offset.set(0, (1 - va / ca) / 2); }
    }
  }

  /** Vom Tracker aufgerufen, sobald er ein Kamerabild liest: dasselbe Bild in eine Textur kopieren */
  _bildUebernehmen() {
    const v = this.video;
    const groesse = `${v.videoWidth}x${v.videoHeight}`;
    if (!this.bildTex.length || this.bildTex[0].userData.groesse !== groesse) {
      // neue Kameraauflösung (z. B. gedreht): Texturen neu anlegen
      this.bildTex.forEach((t) => t.dispose());
      this.bildTex = [0, 1].map(() => {
        const t = new Kamerabild(v);
        t.userData.groesse = groesse;
        return t;
      });
      this._hintergrundAusschnitt();
    }
    const t0 = performance.now();
    this.bildIdx ^= 1;
    const tex = this.bildTex[this.bildIdx];
    tex.needsUpdate = true;
    this.renderer.initTexture(tex); // jetzt hochladen, solange genau dieses Bild im Video steht
    this.wartendesBild = tex;
    this.stats.bildMs += (performance.now() - t0 - this.stats.bildMs) * 0.1; // gleitendes Mittel
  }

  /** Vom Tracker aufgerufen, wenn die Lage zum übernommenen Bild fertig ist */
  _lageFertig() {
    if (!this.wartendesBild) return;
    this.neuesBild = { tex: this.wartendesBild, matrix: this.tracker.output.matrix.clone() };
    this.letztesBildZeit = performance.now();
    // Sofort zeichnen, nicht erst im nächsten Animationsschritt: Werden zwei Lagen zwischen zwei
    // Animationsschritten fertig (z. B. weil eine Erkennung länger dauerte), ginge sonst ein Bild
    // verloren (auf dem iPad wurden so nur ~2 von 3 Bildern gezeichnet).
    if (this.offen && !document.hidden) this._frame(this.letztesBildZeit);
  }

  /** Kamerabild (nur beim synchronen Zeichnen) und Modell in die Zeichenfläche malen */
  _zeichne() {
    const r = this.renderer;
    r.clear();
    if (this.synchron && this.kamerabild && this.hgMaterial.map) r.render(this.hgSzene, this.hgKamera);
    r.render(this.scene, this.camera);
  }

  _frame(zeit) {
    // Synchron: nur zeichnen, wenn ein neues Kamerabild mit Lage vorliegt (Takt der Erkennung).
    // Das geschieht meist direkt aus _lageFertig; der Animationsschritt prüft dann nur, ob noch
    // Bilder kommen.
    if (this.synchron && !this.neuesBild) {
      // Kommt kein Bild mehr (Erkennung angehalten), nicht auf einem alten Bild stehen bleiben
      if (this.opacity > 0 && performance.now() - this.letztesBildZeit > 400) {
        this.opacity = 0;
        this.canvas.style.opacity = '0';
        this.hinweis.hidden = false;
      }
      return;
    }
    const minAbstand = this.synchron ? 0 : 1000 / Math.max(1, this.opt.maxRenderFps) - 2;
    if (zeit - this.lastRender < minAbstand) return;
    const dt = this.lastRender ? Math.min(0.1, (zeit - this.lastRender) / 1000) : 0;
    this.lastRender = zeit;
    this._layout();

    const out = this.tracker.output;
    const jetzt = performance.now();
    let op = this.opacity;
    if (!out.hasPose) op = 0;
    else if (out.visible) op = Math.min(1, op + (dt * 1000) / Math.max(1, this.opt.einblendenMs));
    else {
      // Würfel kurz verloren: Das Modell bleibt (und bewegt sich abklingend weiter, siehe
      // CubeTracker._weiterbewegen), erst nach der Haltezeit wird es ausgeblendet.
      const weg = jetzt - out.lastSeen;
      if (weg > this.opt.haltezeitMs) op = Math.max(0, Math.min(op, 1 - (weg - this.opt.haltezeitMs) / Math.max(1, this.opt.ausblendenMs)));
    }
    if (Math.abs(op - this.opacity) > 0.005 || (op === 0) !== (this.opacity === 0)) {
      this.canvas.style.opacity = op.toFixed(3);
    }
    this.opacity = op;
    this.hinweis.hidden = op > 0.02;

    if (this.mixer) this.mixer.update(dt);
    const bild = this.neuesBild;
    this.neuesBild = null;
    if (op > 0) {
      const tz = performance.now();
      if (bild && this.hgMaterial.map !== bild.tex) {
        if (!this.hgMaterial.map) this.hgMaterial.needsUpdate = true;
        this.hgMaterial.map = bild.tex;
      }
      this.anker.matrix.copy(bild ? bild.matrix : out.matrix);
      this.anker.matrixWorldNeedsUpdate = true;
      this._zeichne();
      this.stats.zeichnenMs += (performance.now() - tz - this.stats.zeichnenMs) * 0.1; // gleitendes Mittel
    }

    this.stats.frames++;
    if (jetzt - this.stats.fpsStart > 1000) {
      this.stats.renderFps = (this.stats.frames * 1000) / (jetzt - this.stats.fpsStart);
      this.stats.frames = 0;
      this.stats.fpsStart = jetzt;
    }
  }
}
