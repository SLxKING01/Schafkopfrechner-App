# Konzept: Watten-Modus im Stammtischrechner

Stand: 07.12.2026 · Status: Regeln geklärt, Layout der Zählansicht für die erste Version abgenommen (beide Varianten im Mockup, Datei `design/watten-zaehlansicht-mockup.html`) · Umsetzung erst nach Version 1.0

**Leitlinie des Nutzers:** „Ansich soll alles gleich aussehen wie beim Schafkopfen, blos das Eintragen eines Tisches ist ganz anders.“

Daraus folgt:
- **Lobby, Tischeinstellungen, Statistik, gemeinsame Tische, Abrechnung und Navigation** übernimmt Watten vom Schafkopf. Aussehen und Ablauf bleiben gleich.
- **Neu ist das Eintragen am Tisch:** die Eingabemaske, der Ablauf eines Spiels und einer Partie, welche Daten erfasst werden und wie daraus Punkte und Beträge werden. Darum geht es in diesem Konzept vor allem.
- Die übrigen Bereiche beschreibt das Konzept nur dort, wo Watten etwas anderes braucht, etwa zwei Teams gegeneinander statt Einzelspieler oder zusätzliche Datenfelder.

Die Startseite bleibt in 1.0 unverändert, Watten bleibt dort eine „bald verfügbar“-Karte. Dieses Konzept enthält keinen App-Code.

---

## 1. Regeln am Stammtisch (Entscheidungen des Nutzers)

| Thema | Entscheidung |
|---|---|
| Spieler | 4 Spieler, 2 gegen 2 |
| Paare | **wechseln nach jeder Partie**; die App **fragt nach jeder Partie**, wer mit wem spielt (kein automatisches Reihum) |
| Zielpunkte | **pro Tisch einstellbar** (z. B. 13 oder 15) |
| Zählweise | Punkte **pro Spiel**; die App zählt mit und erkennt das Partie-Ende |
| Eingabe | **Punkt-Tasten 2 / 3 / 4 / 5** in jeder Hälfte, dazu **Doppeltipp = direkt +2** |
| Bildschirm | **hochkant, durch einen senkrechten Strich geteilt**; üblich ist, dass **jedes Team selbst einträgt**, deshalb steht die gegnerische Hälfte **auf dem Kopf** (um 180° gedreht); als Variante stehen beide Hälften aufrecht, wenn einer für beide einträgt |
| Anzeige der Punkte | **wie auf dem Bierdeckel:** ein Mittelstrich, Punkte je Spiel Zeile für Zeile auf der Seite des Gewinners, die Zahlen der Gegenseite auf dem Kopf; keine groß hochgezählte Summe, der Stand steht nur klein beim Namen |
| Kreuz „streng“ | auf dem Papier ein Symbol für „ab hier streng spielen“; **nicht in der App** |
| Geld | **fester Betrag pro Partie × Faktor** (keine festen Zuschlagsbeträge) |
| Faktoren | **Schneider ×2**: die Verlierer haben 0 Punkte · **Retourschneider ×4**: ein Team ist gespannt, das andere hat in diesem Moment 0 Punkte, holt auf und gewinnt die Partie noch |
| Schneider an/aus | **einmal pro Tisch** beim Anlegen bzw. in den Tischeinstellungen festlegen: ob mit **Schneider** und ob mit **Retourschneider** gespielt wird; gilt für den ganzen Abend |
| Gespannt | ab **Ziel − 2** (11 bei 13, 13 bei 15); das gespannte Paar **darf nicht mehr bieten**; die App **zeigt das nur an und sperrt nichts** |
| Halbe Partie bei Abendende | kommt kaum vor; die App fragt: **Spielstand speichern oder verwerfen** |
| Strafpunkte | **nicht in der App**; eine Strafe wird als normales Spiel für den Gegner eingetragen |
| Kritische | haben keinen Einfluss auf Punkte oder Geld und werden nicht erfasst |

**Begriffe:** Ein **Spiel** ist eine ausgespielte Hand. Ohne Bieten ist sie 2 Punkte wert, nach Bieten 3, 4, 5 usw. Eine **Partie** besteht aus Spielen, bis ein Paar die Zielpunkte erreicht. **Erst die Partie bringt Geld.** **Gespannt** ist ein Paar kurz vor dem Ziel.

