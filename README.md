# WürfelWelt

3D-Modelle auf einem Papierwürfel – eine Augmented-Reality-Web-App für den Unterricht, optimiert für
das iPad (Safari). Man hält einen gebastelten Würfel vor die Kamera, und an seiner Stelle erscheint ein
3D-Modell, das sich mitdreht – man hält das Modell sozusagen in der Hand.

- Funktioniert mit dem **WürfelWelt-Würfel** (Bastelvorlage CC0, im Ordner `print/`). Auf Wunsch erkennt die App
  zusätzlich einen **weiteren Würfel**, dessen Erkennungsdaten man vom eigenen Gerät lädt.
- Reine statische Web-App: HTML, CSS, JavaScript-Module, kein Build-Schritt.
- Alle Bibliotheken liegen im Repository. Zur Laufzeit werden **keine fremden Server** angefragt.
  Das Kamerabild wird nur auf dem Gerät verarbeitet.

> **Stand: Version 0.8.0.** 33 Modelle in vier Fächern, Startseite mit Filtern und Suche, Modellseite mit
> 3D-Vorschau, „Im Raum ansehen“, Download und QR-Code, Druckseite mit QR-Karten je Fach. In der AR-Ansicht:
> Modell im Würfel, Zoom, Wechsel innerhalb des Fachs, Infotext, Foto und ein Schalter, der das Kamerabild
> ausblendet (der Würfel steuert das Modell dann unsichtbar weiter). Eigene GLB-Dateien lassen sich öffnen
> (bleiben auf dem Gerät); die Seite „Mehr Modelle finden“ nennt Quellen dafür. Als App installierbar und
> offline nutzbar. Was die App können soll, steht in [docs/ANFORDERUNGEN.md](docs/ANFORDERUNGEN.md).

