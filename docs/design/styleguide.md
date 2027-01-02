# Styleguide

Stand: 22.12.2026 (nach Abnahme-Runde 2). Quelle der Wahrheit ist der Code in `src/theme/`. Dieses Dokument beschreibt ihn; weicht es ab, gilt der Code.

## Grundsätze

- **Ein Design:** dunkles Grün mit Gold („Kartentisch“). Ein helles Theme gibt es nicht mehr.
- **Nur Tokens:** Farben, Schriftgrößen, Abstände, Rundungen, Schatten und Icon-Größen kommen aus `src/theme/`. Keine Zahlen oder Hex-Werte direkt in Screens.
- **Ein Einstieg:** `import { authColors, authSpacing, … } from '../theme'` (bzw. `src/theme/index.ts`).
- **Basis-Komponenten zuerst:** `AppText`, `AppButton`, `AppCard`, `AppSection`, `AppIcon`, `PageHeader`, `InteractionSheet` (in `src/components/ui/`) sowie `GoldButton` und `AuthInput` (in `src/components/auth/`).

### Automatisch geprüft

`src/__tests__/designTokens.test.ts` lässt die Tests fehlschlagen, wenn

1. andere Icons als Lucide verwendet werden (`@expo/vector-icons`, `react-native-vector-icons`),
2. Lucide-Icons direkt als `<IconName />` gerendert werden statt über `AppIcon`,
3. irgendwo `fontSize: <Zahl>` steht statt eines Werts aus `authTypography`.
   Einzige verwendete Ausnahme: das Wasserzeichen (96) in `GameLobbyScreen.tsx`.

Farben und Abstände werden nicht vom Test erzwungen, gelten aber genauso. `node scripts/audit-design-system.cjs` zählt verbleibende Hex-Werte, feste Rundungen, Schatten und Abstände außerhalb der Skala.

## Gestaltungsregeln

Die App wird am Wirtshaustisch benutzt: mit einer Hand, nebenbei, oft spät am Abend. Neue und überarbeitete Screens werden gegen diese Regeln geprüft (nach den „Laws of UX“).

