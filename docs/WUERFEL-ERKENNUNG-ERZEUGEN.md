# Erkennungsdaten für Würfel erzeugen

Die App erkennt einen Würfel an seinen sechs Seitenbildern. Die Merkmale dieser Bilder stehen vorberechnet in
einer `.mind`-Datei. Für den WürfelWelt-Würfel (CC0) ist das `targets/wuerfelwelt.mind`. Neu erzeugen muss man sie
nur, wenn sich die Seitenbilder ändern.

Dazu kann man in den Einstellungen der App **einen weiteren Würfel** laden. Die App sucht dann nach den Seiten
beider Würfel und bleibt bei dem, den sie zuerst erkennt; erst wenn er etwa eine Sekunde nicht mehr zu sehen war,
kommt wieder der andere in Frage. Zur Fehlersuche beschränkt `?wuerfel=eigen` bzw. `?wuerfel=weiterer` die Suche auf
einen Würfel.

Einmalige Einrichtung auf dem Rechner (Node.js 20 oder neuer):

```bash
npm install
```

```bash
npx playwright install chromium
```

---

## WürfelWelt-Würfel

```bash
npm run wuerfel
```

Erzeugt aus `tools/wuerfel/seiten.mjs` (Motive und Muster, zufällig, aber fest vorgegeben):

- `tools/wuerfel/seiten/*.svg`: die sechs Seitenbilder
- `print/wuerfelwelt-wuerfel.pdf`: Bastelvorlage A4, Kante 5,4 cm
- `print/wuerfelwelt-wuerfel-gross.pdf`: Bastelvorlage A4, Kante 6,4 cm (wird aus größerer Entfernung erkannt)
- `docs/bilder/wuerfelwelt-vorlage.png`: Vorschau
- `targets/wuerfelwelt.mind`: Erkennungsdaten

Mit `npm run wuerfel -- --ohne-mind` werden nur Bilder und PDFs erzeugt.

## Weiterer Würfel

1. `npm run serve` starten und `https://localhost:8443/tools/erkennungsdaten.html` öffnen.
2. Sechs quadratische Bilder in der Reihenfolge vorne, oben, links, rechts, unten, hinten auswählen. Sie müssen so
   ausgerichtet sein, wie sie im Kreuz-Faltnetz liegen (siehe `config.js`, Eintrag `seiten`), und zeigen nur die
   Fläche ohne Rand (3 % je Seite).
3. „Erkennungsdaten erzeugen“: Die `.mind`-Datei wird heruntergeladen.
4. Die Datei auf das iPad bringen (z. B. mit AirDrop in die Dateien-App) und in der App unter **Einstellungen →
   Weiteren Würfel verwenden** auswählen. Das ist auf jedem Gerät einmal nötig.

Verwende nur Würfelbilder, die du dafür nutzen darfst. Bilder und `.mind`-Datei nicht ins Repository legen; für
Arbeitsdateien gibt es den Ordner `private/`, er steht in `.gitignore`.

## Was steht in einer `.mind`-Datei?

Pro Seite: Merkmalspunkte in mehreren Bildgrößen für die Erkennung und für das Verfolgen. Zum
Verfolgen enthält die Datei außerdem jede Seite als **Graustufenbild in 256 und 128 Pixeln**
Kantenlänge (MindAR vergleicht damit kleine Bildausschnitte). Sie enthält also die Bilder selbst, nicht nur
Messwerte. Die Datei wird mit MindAR 1.2.5
(MIT-Lizenz) erzeugt und gelesen.