---

## 2. Kernstück: Eintragen am Tisch

### 2.1 Vergleich mit Schafkopf

| | Schafkopf heute | Watten |
|---|---|---|
| Was wird eingetragen? | eine Runde mit Spielart, Spieler, Partner, Gewinner, Zusätzen (Laufende, Schneider …) → sofort ein Betrag | ein **Spiel** = Team + Punkte; erst bei Partie-Ende entsteht ein Betrag |
| Häufigkeit | ca. alle 3–5 Minuten, mit mehreren Schritten im Sheet (`RoundEntrySheet`) | sehr oft, alle 1–2 Minuten, **ein Tipp** |
| Wer trägt ein? | eine Person für alle | beide Personen am Gerät, jede für ihr Team |
| Anzeige | Spielerliste mit Salden | Punkte je Spiel untereinander, Team gegen Team |

Deshalb bekommt Watten anstelle des `ActiveGameScreen` mit `RoundEntrySheet` eine **eigene Zählansicht**. Alles, was man von dort aus erreicht (Menü, Tisch bearbeiten, Abend beenden, Abrechnung, Verlauf), bleibt wie beim Schafkopf.

### 2.2 Eingabemaske: wie der Bierdeckel (hochkant, geteilt)

**Vorbild ist die Papier-Zählung am Stammtisch** (Foto vom 07.12.2026):
- Ein einziger senkrechter Strich, jedes Team schreibt auf seine Seite.
- Die Zahlen der Gegenseite stehen auf dem Kopf, weil das andere Team gegenüber sitzt und selbst schreibt.
- Es gibt keine Summe, nur die Punkte je Spiel.
- Auf dem Papier zeigt die Höhe die Reihenfolge, deshalb entstehen Lücken zwischen den Zahlen einer Seite. **Die App übernimmt diese Lücken nicht** (Entscheidung des Nutzers): Jede Seite listet ihre Spiele lückenlos.
- Ein Kreuz auf dem Mittelstrich heißt „ab hier wird streng gespielt“ (z. B. bekommt der Gegner auch beim Vergeben Punkte). Es ist nur eine Erinnerung, bedacht zu spielen. **Die App bildet das nicht ab.**

**Standard: Jedes Team trägt selbst ein.** Das Handy liegt hochkant zwischen den Teams, die an den beiden Enden sitzen.

```
┌──────────────────┬──────────────────┐
│  ( 2 )  ( 3 )  ( 4 )  ( 5 )         │  oberes Ende, um 180° gedreht:
│ Anna · Bernd 7 · Partie 3 · + ↶     │  Tasten über die ganze Breite
├────────┬─────────┴──────────────────┤
│   Ɛ    │        4                    │  jede Seite lückenlos:
│   ⅄    │        5                    │  unten rechts liest von oben nach unten,
│        │        3                    │  die Spalte oben links ist als Ganzes
│        │        3                    │  gedreht und liest für das obere Team
│        │                             │  ebenfalls von „oben“ nach „unten“
├────────┴─────────┬──────────────────┤
│ Carlo · Dora 15 · Partie 3 · + ↶    │  unteres Ende: schmale Zeile mit Name,
│  ( 2 )  ( 3 )  ( 4 )  ( 5 )         │  Stand, mehr, zurück; darunter Tasten
│                                     │  über die ganze Breite
└──────────────────┴──────────────────┘
```

**Variante: Einer trägt für beide ein** (abgenommen für die erste Version). Nichts ist gedreht, und alles liegt in Daumenreichweite unten:

```
┌──────────────────────────────────────┐
│ Partie 3        bis 13 · gespannt ab 11│
│ Anna · Bernd 7  │  Carlo · Dora 15    │  Namen, Stand, „gespannt“
│        4        │        4            │
│        3        │        5            │  lückenlose Spalten wie oben,
│                 │        3            │  beide aufrecht
│                 │        3            │
├──────────────────────────────────────┤
│          Wer hat gewonnen?            │
│  [ Anna · Bernd ]  [ Carlo · Dora ]   │  1. Team wählen
│   [ 2 ]  [ 3 ]  [ 4 ]  [ 5 ]          │  2. Punkte tippen (eine Reihe)
│   + mehr          ↶ letztes Spiel zurück│
└──────────────────────────────────────┘
```

