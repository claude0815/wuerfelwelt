// Zentrale Einstellungen der App. Name, Farben und Texte hier ändern –
// der Rest der App liest diese Werte.
//
// Hinweis für Lehrkräfte: Ändere nur die Texte zwischen den Anführungszeichen.

export const CONFIG = {
  // Name der App (Arbeitstitel)
  name: 'WürfelWelt',
  untertitel: '3D-Modelle zum In-die-Hand-Nehmen',

  // Version: bei jeder Veröffentlichung erhöhen (wird auch vom Service Worker genutzt)
  version: '0.8.0',

  farben: {
    primaer: '#1849a9',
    primaerText: '#ffffff',
    hintergrund: '#f6f7fb',
    text: '#14161a',
  },

  // Fächer und Stufen des Katalogs. `id` wird in catalog.json und im Ordnernamen
  // models/<fach>/ verwendet, `name` steht in der App.
  faecher: [
    { id: 'biologie', name: 'Biologie' },
    { id: 'erdkunde', name: 'Erdkunde/Geologie' },
    { id: 'physik', name: 'Physik/Astronomie' },
    { id: 'geschichte', name: 'Geschichte/Kunst' },
  ],
  stufen: [
    { id: 'grundschule', name: 'Grundschule' },
    { id: 'sek1', name: 'Sek I' },
  ],

  // Würfeltypen. Die Reihenfolge der Seiten muss der Reihenfolge der Bildziele
  // in der .mind-Datei entsprechen (siehe docs/WUERFEL-ERKENNUNG-ERZEUGEN.md).
  //
  // Jede Seite liegt im Faltnetz an einer Zelle [Spalte, Zeile]. Daraus berechnet
  // die App, wie die Seiten nach dem Falten im Raum liegen.
  // `basis`: Diese Zelle ist die Vorderseite; die Zelle darüber im Netz ist „oben“.
  // `abdeckung`: Anteil der Kantenlänge, den ein Bildziel abdeckt (Rand wird ausgespart,
  //  weil er beim Falten ungenau ist).
  wuerfel: {
    eigen: {
      name: 'WürfelWelt-Würfel',
      ziel: 'targets/wuerfelwelt.mind',
      vorlage: 'print/wuerfelwelt-wuerfel.pdf',
      basis: [1, 1],
      abdeckung: 0.94,
      seiten: [
        { name: 'vorne', zelle: [1, 1] },
        { name: 'oben', zelle: [1, 0] },
        { name: 'links', zelle: [0, 1] },
        { name: 'rechts', zelle: [2, 1] },
        { name: 'unten', zelle: [1, 2] },
        { name: 'hinten', zelle: [1, 3] },
      ],
    },
  },

  // „Eigenes Modell öffnen“: größere Dateien werden abgelehnt (Speicher des iPads)
  eigenesModellMaxMB: 50,

  // „Weiterer Würfel“ in den Einstellungen: Obergrenze für die .mind-Datei vom Gerät
  weitererWuerfelMaxMB: 20,

  // Einstellungen der AR-Ansicht. Fast alle lassen sich zum Testen auch per
  // URL-Parameter überschreiben, z. B. ?debug&maxTrack=1&fusion=beste
  ar: {
    maxTrack: 2, // wie viele Würfelseiten gleichzeitig verfolgt werden (1–3)
    fusion: 'gewichtet', // 'gewichtet' (alle erkannten Seiten mitteln) oder 'beste'
    gemeinsamVerfolgen: true, // mehrere sichtbare Seiten gemeinsam als ganzen Würfel einpassen
    maxSeitenWinkel: 72, // steiler gesehene Seiten werden losgelassen (unzuverlässig)
    haltezeitMs: 500, // so lange bleibt das Modell, wenn der Würfel verloren geht …
    weiterbewegen: true, // … und bewegt sich dabei mit der letzten Geschwindigkeit weiter (abklingend)
    weiterbewegenMs: 100, // Abklingzeit dieser Bewegung
    ausblendenMs: 300, // danach wird es so schnell ausgeblendet
    einblendenMs: 150, // neue Seite wird so lange sanft „hineingewichtet“
    uebergangMs: 120, // kleine Sprünge beim Seitenwechsel werden so schnell abgebaut …
    uebergangMaxGrad: 5, // … größere Sprünge (echte Bewegung, Korrektur) sofort übernommen
    nachfuehrenMs: 0, // Würfel wiedergefunden: in so vielen ms zur gemessenen Lage gleiten (0 = sofort; im Test genauer und ruhiger)
    warmupFrames: 2, // eine neu gefundene Seite muss so viele Bilder stabil sein
    // Absicherung gegen falsche Lagen (siehe js/ar/cube-tracker.js):
    gegenprobe: true, // verfolgte Seiten zwischendurch neu erkennen und vergleichen
    pruefenJedesNteBild: 4, // Gegenprobe spätestens in jedem n-ten Bild
    gegenprobeGrad: 8, // erst ab dieser Abweichung wird die Erkennung genauer geprüft
    kippPruefen: true, // bei einer einzelnen Seite auch die gespiegelte Lage prüfen
    passungPx: 3, // ein Bildpunkt „passt“, wenn er höchstens so weit (bei 720 px) danebenliegt
    minPunkte: 6, // weniger passende Punkte → Seite loslassen
    minPassung: 0.5, // weniger als dieser Anteil der gefundenen Punkte passt → loslassen
    minAnteil: 0.3, // Seite zählt erst zur Lage, wenn so viel ihrer Merkmalspunkte passt …
    plausibelGrad: 12, // … oder wenn sie (teilweise verdeckt) höchstens so weit von der bisherigen Lage abweicht
    sprungGrad: 25, // größere Sprünge zwischen zwei Bildern gelten erst, wenn sie sich bestätigen …
    sprungKanten: 1.5, // … ebenso Lagesprünge über so viele Kantenlängen (Verschieben ist schnell, daher großzügig)
    sprungBestaetigen: 3, // … in so vielen Bildern hintereinander
    vorhersage: 0.8, // Bewegung ins nächste Bild fortschreiben (0 = aus, 1 = volle Geschwindigkeit)
    wiederaufnahme: true, // sichtbare Seiten direkt aus der Würfellage weiterverfolgen
    wiederaufnahmeMs: 1000, // so lange nach einem Verlust wird an der letzten Lage weitergesucht
    sofortSuchen: true, // verlorene Seiten sofort rund um die erwartete Stelle neu erkennen (schnelles Verschieben)
    kameraFps: 30, // gewünschte Bildrate der Kamera (60: kürzer belichtet, weniger Unschärfe bei schneller Bewegung)
    verarbeitungKurzeSeite: 720, // Auflösung (kurze Bildseite) für die Erkennung (480 = schneller, 720 = größere Reichweite)
    sichtfeldLangeSeite: 58, // angenommenes Kamera-Sichtfeld (Grad) über die lange Bildseite (iPad-Rückkamera ≈ 58°)
    erkennungJedesNteBild: 4, // Suche nach weiteren Seiten nur jedes n-te Bild (Nachbarseiten findet meist schon die Wiederaufnahme; spart Rechenzeit)
    maxPixelRatio: 1.5, // Begrenzung der Pixeldichte beim Zeichnen (Akku/Wärme)
    maxRenderFps: 30, // Zeichnen höchstens so oft pro Sekunde
    synchron: true, // Kamerabild und Modell gemeinsam zeichnen (Modell hängt nicht hinterher)
    // One-Euro-Filter (Glättung): minCutoff kleiner = ruhiger im Stand; beta/betaRot größer und
    // dCutoff größer = folgt schnellen Bewegungen (Lage/Drehung) mit weniger Verzögerung
    filter: { minCutoff: 1.2, beta: 8.0, betaRot: 12.0, dCutoff: 3.0 },
    // Größe und Platz des Modells. Standard: Das Modell sitzt mitten im Würfel und ist etwa so groß,
    // dass der Würfel dahinter verschwindet – man hält das Modell selbst in der Hand.
    modellGroesse: 'auto', // 'auto': je Modell so groß, dass es den Würfel (fast) verdeckt · Zahl: feste Größe (größte Ausdehnung in Würfelkanten)
    // Ausrechnen der Größe bei 'auto' (siehe js/ar/model-loader.js, deckendeGroesse): Der Würfel
    // wird in den dicksten Teil des Modells gesetzt und das Modell so weit vergrößert, dass er aus
    // jeder Richtung verdeckt ist. `max` begrenzt schlanke Modelle (Rakete, Fuchs) und Modelle mit
    // Lücken (DNA), die sonst riesig würden – dort bleibt der Würfel teilweise sichtbar.
    // `faktor`: das Ergebnis danach noch etwas verkleinern (1 = Würfel ganz verdeckt). Weil sich das
    // Kamerabild ausblenden lässt, darf der Würfel am Rand ein wenig hervorschauen.
    abdecken: { richtungen: 26, zuschlag: 1.05, min: 1.5, max: 5, faktor: 0.85 },
    modellPlatz: 'mitte', // 'mitte': Modell sitzt im Würfel · 'oben': Modell steht auf dem Würfel
    verdecken: true, // nur bei 'oben': der echte Würfel verdeckt Modellteile, die hinter ihm liegen
    zoom: { min: 0.25, max: 3, schritt: 1.25 }, // Zoom mit zwei Fingern oder den Knöpfen + und − (relativ zur Grundgröße)
  },
};
