# Kroatisch-Lern-App

Statische Web-App (HTML/CSS/JS-Module, kein Build-Framework), gehostet über GitHub Pages:
https://nishi-david.github.io/kroatisch-app/ – Oberfläche Deutsch, Mobile zuerst (iPhone/Safari).
Repository ist öffentlich: **keine persönlichen Angaben** in Dateien.

## Stand
- Fertig: Lernpfad, Streak/XP, „heute fällig“, Spaced Repetition (Leitner, Fächer 1–7: 1,2,4,8,16,35,70 Tage),
  Übungsablauf, Wörterliste, Prüfliste für Muttersprachler, Export/Import, Offline (Service Worker), Kalender-Erinnerung 15:00.
- Lektionen: `00-alphabet`, `01-begruessen`, `02-vorstellen` (biti, Platz-2-Regel, Verneinung, Fragen, Nijemac/Nijemka), `03-alltag` (Café, Genus, Adjektiv-Kongruenz).
- Nutzer will weitere Lektionen erst auf Nachfrage.

## Aufbau
- `index.html`, `css/app.css`, `js/app.js` (Ansichten + Übungen), `js/daten.js` (Lernstand in localStorage `kroatisch-v1`, SRS, Streak),
  `js/stimme.js` (Audio/TTS, Spracherkennung, Aufnahme), `js/pruefen.js` (Antwortprüfung).
- `lektionen/index.json` (Reihenfolge) + eine JSON-Datei pro Lektion: `woerter` (hr, std, de, notiz, split, unsicher, akzeptiert, beispiele),
  `schritte` (Typen: info, grammatik, alphabet, neu, hoeren, schreiben, sprechen, dialog), `pruefliste`, `videos`.
- Lösungsmuster: `(optional)`, `[a|b]`, `{name}`. Kurzformen (sam/si/je/smo/ste/su/se) am Satzanfang werden automatisch verworfen.
- Grammatik-HTML: Klassen `end m|f|n|v` (farbige Endungen), `slots`/`slot s1|s2|s3`, `box-regional`, `box-warn`, `opt`, `falsch-bsp`; Vorlese-Knopf: `<button class='laut' data-sag='…'>🔊</button>`.
- `test.html`: Stimmen-/Mikrofon-Test (Hörproben in `audio/proben/`).
- `erinnerung.ics`: täglicher Termin 15:00 Europe/Berlin.

## Audio & Bauen
- Stimme: `bs-BA-VesnaNeural` (edge-tts), normal + langsam (-35 %). Lana (iOS) klingt roboterhaft, nur Notlösung.
- **Nach jeder Inhaltsänderung:** `SSL_CERT_FILE=/root/.ccr/ca-bundle.crt python3 tools/bauen.py`
  → erzeugt fehlende Audios (`audio/v/`), `audio/index.json`, `dateien.json` und neue `VERSION` in `sw.js`.
  Cloud-Umgebung „kroatisch-app“ erlaubt `speech.platform.bing.com`.
- Vertont werden: Wörter, Beispiele, hr-Texte der Schritte, `data-sag` im HTML, Dialogzeilen und Lösungen (alle Varianten, wenn ≤ 8, sonst die erste je Muster).

## iPhone-Erkenntnisse
- Spracherkennung hr-HR geht in Safari, nicht im In-App-Browser; als Homescreen-App oft nicht. iOS liefert kein `isFinal` → Stopp bei allen Zielwörtern oder 1,5 s Stille.
- Service Worker liefert Audio mit 206-Teilantworten (Safari braucht Range).
- **Keine <audio>-Elemente!** Alle Töne laufen über Web Audio (js/stimme.js: `spielePuffer`, `vergleiche`). Grund: Nach Wiedergabe über <audio> liefert iOS-Spracherkennung stumm nichts mehr (WebKit 317741/321436, github.com/WebAudio/web-speech-api/issues/96). `navigator.audioSession` nicht umstellen. test.html nutzt noch <audio> (nur Testseite).
- Diktierfunktion schreibt Einzelwörter oft abweichend (lubav, Nemačka) → Nachsprechen vergleicht unscharf (Lautschlüssel lj→l, nj→n, ije/je→e, + Tippabstand) und zeigt „≈“ und das Gehörte; Knopf „Ich habe es richtig gesagt“.

## Inhaltsregeln
- Alltagsform zuerst, Standardform klein (`std`); beide zählen als richtig. Grammatik am Standard erklären.
- Fokus Herzegowina/Mostar, Split-Hinweise in `split`. Stadt Mostar: ijekavisch/ikavisch nicht belegt → `unsicher`.
- Unsichere Formen markieren (`unsicher` bzw. `pruefliste`), nicht raten. Männliche und weibliche Formen lehren.
- Jede Lektion nutzt nur bereits gelernte Wörter/Regeln. Fehler: erst Hinweis, Lösung beim 2. Versuch oder per Knopf.
- Videos nur mit per Websuche geprüften Links.
- Jedes kroatische Wort in Übungen mit deutscher Bedeutung zeigen (`de` auch bei hoeren/Diktat-Schritten) – Vokabeln lernen sich nebenbei.
- iOS: beim ersten Antippen `navigator.audioSession.type = "play-and-record"` (Web Audio sonst im Lautlos-Modus stumm).

## Nächste Schritte
1. Rückmeldung vom Handy-Test einarbeiten; Prüfliste (unsichere Formen) mit Muttersprachlerin klären und Lektionen anpassen.
2. Weitere Lektionen nur auf Nachfrage (Ideen: Zahlen, Familie, Akkusativ „Jednu kavu, molim“, Verben im Präsens).