- **Eine einzige Tastenreihe** 2 · 3 · 4 · 5 über die ganze Breite. Vorher wählt man das **Gewinnerteam**, entweder über die zwei Knöpfe darüber oder durch Antippen der Zahlenspalte des Teams.
- **Nach jedem Eintrag ist die Auswahl wieder leer**, damit nicht versehentlich zweimal für dasselbe Team gebucht wird. Wird eine Zahl ohne gewähltes Team getippt, bucht die App nichts und hebt „Wer hat gewonnen?“ hervor.
- **Doppeltipp auf eine Spalte = +2** für dieses Team, ohne vorherige Auswahl.
- **„letztes Spiel zurück“** nimmt das zuletzt eingetragene Spiel insgesamt zurück (es trägt ja nur eine Person ein).
- Das Partie-Ende erscheint einmal, aufrecht.

- **Jede Seite lückenlos:** Links und rechts vom goldenen Mittelstrich steht jeweils nur die Liste der eigenen Spiele, ohne Leerzeilen. Die Spalte des oberen Teams ist als Ganzes um 180° gedreht. Dadurch liest **jedes Team seine Zahlen in seiner Leserichtung von oben nach unten**, und das **neueste Spiel steht immer am nächsten beim eigenen Ende**. Werden es zu viele, rutschen die ältesten am Mittelstrich-Anfang heraus. Die Reihenfolge zwischen den Teams (wer wann gewonnen hat) zeigt die Ansicht nicht mehr; sie steht im Spielverlauf im Menü.
- **Keine Rahmen, keine Kästen:** Die Zahlen stehen frei auf dem Grün, ältere gedämpft, die neueste in Gold.
- **Jedes Team bedient an seinem Ende, Tasten über die ganze Breite:** Am oberen Ende (gedreht) und am unteren Ende liegt je eine Reihe **2 · 3 · 4 · 5 über die gesamte Bildschirmbreite**. Die Tasten sind dadurch groß (ca. 62 pt hoch) und gut zu treffen. Darüber steht eine schmale Zeile mit Name des Paars, Stand, „gespannt“ (sobald erreicht), Partie und Ziel sowie den Textknöpfen „mehr“ (6–10) und „zurück“.
- **Doppeltipp auf die eigene Seite des Mittelstrichs = +2.** In der Ansicht gibt es keinen Hinweistext dazu; erklärt wird er einmal beim ersten Öffnen.
- **„zurück“** nimmt das letzte Spiel des **eigenen** Teams zurück, damit kein Team versehentlich ein Spiel der Gegner löscht.
- Das **Partie-Ende** erscheint in der gespiegelten Ansicht **zweimal**: oben gedreht zum Lesen für das obere Team, unten aufrecht mit „Partie werten“ und „Zurücknehmen“. Die Abfrage „Wer spielt mit wem?“ erscheint einmal mittig, eine Person tippt für alle.
- Vorschlag: Die Zahlen am Mittelstrich stehen in einer **Handschrift-Schrift** (wie auf dem Bierdeckel). Alles andere nutzt die normale App-Schrift. Eine zusätzliche Schrift muss in Expo eingebunden werden (Expo-58-Doku zu `expo-font` prüfen).
- Die Tasten sind groß genug (mindestens `authControlSizes.touch`). Farben kommen aus dem bestehenden Theme.

### 2.3 Ablauf eines Spiels

1. Das Spiel wird ausgespielt. Wenn geboten wurde, wissen alle, wie viel es wert ist.
2. Ein Spieler des Gewinnerteams tippt in seiner Hälfte auf **2, 3, 4 oder 5**, bei hohen Geboten auf **„+“** und dann den Wert.
   - **Doppeltipp auf die eigene Seite des Mittelstrichs** bucht direkt **+2** (entschieden). Auf den Tasten selbst gibt es keinen Doppeltipp, damit einzelne Tipps nicht verzögert werden. Der Usability-Test (Abschnitt 5) prüft nur noch, ob die Fläche gut gefunden wird und ob es Fehlbuchungen gibt.
