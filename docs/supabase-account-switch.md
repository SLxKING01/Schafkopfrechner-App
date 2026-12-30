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

**Datenbankeinrichtung abgeschlossen:** Nach Wiederherstellung der Verbindung
wurden die alten App-Tabellen, Funktionen und Signup-Trigger entfernt und alle
29 Repository-Migrationen im bestehenden Zielprojekt angewendet. Die
Migrationshistorie ist auf diese 29 tatsächlich installierten Dateien abgeglichen.
Die vier vorhandenen Auth-Konten bleiben erhalten; vier neue private Profile
wurden daraus erstellt. Der alte Bucket `profile-avatars` mit einem Altbild
bleibt ungenutzt erhalten; die aktuelle App verwendet `profile-photos`.

Live auf dem Zielprojekt geprüft, jeweils mit zurückgerollten Testdaten:

- Spielstand speichern/aktualisieren, Versionskonflikt, Rundlauf,
  Kontotrennung und Schutz vor anonymen Schreibzugriffen.
- Tisch löschen nur durch den Ersteller, vollständige Entfernung,
  Wiederholbarkeit und Bereinigung ehemaliger Teilnehmer.
- Freundesanfragen senden, annehmen, ablehnen und zurückziehen,
  gegenseitiges Blockieren, Kontotrennung und Rate Limits.

Nach den Prüfungen: vier Auth-Konten, vier Profile, keine Spielstände oder Tische.
Alle vier öffentlichen App-Tabellen haben RLS aktiviert. Realtime ist für
`sk_live_tables`, `sk_live_members` und `sk_settlement_signals` eingerichtet.
Der Bucket `profile-photos` ist privat, auf JPEG und 512.000 Bytes begrenzt.

Die Aufrufrechte der vorgefundenen System-Hilfsfunktion
`public.rls_auto_enable()` wurden für Client-Rollen entfernt; der Event Trigger
und seine Funktion bleiben bestehen. Die Registrierung darf
`sk_display_name_available` absichtlich ohne Anmeldung aufrufen; diese Funktion
liefert nur die Verfügbarkeit eines Namens. Die entsprechenden Advisor-Hinweise
sind daher beabsichtigt:
[Advisor 0028](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable),
[Advisor 0029](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).
Der bestehende Hinweis zu deaktiviertem
[Schutz vor kompromittierten Passwörtern](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)
bleibt eine separate Auth-Konfigurationsaufgabe.

**Noch offen:** Merge und Veröffentlichung der Web-App, Kontrolle der
Auth-Rücksprungziele sowie ein vollständiger Anmeldung-/Foto-Upload-Test in
der tatsächlich veröffentlichten App. Mail-Benachrichtigungen für Meldungen
sind nicht eingerichtet.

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
