# WürfelWelt auf dem iPad testen

Safari gibt die Kamera nur für Seiten frei, die über **HTTPS** geladen werden. Es gibt zwei Wege:

| Weg | Aufwand | Wann sinnvoll |
|---|---|---|
| **A: GitHub Pages** | einmal einschalten, danach nichts mehr | Normalfall: Stand aus dem Repository testen |
| **B: Lokaler HTTPS-Server** | Node.js auf dem Rechner, einmal Zertifikat einrichten | Änderungen sofort testen, ohne zu pushen |

---

## A: Über GitHub Pages

1. Auf GitHub im Repository **Settings → Pages** öffnen.
2. Bei **Build and deployment → Source** die Option **Deploy from a branch** wählen.
3. Als Branch den gewünschten Zweig (z. B. `main` oder den Entwicklungszweig) und den Ordner **/(root)**
   auswählen, dann **Save**.
4. Nach ein bis zwei Minuten steht oben die Adresse, z. B. `https://NAME.github.io/REPO/`.
5. Diese Adresse in Safari auf dem iPad öffnen. Für die Debug-Anzeige `?debug` anhängen:
   `https://NAME.github.io/REPO/?debug`

Hinweise:
- Die Datei `.nojekyll` im Repository sorgt dafür, dass GitHub die Dateien unverändert ausliefert.
- Nach einem Push dauert es etwa eine Minute, bis die neue Fassung online ist. Seit Version 0.5.0
  speichert sich die App für die Offline-Nutzung selbst. Eine neue Fassung wird beim Öffnen im
  Hintergrund geladen; dann erscheint unten **„Neue Version verfügbar“** → **„Neu laden“** tippen.
  Erscheint nichts, die Seite einmal schließen und neu öffnen. Ganz ohne Offline-Speicher testen:
  `?nosw` an die Adresse hängen und zweimal neu laden. Welche Fassung läuft, steht in
  **Einstellungen → Über diese App** und in der ersten Zeile der Debug-Anzeige („Version …“).

---

## B: Lokaler HTTPS-Server im WLAN

Voraussetzungen: Node.js (Version 20 oder neuer) auf dem Rechner, Rechner und iPad im **selben WLAN**.

```bash
npm install
```

```bash
npm run serve
```

Der Server zeigt die Adresse an, z. B. `https://192.168.178.23:8443/`. Diese Adresse in Safari auf dem
iPad öffnen (mit `?debug` für die Messwerte).

### Zertifikat – zwei Möglichkeiten

**Empfohlen: mkcert** (das iPad vertraut dem Zertifikat dann dauerhaft, keine Warnung)