3. Die App bucht **sofort**, ohne Bestätigungsdialog:
   - Die Zahl erscheint am Ende der eigenen Liste (zum eigenen Ende hin), kurz in Gold hervorgehoben, dazu eine leichte Haptik (Doku zu `expo-haptics` für SDK 58 prüfen).
   - Mit „zurück“ an seinem Ende nimmt das Team sein letztes Spiel zurück.
4. Erreicht ein Paar die Marke „gespannt ab“ (Ziel − 2), steht bei seinen Tasten **„gespannt“** (darf nicht mehr bieten). Die App sperrt nichts: Die Tasten 3–5 bleiben bedienbar, weil das Gegnerpaar bieten darf und das gespannte Paar dann um mehr spielt. Einen Hinweis „Retourschneider möglich“ gibt es bewusst nicht. Der Retourschneider wird erst im Partie-Ende-Sheet angezeigt.
5. **Strafen:** Der Gegner bekommt die Punkte als normales Spiel. Es gibt keine eigene Taste.
6. Ältere Spiele lassen sich über **Verlauf** im Menü ändern oder löschen, genau wie Runden beim Schafkopf.

Solange der Zählbildschirm offen ist, bleibt das Display an (Keep-Awake), weil das Handy lange auf dem Tisch liegt. Dazu die Doku zu `expo-keep-awake` für SDK 58 prüfen.

### 2.4 Ablauf einer Partie

1. **Paarung festlegen** (vor jeder Partie, auch vor der ersten): Die App fragt „Wer spielt mit wem?“ und zeigt die drei möglichen Paarungen bei 4 Spielern als große Knöpfe, z. B. **Anna+Bernd gegen Carlo+Dora**, **Anna+Carlo gegen Bernd+Dora**, **Anna+Dora gegen Bernd+Carlo**. Ein Tipp genügt. Die App wählt nichts automatisch vor.
2. **Spiele eintragen** wie in 2.3.
3. **Partie-Ende:** Sobald ein Paar die Zielpunkte erreicht oder überschreitet, öffnet sich ein Sheet im bekannten `InteractionSheet`-Stil:
   - Gewinner-Paar und Endstand, z. B. **13 : 9**
   - automatisch erkannter Faktor: **Schneider ×2** oder **Retourschneider ×4**, nur wenn am Tisch eingeschaltet (siehe 3.3)
   - Betrag je Verlierer und je Gewinner
   - Knöpfe: **„Partie werten“** (Hauptaktion) und **„Letztes Spiel zurücknehmen“** (falls man sich vertippt hat)
4. Mit **„Partie werten“** wird die Partie als Geld-Runde gebucht (siehe 3.3). Der Verlauf und die Salden aktualisieren sich wie nach einer Schafkopf-Runde.
5. **Neue Paarung:** Die App fragt wie in Schritt 1, wer jetzt mit wem spielt. Dann beginnt die nächste Partie bei 0 : 0.
6. **Abend beenden** führt wie beim Schafkopf in die Abrechnung. Läuft noch eine halbe Partie (kommt kaum vor), fragt die App: „Laufende Partie 9 : 7 – **Spielstand speichern** oder **verwerfen**?“ (entschieden, F4).
   - **Speichern:** Der Abend wird nicht beendet. Der Tisch bleibt mit dem Spielstand geparkt, wie ein geparkter Schafkopf-Tisch, und kann später weitergespielt werden.
   - **Verwerfen:** Die halbe Partie bringt kein Geld, bleibt aber im Verlauf sichtbar. Danach folgt die Abrechnung der gewerteten Partien.

---

## 3. Erfasste Daten und Berechnung

### 3.1 Was erfasst wird

| Ebene | Daten | Wann |
|---|---|---|
| **Spiel** | ID, Team (0/1), Punkte (2, 3, 4 …), Zeitpunkt, wer getippt hat (Konto oder lokal), ggf. gelöscht am | jeder Tipp |
| **Partie** | ID, Nummer, Paarung (2×2 Spieler-IDs), Liste der Spiele, gewertet am, Verweis auf die Geld-Runde | Partie-Beginn bzw. Partie-Ende |
| **Geld-Runde** | eine normale `GameRound` mit `gameType: 'watten'`: 2 Gewinner, 2 Verlierer, Betrag, Endstand, Faktor, Einstellungen zum Zeitpunkt | bei „Partie werten“ |

