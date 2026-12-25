# Samwise

**Dein Begleiter für Noten, Stundenplan, Termine und Anwesenheit.**

Samwise ist eine moderne Progressive Web App (PWA) für Schülerinnen, Schüler und Studierende an Technikerschulen, Fachschulen und Berufsschulen. Sie läuft **sofort lokal im Browser** (ohne Account, ohne Cloud-Setup) und lässt sich auf Wunsch mit **WebUntis** sowie optional mit **Firebase Auth + Firestore / Cloud Run** verbinden.

---

## Features

- **Notenverwaltung & Schnitt-Rechner**
  - Eigene Fächer für 1. und 2. Schuljahr (oder übergreifende Gesamtansicht `Σ`) mit flexibler Gewichtung (`SA : Ex`, z. B. `2:1` oder `1:1`)
  - Automatische Berechnung von Fächerschnitten, Notenschluss, Abschlussprüfungsnoten (schriftlich + optional mündlich) und Vorrückungs-/Bestehens-Status
  - Anpassbarer Punkte-zu-Note-Notenschlüssel (Standard `92 / 81 / 67 / 50 / 30 %`)
- **WebUntis-Stundenplan & Termine**
  - Wochen- und Tagesansicht mit zusammengefassten Doppel-/Dreifachstunden, klarer Ausfall-Markierung, dynamischer Samstagsspalte und Ein-Klick-Übernahme erkannter Fächer
  - Eigene Termine (Prüfungen, Fristen, Unterricht, Events) strikt getrennt von WebUntis-Schulferien
- **Anwesenheitsquote & Fehlzeiten**
  - Pausen-korrekte Berechnung der Anwesenheitsquote in `%` und Unterrichtsstunden (entfallene Stunden werden automatisch herausgerechnet)
  - Anpassbare Zielgrenze (z. B. `70 %` für Aufstiegs-BAföG) mit Rest-Puffer in Stunden
  - Fach-Aufschlüsselung mit aufklappbaren Einzelterminen und Status-Filter (`Entschuldigt`, `Unentschuldigt`)
- **PWA, Light & Dark Mode**
  - Installierbar auf Smartphone und Desktop, mit `System`-, `Hell`- und `Dunkel`-Modus

---

## Schnellstart (Lokal in 2 Schritten)

Voraussetzungen: [Node.js 20+](https://nodejs.org/) oder [Bun](https://bun.sh/).

```bash
# 1. Abhängigkeiten installieren
bun install

# 2. Bauen und starten
bun run build && bun run start
```

Die App ist anschließend direkt unter **http://localhost:8080** erreichbar.

### Entwicklungsmodus (mit Hot-Reload)

Starte Backend (WebUntis-Proxy) und Vite-Dev-Server in zwei Terminals:

```bash
# Terminal 1: Express-Server auf Port 8080
bun run start

# Terminal 2: Vite-Frontend auf http://localhost:5173 (proxyt /api -> 8080)
bun run dev
```

Im lokalen Modus werden alle Fächer, Noten, Termine und WebUntis-Daten automatisch im `localStorage` deines Browsers gespeichert — ein Google- oder Firebase-Konto ist **nicht** erforderlich.

---

## WebUntis verbinden (App-Secret, ohne Passwort)

Samwise nutzt den offiziellen TOTP-App-Schlüssel aus WebUntis (wie Untis Mobile), sodass dein WebUntis-Passwort nie eingegeben oder gespeichert werden muss:

1. Öffne **WebUntis** im Browser und melde dich an.
2. Klicke unten links auf **Profil** → **Freigaben** → **Zugriff über Untis Mobile** → **Anzeigen**.
3. Gib in Samwise unter **Plan** oder **Setup → WebUntis verbinden** deinen Server (z. B. `schule.webuntis.com`), den Schulnamen, deinen Benutzernamen und den 16-stelligen **Schlüssel (App-Secret)** ein — alternativ kannst du direkt die `untis://setschool?...`-QR-Code-URI einfügen.

---

## Optional: Firebase Cloud-Sync & Cloud Run Deployment

Wenn du deine Daten geräteübergreifend mit Google Sign-In in Firestore synchronisieren möchtest:

1. Erstelle ein Firebase-Projekt und aktiviere **Authentication (Google)** sowie **Cloud Firestore**.
2. Kopiere die Beispiel-Konfigurationen und trage deine Projektwerte ein:
   ```bash
   cp firebase-applet-config.example.json firebase-applet-config.json
   cp .firebaserc.example .firebaserc
   ```
3. Deploye die Firestore-Sicherheitsregeln (die enthaltene `firebase.json` verweist direkt auf `firestore.rules`):
   ```bash
   firebase deploy --only firestore:rules
   ```
4. Deploye die App direkt aus dem Quellcode (z. B. auf **Google Cloud Run** — Cloud Buildpacks installiert die Abhängigkeiten und führt automatisch `npm run build` sowie `npm start` aus; deine lokale `firebase-applet-config.json` wird dabei mit hochgeladen, bleibt aber dank `.gitignore` aus Git ausgeschlossen):
   ```bash
   gcloud run deploy samwise --source . --region europe-west3 --allow-unauthenticated
   ```
   Sobald eine gültige `firebase-applet-config.json` vorhanden ist, aktiviert Samwise automatisch den Cloud-Modus (Google-Anmeldung, Firestore-Sync und Firebase-ID-Token-Prüfung auf `/api/webuntis/sync`). Ohne `firebase-applet-config.json` startet die App automatisch im lokalen Browser-Modus.

---

## Datenschutz & Architektur

- **Kein Passwort, kein Secret in der Cloud:** Dein WebUntis-App-Schlüssel bleibt ausschließlich lokal im Browser (`localStorage`) deines Geräts gespeichert und wird niemals in Firestore abgelegt.
- **SSRF-Schutz:** Der Express-Backend-Endpunkt `POST /api/webuntis/sync` akzeptiert ausschließlich verifizierte `*.webuntis.com`-Hosts, meldet sich nach jedem Sync sofort wieder bei WebUntis ab (`logout()`) und speichert serverseitig keinerlei Zugangsdaten.
- **Lokaler Modus als Standard:** Ohne `firebase-applet-config.json` verlassen deine Noten und Termine deinen Browser überhaupt nicht.
- **Strikte Firestore-Regeln:** Im optionalen Cloud-Modus erzwingen die Regeln in `firestore.rules` strikte `ownerId`-Isolation pro angemeldetem Account.

---

## Scripts

```bash
bun run typecheck   # TypeScript-Prüfung (tsc --noEmit)
bun run test        # Unit-Tests (Vitest)
bun run build       # Produktions-Build (Vite)
bun run lint:rules  # Sicherheitsprüfung für firestore.rules
```

---

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE).
