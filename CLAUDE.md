# Kroatisch-Lern-App

Statische Web-App (HTML/CSS/JS, kein Build), gehostet über GitHub Pages. Oberfläche Deutsch, Mobile zuerst (iPhone/Safari).
Repository ist öffentlich: keine persönlichen Angaben in Dateien.

## Stand
- Schritt 2: `test.html` – Stimmen-Test, Spracherkennung, Aufnahme-Vergleich. Getestet auf iPhone/Safari (iOS 27):
  - Spracherkennung hr-HR funktioniert in Safari (nicht im In-App-Browser). iOS liefert kein `isFinal` → früh stoppen, wenn alle Zielwörter erkannt oder 1,5 s keine neuen Ergebnisse.
  - Sprachausgabe: nur „Lana“ compact/super-compact vorhanden. Vor `speak()` nur bei Bedarf `cancel()` + 300 ms warten (sonst „canceled“). Klangurteil offen.
  - Aufnahme: MediaRecorder `audio/mp4` ok.
- `index.html` leitet vorerst auf den Test weiter.

## Nächste Schritte
1. Testergebnis auswerten → Entscheidung: Handy-Stimme oder vorab erzeugte Audiodateien.
2. App-Gerüst: Lernpfad, Streak, „heute fällig“, Spaced Repetition, Export/Import, Service Worker (offline).
3. Alphabet & Aussprache, dann 3 Lektionen (je eine JSON-Datei in `lektionen/`).
4. Kalender-Erinnerung (.ics), täglich 15:00.

## Inhaltsregeln
- Alltagsform zuerst, Standardform klein daneben; beide zählen als richtig.
- Unsichere Dialektformen markieren (`unsicher: true`) und in einer Prüfliste sammeln.
- Männliche und weibliche Formen beide lehren.
- Fehler: erst Hinweis, Lösung beim 2. Versuch oder auf Knopfdruck. Fehlende Diakritika = „fast richtig“.
