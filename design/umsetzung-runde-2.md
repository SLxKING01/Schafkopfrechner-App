# Umsetzung Abnahme-Runde 2 (Plan, 21.12.2026)

Grundlage: `design/abnahme-runde-2.md` und die Mockups in `design/`.
Jedes Paket ist ein eigener Branch und ein eigener PR. Es wird erst begonnen, wenn du zustimmst.
Jedes Paket wird mit `npm test` und `npm run lint` geprüft und in der Web-Vorschau mit Konto A gezeigt.
Der native iOS/Android-Build kommt gebündelt erst nach allen Paketen, weil das EAS-Kontingent knapp ist.

## Reihenfolge

```
Paket 1 (Tisch-Logik)  →  Paket 2 (Tische-Seiten)
                       →  Paket 3, 4, 5 sind unabhängig voneinander und können danach in beliebiger Reihenfolge kommen
```

## Paket 1 · Tisch-Logik und Löschen

Dieses Paket bringt kaum sichtbare Änderungen, aber alles Weitere baut darauf auf.

- Limit je Spiel 5 statt 5 über beide Spiele (`src/utils/runningTables.ts`, Dashboard, Neuer Tisch).
- Fehler beheben: Das Watten-Dashboard zeigt den gemeinsamen Watten-Tisch nicht.
- Tische mit nur offenen Zahlungen bekommen einen eigenen Status „Offen“, die Grundlage für den Umschalter in Tische D2.
- **Tische löschen:**
  - Eigene Tische lassen sich immer löschen, auch laufende und solche ohne Abrechnung, nach einer Rückfrage.
  - Gemeinsame Tische löscht nur der Ersteller, und zwar für alle. Alle anderen können weiter nur verlassen.
  - Dafür ist eine neue Supabase-Funktion nötig, die nur der Ersteller aufrufen darf, und damit eine Migration. Die wird erst nach deinem OK auf die Datenbank gespielt.
- Tests für Zählung, Status und Löschen.

## Paket 2 · Tische, Dashboard, Neuer Tisch, Standard-Regeln

- **Dashboard C:**
  - Kompakte Bilanz-Karte.
  - „Laufende Tische · N“ mit höchstens zwei Zeilen und „N weitere“.
  - Goldener Knopf „＋ Neuer Tisch“.
  - Darunter die Abrechnungen.
- **Tische D2:**
  - Einladungen und Abrechnungen als Symbole oben. Das Zahnrad fällt weg.
  - Umschalter „Laufend · Offen · Fertig“.
  - Schlanke Zeilen in einem Kasten.
  - Das Plus bleibt unten rechts, die Liste bekommt unten genug Abstand.
  - Löschen kommt in die Wisch-Aktion.
- **Neuer Tisch C:** Die Sperrseite „Schon 5 Tische offen“ zeigt nur Tische des gewählten Spiels, jeweils mit „Abschließen“. Danach geht es direkt ins Formular.
- **Standard-Regeln B kurz:**
  - Kurzer Titel.
  - Feste Leiste „Abbrechen · Speichern“.
  - Umrandeter Knopf „Auf App-Standard zurücksetzen“.
  - Die Seite wird nur noch vom Profil aus geöffnet (siehe Paket 5).
- Mitnehmen:
  - Der gesperrte „Tisch starten“ sieht nicht mehr aktiv aus.
  - Abschnitte überlappen beim Einblenden nicht mehr.
  - Es bleibt keine leere Überschrift „Letzte Tische“ stehen.

## Paket 3 · Spielen

- **Laufendes Spiel C:**
  - Die Zeile „Spieler antippen = Spiel eintragen“.
  - Infokasten und „Spieltag abschließen“ ins ⋯-Menü.
  - Cloud-Konflikt als goldener Punkt am Titel.
  - Unten nur Leger, Turbo und Faktor.
  - Das rote ✕ und der Verlauf bleiben.
- **Watten C2:**
  - Name und Stand groß über den eigenen Tasten.
  - Bierdeckel-Spalten zu jedem Team gedreht, mit Zwischenständen von oben.
  - „Partie 1“ fällt weg.
  - Kurzer Hinweis beim ersten Mal.
- **Watten D wählbar:** Die Ansicht mit großem Spielstand lässt sich im ⋯-Menü umschalten und wird gemerkt.

## Paket 4 · Abrechnung und Statistik

- **Abrechnung B:**
  - Schlanke Liste zum Abhaken.
  - Erledigte Zahlungen grau und durchgestrichen, ein erneuter Tipp macht es rückgängig.
  - „Aktuellen Tisch öffnen“ fällt weg.
  - Unten fest „Abrechnung teilen“ und „Zur Tischübersicht“.
- **Statistik C:**
  - Spielarten als Balken.
  - Diagramm in der App-Schrift.
  - Minus-Werte rot.
  - „Ohne Stock und Zahlungen“ fällt weg.
  - Filter „Mein Spiel“ prüfen.
- **Statistik-Details C:**
  - Rolle und Farben als Balken. Es ist derselbe Balken-Baustein wie in der Statistik, auch für „Nach Spielposition“.
  - „Letzte 30 Tage“ unter dem Titel.
  - „−1,80 €“ ohne Lücke.
  - „Re auf Kontra“ statt „Davon Re“.

## Paket 5 · Profil und Freunde

- **Profil B:**
  - Zwei Listen ohne Untertitel.
  - App-Schrift statt der gestauchten.
  - Neue Zeile „Standard-Regeln“ für das gewählte Spiel.
  - Freunde zeigen die Zahl offener Anfragen, PayPal.Me zeigt „gesetzt“ oder „fehlt“.
- **Profil bearbeiten C:**
  - Bild über ein Blatt mit Foto, Tier und Farbe. Die Farben erscheinen nur beim Tier.
  - Felder ohne Symbole.
- **Freunde B:**
  - Kompakte Code-Karte mit einem „Teilen“. Antippen des Codes kopiert ihn.
  - Zahl bei Anfragen.
  - Die Überschrift „Deine Freunde“ fällt weg.
- **Mitnehmen:**
  - Die weiße Scrollleiste im Web verschwindet überall.
  - Die Tab-Leiste wird beim Scrollen nicht mehr schmal.
  - Beim Wechsel der Tab-Leiste stehen keine doppelten Beschriftungen mehr.

## Geklärt (21.12.)

1. **Löschen und Statistik:** Die Spiele eines gelöschten Tisches verschwinden ganz, auch aus der Statistik. Die Rückfrage sagt das vorher.
2. **Statistik mit nur einem Spieltag:** Die Kurve erscheint erst ab dem 2. Spieltag. Bis dahin gibt es keinen Besten oder Schlechtesten Tag, nur Ø je Spiel und den letzten Spieltag.
3. **Profil bearbeiten:** Ohne Änderung steht unten „Keine Änderungen“. Nach einer Änderung wird daraus das goldene „Speichern“.
