# Finny Academy

Lerntrainer für die Klassenarbeit „Investition und Finanzierung“ mit dem Lernfuchs Finny: adaptive Aufgaben, Prüfungssimulation, Rechenlabor, Schach, Rennspiel, Ränge. Mit Konto (E-Mail-Code), Fortschritt auf allen Geräten und Admin-Bereich.

- **Hosting:** GitHub Pages, automatisch über GitHub Actions (`.github/workflows/deploy.yml`)
- **Datenbank und Anmeldung:** Supabase (kostenloser Tarif)
- **Datenbankstruktur, Regeln und Edge Function** liegen in `supabase/` und werden von GitHub Actions eingespielt (`.github/workflows/supabase.yml`)
- **Geheime Schlüssel** stehen nie im Code, sondern in GitHub Secrets und Supabase Secrets

## Was passiert wo

| Was | Wo | Geheim? |
|---|---|---|
| Seite (HTML, JS, CSS) | GitHub Pages | nein |
| Project URL und anon/publishable key | GitHub Secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY`, werden beim Bauen eingefügt | öffentlich gedacht, trotzdem im Secret |
| Konten, Fortschritt, Einstellungen, Rolle, Tarif | Supabase Datenbank, geschützt durch Row Level Security | – |
| Admin-Code | Supabase Secret `ADMIN_CODE`, nur in der Edge Function `redeem-code` | **ja** |
| Zugriffstoken für das automatische Einspielen | GitHub Secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF` | **ja** |

Den `service_role` key brauchst du nie selbst. Die Edge Function bekommt ihn von Supabase automatisch. Gib ihn niemandem und schreib ihn nirgends hin.

## Einrichtung (einmalig, etwa 20 Minuten)

### 1. Supabase-Projekt anlegen
1. Auf <https://supabase.com> mit GitHub anmelden.
2. **New project**: Name `finny-academy`, Region **Frankfurt (eu-central-1)**, Plan **Free**. Ein Datenbank-Passwort vergeben und in einem Passwortmanager speichern.
3. Unter **Project Settings → API** stehen **Project URL** und der **anon / publishable key**. Beide werden gleich gebraucht.

### 2. Anmeldung per E-Mail-Code einrichten
1. **Authentication → Providers → Email**: eingeschaltet lassen, **Confirm email** an.
2. **Authentication → Email Templates**: Bei **Confirm signup** und bei **Magic Link** im Text `{{ .Token }}` einfügen, zum Beispiel:
   ```html
   <h2>Dein Code für Finny Academy</h2>
   <p>Gib diesen Code auf der Seite ein: <b>{{ .Token }}</b></p>
   ```
3. **Authentication → URL Configuration**: Site URL auf die Adresse der Seite setzen: `https://noerchen-ai.github.io/finny-academy/`
4. **Eigener Mailversand (wichtig):** Der eingebaute Versand von Supabase schickt nur wenige Mails pro Stunde und nur an Teammitglieder. Unter **Authentication → SMTP Settings** einen eigenen Anbieter eintragen (zum Beispiel Brevo mit kostenlosem Tarif). Ohne das können sich nicht mehrere Leute anmelden.

### 3. Secrets setzen
**GitHub** (Repo → Settings → Secrets and variables → Actions → New repository secret):

| Name | Wert |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | anon / publishable key |
| `SUPABASE_PROJECT_REF` | der Teil der Project URL vor `.supabase.co` |
| `SUPABASE_DB_PASSWORD` | das Datenbank-Passwort aus Schritt 1 |
| `SUPABASE_ACCESS_TOKEN` | Supabase → Account → Access Tokens → Generate new token |

**Supabase** (Edge Functions → Secrets, oder per CLI `supabase secrets set ADMIN_CODE=…`):

| Name | Wert |
|---|---|
| `ADMIN_CODE` | der Admin-Code. Wähle einen langen, nicht erratbaren Code (zum Beispiel 12 Zeichen aus Buchstaben und Zahlen). Ein vierstelliger Code hat nur 10.000 Möglichkeiten. Die Sperre nach 5 Fehlversuchen bremst das stark, ein längerer Code ist trotzdem sicherer. |

