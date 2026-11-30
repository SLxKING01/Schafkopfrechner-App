# Release-Checkliste

Stand: 18.11.2026. Code-Änderungen liegen in PR #45 (`claude/admiring-einstein-pdijow`).

## Rechtstexte
- [x] Entwürfe für Datenschutzerklärung, Impressum und Konto-Löschung in `legal-site/`
- [x] Name, Anschrift, Aufsichtsbehörde, Altersangabe eingetragen
- [x] Cloudflare-Konto angelegt und Worker `schafkopfrechner-app` mit dem GitHub-Repo verbunden (17.11.2026)
- [x] `wrangler.jsonc` liefert `legal-site/` aus (lokal mit `wrangler dev` geprüft)
- [x] Kontakt-E-Mail eingetragen (stammtischrechner@gmail.com, 29.11.2026)
- [x] Build-Einstellungen: Build `node scripts/check-legal-site.cjs`, Deploy `npx wrangler deploy` (per API gesetzt, 29.11.2026)
- [x] Seiten live unter https://stammtischrechner.simon-loessl.workers.dev (29.11.2026 geprüft)
- [ ] Nach dem Merge von #45 den Build-Zweig auf `main` umstellen

## Supabase
- [x] Migrationen live: Konto löschen, Zahlungen, PayPal.Me, Meldungen
- [x] Pausieren verhindert: Keep-alive-Workflow alle 3 Tage (#57); Pro-Plan erst mit echten Nutzern
- [x] Auftragsverarbeitungsvertrag (DPA): Teil der Supabase-Nutzungsbedingungen, keine Unterschrift nötig
- [ ] Leaked Password Protection: nur im Pro-Plan; stattdessen Passwortregeln am Server wie in der App (8 Zeichen, Buchstaben und Ziffern)
- [x] Eigener SMTP-Versand über Gmail, deutsche Vorlagen für Bestätigung und Passwort-Reset (29.11.2026 getestet)
- [x] Site URL und Redirect-URL `stammtischrechner://passwort-zuruecksetzen` eingetragen
- [x] Meldungen: Mail an stammtischrechner@gmail.com über Edge Function `report-notify`, Bearbeitung durch den Betreiber binnen 24 h

## Expo / EAS
- [x] Umgebungsvariablen für `production` in EAS gesetzt (30.11.2026): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_IMPRINT_URL`; `eas.json` nutzt im Profil `production` die Umgebung `production`
- [x] Web-Version live unter https://stammtischrechner-web.simon-loessl.workers.dev (Worker `stammtischrechner-web`, `npm run deploy:web` baut mit denselben EAS-Variablen)
- [x] Supabase: Site URL = Web-Version, Redirect-URL `https://stammtischrechner-web.simon-loessl.workers.dev/**` für den Passwort-Reset im Web
- [ ] Ersten Android-Build mit neuem Signierschlüssel erzeugen

## Stores
- [x] Store-Texte und Screenshots (`store-screenshots/`, Store-Dokument)
- [ ] Apple Developer Program und Google Play Console
- [ ] Store-Einträge, Datenschutz-Angaben, Altersfreigabe (Google-Zielgruppe 13+)
- [ ] Test-Konto und Prüfnotizen für Apple
- [ ] TestFlight; Google: geschlossener Test mit 12 Testern über 14 Tage

## Test und Merge
- [ ] Production-Build auf Geräten: Konto löschen mit Foto, Melden, Zahlungen/PayPal.Me, Passwort-Reset (App und Web), Icon und Splash (Widget erst nach Version 1.0, #20)
- [ ] PR #45 mergen