### 3.2 Von Spielen zu Punkten

- **Punktestand eines Paars** = Summe der Punkte seiner nicht gelöschten Spiele in der laufenden Partie.
- **Gespannt**, wenn der Punktestand ≥ „gespannt ab“ ist: **Ziel − 2**, also 11 bei 13 und 13 bei 15 (entschieden).
- **Gespannt gegen 0:** Die App merkt sich, ob es in der Partie einen Moment gab, in dem ein Paar gespannt war und das andere 0 Punkte hatte. Das lässt sich jederzeit aus der Reihenfolge der Spiele berechnen, es braucht also kein eigenes Feld.
- **Partie-Ende**, sobald ein Paar die Zielpunkte erreicht. Mehr Punkte als nötig werden angezeigt, ändern aber nichts.

### 3.3 Von der Partie zum Betrag

Es gibt nur **Faktoren** auf den Grundbetrag, keine festen Zuschlagsbeträge (entschieden).

```
Grundbetrag         = Betrag pro Partie (Tischeinstellung), je Verlierer
Schneider ×2        = Schneider am Tisch an UND Verliererpaar hat bei Partie-Ende 0 Punkte
Retourschneider ×4  = Retourschneider am Tisch an UND das Verliererpaar war gespannt,
                      als das Gewinnerpaar 0 Punkte hatte (Gewinner hat aus 0 aufgeholt)
sonst               = Faktor ×1
Betrag je Verlierer = Grundbetrag × Faktor
Jeder Verlierer zahlt den Betrag, jeder Gewinner erhält ihn.
```

**Beispiele** (Partie bis 13, Betrag 0,50 €):
- 13 : 9 → ×1 → Anna und Bernd zahlen je 0,50 €.
- 13 : 0 → Schneider ×2 → je 1,00 €.
- Carlo und Dora stehen bei 11 : 0 (gespannt, Anna und Bernd haben 0), dann gewinnen Anna und Bernd noch 13 : 11 → Retourschneider ×4 → Carlo und Dora zahlen je 2,00 €.
- Wie oben, aber Retourschneider ist am Tisch ausgeschaltet → ×1 → je 0,50 €.

Beide Fälle schließen sich aus: Beim Retourschneider hat das Verliererpaar mindestens „gespannt ab“ Punkte, also nie 0. Schneider und Retourschneider werden **einmal pro Tisch** ein- oder ausgeschaltet (Standard: beide an). Die Faktoren ×2 und ×4 sind zusätzlich als Tischeinstellung änderbar, damit andere Stammtische andere Werte nehmen können.

Gebucht wird eine **normale Runde**. Dadurch rechnen Salden, Abrechnung, Zwischenzahlungen, PayPal.me und Archiv ohne Sonderfall weiter. In `calculateRoundBalances` (`utils/accounting.ts`) ist noch zu prüfen, ob `amount` bei zwei Gewinnern und zwei Verlierern genau „je Spieler“ verteilt wird. Falls nicht, wird die Partie als `customAmounts` gebucht. Diese Buchungsart gibt es schon, und sie ist eindeutig.

### 3.4 Datenfelder (Entwurf; TypeScript dient nur der Beschreibung)

```ts
// GameTable, optional:
mode?: 'schafkopf' | 'watten';     // fehlt = 'schafkopf' (alle bestehenden Tische)
watten?: {
  current?: WattenPartie;          // laufende Partie
  partien: WattenPartie[];         // gewertete Partien, für Verlauf und Statistik
};

type WattenPartie = {
  id: string; number: number;
  teams: [[string, string], [string, string]];
  hands: { id: string; team: 0 | 1; points: number; createdAt: string;
           actor: RoundHistoryActor; deletedAt?: string }[];
  finishedAt?: string; roundId?: string;
  discardedAt?: string;            // halbe Partie beim Abendende verworfen (F4)
};

// TableSettings, optional:
watten?: {
  targetPoints: number;            // 13, 15, …
  tensionAt: number;               // gespannt ab, Standard target − 2
  stakePerLoser: number;           // € je Verlierer und Partie
  schneider: TableSettingEntry;        // enabled (Standard an), value 2, mode 'multiplier'
  retourSchneider: TableSettingEntry;  // enabled (Standard an), value 4, mode 'multiplier'
};

// GameType bekommt 'watten'; GameRound optional:
wattenResult?: { partieId: string; score: [number, number];
                 factor: 1 | number; reason?: 'schneider' | 'retourSchneider';
                 target: number };
```

