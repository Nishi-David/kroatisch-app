# Kroatisch-Lern-App

Statische Web-App (HTML/CSS/JS, kein Build), gehostet über GitHub Pages. Oberfläche Deutsch, Mobile zuerst (iPhone/Safari).
Repository ist öffentlich: keine persönlichen Angaben in Dateien.

## Stand
- Schritt 2: `test.html` – Stimmen-Test (speechSynthesis hr-HR), Spracherkennung (webkitSpeechRecognition hr-HR), Aufnahme-Vergleich (MediaRecorder). Wartet auf Testergebnis vom Handy.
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
