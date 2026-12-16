# Ein neues 3D-Modell hinzufügen

Diese Anleitung zeigt Schritt für Schritt, wie ein neues Modell in die App kommt.
Programmierkenntnisse brauchst du nicht. Du tippst nur ein paar fertige Befehle ab.

**Kurz gesagt:**

1. Passendes Modell finden und die Lizenz prüfen.
2. Die Datei herunterladen (am besten im Format GLB).
3. Mit einem Befehl verkleinern lassen. Dabei entsteht auch das Vorschaubild.
4. Einen Eintrag in die Datei `catalog.json` schreiben.
5. Mit einem Befehl prüfen lassen.
6. Hochladen (committen).

> Nur mal schnell ein Modell im Unterricht zeigen, ohne es dauerhaft aufzunehmen?
> Dafür gibt es auf der Startseite den Knopf **„Eigenes Modell öffnen“** (die Datei bleibt auf dem
> iPad). Diese Anleitung ist für Modelle, die alle sehen sollen.

---

## 1. Ein Modell finden

Stand der Liste: Dezember 2026. Die Lizenz steht bei fast allen Quellen **je Modell** dort –
immer auf der Seite des einzelnen Modells nachsehen (siehe unten). Eine kürzere Fassung dieser Liste
steht in der App unter **„Mehr Modelle finden“** (`texte/modelle-finden.html`) – bei Änderungen
bitte beide anpassen.

**Ohne Anmeldung, Download meist direkt als GLB:**