- Alle Felder sind **optional**. Der Speicherschlüssel und `schemaVersion: 1` bleiben, alte Daten bleiben gültig.
- `validateGameState.ts` muss die neuen Felder prüfen.
- **Supabase:** Es ist keine neue Tabelle nötig. `game_states.payload` und `sk_live_tables.payload` sind JSON. Die Serverprüfung von `rounds[]` (`tableId`, Rundenidentität) gilt für Partie-Runden genauso.

---

## 4. Was in den übernommenen Bereichen anders ist

Aussehen und Ablauf bleiben wie beim Schafkopf. Nötig sind nur diese Unterschiede:

| Bereich | Bleibt gleich | Anders bei Watten |
|---|---|---|
| **Startseite** | – | Nach 1.0 wird die Watten-Karte aktiv und führt in dieselben Tabs. |
| **Lobby** | Tischkarten, Favoriten, Parken, Umbenennen, Verlassen, max. 5 laufende Tische | Am Tisch steht „Watten“, und die Karte zeigt den Partie-Stand statt der Zahl der Spiele. Ein Tipp öffnet die Zählansicht statt `ActiveGame`. |
| **Tisch anlegen** | Name, Spieler mit/ohne Konto, Freunde, Vorlage | Genau **4 Spieler**. Danach fragt die App nach der ersten Paarung. |
| **Tischeinstellungen** | Editor und Optik (`TableSettingsEditor`, eine Zeile je Eintrag) | Statt der Schafkopf-Spielarten und Zusätze: **Zielpunkte, gespannt ab, Betrag pro Partie, Schneider an/aus (×2), Retourschneider an/aus (×4)**. Diese Zeilen erscheinen auch beim Tisch-Anlegen, weil dort festgelegt wird, ob mit Schneider und Retourschneider gespielt wird. Das schon vorhandene `TableSettings.games` wird für Watten mit Standardwerten gefüllt und bleibt unbenutzt. |
| **Verlauf / Rückgängig** | Ansicht und Ereignis-Prinzip (`roundHistory`) | Zwei Ebenen: Spiele innerhalb der laufenden Partie und gewertete Partien. |
| **Abrechnung** | komplett (`SettlementScreen`, Teilen, PayPal.me, Zwischenzahlungen) | Keine Unterschiede, weil die Partien normale Runden sind. |
| **Statistik** | Ansichten, Zeiträume, persönliche Bilanz | Statt Spielarten und Positionen: **Partien gewonnen/verloren, Siegquote mit jedem Partner** (wegen des Paarwechsels), Spiele mit Gebot, Schneider- und Retourschneider-Partien. Die Schafkopf-Statistik ignoriert Runden mit `gameType: 'watten'`. |
| **Gemeinsame Tische** | Einladung, Rollen, Echtzeit, Versionsvergleich | Spiele haben eigene IDs. Ein gelöschtes Spiel wird mitsynchronisiert. Leser sehen die geteilte Ansicht ohne Tasten. **Mehrere Handys tragen nur online ein, offline trägt nur ein Handy ein** (Regel und Umsetzung in 4.1). |
| **Ältere App-Versionen** | – | Sie müssen Tische mit unbekanntem `mode` ausblenden statt sie als Schafkopf zu öffnen. Das sollte möglichst schon in 1.x kommen (Paket 0). |

### 4.1 Gemeinsamer Tisch: online mit mehreren Handys, offline mit einem (F6)

**Regel (Entscheidung des Nutzers):** „entweder man trägt von 2 Handys ein, muss aber dann online sein, offline eintragen geht nur auf einem Handy“.
- Am gemeinsamen Tisch dürfen mehrere Handys eintragen, **solange sie online sind**.
- **Offline trägt nur ein einziges Handy ein.**
- Deshalb kann es keine Spiele geben, die zu spät eintreffen.