### 4. GitHub Pages umstellen
Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### 5. Veröffentlichen
Wenn der Branch gemergt ist, läuft bei jedem Push auf `main` automatisch:
1. `supabase.yml` spielt die Migrationen ein und veröffentlicht die Edge Function.
2. `deploy.yml` testet, baut und veröffentlicht die Seite.

Das erste Mal kannst du beide unter **Actions → Run workflow** von Hand starten.

## Test-Checkliste
- [ ] Registrieren: E-Mail eingeben, Code aus der Mail eintippen, du bist drin
- [ ] Ein paar Aufgaben lösen, abmelden, wieder anmelden: Fortschritt ist noch da
- [ ] Auf einem zweiten Gerät (Handy) anmelden: derselbe Fortschritt
- [ ] Pro-Seite: es gibt kein „Pro freischalten“ und keinen Testzugang, nur das Feld „Code eingeben“
- [ ] Falscher Code: abgelehnt, nach 5 Fehlversuchen einige Minuten gesperrt
- [ ] Richtiger Code: Admin-Tab erscheint, alle Pro-Funktionen sind offen
- [ ] Mit einem zweiten, normalen Konto: kein Admin-Tab, in der Pro-Seite nur das Code-Feld

## Entwicklung

```bash
npm install
cp .env.example .env     # Project URL und anon key eintragen
npm run dev              # lokal mit echtem Supabase
npm run build:demo       # Einzel-HTML mit Demo-Backend (ohne Server, für Vorschau)
npm test                 # Unit-Tests (Admin-Code-Logik, Daten-Zuordnung)
npm run test:db          # Datenbank-Tests gegen ein lokales PostgreSQL (psql nötig)
npm run test:all         # Unit-Tests + Demo-Build + Browser-Test (Playwright nötig)
```

`npm run test:db` erwartet einen laufenden PostgreSQL-Server und die üblichen Umgebungsvariablen `PGHOST`, `PGPORT`, `PGUSER`. Es legt pro Lauf eine Wegwerf-Datenbank an, bildet Supabase (Rollen `anon`, `authenticated`, `service_role`, `auth.uid()`) nach und prüft Row Level Security, Admin-Funktionen und die Code-Sperre.

## Sicherheit in Kürze
- **RLS:** Jeder sieht und ändert nur seine eigenen Zeilen. Nur Admins sehen alles.
- **Rolle, Tarif und Sperre** kann kein Nutzer selbst ändern. `UPDATE` ist auf `profiles` nur für den Anzeigenamen erlaubt. Rolle und Tarif ändern nur Admin-Funktionen (nicht für die eigene Rolle) und die Edge Function.
- **Admin-Code:** wird nur in der Edge Function mit dem Secret verglichen (in konstanter Zeit). Fehlversuche zählt die Datenbank atomar: 5 Fehlversuche pro Konto sperren das Konto für 10 Minuten, dazu gibt es ein höheres Limit je IP-Adresse.
- **Pro-Funktionen** (zum Beispiel Prüfungssimulation, Schach-Stärke) werden in der Oberfläche freigeschaltet, weil die Aufgaben im Browser erzeugt werden. Wer technisch versiert ist, kann diese Sperre im Browser umgehen. Ein Admin-Zugriff auf fremde Daten ist dagegen auf dem Server geschützt und lässt sich nicht umgehen. Soll Pro später echtes Geld kosten, müssen die Pro-Inhalte vom Server ausgeliefert werden.
- **Bezahlung:** Eine Zahlungsabwicklung (zum Beispiel Stripe) ist nicht eingebaut. Pro vergibt ein Admin im Admin-Bereich oder es kommt über den Code.

## Aufbau
```
index.html                 Seitenstruktur
src/app.js                 App-Logik (Trainer, Spiele, Konto, Admin)
src/lib/backend.js         Supabase-Anbindung
src/lib/backend-demo.js    Demo-Backend (nur im Demo-Build)
src/lib/mapping.js         Zuordnung App-Daten <-> Datenbank
src/lib/qgen.js            Aufgaben-Generator (alle Aufgaben haben genau 3 Antworten)
src/lib/chess.js           Schach-Engine
src/styles/                Design (app.css, v2.css)
supabase/migrations/       Datenbankstruktur und Row Level Security
supabase/functions/        Edge Function redeem-code
tests/                     Unit-, Datenbank- und Browser-Tests
.github/workflows/         Automatisches Veröffentlichen
```