| Regel                                            | Was sie für uns heißt                                                                                                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nähe** (Law of Proximity)                      | Ein Hinweis steht direkt bei dem, was er erklärt. Ein Sperrgrund steht am gesperrten Button, nicht am Seitenanfang.                                                                                     |
| **Gemeinsame Fläche**                            | Was zusammengehört, liegt in derselben Karte oder Leiste. Was sich gegenseitig beeinflusst, steht nebeneinander.                                                                                        |
| **Hilfe am Ort der Handlung**                    | Niemand liest Anleitungen. Hilfe erscheint dort, wo gehandelt wird, und nur so lange, wie sie gebraucht wird.                                                                                           |
| **Wenig Last** (Cognitive Load)                  | Jeder Text und jedes Element muss etwas bringen. Hinweise ohne Aussage (z. B. „ausgeglichen“ bei 0 Spielen) entfallen.                                                                                  |
| **Ende zählt** (Peak-End Rule)                   | Die Abrechnung ist das Ende des Abends und muss klar, freundlich und fehlerfrei sein.                                                                                                                   |
| **Eine Hauptaktion**                             | Gold nur für die eine Hauptaktion eines Screens. Alles andere ist Rahmen-Button oder Textlink.                                                                                                          |
| **Gold heißt wichtig** (Von Restorff)            | Gold sticht nur heraus, wenn es selten ist: Hauptaktion und was gerade zählt (Geber, Faktor über 1×). Überschriften, Symbole, Status-Chips und Auswahlen ohne besonderen Anlass bleiben weiß oder grau. |
| **Einmal erklären** (Paradox of the Active User) | Versteckte Gesten werden einmal als Tipp mit ✕ erklärt und verschwinden nach der ersten Benutzung für immer, statt als Dauertext stehen zu bleiben.                                                     |
| **Großzügig lesen** (Postel's Law)               | Eingaben werden so angenommen, wie man sie tippt. Was die App daraus macht, steht direkt am Feld; was nicht geht, wird dort begründet statt nur mit grauem Button.                                      |
| **Gute Voreinstellungen**                        | Die meisten lassen Voreinstellungen stehen. Sie müssen zum üblichen Stammtisch passen (z. B. Wenz an, Varianten aus).                                                                                   |
| **App trägt die Komplexität**                    | Tarife, Stock, Leger und Faktoren rechnet die App. Der Spieler gibt nur ein, was am Tisch passiert ist.                                                                                                 |
| **Große Ziele, kurze Wege**                      | Tippflächen mindestens `authControlSizes.touch`. Häufige Aktionen im Daumenbereich, häufigste Option zuerst.                                                                                            |
| **Sofortige Antwort**                            | Eine eingetragene Runde erscheint sofort; der Abgleich läuft im Hintergrund.                                                                                                                            |
| **Spürbare Rückmeldung**                         | Jeder Button gibt beim Drücken sichtbar nach. Was sich durch eine Aktion ändert, leuchtet kurz auf.                                                                                                     |
| **Offenes bleibt sichtbar** (Zeigarnik)          | Unerledigtes (offene Zahlungen) steht konkret da, wo man ohnehin hinschaut: welcher Tisch, wie viel, was dich betrifft.                                                                                 |
| **Nähe zum Ziel zeigen** (Goal-Gradient)         | Wo etwas abgeschlossen werden soll, zeigt ein Fortschritt, wie weit es ist („1 von 3 bezahlt“).                                                                                                         |

### Festgelegte Muster

- **Hinweise zur Spielerliste** (Lobby) stehen unten in der Listenkarte (`dragTableEnd`), nicht frei darüber oder darunter.
- **Erster Schritt:** Ein Tisch mit vier aktiven Spielern und ohne Runde zeigt in der Liste „Erstes Spiel eintragen: Tippe auf den Spieler, der angesagt hat.“ (gestrichelter Goldrahmen). Er verschwindet mit der ersten Runde.
- **Gesten-Tipp:** Solange noch keine Runde läuft, steht unten in der Listenkarte einmalig „Tipp: Spieler gedrückt halten für Aktionen, am Griff ziehen zum Umsortieren.“ mit ✕. Er verschwindet für immer nach dem ersten Ziehen, dem ersten langen Drücken oder dem ✕; der Merker gilt pro Gerät (`useGestureTipStore`, `src/store/gestureTipStore.ts`). Weitere versteckte Gesten werden genauso erklärt.
- **Gold auf dem Tisch-Screen:** Gold tragen nur der Geber-Chip, der Gesamtfaktor ab 2×, der Punkt für Sicherungsprobleme am Titel und das Aufleuchten geänderter Beträge. Der Umschalter Spieler/Verlauf zeigt die Auswahl als dunkle Fläche (`tableCardElevated`) mit feinem Goldrand und goldener Schrift, die andere Seite grau. „Setzt aus“ und „Pausiert“ sind graue Chips, Sortier-Symbol und Faktor 1× grau, „Bezahlen & weiterspielen“ ist ein weißer Textlink mit Pfeil.
- **Betragsfelder:** Jeder Eurobetrag wird mit `parseAmountCents` (`src/utils/parseAmount.ts`) gelesen, nie mit eigenem `Number(…replace(',', '.'))`. Angenommen werden u. a. „2,5“, „2.50“, „2,50 €“, „1,-“, „1.234,50“ und „50 ct“; mehr als zwei Nachkommastellen und Unklares werden abgelehnt, nicht still gerundet. Unter dem Feld steht klein, was gespeichert wird („Wird gespeichert als 2,50 €“), oder rot der Grund, warum nicht („Höchstens 3,20 € – so viel ist noch offen.“). Rundet die App selbst (Tarife in 10-Cent-Schritten), sagt sie es beim Tippen.
- **Wert-Regler** (Tarife, Watten-Punkte, Faktoren, Betrag pro Partie): überall derselbe wie in `SettingRow` (`TableSettingsEditor`): links das Label (16 / 700), rechts ein 40 px hohes Feld (`valueBox`: dunkle Fläche, feiner Goldrand, Rundung 12) mit goldenem − und + (je 36 px breit, `hitSlop` 4) und dem Wert in der Mitte (15 / 700, tabellarische Ziffern). Beträge ändern sich um 10 Cent; ein Tipp auf den Betrag öffnet die Tastatur mit „Abbrechen“ / „Übernehmen“ und dem Rundungshinweis. Keine runden Einzel-Buttons und keine Erklärzeile unter dem Wert: Was gemeint ist, sagt das Label. Steht ein Regler allein und nicht in einer Einstellungsliste (z. B. „Betrag für nächste Partie:“ auf „Wer spielt mit wem?“), steht das Label mittig als Überschrift über der Kachel; die Kachel bleibt so breit wie in der Liste und steht zentriert darunter, mit 12 (`md`) Abstand zur Überschrift. Weicht ein Betrag vom Tischwert ab, steht er gold.
- **Laufendes Spiel:**
  - Nach der ersten Runde steht unten in der Listenkarte „Spieler antippen = Spiel eintragen“;
  - die untere Leiste zeigt nur drei Dinge: Zahl der Leger, Schalter „Turbo“ (Turbo Ramsch) und Gesamtfaktor;
  - „Spieltag abschließen“ liegt im Menü, nicht auf der Seite;
  - Cloud-Konflikt, fehlgeschlagener Abgleich und „noch nicht gesichert“ erscheinen nur als goldener Punkt (10 px) neben dem Tischnamen (`<SyncStatus dot />`). Antippen erklärt das Problem oder öffnet den Vergleich.
- **Watten zählen:**
  - Standard ist der **Bierdeckel** (`WattenColumn`): je Paar eine Spalte mit den Zwischenständen, ältester zuerst, der aktuelle Stand gold, die übrigen `textFaint` (`tally`, 40). Passt nicht alles hinein, fallen die ältesten weg;
  - der Schalter „Punkte aufsummieren“ im Menü und bei „Neuer Tisch“ (an, pro Gerät, `useWattenTipsStore`) wechselt die Spalten auf die Punkte je Spiel; das letzte Spiel ist dann gold, der Gesamtstand steht nur neben den Namen;
  - jedes Team trägt an seinem Ende selbst ein; die obere Hälfte ist um 180° gedreht, damit jedes Paar von seiner Seite liest;
  - der runde Pokal-Knopf neben dem Menü öffnet jederzeit den **Zwischenstand** als Blatt: das Blatt ist nur so hoch wie sein Inhalt. Je Paar eine Zeile: Platz im Kreis, beide Namen untereinander, die Siege als große Zahl, rechts das Geld „pro Spieler“. Haben die Paare gewechselt, steht jeder Spieler einzeln. Wer vorne im Plus liegt, trägt statt der Platzzahl den goldenen Pokal. Ohne gewertete Partie steht nur „Noch keine Partie gewertet“. Nach „Partie werten“ erscheint dieselbe Liste, statt „pro Spieler“ mit der letzten Änderung in Grün oder Rot;
  - der Zurück-Knopf jedes Teams ist ein runder Knopf in voller Tippgröße (`authControlSizes.touch`) mit Symbol `lg`; ohne eigenes Spiel ist er ausgegraut;
  - der Doppeltipp wird einmal erklärt: „2× tippen = 2 Punkte“ mit „OK“.
- **Umschalter mit Zahl** („Laufend 2 · Offen 1 · Fertig 4“ bei Tische): Es ist immer nur eine Gruppe zu sehen, zuerst die erste mit Inhalt. Leere Gruppen zeigen nur „Keine Tische“.
- **Tische:** jeder Tisch ist eine eigene schlanke Karte (`tableCard`, Rundung `md`, mindestens 64 px hoch) mit 12 px Abstand zur nächsten, nicht aneinandergestapelt in einem gemeinsamen Kasten. Einladungen und frühere Abrechnungen sind runde Symbole im Seitenkopf (Einladungen mit Zahl), das Plus schwebt unten rechts. Nach rechts wischen pinnt; nach links wischen zeigt „Als Vorlage“, „Umbenennen“ und „Löschen“ bzw. „Verlassen“.
- **Tisch löschen:** Eigene Tische lassen sich immer löschen, gemeinsame nur vom Ersteller (für alle); die anderen können verlassen. Vorher kommt immer eine Rückfrage.
- **Tisch lädt:** Während ein gemeinsamer Tisch geöffnet wird, dreht sich der Ladekreis in seiner Zeile an der Stelle von Betrag oder Pfeil, nicht über der ganzen Seite. Was schon auf dem Gerät liegt, öffnet sofort und gleicht im Hintergrund ab.
- **Limit erreicht:** Ab 5 offenen Tischen je Spiel zeigt „Neuer Tisch“ statt des Formulars „Schon 5 Tische offen“ (`TableLimitLock`) mit genau den Tischen dieses Spiels und je einer Aktion. Ist einer abgeschlossen, erscheint sofort das Formular.
- **Feste Fußleiste:** Lange Seiten mit einer Hauptaktion halten sie unten fest: „Abbrechen · Speichern“ (Standard-Regeln, Gold doppelt so breit), „Speichern“ (Profil bearbeiten), „Abrechnung teilen“ und „Zur Tischübersicht“ (Abrechnung). Ohne Änderung steht in „Profil bearbeiten“ statt des Buttons „Keine Änderungen“.
- **Gesperrter Gold-Button:** `GoldButton` mit `disabled` ist grau (`disabled`, Schrift `textFaint`), nie blasses Gold.
- **Leere Listen** zeigen keine Spaltenköpfe und keine Bedienhinweise, nur den leeren Zustand (`EmptyGameState`).
- **Dashboard:** von oben nach unten kompakte Bilanz-Karte (`DashboardTotals`: Gesamtbilanz groß links, Spiele und Quote klein rechts), Einladungen, „Laufende Tische · N“ mit höchstens zwei Zeilen und „N weitere anzeigen“, Gold-Button „Neuer Tisch“, Abrechnungen, letzte Tische. Abschnitte ohne Inhalt entfallen samt Überschrift.
- **Offene Abrechnungen im Dashboard:** Bei einem Tisch nennt die Zeile seinen Namen, „2 von 3 Zahlungen offen“ und zeigt denselben kleinen Fortschrittsbalken; bei mehreren Tischen „N Tische noch offen · M Zahlungen offen“. Angemeldete sehen zusätzlich ihren eigenen Betrag: grün „Du bekommst noch …“, rot „Du zahlst noch … an Name“ (Empfänger nur, wenn es genau einer ist). Gäste sehen keinen persönlichen Betrag.
- **Gast-Dashboard:** Der Link „Anmelden“ steht direkt unter dem Satz, der dazu auffordert (`DashboardTotals` → `captionAction`).
- **Abrechnung eines abgeschlossenen Tisches:**
  - oben die Sieger-Zeile („Clara gewinnt“ mit Pokal und „+1,30 €“, bei Gleichstand „… und … gewinnen“), entfällt ohne Gewinner. Zahl der Spiele und Spieler stehen im Seitenkopf;
  - Hauptaktion ist „Abrechnung teilen“ (`GoldButton`), darunter „Zur Tischübersicht“ als Textlink, beide in der festen Fußleiste;
  - darunter, solange noch etwas offen ist und es mindestens zwei Zahlungen gibt, der Fortschritt „1 von 3 bezahlt · noch 0,60 € offen“ mit einem Balkenstück pro Zahlung (erledigte grün). An gemeinsamen Tischen erst, wenn die Zahlungsstände geladen sind;
  - die Zahlungen sind eine schlanke Liste zum Abhaken (`SettlementCard`): Kreis, „Sepp → Toni“, Betrag. Bezahlte bleiben an ihrem Platz, grau mit Haken und durchgestrichenem Betrag; an eigenen Tischen macht ein zweiter Tipp auf den Kreis es rückgängig. Haben alle ein Konto, stehen die eigenen Zahlungen oben („Du zahlst Toni“);
  - sind alle Zahlungen bestätigt: grüner Block „Alles bezahlt“ statt des Fortschritts;
  - Endstände bleiben eingeklappt.
- **Zahlungs-Buttons** an gemeinsamen Tischen (in `SettlementCard`) haben volle Tippgröße (`authControlSizes.touch`), ebenso die Filter-Chips der Statistik und der Aufklapper „Verlauf (n)“ in „Meine Abrechnungen“.
- **Eindrücken beim Tippen:** Gold-, App-, Spielaktions- und Zahlungs-Buttons nutzen gemeinsam `usePressFeedback` (`src/hooks/usePressFeedback.ts`), siehe „Bewegung“. Neue Buttons verwenden den Hook, keine eigenen `pressed`-Stile. Listenzeilen (z. B. Spieler in der Lobby) werden beim Drücken nur dunkler, damit beim Ziehen nichts wackelt.
- **Aufleuchten nach einer Änderung:** Ändert sich ein „Offen“-Betrag in der Spielerliste der Lobby (Runde gespeichert, rückgängig gemacht oder von Mitspielern eingetragen), leuchtet er einmal kurz auf: gold im Plus, rot im Minus (`PulsingAmount` in `ActiveGameScreen`). Unveränderte Beträge bleiben ruhig.
- **Statistik-Balken** (`StatBar` in `src/components/statistics/`): derselbe Baustein für Spielarten, Rollen, Farben und Spielposition. Oben Name, kleine Zusatzangabe und Wert, darunter eine 6 px hohe Spur. `signed` wächst aus der Mitte (Gewinn grün nach rechts, Verlust rot nach links), `share` von links (Gewinnquote). Balken einer Gruppe teilen sich denselben Maßstab.
- **Bilanz-Kurve:** erst ab dem zweiten Spieltag, ebenso bester und schlechtester Tag. Beschriftung in Inter, Minus-Werte in `errorText`.
- **Profil:** zwei Listen ohne Untertitel (Konto, Hilfe). Der Zustand steht rechts in der Zeile: offene Anfragen als Zahl bei „Freunde“, „gesetzt“ oder „fehlt“ bei PayPal.Me. „Standard-Regeln“ gilt für das gewählte Spiel und wird nur von hier geöffnet.
- **Profilbild:** ein Tipp auf das Bild öffnet ein Sheet (`ProfilePictureSheet`) mit Foto, Tier oder ohne Bild. Farben erscheinen nur beim Tier. Formularfelder im Profil haben keine Symbole.
- **Freunde:** kompakte Code-Karte mit QR-Symbol und einem „Teilen“; ein Tipp auf den Code kopiert ihn, die Karte bestätigt mit „Kopiert“. Neue Anfragen stehen als Zahl am Reiter „Anfragen“. Seltene Aktionen liegen hinter ⋯.
- **Tab-Leiste:** schwebende Pille (`FloatingTabBar` in `src/navigation/`) mit 16 px Abstand zu den Rändern, höchstens 480 px breit, 64 px hoch, halbtransparent mit Unschärfe, feinem Goldrand (`borderGold`) und Schatten. Der aktive Tab ist gold und hat `selectedSurface` als Hintergrund; dieser Hintergrund gleitet beim Tab-Wechsel zum neuen Tab, Symbol- und Schriftfarbe blenden mit, und das neue Symbol hüpft einmal kurz. Die Seiten selbst wechseln mit `animation: 'shift'`. Sie bleibt beim Scrollen immer gleich groß, mit Symbol und Name. Inhalte lassen unten mindestens 120 px frei.
- **Sheets von unten** haben oben einen Griff und schließen beim Wischen nach unten: `InteractionSheet` von selbst, einfache Fenster in einem `Modal` (z. B. Regel-Infos in „Regeln & Tarife“) über `SwipeDownToClose` (`src/components/ui/`). Ab 80 px oder einem schnellen Wisch schließt es, sonst springt es zurück. Warnungen bleiben mittige Dialoge mit Bestätigung.

- **Ungespeicherte Runde schließen:** mittiger Dialog „Runde nicht gespeichert“ (Titel `subtitle`, Text `caption`). Genau ein Gold-Button: am gemeinsamen Tisch „Entwurf behalten“, darunter „Weiter bearbeiten“ als Rahmen-Button und „Entwurf verwerfen“ als roter Textlink; am eigenen Tisch „Weiter bearbeiten“ und der Textlink „Verwerfen und schließen“. Mockup: `design/eingabe-schliessen-mockup.html`.
- **Solo-Eingabe:** kein eigener Ansager-Block. Alleinspieler und Ergebnis werden in der Spielerliste gewählt, der Alleinspieler trägt dort den goldenen Hinweis „Alleinspieler“. Bei Partnerspielen (Sauspiel, Hochzeit, Kreuzbock) bleibt der Ansager-Block.

- **Sperrbildschirm** (laufender Tisch; iOS Live Activity `src/widgets/TableLiveActivity.tsx`, Android-Benachrichtigung `src/widgets/TableNotification.tsx`, Inhalt aus `lockScreenSummary`, gesteuert von `useLockScreenTable`):
  - erscheint, solange ein Tisch läuft, folgt jeder gespeicherten Runde und verschwindet, wenn der Abend endet oder der Tisch verlassen wird;
  - Karte `tableCard`, Rundung `sm` (16), Innenabstand 16 (iOS) bzw. 12 (Android); oben der Tischname (18 / 600) und rechts grau die Lage („Schafkopf · Spiel 12“, „Partie 3 · bis 15“);
  - **Schafkopf:** Kacheln `tableCardElevated` für „Geber“ und „Faktor“ (Label 11 grau, Wert 15 / 700 gold); den Faktor gibt es erst ab 2×. Rechts der eigene Betrag wie im Dashboard: grün „Du bekommst 3,40 €“, rot „Du zahlst 1,00 €“ (24 / 700), ohne Vorzeichen; bei 0 und an Tischen ohne eigenes Konto entfällt er. Darunter „Letzte Runde“ mit „Gewonnen · Sauspiel“ (grün), „Verloren · Sauspiel“ (rot) bzw. ohne eigenen Platz „Sepp und Toni · Sauspiel“ (weiß);
  - **Watten:** kein Betrag. Spielstand groß und weiß in der Mitte (24 / 700), links das andere Paar grau, rechts das eigene fett als „Du / Vroni“; ein erhöhter Einsatz steht gold hinter der Partie. Zwischen zwei Partien steht „Wer spielt mit wem?“;
  - **Dynamic Island:** kompakt links Spiel-Nr. bzw. Spielstand, rechts der eigene Betrag mit Vorzeichen (sonst der Geber gold), aufgeklappt dieselben Zeilen wie die Karte;
  - **Android eingeklappt** (ca. 64 dp): Tischname, darunter „Geber Sepp“ (gold, mit Faktor ab 2×) und der eigene Betrag in einer Zeile. Eine eigene Zeile mit dem App-Namen gibt es nicht; den Kopf der Benachrichtigung zeichnet das System;
  - **Ausnahmen von den Grundsätzen:** keine Icons (Lucide läuft dort nicht, SF Symbols bzw. Material-Icons wären ein Stilbruch) und Systemschrift statt Inter. Tokens kommen trotzdem aus `src/theme/`: Das Widget-Layout läuft in einer eigenen Umgebung ohne Imports, deshalb reist `lockScreenTheme` (`src/widgets/lockScreenTheme.ts`) mit den Props. Auf iOS zeichnet das System die Rundung der Karte, ein Goldrand ist dort nicht möglich.

- **Scrollleisten** sind im Web überall ausgeblendet, zentral über `hideWebScrollbars` (`src/lib/webScrollbars.ts`).

### Bewusst nicht so

- **Regeln & Tarife** bleiben bei „Neuer Tisch“ ausgeklappt und direkt einstellbar, keine Zusammenfassung mit „Anpassen“.
- **Die Startseite** (Modusauswahl) bleibt immer gleich: kein Hinweis auf laufende Tische und kein Einladungs-Badge.

## Farben (`authColors`, `src/theme/colors.ts`)

### Flächen

| Token             | Wert                       | Verwendung                            |
| ----------------- | -------------------------- | ------------------------------------- |
| `background`      | `#07110B`                  | Seitenhintergrund                     |
| `backgroundSoft`  | `#0A1710`                  | Leicht abgesetzte Bereiche            |
| `surface`         | `#0D1B13`                  | Karten                                |
| `surfaceElevated` | `rgba(13, 27, 19, 0.78)`   | Schwebende, halbtransparente Karten   |
| `selectedSurface` | `rgba(212, 175, 55, 0.22)` | Ausgewählter Zustand (Gold-Tönung)    |
| `overlay`         | `rgba(0, 0, 0, 0.6)`       | Abdunklung hinter Sheets und Dialogen |
| `dangerSurface`   | `#692B2C`                  | Fläche für destruktive Bestätigungen  |
| `disabled`        | `#34443A`                  | Deaktivierte Flächen                  |

**Tisch-Screens** (Lobby, laufendes Spiel, Tisch anlegen/bearbeiten):

| Token                 | Wert      |
| --------------------- | --------- |
| `tableBackground`     | `#0B1D16` |
| `tableBackgroundMid`  | `#10241C` |
| `tableBackgroundSoft` | `#163328` |
| `tableCard`           | `#1A2D24` |
| `tableCardElevated`   | `#20372D` |

### Akzente

| Token           | Wert      | Verwendung                     |
| --------------- | --------- | ------------------------------ |
| `gold`          | `#D4AF37` | Primärfarbe, Hauptaktionen     |
| `goldHighlight` | `#F2C94C` | Hervorhebungen, Primär-Buttons |
| `onGold`        | `#17150B` | Text/Icons auf Gold            |
| `accentGreen`   | `#6BA36E` | Positive Werte, Gewinn         |
| `error`         | `#F87171` | Fehler, negative Werte         |
| `onDanger`      | `#07110B` | Text auf Fehlerfarbe           |

### Text

| Token            | Wert                        | Verwendung                    |
| ---------------- | --------------------------- | ----------------------------- |
| `textPrimary`    | `#F5F5F5`                   | Standardtext                  |
| `textSecondary`  | `#A1A1A1`                   | Nebentext, Captions           |
| `textMuted`      | `rgba(245, 245, 245, 0.62)` | Hinweise, sekundäre Zeilen    |
| `textMutedGreen` | `#A8B9AD`                   | Gedämpfter Text mit Grünstich |
| `textFaint`      | `rgba(245, 245, 245, 0.38)` | Platzhalter, inaktive Labels  |
| `errorText`      | `#FCA5A5`                   | Fehlermeldungen               |

### Rahmen, Eingaben, Bedienelemente

| Token              | Wert                        |
| ------------------ | --------------------------- |
| `borderSoft`       | `rgba(245, 245, 245, 0.08)` |
| `borderGold`       | `rgba(212, 175, 55, 0.42)`  |
| `listSeparator`    | `rgba(107, 163, 110, 0.25)` |
| `inputFill`        | `rgba(13, 27, 19, 0.72)`    |
| `inputBorder`      | `#536D57`                   |
| `inputFocused`     | `rgba(212, 175, 55, 0.72)`  |
| `control`          | `rgba(22, 51, 40, 0.8)`     |
| `controlMuted`     | `rgba(22, 51, 40, 0.72)`    |
| `controlBorder`    | `rgba(107, 163, 110, 0.2)`  |
| `controlSeparator` | `rgba(245, 245, 245, 0.15)` |
| `errorBackground`  | `rgba(127, 29, 29, 0.18)`   |
| `errorBorder`      | `rgba(248, 113, 113, 0.72)` |
| `shadow`           | `#000000`                   |
| `transparent`      | `transparent`               |

### Kartenfarben

| Token          | Wert      | Farbe    |
| -------------- | --------- | -------- |
| `suitEichel`   | `#C8944D` | Eichel   |
| `suitGras`     | `#6BA36E` | Gras     |
| `suitHerz`     | `#E0635C` | Herz     |
| `suitSchellen` | `#F2C94C` | Schellen |

Flächen und Rahmen der Farbauswahl: `suitSurface` (`rgba(16, 43, 32, 0.65)`), `suitBorder` (`rgba(107, 163, 110, 0.15)`).

Gezeichnete Spielkarten (Kartenfächer der Startseite): Fläche `cardFace` (`#F3EEE2`), Rang und Konturen `cardInk` (`#17150B`), Rand `cardBorder` (`rgba(23, 21, 11, 0.18)`), Innenrahmen `cardFrame` (`rgba(23, 21, 11, 0.14)`).

## Typografie (`src/theme/typography.ts`)

**Schrift:** Inter in sechs Schnitten (400 Regular bis 900 Black), geladen in `App.tsx`. `fontFamilyForWeight()` wählt zum `fontWeight` den passenden Schnitt; `AppText` erledigt das automatisch.

### Schriftgrößen (`authTypography`)

| Token      | Größe | Typische Verwendung                   |
| ---------- | ----: | ------------------------------------- |
| `tally`    |    40 | Zwischenstände in den Watten-Spalten  |
| `amount`   |    36 | Große Geldbeträge                     |
| `hero`     |    34 | Große Überschriften                   |
| `title`    |    28 | Seitentitel                           |
| `metric`   |    24 | Kennzahlen                            |
| `subtitle` |    20 | Zwischenüberschriften, Dialogtitel    |
| `subhead`  |    18 | Unterzeilen, Zähler                   |
| `button`   |    17 | Button-Text                           |
| `body`     |    16 | Fließtext, Eingabefelder              |
| `label`    |    15 | Labels                                |
| `caption`  |    13 | Hinweise, Beschriftungen              |
| `control`  |    12 | Segment-Regler, kleine Bedienelemente |
| `tiny`     |    11 | Sehr kleine Hinweise                  |
| `micro`    |    10 | Badges und Labels in kleinen Chips    |

### Textstile (`authTextStyles`, über `<AppText variant="…">`)

| Variante             | Größe | Gewicht | Besonderheit                   |
| -------------------- | ----: | ------- | ------------------------------ |
| `pageTitle`          |    28 | 600     | Zeilenhöhe 36, `textPrimary`   |
| `balanceHero`        |    48 | 600     | Tabellarische Ziffern          |
| `balanceHeroCompact` |    40 | 600     | Tabellarische Ziffern          |
| `amount`             |    36 | 800     | Tabellarische Ziffern          |
| `hero`               |    34 | 800     |                                |
| `title`              |    28 | 700     |                                |
| `metric`             |    24 | 700     | Tabellarische Ziffern          |
| `subtitle`           |    20 | 600     |                                |
| `subhead`            |    18 | 400     |                                |
| `counter`            |    18 | –       | Tabellarische Ziffern          |
| `button`             |    17 | 800     |                                |
| `body`               |    16 | –       | Standard von `AppText`         |
| `label`              |    15 | –       |                                |
| `caption`            |    13 | –       | Zeilenhöhe 18, `textSecondary` |
| `control`            |    12 | –       |                                |
| `tiny`               |    11 | –       | `textSecondary`                |

**Zahlen und Beträge** immer mit tabellarischen Ziffern (`fontVariant: ['tabular-nums']`), damit Spalten nicht springen. Systemweite Schriftvergrößerung wird nicht deaktiviert.

## Abstände und Größen (`src/theme/spacing.ts`)

### Abstände (`authSpacing`)

| Token    | Wert |
| -------- | ---: |
| `xs`     |    4 |
| `sm`     |    8 |
| `md`     |   12 |
| `lg`     |   16 |
| `lgPlus` |   20 |
| `xl`     |   24 |
| `xxl`    |   32 |
| `xxxl`   |   44 |

**Alle Abstände sind Vielfache von 4**, überall in der App: Innen- und Außenabstände, `gap`, Positionen. Sie kommen aus der Skala oben; 20 (`lgPlus`) und 44 (`xxxl`) nur dort, wo nichts anderes passt.

### Welcher Abstand wohin

| Stelle                                                    | Abstand        |
| --------------------------------------------------------- | -------------- |
| Seitenrand links und rechts                               | 16 (`lg`)      |
| Oben unter der Statusleiste (Overlays ohne Header)        | 48             |
| Zwischen Blöcken einer Seite (Kopf, Karte, Liste, Aktion) | 12 (`md`)      |
| Zwischen Abschnitten einer langen Seite                   | 24 (`xl`)      |
| Überschrift zu ihrem Inhalt, Buttons in einer Liste       | 8 (`sm`)       |
| Zeilen im Seitenkopf (Kicker, Titel, Unterzeile)          | 4 (`xs`)       |
| Innenabstand von Karten seitlich                          | 12 (`md`)      |
| Unten auf Seiten mit Tab-Leiste                           | mindestens 120 |

- Inhalte folgen direkt aufeinander. Die Fußaktionen eines Schritts (die Gold-Aktion oder Textlinks wie „Abend beenden“ und „Zur Tischübersicht“) stehen unten im Daumenbereich; der freie Raum liegt dann zwischen Inhalt und Fuß, nicht zwischen einzelnen Blöcken.
- Kacheln und Felder sind so breit wie ihr Inhalt braucht (Wert-Regler, Chips). Volle Breite nur für Listenzeilen, Karten und Haupt-Buttons.

### Rundungen (`authRadius`)

| Token  | Wert |
| ------ | ---: |
| `sm`   |   16 |
| `md`   |   18 |
| `lg`   |   22 |
| `xl`   |   28 |
| `pill` |  999 |

Rundung 0 ist nur beim Segment-Regler gewollt.

### Größen von Bedienelementen (`authControlSizes`)

| Token           | iOS | Android | Verwendung                    |
| --------------- | --: | ------: | ----------------------------- |
| `touch`         |  44 |      48 | Mindestgröße jeder Tippfläche |
| `field`         |  48 |      48 | Eingabefelder                 |
| `primaryButton` |  60 |      60 | Haupt-Buttons                 |
| `playerRow`     |  64 |      64 | Spielerzeilen                 |
| `suit`          |  68 |      68 | Farb-Kacheln                  |
| `stepper`       |  96 |     100 | Stepper                       |
| `counter`       |  28 |      28 | Zähler                        |
| `icon`          |  24 |      24 | Icon-Fläche                   |

### Interaktion (`authInteraction`)

- Gedrückt: `opacity: 0.8`
- Deaktiviert: `opacity: 0.5`

Buttons verwenden statt dieser Werte `usePressFeedback` (gedrückt 96 % und `opacity: 0.9`, deaktiviert `opacity: 0.68`). Die Werte oben gelten nur noch für einfache Pressables wie Listenzeilen.

## Schatten (`authShadows`, `src/theme/shadows.ts`)

| Token  | Wert                                  | Verwendung            |
| ------ | ------------------------------------- | --------------------- |
| `card` | `0 2px 8px rgba(0, 0, 0, 0.12)`       | Karten                |
| `gold` | `0 4px 12px rgba(212, 175, 55, 0.16)` | Goldene Hauptaktionen |

Schatten über `boxShadow`, nicht über die alten `shadowColor`/`shadowOffset`/`elevation`-Eigenschaften.

## Icons (`src/theme/icons.ts`)

Nur **Lucide** (`lucide-react-native`), immer über `AppIcon`:

```tsx
<AppIcon icon={Plus} size="md" weight="regular" />
```

| Größe  |  px | Verwendung                                       |
| ------ | --: | ------------------------------------------------ |
| `xs`   |  14 | Badges, kleine Chips                             |
| `sm`   |  18 | Neben kleinem Text, Suchfelder, kompakte Buttons |
| `md`   |  20 | Standard: Listenzeilen, Toolbar, Menüs           |
| `lg`   |  24 | Header-, Schließen-Buttons, Tab-Bar              |
| `xl`   |  28 | Große runde Aktions-Buttons, leere Zustände      |
| `hero` |  34 | Das eine Symbol in einem runden Hero-Badge       |

| Strichstärke | Wert | Verwendung                                    |
| ------------ | ---: | --------------------------------------------- |
| `regular`    |    2 | Standard                                      |
| `strong`     |  2.5 | Ausgewählt, auf Gold, kleine gefüllte Buttons |

## Bewegung (`src/theme/motion.ts`)

| Animation           |   Dauer | Verwendung                            |
| ------------------- | ------: | ------------------------------------- |
| `formEntering`      |  240 ms | Einblenden von Formularen             |
| `selectionEntering` |  140 ms | Einblenden nach einer Auswahl         |
| `listEntering`      | 1040 ms | Gestaffelter Seitenaufbau (Dashboard) |

Alle mit Ease-out (`bezier(0.23, 1, 0.32, 1)`). `formEntering` und `selectionEntering` blenden ohne Verzögerung ein. `listEntering` blendet ein und steigt dabei 10 px, jedes Element 140 ms nach dem vorigen, ab dem neunten wächst die Verzögerung nicht weiter; `createListStagger()` vergibt die Reihenfolge beim Rendern. Alle respektieren die System-Einstellung „Bewegung reduzieren“.

| Rückmeldung           | Ablauf                                                                                                                                                                                                                               | Bei „Bewegung reduzieren“        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| Eindrücken (Buttons)  | 100 ms auf 96 % und `opacity: 0.9`, beim Loslassen 260 ms zurück mit leichtem Überschwingen (`bezier(0.34, 1.56, 0.64, 1)`)                                                                                                          | nur Opacity, keine Größe         |
| Aufleuchten (Beträge) | 150 ms auf 112 % mit farbigem Hof, 450 ms zurück, einmalig                                                                                                                                                                           | nur der Hof blendet              |
| Tab wechseln          | Hintergrund gleitet als Feder (damping 17, stiffness 210) mit leichtem Überschwingen zum neuen Tab, Grau/Gold blenden über, neues Symbol 140 ms auf 114 % und 3 px hoch, dann federnd zurück; auf dem Handy ein leichter Haptik-Tick | Hintergrund springt, kein Hüpfen |
| Sheet wegwischen      | folgt dem Finger, schließt ab 80 px oder schnellem Wisch, sonst 180 ms zurück                                                                                                                                                        | unverändert                      |

## Kompatibilität für ältere Screens

`theme` aus `src/theme/index.ts` stellt alte Namen bereit (`theme.colors.primary`, `theme.colors.text`, `theme.spacing`, `theme.radius`, `theme.typography` …). Alle Werte zeigen auf dieselben Tokens wie oben. Neuer Code verwendet direkt `authColors`, `authSpacing` usw.

| Alter Name                   | Zeigt auf        |
| ---------------------------- | ---------------- |
| `colors.background`          | `background`     |
| `colors.surface`             | `surface`        |
| `colors.surfaceMuted`        | `backgroundSoft` |
| `colors.border`              | `borderSoft`     |
| `colors.text`                | `textPrimary`    |
| `colors.textMuted`           | `textSecondary`  |
| `colors.primary`             | `goldHighlight`  |
| `colors.primaryText`         | `onGold`         |
| `colors.secondary`           | `control`        |
| `colors.secondaryText`       | `textPrimary`    |
| `colors.danger` / `negative` | `error`          |
| `colors.dangerText`          | `onDanger`       |
| `colors.positive`            | `accentGreen`    |
| `colors.disabled`            | `disabled`       |
| `colors.disabledText`        | `textSecondary`  |