**So macht es der Schafkopf heute** (`services/shared/sharedTables.ts`, `services/shared/mergeSharedRounds.ts`, `hooks/useCloudSync.ts`):
- Jede Änderung am gemeinsamen Tisch geht über `sk_live_command` mit Versionsvergleich. Ohne Antwort vom Server (offline oder nach 15 s Timeout) kommt die Meldung `SHARED_TABLE_OFFLINE`: „Keine Internetverbindung. Gemeinsame Tische brauchen Internet zum Speichern. Deine Eingaben bleiben auf dem Gerät erhalten …“
- Offline ist das Eintragen **nicht gesperrt**. Die Runde wird lokal gespeichert und später nachgeschickt. `mergeSharedRounds` hängt neue Runden an den Serverstand an. Passt der Stand nicht zusammen, bricht das Zusammenführen ab (`null`), und es gibt einen Konflikt.
- Beim Schafkopf ist das vertretbar, weil Runden seltener kommen und unabhängig voneinander sind. Beim Watten hängt jedes Spiel am Partie-Stand: Ein nachgeschicktes Spiel könnte in einer Partie landen, die ein anderes Handy schon gewertet hat. Watten übernimmt deshalb den Versionsvergleich und die Meldung, **aber nicht das freie Offline-Eintragen**.

**Umsetzung bei Watten:**
1. **Online:** Jeder Tipp wird sofort über `sk_live_command` geschrieben, mit der Version als Vergleichswert. Hat ein anderes Handy inzwischen geschrieben (Versionskonflikt), lädt die App den neuen Stand und wendet den Tipp erneut an, **aber nur, wenn die Partie noch dieselbe ist**. Wurde die Partie inzwischen gewertet, wird der Tipp nicht gebucht. Es erscheint der Hinweis: „Die Partie wurde gerade auf einem anderen Handy gewertet. Dein Spiel wurde nicht eingetragen.“
2. **Offline am gemeinsamen Tisch:** Die Punkt-Tasten und der Doppeltipp sind **gesperrt**, mit einem Hinweis in der Kopfzeile: „Keine Verbindung. Am gemeinsamen Tisch kann nur mit Internet eingetragen werden.“ Darunter steht der Knopf **„Ohne Internet auf diesem Handy weiterzählen“** mit einer Bestätigung: „Nur ein Handy darf jetzt eintragen. Die anderen tragen nichts ein, bis die Verbindung zurück ist.“
3. **Nach dem Weiterzählen offline:** Dieses Handy zählt lokal weiter und markiert sich als alleiniges Eintrage-Handy. Die anderen Handys sind offline sowieso gesperrt (Punkt 2). Kommt die Verbindung zurück, schickt das Handy seine Spiele nach. Hat in der Zwischenzeit doch ein zweites Handy dasselbe getan (Regel gebrochen), greift der Konflikt-Abbruch wie heute beim Schafkopf: Beide Stände bleiben erhalten, und die App zeigt einen Hinweis zur Klärung.
4. **Ein Handy in der Mitte** (der Normalfall) oder ein **lokaler Tisch** ohne Freigabe: Hier gibt es keine Sperre. Das Eintragen geht immer, auch offline.

Ob die Verbindung da ist, erkennt die App am Ergebnis der Schreibbefehle und der Echtzeit-Verbindung (`useRealtimeTable`). Eine zusätzliche Netzwerk-Bibliothek ist nicht nötig. Falls doch eine gebraucht wird, vorher die Expo-58-Doku prüfen.

Wo Schafkopf im Code fest eingebaut ist und Watten **nicht** mitbenutzt: `dealerOrder.ts` (4–5 Spieler, Geber setzt aus), `roundTariff.ts`, `repriceRounds.ts`, `stockRules.ts`, `sauspielSelection.ts`, `RoundEntrySheet.tsx`, `QuickRound` und Widget.

---

## 5. Usability-Test

Ein echter Stammtischabend mit 4 Leuten an einem Gerät:
1. Wird die gespiegelte Ansicht verstanden, und trägt jedes Team zuverlässig in seiner Hälfte ein? Wird die Variante „einer für beide“ gefunden?
2. Doppeltipp +2 (ist eingebaut): Wird er gefunden, nutzen die Leute ihn oder die Taste [2], und wie oft wird falsch gebucht?
3. Wird „Rückgängig“ gefunden?
4. Wird „gespannt“ bemerkt?
5. Wird der Paarwechsel nach der Partie verstanden?

