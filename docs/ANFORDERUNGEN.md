# Anforderungen an WürfelWelt

Stand: Version 0.9.0. Beschreibt, was die App leisten soll und welche Regeln für Änderungen gelten.

## Ziel

Eine statische Web-App für Schulen (Grundschule und Sekundarstufe I): Man hält einen gebastelten Papierwürfel vor
die Kamera des iPads, und an seiner Stelle erscheint ein 3D-Modell, das sich mitdreht.

- ohne Anmeldung, ohne Tracking, ohne fremde Server zur Laufzeit
- optimiert für iPad ab der 9. Generation, iPadOS 16 oder neuer, Safari; offline nutzbar und installierbar
- kein Build-Schritt: HTML, CSS und JavaScript-Module; alle Bibliotheken liegen im Repository
- alle Pfade relativ, damit die Seite unter einem Unterpfad und unter einer eigenen Domain läuft

## Würfel

- Der WürfelWelt-Würfel ist eine eigene Gestaltung und steht unter CC0. Sein Muster darf sich nicht ändern, sonst
  werden schon gebastelte Würfel nicht mehr erkannt.
- Alle sechs Seiten werden erkannt und zu einer Würfellage verrechnet, auch wenn Finger Teile verdecken.
- Ziel: flüssig (mindestens 24 Bilder/s) auf einem iPad der 9. Generation, Abstand 20–60 cm.
- Ein weiterer Würfel lässt sich als `.mind`-Datei vom Gerät laden. Fremde Würfelmuster und daraus erzeugte Dateien
  kommen nicht ins Repository.

## Modelle

- Formate: GLB, dazu ein Vorschaubild. Beschrieben in `catalog.json`.
- Größe: möglichst höchstens 10 MB, Obergrenze 20 MB je Modell; Texturen höchstens 2048 Pixel.
- Eigene GLB-Dateien lassen sich öffnen und bleiben auf dem Gerät.
- Modelle können **Schichten** haben (Feld `schichten` in `catalog.json`): Jede Schicht nennt die Materialien, die
  zu sehen sind. Die Modellseite zeigt dafür Knöpfe, die AR-Ansicht eine Leiste mit Pfeilen. Die gewählte Schicht
  gilt in beiden Ansichten. Aufgeschnittene Fassungen sind eigene Teile mit dem Material „…-schnitt“.
- Die AR-Ansicht macht jedes Modell anfangs so groß, dass es den Würfel fast verdeckt (85 % der Größe, die ihn
  ganz verdecken würde); das Kamerabild lässt sich ausblenden.

### Lizenzregeln

- Erlaubt: CC0 und gemeinfrei, CC BY, CC BY-SA, NASA-Nutzungsbedingungen.
- Nicht erlaubt: Lizenzen mit ND (Komprimieren ist eine Bearbeitung) und unklare Lizenzen.
- Nicht kommerzielle Lizenzen (NC) nur nach Absprache.
- Quelle, Urheber und Lizenz stehen bei jedem Modell und gesammelt unter „Quellen und Lizenzen“.

## Datenschutz

- Keine Anfragen an fremde Server, keine Cookies, keine Statistik. Die Content-Security-Policy erzwingt das.
- Das Kamerabild wird nur auf dem Gerät verarbeitet. Fotos, eigene Modelle und geladene Würfel verlassen es nicht.
- Seiten enthalten `noindex`.

## Bedienung

- Oberfläche auf Deutsch, einfache Sprache, große Tippflächen, bedienbar mit VoiceOver.
- Die Kamera startet erst nach einem Tippen.
- Die Startseite erklärt unter den Bastelvorlagen in drei Schritten, wie man die App auf dem iPad installiert
  (in der installierten App ausgeblendet).

## Vor jeder Veröffentlichung

- `npm run pruefen` ohne Fehler, nach Änderungen an der App vorher `npm run offline`
- `npm run test:ar -- eigen` und `npm run test:ar -- weiterer` nicht schlechter als zuvor
- Test auf einem echten iPad nach [TESTEN-AUF-DEM-IPAD.md](TESTEN-AUF-DEM-IPAD.md)
