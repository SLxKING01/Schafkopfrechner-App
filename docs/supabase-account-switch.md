# Supabase im eigenen Account einrichten

## Projekt und Status

Zielorganisation: **Carlos_Eduardo**. Zielprojekt: **Schafkopf Rechner**,
Projekt-ID `xayxotflwojkvktdukqz`.

Die verbindliche öffentliche Client-Konfiguration steht in
`config/supabase-project.json`. Es gehören ausschließlich Projekt-URL und
Publishable Key hinein, niemals ein Secret Key oder Service-Role-Key.

Dies ist eine Neueinrichtung für die Entwicklungsphase: Konten, Passwörter,
Profilbilder und Spielstände aus dem bisherigen Projekt werden nicht kopiert.
Die alten Datenbanken werden durch diese Repository-Änderung nicht gelöscht.

**Noch nicht abgeschlossen:** Die Schemaeinrichtung im Zielprojekt war bei der
Vorbereitung durch einen gemeldeten Ruhezustand und SQL-Verbindungs-Timeouts
blockiert. Die geänderte Client-Konfiguration ist kein Nachweis einer
erfolgreichen Datenbankeinrichtung. Vor dem Zusammenführen und Veröffentlichen
die folgenden Schritte durchführen.

## Datenbank einrichten

1. Zielprojekt im Supabase Dashboard öffnen und gegebenenfalls fortsetzen:
   https://supabase.com/dashboard/project/xayxotflwojkvktdukqz
2. Prüfen, ob bereits `public.game_states`, `public.sk_live_tables` und
   `private.sk_profiles` bzw. Repository-Migrationen vorhanden sind.
   Bei vorhandenen Objekten zuerst den Migrationsstand abgleichen, keine Tabellen
   pauschal löschen und keine bereits angewendeten Migrationen erneut ausführen.
   Falls das Ziel noch das frühere Flutter-Schema enthält, auch dessen
   Auth-Signup-Trigger auf Verträglichkeit mit dem neuen `username`-Metadatum
   prüfen, bevor Testkonten angelegt werden.
3. In einer Arbeitskopie **dieses Repositorys** mit der Supabase CLI anmelden,
   das Zielprojekt verknüpfen und den Migrationsstatus prüfen:
   `supabase link --project-ref xayxotflwojkvktdukqz`,
   `supabase migration list`. Datenbankpasswörter nur in der lokalen
   CLI-Abfrage eingeben.
4. Alle noch ausstehenden Dateien aus `supabase/migrations` in ihrer
   Reihenfolge anwenden: zuerst `supabase db push --dry-run` prüfen,
   anschließend `supabase db push`.
   `supabase/schema.sql` allein enthält nur das ursprüngliche
   Spielstand-Schema und reicht für die aktuelle App nicht aus.
5. Prüfen, dass der private Storage-Bucket `profile-photos` und seine
   Zugriffsregeln angelegt wurden und die Tabellen RLS aktiviert haben.
   Die privaten Tabellen bleiben ohne direkte Client-Freigaben.
6. Als angemeldeter Testnutzer Profil, Freundesanfragen, Tischanlage,
   Tischbeitritt und Spielstand-Synchronisierung prüfen. Mit einem zweiten Konto
   kontrollieren, dass fremde private Daten nicht lesbar sind.

Die Dateien `supabase/verify-*.sql` und `npm run test:database` enthalten die
Repository-Prüfungen. Direkte SQL-Prüfungen mit Testdaten nur in einer
zurückgerollten Transaktion ausführen.

## Anmeldung und Rücksprunglinks

Im Zielprojekt unter **Authentication → URL Configuration** die tatsächliche
öffentliche Web-App-URL als Site URL und die benötigten Rücksprungziele setzen:

- Web-Passwortwiederherstellung: Web-App-URL mit `?recovery=1`.
- Lokale Webvorschau: die tatsächlich verwendete Adresse, beispielsweise
  `http://localhost:8081/?recovery=1`.
- Native App: `stammtischrechner://passwort-zuruecksetzen`.

E-Mail-Vorlagen und gegebenenfalls eigene SMTP-Einstellungen separat im
Zielprojekt einrichten. Eine neue Datenbank kopiert diese Projekteinstellungen
nicht automatisch.

## Web-App bauen und veröffentlichen

`npm run build:web` exportiert die Web-App ohne Anmeldung am bisherigen
EAS-Projekt. Der Export setzt die URL und den Publishable Key aus
`config/supabase-project.json` und entfernt einen veralteten Anon-Key aus dem
Build-Prozess. Andere Umgebungsvariablen, etwa die Rechtsseiten-URLs, bleiben
erhalten. Rechtsseiten-URLs bei Bedarf im Hosting oder in der lokalen
Umgebung konfigurieren.

`npm run deploy:web` baut und veröffentlicht über die vorhandene
Cloudflare-Konfiguration. Der Cloudflare-Account und seine Zugriffsrechte
müssen dem gewünschten Betreiber entsprechen; dieser Pull Request führt
keine Veröffentlichung aus.

Für native EAS-Builds die drei Supabase-Variablen ebenfalls auf das Zielprojekt
umstellen bzw. alte Einträge entfernen. Die App verweigert eine abweichende
Projekt-URL, damit ein alter EAS-Eintrag nicht unbemerkt das bisherige Backend
weiterverwendet. Ohne Variablen nutzt sie die öffentliche Repository-Konfiguration.

## Hintergrundaufgaben und Meldungen

Der Keep-alive-Workflow zeigt auf das Zielprojekt. Er kann erst erfolgreich
laufen, wenn die Migration mit `sk_keepalive` eingerichtet ist.

Der Ping für Profilmeldungen in der Neuinstallations-Migration zeigt ebenfalls
auf das Zielprojekt. Die Funktion `report-notify` und ihre Mail-Zugangsdaten
werden nicht automatisch übertragen. Meldungen werden weiterhin in
`private.sk_profile_reports` gespeichert und können im Dashboard geprüft werden.
Den Benachrichtigungsversand erst nach Einrichtung eigener
Betreiber-Mailadressen, Zugangsdaten und Edge Function aktivieren. Dann die
GitHub-Repositoryvariable `SUPABASE_REPORT_NOTIFICATIONS_ENABLED=true` setzen.

Die Änderung der historischen Migration betrifft neue Installationen.
Falls diese Migration im Ziel bereits angewendet wurde, den dortigen
`private.sk_ping_report_notify()`-Funktionsstand vor dem Aktivieren des Versands
gesondert auf das Zielprojekt aktualisieren.

## Prüfstatus

Der Workflow prüft die geänderte Konfiguration, die betroffenen Auth-/Sync-/
Profil-/Freunde-Services, TypeScript, alle Datenbankmigrationen auf PGlite und
den Web-Export. Die vollständige App-Suite wurde zusätzlich ausgeführt:
101 Suites und 793 Tests bestanden ihre Assertions, der Jest-Prozess endete
aber wegen einer verspäteten VirtualizedList-Aktualisierung nach dem Testende
mit Exit-Code 1. Dieser UI-Test-Cleanup-Befund bleibt offen und ist nicht als
erfolgreicher Gesamtlauf gewertet.