1. mkcert installieren (macOS: `brew install mkcert`, Windows: `choco install mkcert`,
   Linux: Paketverwaltung oder https://github.com/FiloSottile/mkcert).
2. Einmal ausführen:

   ```bash
   mkcert -install
   ```

3. Das Stammzertifikat aufs iPad bringen. Den Ordner zeigt dieser Befehl:

   ```bash
   mkcert -CAROOT
   ```

   Die Datei `rootCA.pem` per AirDrop oder E-Mail an das iPad schicken und öffnen.
4. Auf dem iPad: **Einstellungen → Profil geladen → Installieren**.
5. Dann **Einstellungen → Allgemein → Info → Zertifikatsvertrauenseinstellungen** und beim
   mkcert-Zertifikat **volles Vertrauen** einschalten.
6. `npm run serve` erzeugt das Server-Zertifikat dann automatisch mit mkcert.

Das Stammzertifikat erlaubt dem Rechner, für das iPad gültige Zertifikate auszustellen. Nur auf
eigenen Testgeräten installieren und nach dem Testen wieder entfernen
(Einstellungen → Allgemein → VPN und Geräteverwaltung).

**Schnell, ohne Installation: selbst signiertes Zertifikat**

Ist mkcert nicht installiert, erzeugt `npm run serve` mit `openssl` ein selbst signiertes Zertifikat.
Safari zeigt dann „Diese Verbindung ist nicht privat“. Über **Details einblenden → diese Website
besuchen** geht es weiter. Für Kameratests reicht das meistens. Für spätere Tests der Offline-Funktion
(Service Worker) ist mkcert nötig.

Die Zertifikate liegen in `tools/certs/` und werden nicht eingecheckt. Wechselt der Rechner das WLAN
(neue IP-Adresse), erzeugt der Server automatisch ein neues Zertifikat.

Der Server liefert nur die App-Dateien aus. `private/`, `node_modules/`,
`tools/certs/` und versteckte Dateien sind gesperrt.

---

## Was testen? (Grundlagen)

1. Würfel ausdrucken und basteln: `print/wuerfelwelt-wuerfel.pdf` (Kante 5,4 cm) oder
   `print/wuerfelwelt-wuerfel-gross.pdf` (Kante 6,4 cm, wird aus größerer Entfernung erkannt).
2. Seite mit `?debug` öffnen, **Würfel starten**, Kamera erlauben.
3. Würfel in 20–60 cm Abstand vor die Kamera halten, langsam drehen, kippen, kurz verdecken.
4. Würfel auch so halten, wie Kinder es tun: mit mehreren Fingern, schnell drehen. Das Modell
   soll dabei sichtbar bleiben und nicht springen.

## Was testen? (AR-Funktionen)

Ohne `?debug` öffnen, damit die Ansicht so aussieht wie für die Kinder.

1. **Modell im Würfel:** Ein Modell öffnen, **Auf den Würfel**. Der Würfel steckt im dicksten Teil
   des Modells, und das Modell ist so groß, dass der Würfel aus keiner Richtung zu sehen ist. Nur bei
   sehr schlanken Modellen oder Modellen mit Lücken (Fuchs, Rakete, Perseverance, Nieren, DNA,
   Bronchien) schaut er teilweise hervor – sie würden sonst zu groß für den Bildschirm.
2. **Zoom:** mit zwei Fingern auf dem Bildschirm auseinander- oder zusammenziehen oder unten auf
   **−** und **+** tippen (0,25- bis 3-fach). In der Mitte erscheint kurz der Zoomfaktor.
3. **Modell wechseln:** Pfeile links und rechts. Es geht reihum durch alle Modelle desselben Fachs;
   oben steht der Name und z. B. „3 von 10“. Beim Schließen (✕) erscheint die Seite des zuletzt
   gezeigten Modells.
4. **Infotext:** ⓘ oben rechts zeigt Kurztext, Quelle, Urheber und Lizenz.
5. **Foto:** runder Knopf unten. Es blitzt kurz, dann erscheint das Foto. **Sichern** öffnet das
   Teilen-Fenster des iPads, dort **Bild sichern** wählen → das Foto ist in der Fotos-App. Unten im
   Foto stehen Modellname, Urheber, Quelle und Lizenz (Namensnennung bei CC BY).
6. **Eigenes Modell:** Auf der Startseite unten **Eigenes Modell öffnen**, im Menü **Datei auswählen**
   und in der Dateien-App eine GLB-Datei wählen (zum Testen z. B. ein Modell, das vorher über **Herunterladen** gespeichert
   wurde). Es erscheint eine Seite mit Vorschau, von dort **Auf den Würfel**. Eine falsche Datei
   (z. B. ein Foto) ergibt eine verständliche Meldung.
7. **Im Raum ansehen:** auf einer Modellseite (ohne Würfel). Das iPad stellt das Modell mit AR Quick
   Look in den Raum. Bitte prüfen, ob das richtige Modell erscheint (bewegte Modelle stehen dort still).

## Was testen? (QR-Codes, offline, Einstellungen)

1. **QR-Code:** Jedes Modell hat einen QR-Code mit seiner Adresse – gedacht für Arbeitsblätter und
   Stationen: Kinder scannen den Code und landen direkt beim Modell.
   - Den Code anzeigen: auf einer Modellseite **QR-Code** tippen. Zum Testen mit nur einem iPad die
     App auf einem Rechner oder Handy öffnen und den Code dort anzeigen lassen – oder die Karten
     ausdrucken (nächster Punkt).
   - Scannen: auf dem iPad die **Kamera-App** öffnen und auf den Code richten, dann auf den gelben
     Link tippen. Erwartet: Safari öffnet genau dieses Modell; **Auf den Würfel** funktioniert.
   - Drucken: im QR-Fenster **QR-Codes für … drucken** oder **Einstellungen → QR-Codes drucken**.
     Die Druckseite zeigt alle Modelle eines Fachs als Karten auf A4 (6 pro Seite). Drucken oder als
     PDF sichern, dann eine Karte scannen.
   - Gut zu wissen: Ein gescannter Link öffnet sich immer in **Safari**, nicht in der App vom
     Home-Bildschirm. Safari und die installierte App haben getrennte Offline-Speicher – ohne
     Internet klappt der QR-Code nur, wenn das Modell vorher auch in Safari geöffnet wurde.
2. **Als App installieren:** In Safari Teilen-Symbol → **Zum Home-Bildschirm** → Hinzufügen. Auf dem
   Home-Bildschirm erscheint das WürfelWelt-Symbol. Die App von dort starten: Startbildschirm, dann
   die App ohne Safari-Leisten. **Würfel starten** → die Kamera muss auch hier funktionieren (beim
   ersten Mal fragt das iPad erneut nach der Erlaubnis).
3. **Offline speichern:** runder Knopf mit den Schiebereglern oben rechts (**Einstellungen**) → **Offline-Speicher** →
   bei einem Fach **Ganzes Fach offline speichern**. Es erscheinen ein Fortschrittsbalken und danach
   „Alle … Modelle gespeichert“, oben der belegte Speicher. Auf der Startseite haben diese Modelle
   ein grünes Häkchen.
4. **Flugmodus:** Flugmodus einschalten, die App vom Home-Bildschirm neu starten (vorher im
   App-Umschalter nach oben wischen). Erwartet: Die App startet, oben steht „Keine
   Internetverbindung …“, gespeicherte Modelle öffnen sich in der Vorschau und **auf dem Würfel**
   (Kamera und Erkennung gehen offline). Ein nicht gespeichertes Modell zeigt eine verständliche
   Meldung. Danach den Flugmodus wieder ausschalten.
5. **Update-Hinweis:** Wird eine neue Fassung veröffentlicht, erscheint beim nächsten Öffnen unten
   „Neue Version verfügbar“ mit **Neu laden**. Nach dem Tippen läuft die neue Fassung, gespeicherte
   Modelle bleiben erhalten.
6. **Einstellungen:** Bastelvorlagen,
   **Alle gespeicherten Modelle löschen** (Häkchen verschwinden), Links zu Quellen und Lizenzen,
   Datenschutz und Impressum (öffnen die zentralen Seiten in einem neuen Tab).

## Was testen? (Version 0.6)

1. **Update-Hinweis:** Wer 0.5 schon als App installiert hat, sieht beim nächsten Öffnen unten
   „Neue Version verfügbar“ → **Neu laden**. Danach steht in **Einstellungen → Über diese App**
   „Version 0.6.0“, offline gespeicherte Modelle sind noch da (grüne Häkchen).
2. **Kamerabild ausblenden:** In der AR-Ansicht oben rechts das Bild-Symbol (neben ⓘ) tippen.
   Erwartet: Das Kamerabild verschwindet, das Modell steht vor einem ruhigen dunkelblauen
   Hintergrund und dreht sich weiter mit dem Würfel. (In 0.6 schien das Kamerabild noch schwach
   durch, solange der Würfel gesucht wurde; ab 0.7 bleibt es ganz aus.) Ein Foto zeigt dann nur
   Modell und Hintergrund. Die Wahl bleibt beim nächsten Öffnen erhalten; nochmal tippen schaltet zurück.
3. **Mehr Modelle finden:** Startseite unten „Wo finde ich weitere Modelle?“ (auch in den
   Einstellungen und ganz unten). Ein Modell z. B. von NASA oder Smithsonian als GLB herunterladen
   und mit **Eigenes Modell öffnen** auf den Würfel setzen.
4. **Neue Modelle:** Biologie: Herz und Blutgefäße, Muskeln. Physik/Astronomie: alle Planeten
   (Merkur, Venus, Jupiter, Uranus, Neptun neu), der Mond, ISS, Hubble, Voyager. Geschichte:
   Gemini-Kapsel, Apollo und Sojus. In der AR-Ansicht lassen sich die Planeten mit den Pfeilen der
   Reihe nach durchblättern (Erde und Mars stehen bei Erdkunde). Besonders bei Blutgefäßen und Muskeln (viele Teile) bitte auf
   Ruckeln achten.

## Was testen? (Version 0.8)

1. **Schon gebastelte Würfel:** Das Würfelmuster ist unverändert. Alte WürfelWelt-Würfel müssen genauso gut erkannt
   werden wie vorher.
2. **Weiterer Würfel:** Unter **Einstellungen → Weiteren Würfel verwenden** eine `.mind`-Datei laden. Danach
   **Würfel starten** und beide Würfel nacheinander vor die Kamera halten: Beide sollen ohne Umstellen erkannt
   werden. Wechselt man den Würfel, dauert es etwa eine Sekunde. Mit `?debug` steht oben „automatisch: …“.
   App schließen und neu öffnen: Der Würfel ist noch geladen. **Entfernen** tippen: Nur noch der
   WürfelWelt-Würfel wird erkannt.
3. **Kamerabild aus:** Wird der Würfel verloren, bleibt der Hintergrund ruhig.

## Was testen? (Version 0.9)

1. **Schichten auf der Modellseite:** „Auge (Schichten)“ öffnen. Unter dem 3D-Bild stehen sechs Knöpfe
   (Augapfel, Aufgeschnitten, Aderhaut, …). Jeder Knopf zeigt eine andere Schicht, darunter steht ein kurzer Text.
   Dasselbe mit „Auge mit Augenmuskeln“, „Herz (Schichten)“ und „Niere (Schichten)“.
2. **Schichten in der AR-Ansicht:** Auf der Modellseite eine Schicht wählen, dann **Auf den Würfel**. Über dem
   Auslöser steht eine Leiste mit dem Namen der Schicht und zwei Pfeilen; die gewählte Schicht ist schon
   eingestellt. Mit den Pfeilen durchblättern. Das **i** zeigt auch den Text der Schicht. Ein Modell ohne
   Schichten (z. B. Skelett) hat keine Leiste. Ruckelt es bei den Schichten-Modellen?
3. **Größe:** Die Modelle sind etwas kleiner als in 0.8; der Würfel schaut an manchen Stellen hervor. Passt die
   Größe so? (Zum Vergleich `?groessenFaktor=1` an die Adresse hängen.)
4. **Installationshinweis:** Auf der Startseite in Safari unter „Bastelvorlagen“ steht „Als App auf dem iPad“
   mit drei Schritten. In der installierten App (vom Home-Bildschirm) ist der Hinweis nicht zu sehen.

## Zum Nachschlagen

### Die Debug-Anzeige

| Zeile | Bedeutung |
|---|---|
| Zeichnen … fps | Bildrate der Darstellung (Ziel: mindestens 24). „mit Kamerabild“: Kamerabild und Modell werden gemeinsam gezeichnet (siehe `sync`); „übernehmen … ms“ ist die Zeit, um das Kamerabild dafür zu kopieren |
| erste Zeile | Version, erkannter Würfel („automatisch: …“; mit `?wuerfel=…` nur dieser), Fusion, Seiten gleichzeitig |
| Erkennung … Bilder/s | wie viele Kamerabilder pro Sekunde ausgewertet werden |
| Schleife … ms | Rechenzeit pro Kamerabild: Laden, Suche (neue Seiten finden), Verfolgen |
| Seitentabelle | je Würfelseite: Status, passende Bildpunkte, mittlerer Fehler in Pixeln, Blickwinkel, Gewicht. Status „verdeckt“: nur wenige Punkte passen (z. B. Finger auf der Seite), die Seite zählt trotzdem, weil sie zur bisherigen Lage passt |
| Einpassen | „ganzer Würfel“, wenn mehrere Seiten gemeinsam ausgewertet werden |
| Korrekturen | wie oft eine abgerutschte Lage durch eine neue Erkennung oder die gespiegelte Lösung ersetzt wurde; „verworfen“: Seiten, die wegen zu weniger passender Punkte losgelassen wurden; „wieder aufgenommen“: Seiten, die ohne Erkennung direkt aus der Würfellage weiterverfolgt wurden; „sofort wiedergefunden … von …“: Seiten, die bei schneller Bewegung aus dem Suchbereich liefen und im selben Bild rund um die erwartete Stelle neu erkannt wurden; „nachgeführt“: wie oft das Modell nach einem Verlust zur gemessenen Lage geglitten ist, statt zu springen; „Sprünge übergangen“: einzelne Ausreißer-Bilder, in denen das Modell einfach weiterlief |
| Abweichung zw. Seiten | wie gut die Seiten vor dem Einpassen zueinander passen (zeigt Bastelungenauigkeiten) |
| Verloren | warum Seiten losgelassen wurden: Spur (Merkmalspunkte im Bild nicht wiedergefunden, meist Unschärfe), Punkte/Passung (zu wenige passen zur Lage), steil (Seite fast von der Kante gesehen) |
| Würfel … Tempo | Dreh- und Bewegungsgeschwindigkeit; „Modell bewegt sich weiter“: Würfel kurz verloren, das Modell läuft mit abklingender Geschwindigkeit weiter; „Würfelwechsel“: wie oft ein anderer Würfel erkannt wurde |

Knöpfe: **Fusion** (alle Seiten gewichtet mitteln / nur die beste Seite), **Seiten gleichzeitig**
(1–3), **Gitter** (Drahtgitter-Würfel zur Kontrolle, ob die Lage stimmt), **−** (Anzeige verkleinern).

### Einstellungen zum Ausprobieren (URL-Parameter)

Mehrere Parameter mit `&` verbinden, z. B. `?debug&proc=540&maxTrack=1`.

| Parameter | Standard | Wirkung |
|---|---|---|
| `wuerfel=eigen` / `wuerfel=weiterer` | alle geladenen | nur diesen Würfel suchen (zum Vergleichen und für die Fehlersuche) |
| `nosw` | – | ohne Offline-Speicher: meldet den Service Worker ab (danach einmal neu laden); gespeicherte Dateien bleiben, bis sie in den Einstellungen gelöscht werden |
| `proc=720` | 720 | kurze Seite des ausgewerteten Bildes in Pixeln (kleiner = schneller, aber geringere Reichweite) |
| `maxTrack=2` | 2 | wie viele Seiten gleichzeitig verfolgt werden |
| `fusion=gewichtet` / `fusion=beste` | gewichtet | Mittelung über die Seiten |
| `detect=4` | 4 | weitere Seiten nur in jedem n-ten Bild suchen (kleiner = findet neue Seiten schneller, kostet Rechenzeit) |
| `gemeinsam=0` | an | gemeinsames Einpassen aller Seiten ausschalten |
| `fov=58` | 58 | angenommenes Sichtfeld der Kamera über die lange Bildseite in Grad |
| `dpr=1.5` | 1,5 | höchste Pixeldichte beim Zeichnen |
| `fps=30` | 30 | höchste Zeichen-Bildrate |
| `minCutoff=1.2` | 1,2 | Glättung im Stand (kleiner = ruhiger, aber träger) |
| `beta=8`, `betaRot=12` | 8 / 12 | wie schnell die Glättung Bewegungen folgt (Lage / Drehung; größer = weniger Nachlauf, mehr Zittern) |
| `dCutoff=3` | 3 | wie schnell die Glättung eine beginnende Bewegung bemerkt (größer = weniger Nachlauf) |
| `uebergang=5` | 5 | bis zu diesem Winkel (Grad) werden Sprünge beim Seitenwechsel weich übergeblendet (0 = nie) |
| `halte=500` | 500 | so lange (ms) bleibt das Modell nach dem Verlieren stehen |
| `platz=mitte` / `platz=oben` | mitte | Modell sitzt im Würfel und verdeckt ihn, oder es steht auf dem Würfel |
| `groesse=auto` / `groesse=2` | auto | Grundgröße vor dem Zoomen: `auto` = so groß, dass der Würfel verdeckt ist (je Modell ausgerechnet); eine Zahl = feste größte Ausdehnung in Würfelkanten |
| `maxGroesse=5` | 5 | höchste automatische Grundgröße (schlanke Modelle wie die Rakete würden sonst riesig) |
| `groessenFaktor=0.85` | 0.85 | automatische Grundgröße danach so verkleinern (1 = Würfel ganz verdeckt) |
| `verdecken=0` | an | nur bei `platz=oben`: der echte Würfel verdeckt keine Modellteile |
| `sync=0` | an | Kamerabild und Modell nicht gemeinsam zeichnen (Live-Video, Modell darüber – zum Vergleich, falls es ruckelt) |
| `vorhersage=0.8` | 0,8 | Bewegung ins nächste Bild fortschreiben (0 = aus) |
| `wieder=0` | an | Seiten nicht direkt aus der Würfellage wieder aufnehmen |
| `weiterbewegen=0` | an | Modell bleibt bei einem Verlust stehen, statt sich weiterzubewegen |
| `nachfuehren=50` | 0 | nach einem Verlust gleitet das Modell in etwa so vielen Millisekunden zur gemessenen Lage, statt sofort dorthin zu springen (im Test hinkte es dadurch eher hinterher) |
| `sofort=0` | an | verlorene Seiten nicht sofort rund um die erwartete Stelle neu suchen |
| `sprungKanten=1.5` | 1,5 | Lagesprünge über so viele Kantenlängen in einem Bild gelten als Ausreißer (Drehung: 25°) |
| `kamerafps=60` | 30 | Kamera mit 60 Bildern/s im Breitformat 1280×720: kürzer belichtet, weniger Unschärfe bei schneller Bewegung. Die Debug-Zeile zeigt, ob es klappt: „Kamera 1280×720 @ 60 fps · Verarbeitung 960×540“ |
| `minAnteil=0.3` | 0,3 | so viel der Merkmalspunkte einer Seite muss passen, damit sie ohne Weiteres zählt |

Stimmt die Größe des Modells auf dem Würfel nicht oder „schwimmt“ es beim Bewegen, kann ein anderer
Wert für `fov` helfen (iPad-Rückkamera: etwa 55–65°).