Messgrößen: Fehlbuchungen pro Partie, Rückfragen und Zeit pro Eintrag.

---

## 6. Entscheidungen und offene Fragen

### 6.1 Entschieden

| Nr. | Frage | Entscheidung |
|---|---|---|
| F1 | Ab wann ist ein Paar gespannt? | Ab Ziel − 2 (11 bei 13, 13 bei 15), pro Tisch änderbar |
| F2 | Soll die App beim gespannten Paar etwas sperren? | Nein, sie zeigt es nur an |
| F3 | Zuschläge? | Nur Faktoren: Schneider (Verlierer 0 Punkte) ×2; Retourschneider (aus 0 gegen ein gespanntes Team aufgeholt und gewonnen) ×4 |
| R1 | Was ist ein Retourschneider? | Aufholen aus 0: Das Team mit 0 Punkten gewinnt noch gegen das gespannte Team |
| F8 | Wann wird Schneider/Retourschneider festgelegt? | Einmal pro Tisch, beim Anlegen bzw. in den Tischeinstellungen |
| F4 | Halbe Partie beim Abendende? | Kommt kaum vor; die App fragt „Spielstand speichern oder verwerfen?“ |
| F5 | Wie wechseln die Paare? | Nicht automatisch: Die App fragt nach jeder Partie, wer mit wem spielt |
| F6 | Zwei Handys am gemeinsamen Tisch? | Mehrere Handys tragen nur online ein, offline nur ein Handy; damit gibt es keine verspäteten Spiele (siehe 4.1) |
| F7 | Doppeltipp +2? | Ja, kommt rein (auf der freien Fläche der Hälfte) |

### 6.2 Noch offen

Zurzeit keine fachlichen Fragen mehr offen.

Nicht in der ersten Version: Watten zu dritt oder mit 5–6 Spielern, Kritische und Ansagen, ein Strafpunkt-Katalog, Schnellrunde und Widget, Querformat.

---

## 7. Umsetzung in Paketen bzw. PRs

| # | Paket | Inhalt |
|---|---|---|
| 0 | **Vorwärts-Schutz** (möglichst in 1.x) | `mode` in Validierung und Lobby: Unbekannte Tische werden ausgeblendet, nicht beschädigt. |
| 1 | **Datenmodell & Rechenlogik** | Felder aus 3.4, Validierung, reine Funktionen für Punktestand, gespannt, Partie-Ende, Schneider ×2 und Retourschneider ×4 (je nach Tischeinstellung), Betrag, die drei möglichen Paarungen und Buchung als Runde; viele Unit-Tests |
| 2 | **Zählansicht** | Eingabemaske wie der Bierdeckel (je Seite lückenlose Liste, obere Seite gedreht; Variante „einer für beide“ mit Teamwahl und einer Tastenreihe), Tasten, Doppeltipp +2, Rückgängig je Team, Partie-Ende-Sheet, Abfrage der Paarung, Speichern/Verwerfen der halben Partie, Keep-Awake, Haptik; erst nur mit lokalen Tischen |
| 3 | **Anbindung an Bestehendes** | Tisch anlegen mit 4 Spielern, Watten-Zeilen im Einstellungs-Editor, Kennzeichen in der Lobby, Verlauf, Abend beenden → Abrechnung, Startseiten-Karte aktiv |
| 4 | **Usability-Test & Feinschliff** | Test nach Abschnitt 5, Feinschliff am Doppeltipp |
| 5 | **Gemeinsame Tische** | Spiele online sofort schreiben (Versionskonflikt, Partie-Prüfung), Offline-Sperre mit Hinweis, „ohne Internet auf diesem Handy weiterzählen“ und Nachschicken, Lösch-Sync, Leser-Ansicht |
| 6 | **Statistik** | Watten-Kennzahlen in den bestehenden Statistik-Ansichten, Filter in der Schafkopf-Statistik |

Reihenfolge: 0 → 1 → 2 → 3 → 4 → 5 → 6. Die Pakete 1 und 2 sind das Kernstück. Ab Paket 3 werden vor allem bestehende Bildschirme angebunden.