> **Vor der Veröffentlichung ausfüllen:** `texte/datenschutz.html` und `texte/impressum.html` sind
> Vorlagen mit gelb markierten Platzhaltern (siehe [Datenschutz und Impressum](#datenschutz-und-impressum)).

## Ausprobieren

- **Neues Modell aufnehmen:** Schritt-für-Schritt-Anleitung für Lehrkräfte in
  [docs/MODELL-HINZUFUEGEN.md](docs/MODELL-HINZUFUEGEN.md).
- **Auf dem iPad:** siehe [docs/TESTEN-AUF-DEM-IPAD.md](docs/TESTEN-AUF-DEM-IPAD.md) (über GitHub Pages
  oder einen lokalen HTTPS-Server).
- **Würfel basteln:** [print/wuerfelwelt-wuerfel.pdf](print/wuerfelwelt-wuerfel.pdf) (Kante 5,4 cm) oder
  [print/wuerfelwelt-wuerfel-gross.pdf](print/wuerfelwelt-wuerfel-gross.pdf) (Kante 6,4 cm, wird aus
  größerer Entfernung erkannt). Auf A4 drucken, **ohne Skalierung** („Tatsächliche Größe“).

![Bastelvorlage WürfelWelt-Würfel](docs/bilder/wuerfelwelt-vorlage.png)

## Offline nutzen und als App installieren

**Als App auf dem iPad:** Seite in Safari öffnen → Teilen-Symbol → **„Zum Home-Bildschirm“**. Die App
startet dann ohne Safari-Leisten, mit eigenem Symbol und Startbildschirm. Die Kamera funktioniert auch
so (iPadOS 16 oder neuer).

**Was offline geht:**

- Beim ersten Besuch speichert die App sich selbst (HTML, Programm, Bibliotheken, Erkennungsdaten des
  Würfels, Bastelvorlagen – zusammen etwa 7 MB). Danach startet sie auch ohne Internet.
- Jedes Modell, das man ansieht, wird automatisch gespeichert. Unter **Einstellungen → Offline-Speicher**
  lässt sich ein **ganzes Fach** auf einmal speichern (mit Fortschrittsanzeige), der belegte Speicher
  ansehen und alles wieder löschen. Auf der Startseite zeigt ein grünes Häkchen, welche Modelle
  gespeichert sind; auf der Modellseite gibt es **„Offline speichern“**.
- Gibt es eine neue Version, erscheint unten **„Neue Version verfügbar“** mit **„Neu laden“**. Dabei
  werden nur geänderte Dateien neu geladen; gespeicherte Modelle bleiben erhalten.

**Wichtig – iPadOS kann den Speicher löschen:** Safari löscht die gespeicherten Daten einer Website,
wenn sie einige Zeit (etwa eine Woche Safari-Nutzung) nicht geöffnet wurde, und bei knappem
Speicherplatz auch früher. Dann braucht die App beim nächsten Start wieder Internet. Abhilfe:

1. Die App **zum Home-Bildschirm hinzufügen** und von dort öffnen. Für installierte Web-Apps gilt diese
   Löschfrist nicht in gleicher Weise; die App bittet außerdem darum, ihren Speicher dauerhaft behalten
   zu dürfen.
2. Vor einer Stunde ohne WLAN: App öffnen, **Einstellungen → Offline-Speicher** prüfen und die
   gebrauchten Fächer speichern.
3. Auf dem iPad genug freien Speicher lassen.

Für Entwickler: Die Liste der Dateien, die beim ersten Besuch gespeichert werden, steht in `sw.js`.
Nach Änderungen an HTML, CSS, JavaScript, Bibliotheken, Symbolen oder Erkennungsdaten **`npm run
offline`** ausführen und `sw.js` mit einchecken – sonst bekommen installierte Apps die Änderung nicht.
`npm run pruefen` meldet es, wenn das vergessen wurde. Änderungen nur an `catalog.json`, `config.js`
oder `texte/` brauchen das nicht: Diese Dateien lädt die App bei jedem Start im Hintergrund neu.
Zum Testen ohne Service Worker: `?nosw` an die Adresse hängen (meldet ihn ab).

## Datenschutz und Impressum

Die App sammelt keine Daten: keine Cookies, keine Analyse, keine fremden Server, das Kamerabild bleibt
auf dem Gerät. Trotzdem brauchen Seiten im Internet meist einen Datenschutzhinweis und oft ein
Impressum. Dafür gibt es zwei **Vorlagen mit Platzhaltern**, die der Betreiber der Seite (z. B. die
Schule) ausfüllen muss:

- [`texte/datenschutz.html`](texte/datenschutz.html) – in der App unter „Datenschutz“
- [`texte/impressum.html`](texte/impressum.html) – in der App unter „Impressum“

Alles in `<mark class="platzhalter">[…]</mark>` ersetzen und die Markierung entfernen. Solange noch
ein Platzhalter im Text steht, zeigt die App oben „Vorlage – noch nicht ausgefüllt“. Die Datei lässt
sich auch direkt auf GitHub im Browser bearbeiten.

Zu beachten: **GitHub verarbeitet als Hoster beim Aufruf Zugriffsdaten** (z. B. IP-Adresse, Zeitpunkt,
abgerufene Datei), auf die wir keinen Einfluss haben; GitHub ist ein US-Unternehmen. Die Vorlage enthält dazu
einen Abschnitt. Die Vorlagen sind keine Rechtsberatung – im Zweifel die bzw. den Datenschutzbeauftragten der
Schule fragen.

Die Seiten enthalten `noindex`: Suchmaschinen sollen sie nicht in ihre Ergebnisse aufnehmen.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.html`, `css/`, `js/main.js` | App (Seitenwechsel über `#/`, `#/modell/<id>`, `#/lizenzen`, `#/eigenes`, `#/einstellungen`, `#/datenschutz`, `#/impressum`) |
| `js/app/` | Katalog-Startseite, Modellseite, Quellen & Lizenzen, eigenes Modell, QR-Codes, Einstellungen, Offline-Speicher, Update-Hinweis |
| `sw.js`, `manifest.webmanifest` | Service Worker (offline) und Web-App-Manifest (Installation) |
| `icons/` | App-Symbol und iPad-Startbildschirme (eigene Grafik, CC0; `npm run symbole` erzeugt sie neu) |
| `texte/` | Datenschutzhinweis und Impressum (Vorlagen, **ausfüllen!**) |
| `js/ar/` | AR-Kern: Kamera, Würfel-Tracking, Lageschätzung, Darstellung, Debug-Anzeige |
| `config.js` | Name, Farben, Fächer und Stufen, Würfeldefinitionen, AR-Einstellungen |
| `catalog.json` | Modellkatalog: Titel, Kurztext, Datei, Quelle, Urheber, Lizenz je Modell |
| `models/<fach>/` | 3D-Modelle (GLB, komprimiert) und Vorschaubilder (WebP) |
| `targets/` | Erkennungsdaten des Würfels (`.mind`) |
| `print/` | Bastelvorlagen (PDF) und Druckseite für QR-Karten (`print/qr.html`) |
| `vendor/` | three.js, MindAR, model-viewer und qrcode-generator, lokal eingebunden (`npm run vendor` erzeugt sie neu) |
| `tools/` | Werkzeuge für den Rechner: Erkennungsdaten, Würfelvorlage, HTTPS-Testserver, AR-Test, Export aus Z-Anatomy (`tools/z-anatomy/`, braucht Blender) |
| `docs/` | Anleitungen |

Werkzeuge (Node.js 20 oder neuer, einmalig `npm install`):

| Befehl | Wirkung |
|---|---|
| `npm run serve` | lokaler HTTPS-Server zum Testen auf dem iPad |
| `npm run modell -- datei.glb --id <id> --fach <fach>` | neues Modell verkleinern, Vorschaubild erzeugen, Katalogvorlage ausgeben (siehe [docs/MODELL-HINZUFUEGEN.md](docs/MODELL-HINZUFUEGEN.md)) |
| `npm run pruefen` | `catalog.json` und alle Modelldateien prüfen (Pflichtfelder, Lizenz, Größe, Vorschaubild), dazu ob die Offline-Liste in `sw.js` aktuell ist |
| `npm run offline` | Offline-Liste und Stand in `sw.js` erneuern (nach Änderungen an der App) |
| `npm run symbole` | App-Symbole und iPad-Startbildschirme neu erzeugen |
| `npm run wuerfel` | eigenen Würfel neu erzeugen (Bilder, PDFs, Erkennungsdaten) |
| `npm run test:ar -- eigen` | automatischer AR-Test mit virtueller Kamera: Drehen, Kippen, aus dem Bild und zurück, schnelles Verschieben (Messwerte zur Genauigkeit, Liste aller geladenen Adressen) |
| `npm run test:ar -- eigen --hand` | derselbe Test, aber Finger verdecken Teile des Würfels, dazu Bewegungsunschärfe |
| `npm run test:ar -- eigen --hand --schnell` | dazu dreifaches Tempo (schnelle Bewegungen, starke Unschärfe) |
| `npm run test:ar -- weiterer` | lädt einen weiteren Würfel über die Einstellungen und prüft seine Erkennung |
| `npm run test:ar -- eigen --auto` | beide Würfel sind geladen und werden gleichzeitig gesucht; meldet, ob je der falsche erkannt wurde |
| `npm run vendor` | three.js, MindAR, model-viewer und qrcode-generator neu bündeln |

## Speichergrenzen

Stand Dezember 2026. Die Modelle sind komprimiert und liegen direkt im Repository, ohne Git LFS.
Aktuell sind es 33 Modelle mit zusammen rund 33 MB. `npm run pruefen` zeigt die aktuelle Summe.

| GitHub | Grenze | Für WürfelWelt |
|---|---|---|
| Datei | Warnung ab 50 MiB, gesperrt ab 100 MiB, Hochladen im Browser bis 25 MiB | Modelle ≤ 20 MB, Ziel ≤ 10 MB (das Prüfskript achtet darauf) |
| Repository | empfohlen unter 1 GB, dringend unter 5 GB | Modelle anfangs ≤ 300 MB |
| GitHub Pages | veröffentlichte Seite höchstens 1 GB; weiche Grenzen: 100 GB Datenverkehr pro Monat, 10 Veröffentlichungen pro Stunde | passt; eine Klasse mit 30 iPads, die alle Modelle lädt, braucht etwa 0,5 GB |

Git LFS verwenden wir nicht. Es ist auch nicht nötig, solange jede Datei unter 100 MiB bleibt.

Quellen: [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits),
[About large files on GitHub](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github).

## Weiterer Würfel

Unter **Einstellungen → Weiteren Würfel verwenden** lässt sich eine `.mind`-Datei mit den Erkennungsdaten eines
anderen Würfels laden. Sie bleibt im Speicher des Geräts und muss auf jedem Gerät einmal geladen werden. Wie man
sie aus sechs Bildern erzeugt, steht in
[docs/WUERFEL-ERKENNUNG-ERZEUGEN.md](docs/WUERFEL-ERKENNUNG-ERZEUGEN.md).

Solche Dateien gehören **nicht** ins Repository: Sie enthalten die Würfelseiten als verkleinerte Bilder. Man
sollte nur Würfelbilder verwenden, die man dafür nutzen darf.

## Lizenzen

- **Programmcode:** MIT (siehe [LICENSE](LICENSE)).
- **Eigene Würfelvorlage und eigene Grafiken** (`print/`, `tools/wuerfel/`, `docs/bilder/`, `icons/`,
  `targets/wuerfelwelt.mind`): CC0 1.0 – gemeinfrei.
- **3D-Modelle:** jeweils eigene Lizenz (CC0, CC BY 4.0, NASA-Nutzungsbedingungen; Skelett, Gebiss,
  Verdauungsorgane, Lunge, Herz und Blutgefäße sowie Muskeln stammen aus Z-Anatomy und stehen wie das
  Original unter CC BY-SA 4.0;
  die Tierzelle steht unter CC BY-NC-SA 4.0, also nur nicht kommerziell). Urheber, Quelle, Lizenz und Bearbeitung
  stehen je Modell in `catalog.json` und in der App unter „Quellen und Lizenzen“.
- **Mitgelieferte Bibliotheken:** three.js (MIT), MindAR (MIT), model-viewer (Apache 2.0),
  Draco-Decoder (Apache 2.0), qrcode-generator (MIT). Die Lizenztexte liegen in `vendor/`.