| Quelle | Fach | Lizenz | Was es dort gibt, Tipps |
|---|---|---|---|
| [NIH 3D](https://3d.nih.gov) | Biologie | je Modell, oft CC BY oder gemeinfrei | Organe, Knochen, Zellen, Viren, Eiweiße. Download als GLB. |
| [NASA 3D Resources](https://science.nasa.gov/3d-resources/) | Physik/Astronomie, Erdkunde | NASA-Nutzungsbedingungen | Planeten, Monde, Raumsonden, Raketen, Rover. Download „glTF File“ (GLB). |
| [Smithsonian 3D](https://3d.si.edu/explore) | alle | **CC0** (Filter „CC0“ setzen) | Dinosaurier und Fossilien (z. B. Triceratops), Tiere, Apollo-11-Kapsel, historische Objekte. Beim Download die kleinere Fassung („150k“) als GLB wählen. |
| [The Met](https://www.metmuseum.org/hubs/open-access) | Geschichte/Kunst | **CC0** bei Open-Access-Objekten | Seit Februar 2026 über 100 Kunstwerke in 3D. Auf der Objektseite nach „3D“ schauen; nicht jedes Objekt hat einen Download. |
| [Poly Pizza](https://poly.pizza) | Grundschule, alle | CC0 oder CC BY je Modell | Einfache, bunte Low-Poly-Modelle: Tiere, Pflanzen, Fahrzeuge, Gebäude. GLB direkt. |
| [Poly Haven](https://polyhaven.com/models) | Erdkunde/Geologie | **CC0** | Echte Scans von Felsen und Steinen. Download als glTF. |

**Mit kostenlosem Konto: [Sketchfab](https://sketchfab.com)** – die größte Sammlung, auch von
Museen und Universitäten. In der Suche **„Downloadable“** einschalten und beim Filter **License**
„CC0“ oder „CC Attribution“ wählen. Beim Download **„glTF“ bzw. „GLB“** nehmen (Sketchfab wandelt
jedes Modell automatisch um). Empfehlenswerte Konten:

| Konto | Fach | Lizenz | Was es dort gibt |
|---|---|---|---|
| [Digital Atlas of Ancient Life](https://sketchfab.com/DigitalAtlasOfAncientLife) | Biologie, Geologie | viele CC0 | Fossilien: Trilobiten, Ammoniten, Saurier-Knochen |
| [Natural History Museum London](https://sketchfab.com/NHM_Imaging) | Biologie, Geologie | oft CC BY, manche nur nicht kommerziell | Skelette, Fossilien, Dinosaurier |
| [Naturhistorisches Museum Wien](https://sketchfab.com/NHMWien/models) | Biologie, Geschichte | meist CC BY-NC (nur nach Absprache) | Dinosaurier, Schädel, Venus von Willendorf |
| [West Virginia University – Rocks and Minerals](https://sketchfab.com/rocksandminerals) | Erdkunde/Geologie | je Modell prüfen | Gesteine und Minerale (magmatisch, metamorph, Sediment, vulkanisch) |
| [University of Edinburgh – Structural Geology](https://open.ed.ac.uk/structural-geology-3d-models/) | Erdkunde/Geologie | CC BY | verformte Gesteine (Falten, Brüche) |
| [Wirtualne Muzea Małopolski](https://sketchfab.com/WirtualneMuzeaMalopolski) | Geschichte/Kunst | viele CC0, einige CC BY | über 1.300 Objekte aus polnischen Museen: Kronen, Waffen, Möbel, Fahrzeuge |
| [SMK – Statens Museum for Kunst](https://sketchfab.com/smkmuseum/collections/smk2-presents-digital-casts) | Kunst | CC0 | berühmte Skulpturen als Abguss-Scans (z. B. Venus von Milo) |
| [Stadtmuseum Berlin](https://sketchfab.com/stadtmuseumBLN/models) | Geschichte | meist CC BY | Objekte zur Berliner Geschichte |

**Für Fortgeschrittene** (die Datei muss erst umgewandelt oder zugeschnitten werden, z. B. in Blender):

| Quelle | Fach | Lizenz | Hinweis |
|---|---|---|---|
| [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) | Biologie | CC BY-SA 4.0 | ganzer menschlicher Körper als Blender-Datei. Skelett, Gebiss, Verdauungsorgane, Lunge, Herz und Blutgefäße sowie Muskeln sind schon in WürfelWelt; weitere Organe mit `tools/z-anatomy/organe-exportieren.py` (Anleitung im Kopf der Datei). Innenohr und Niere dort sind nur nicht kommerziell. |
| [RCSB PDB](https://www.rcsb.org) mit dem Betrachter [Mol*](https://molstar.org) | Biologie | Strukturdaten frei (bitte prüfen) | Eiweiße, DNA, Viren: im Betrachter „Export Geometry“ → glTF |
| [ESA Scifleet](https://www.cosmos.esa.int/web/esac-csa/scifleet) | Physik/Astronomie | je Modell prüfen | ESA-Raumsonden als Blender/FBX, kein GLB |
| [Scan the World](https://www.myminifactory.com/scantheworld/) | Kunst | je Objekt | Tausende Skulpturen, aber nur STL **ohne Farben** |

**Lieber nicht:** Thingiverse, Printables, MakerWorld (meist STL ohne Farben, oft nur nicht
kommerziell) und Verkaufsplattformen wie CGTrader, TurboSquid oder Free3D (dort gelten eigene
Lizenzen, keine Creative-Commons-Lizenzen).

### Die Lizenz prüfen – wichtig!

Auf der Seite des Modells steht, unter welcher Lizenz es steht. Nur diese sind erlaubt:

| Lizenz auf der Seite | Erlaubt? |
|---|---|
| **CC0**, „Public Domain“, „gemeinfrei“ | ja |
| **CC BY** (z. B. CC BY 4.0) | ja |
| **CC BY-SA** | ja |
| NASA (Bild- und Mediennutzung der NASA) | ja |
| **CC BY-NC** oder **CC BY-NC-SA** („nicht kommerziell“) | nur nach Absprache |
| alles mit **ND** („keine Bearbeitung“) | **nein** – das Verkleinern ist schon eine Bearbeitung |
| keine Lizenz angegeben oder unklar | **nein** |

Schreib dir gleich auf:

- die **Adresse der Seite** (aus der Adresszeile des Browsers),
- den **Urheber** (wer das Modell gemacht hat, genau wie auf der Seite),
- die **Lizenz** (z. B. „CC BY 4.0“).

Das brauchst du später für den Eintrag.

## 2. Herunterladen

Lade die Datei im Format **GLB** herunter. Gibt es nur „glTF“, geht das auch. Ist nur
STL oder OBJ im Angebot, muss die Datei vorher umgewandelt werden (z. B. mit dem kostenlosen
Programm Blender). Das beschreibt diese Anleitung nicht.

Gibt es mehrere Fassungen, nimm die mit Farben/Texturen. Bei sehr großen Dateien (über 50 MB)
lieber eine kleinere Fassung wählen, wenn es eine gibt.

## 3. Einmalig: den Computer vorbereiten

Das musst du nur beim ersten Mal machen.

1. **Node.js** installieren: <https://nodejs.org> → die Version „LTS“ herunterladen und installieren.
2. Den Projektordner von WürfelWelt auf den Computer holen. Am einfachsten mit
   [GitHub Desktop](https://desktop.github.com): „Clone repository“ und das Projekt auswählen.
3. Ein Terminal im Projektordner öffnen:
   - **Mac:** In GitHub Desktop „Repository → Open in Terminal“.
   - **Windows:** In GitHub Desktop „Repository → Open in Command Prompt“.
4. Diese beiden Befehle eintippen (jeweils mit Enter bestätigen, das dauert ein paar Minuten):

```bash
npm install
```

```bash
npx playwright install chromium
```

## 4. Das Modell verkleinern

Überlege dir zuerst:

- eine **ID**: kurzer Name nur aus Kleinbuchstaben, Ziffern und Bindestrichen, ohne Umlaute.
  Beispiele: `herz-mensch`, `mammut-skelett`, `roemischer-helm`.
- das **Fach**: `biologie`, `erdkunde`, `physik` oder `geschichte`.

Dann im Terminal (den Pfad zur Datei kannst du einfach mit der Maus aus dem Finder bzw.
Explorer ins Terminal ziehen):

```bash
npm run modell -- /Pfad/zur/Datei.glb --id mammut-skelett --fach erdkunde
```

Das Programm

- verkleinert das Modell (meist auf einen Bruchteil der Größe),
- speichert es als `models/erdkunde/mammut-skelett.glb`,
- macht ein Vorschaubild `models/erdkunde/mammut-skelett.webp`,
- und zeigt am Ende eine **Vorlage für den Katalogeintrag** an.

**Schau dir das Vorschaubild an** (Doppelklick auf die .webp-Datei). Wenn etwas nicht passt:

| Problem | Lösung: den Befehl nochmal mit … |
|---|---|
| Modell liegt auf der Seite oder schaut nach hinten | `--drehen 0,90,0` (Drehung in Grad um die Achsen x, y, z; probiere 90, 180, -90) |
| Vorschaubild zeigt eine ungünstige Seite | `--blick 60,20` (nur das Bild ändern; geht schnell mit `--nur-vorschau`) |
| Datei ist größer als 10 MB oder hat sehr viele Dreiecke | `--dreiecke 100000` |
| Planet oder Landkarte wirkt unscharf | `--textur 2048` |

Was in einer Datei steckt, zeigt `npm run modell -- Datei.glb --info` (es wird nichts gespeichert).

## 5. Den Katalogeintrag schreiben

Öffne die Datei `catalog.json` im Projektordner mit einem Texteditor (Mac: TextEdit im
Modus „Reiner Text“, Windows: Editor; besser: der kostenlose
[Visual Studio Code](https://code.visualstudio.com)).

Füge die Vorlage aus Schritt 4 in die Liste `"modelle"` ein, z. B. ans Ende: direkt hinter
die schließende Klammer `}` des letzten Eintrags ein **Komma** setzen, dann die Vorlage einfügen.

Ersetze dann alle Stellen mit „BITTE AUSFÜLLEN“:

| Feld | Was hinein gehört | Beispiel |
|---|---|---|
| `titel` | Name des Modells, wie er in der App steht | `"Skelett eines Mammuts"` |
| `stufen` | für wen: `"grundschule"`, `"sek1"` oder beides | `["grundschule", "sek1"]` |
| `kurztext` | 2–4 kurze Sätze, die ein Grundschulkind versteht | `"Mammuts lebten in der Eiszeit. …"` |
| `quelle` | Name der Sammlung | `"Smithsonian 3D"` |
| `quelle_url` | Adresse der Seite des Modells | `"https://3d.si.edu/object/…"` |
| `urheber` | wer das Modell gemacht hat | `"Smithsonian Institution"` |
| `lizenz` | Lizenz, wie auf der Seite | `"CC0 1.0 (gemeinfrei)"` |
| `lizenz_url` | Adresse des Lizenztexts (siehe unten) | `"https://creativecommons.org/publicdomain/zero/1.0/"` |
| `bearbeitung` | was wir verändert haben (schlägt das Programm vor) | `"Für WürfelWelt verkleinert und komprimiert"` |

Adressen der Lizenztexte:

| Lizenz | lizenz_url |
|---|---|
| CC0 | `https://creativecommons.org/publicdomain/zero/1.0/` |
| CC BY 4.0 | `https://creativecommons.org/licenses/by/4.0/` |
| CC BY-SA 4.0 | `https://creativecommons.org/licenses/by-sa/4.0/` |
| NASA | `https://www.nasa.gov/nasa-brand-center/images-and-media/` |

Die übrigen Felder füllt das Programm selbst aus:

- `id`, `fach`, `datei` und `vorschau`: nicht ändern.
- `animation`: `true`, wenn sich das Modell bewegt.
- `wuerfel`: Feineinstellung für die Würfel-Ansicht:
  - `skalierung`: 1.0 ist die automatische Größe (das Modell verdeckt den Würfel fast), 0.8 ist kleiner,
    1.3 ist größer.
  - `rotation`: Drehung in Grad.
  - `hoehe`: nach oben schieben, in Würfelkanten.

  Meist passt der Standard.

Achte auf die **Anführungszeichen** `"…"` um jeden Text und die **Kommas** zwischen den Feldern.

### Modelle mit Schichten (für Fortgeschrittene)

Ein Modell kann **Schichten** haben: Auf der Modellseite erscheinen dann Knöpfe, in der AR-Ansicht eine Leiste mit
Pfeilen, und man öffnet das Modell Schale für Schale (Beispiele: Auge, Herz, Niere). Jede Schicht zählt auf,
welche **Materialien** des Modells zu sehen sind; alle anderen Teile werden ausgeblendet:

```json
"schichten": [
  { "name": "Augapfel", "text": "Außen schützt die weiße Lederhaut das Auge. …", "zeigen": ["lederhaut", "hornhaut", "iris"] },
  { "name": "Linse", "text": "Die Linse hängt an feinen Fasern …", "zeigen": ["linse", "zonulafasern"] }
]
```

- `name`: kurzer Name der Schicht (steht auf dem Knopf), `text`: ein bis drei Sätze dazu (freiwillig).
- `zeigen`: Namen der Materialien, genau wie im Modell. Die Namen müssen im Modell eindeutig sein.
- Die erste Schicht ist die, mit der das Modell startet.

Dafür muss das Modell passend gebaut sein: jede Schicht mit eigenen Materialnamen, aufgeschnittene Fassungen als
eigene Teile. Das erledigen die Bauskripte in `tools/schichten/` (je eines für Auge, Auge mit Augenmuskeln, Herz und
Niere; oben in jeder Datei steht, woher das Original kommt und wie man sie aufruft). Sie färben die Teile neu ein,
vereinfachen sie, schneiden einen Teil heraus und geben die fertige Liste `"schichten"` aus. Die gemeinsamen
Hilfen dafür stehen in `tools/lib/schichten.mjs`.

Das Vorschaubild zeigt mit `--schicht 2` die zweite Schicht (der Eintrag muss dafür schon in `catalog.json` stehen):

```bash
npm run modell -- --id herz-schichten --fach biologie --nur-vorschau --schicht 2 --blick 10,40
```

`npm run pruefen` meldet Schichten, die Materialien nennen, die es im Modell nicht gibt, und Materialien, die
keine Schicht zeigt.

## 6. Prüfen

```bash
npm run pruefen
```

- **„✓ Alles in Ordnung.“** Weiter mit Schritt 7.
- **Zeilen mit ✗:** Das sind Fehler, die du beheben musst. Die Meldung sagt, welches Modell und
  welches Feld betroffen ist. Häufigste Ursache ist ein fehlendes oder überzähliges Komma in
  `catalog.json`.
- **Zeilen mit !:** Das sind Hinweise, zum Beispiel „Datei größer als 10 MB“.

Ansehen kannst du das Ergebnis auf deinem Computer mit `npm run serve`. Die Adresse steht dann
im Terminal. Oder du lädst hoch und schaust auf der veröffentlichten Seite nach.

## 7. Hochladen

In GitHub Desktop:

1. Links erscheinen die neuen und geänderten Dateien: das Modell (.glb), das Vorschaubild (.webp)
   und `catalog.json`.
2. Unten eine kurze Beschreibung eintragen, z. B. „Neues Modell: Mammut-Skelett“.
3. Auf **Commit** klicken, dann auf **Push origin**.

Nach ein bis zwei Minuten ist das Modell in der App zu sehen. Auf Geräten, die die App schon
installiert oder offline gespeichert haben, erscheint es beim übernächsten Öffnen (die App lädt den
Katalog im Hintergrund neu). Für neue Modelle musst du **nicht** `npm run offline` ausführen – das
ist nur nötig, wenn sich am Programm selbst etwas ändert (`npm run pruefen` sagt es dir dann).

---

## Häufige Fragen

**Das Modell ist in der App viel zu klein oder zu groß.**
Die App rechnet für jedes Modell selbst aus, wie groß es sein muss, damit der Würfel dahinter
verschwindet, und nimmt davon 85 % (man kann das Kamerabild ausblenden, dann stört der Würfel nicht).
Dazu setzt sie den Würfel in den dicksten Teil des Modells. Sehr schlanke Modelle
(z. B. eine Rakete) oder Modelle mit Lücken (z. B. DNA) würden dabei riesig; sie werden höchstens
fünf Würfelkanten groß, und der Würfel bleibt teilweise sichtbar. Für Feinheiten `"skalierung"` im
Eintrag ändern, z. B. `0.8` oder `1.3`. Im Unterricht kann man außerdem mit zwei Fingern zoomen.

**Das Modell sitzt zu hoch oder zu tief.**
`"hoehe"` ändern, z. B. `-0.2` (tiefer) oder `0.2` (höher).

**Das Modell ist ganz grau.**
Manche Modelle haben keine Farben. Daran kann das Programm nichts ändern. Vielleicht gibt es
auf der Quellseite eine Fassung mit Texturen.

**Das neue Modell erscheint auf einem iPad nicht.**
Die App zeigt nach dem Öffnen zuerst den gespeicherten Katalog und lädt den neuen im Hintergrund.
Die App einmal schließen und wieder öffnen. Ohne Internet kann ein neues Modell nicht erscheinen.

**Ich möchte ein Modell wieder entfernen.**
Den Eintrag aus `catalog.json` löschen (mit dem Komma davor oder danach) und die beiden Dateien
(.glb und .webp) im Ordner `models/<fach>/` löschen. Dann `npm run pruefen` und hochladen.
