# CLAUDE.md – WürfelWelt

AR-Web-App für das iPad: 3D-Modelle erscheinen im Kamerabild auf einem selbst gebastelten Papierwürfel.
Reines HTML, CSS und JavaScript ohne Build-Schritt; die Werkzeuge in `tools/` laufen nur lokal.
Die Anforderungen stehen in `docs/ANFORDERUNGEN.md`, Aufbau und Befehle im `README.md`.

## Befehle

```bash
npm ci              # Werkzeuge installieren (nur für tools/, die App selbst braucht nichts)
npm run serve       # lokaler HTTPS-Testserver (Kamera braucht HTTPS)
npm run offline     # Offline-Dateiliste in sw.js neu schreiben
npm run pruefen     # Katalog, Modelle, Lizenzen und Offline-Liste prüfen
```

## Feste Regeln

- Nach jeder Änderung an der App `npm run offline` und `npm run pruefen` ausführen und `sw.js` mit einchecken.
- Der Workflow `.github/workflows/veroeffentlichen.yml` veröffentlicht nur die Dateien der App, nicht `tools/` und
  `docs/`. Kommt ein neuer Ordner zur App hinzu, muss er dort in die Liste.
- Quellen und Lizenzen der 3D-Modelle bleiben vollständig sichtbar (Seite „Quellen und Lizenzen“). Ein Modell steht
  unter einer Lizenz, die nur nicht kommerzielle Nutzung erlaubt; das passt zu diesem Projekt.
- Fremde Würfelmuster und die `.mind`-Dateien dazu kommen nicht ins Repo (dafür gibt es `private/`).
- Die QR-Codes enthalten die Adresse der Seite. QR-Karten erst drucken, wenn die endgültige Subdomain läuft.

## Veröffentlichung, Impressum und Datenschutz

Diese Seite läuft unter einer eigenen Subdomain von svscoding.de. Impressum und Datenschutzhinweis liegen zentral im
Repo `startseite`. Bei jeder Änderung gilt:

- Jede HTML-Seite hat im `<head>`: `<meta name="robots" content="noindex, nofollow">`
- `robots.txt` im Wurzelordner der ausgelieferten Seite ist eine Kopie von `src/robots.txt` aus `startseite`:
  Suchmaschinen dürfen abrufen (nur so sehen sie das `noindex`), KI-Trainings-Crawler sind ausgesperrt.
  Nie `Disallow: /` für alle.
- Pfade bleiben relativ, die Seite muss unter jeder Adresse laufen.
- Links „Impressum“ (`https://svscoding.de/impressum/`) und „Datenschutz“ (`https://svscoding.de/datenschutz/`)
  sind von jeder Ansicht aus in höchstens zwei Klicks erreichbar. Kein eigenes Impressum, keine eigene
  Datenschutzseite.
- Keine Anfragen an fremde Server zur Laufzeit: keine CDNs, keine Google Fonts, keine eingebetteten Videos, keine
  Statistik, keine Cookies. Normale Links nach außen sind erlaubt.
- Name, Anschrift und E-Mail-Adresse der verantwortlichen Person stehen nie im Repo, auch nicht in Commits, Issues,
  Pull Requests, Testdaten oder Screenshots.
- Die Adresse der Seite nicht in README, Repo-Beschreibung oder Website-Feld eintragen.
- Speichert die App etwas Neues auf dem Gerät oder nutzt sie neu Kamera, USB, Bluetooth o. Ä., muss der Eintrag
  `datenschutz` in `projekte.json` im Repo `startseite` angepasst werden.
- Die Links stehen in der Fußzeile der Startseite (`index.html`) und unter „Einstellungen → Über diese App“
  (`js/app/einstellungen.js`). Eigene Seiten für Impressum oder Datenschutz gibt es nicht mehr.
