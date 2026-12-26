# Samwise

**Dein Begleiter für Noten, Stundenplan, Termine und Anwesenheit.**

Samwise ist eine Web-App für Handy und PC. Du trägst deine Noten ein, verbindest auf Wunsch WebUntis und siehst, wo du stehst: Schnitt, Stundenplan, Termine und Fehlzeiten. Sie läuft auf deinem eigenen Rechner im Browser, ohne Konto und ohne Cloud. Wer sie auf mehreren Geräten nutzen will, kann ein eigenes Firebase-Projekt anschließen.

## Für wen sie passt

| | |
|---|---|
| Noten | 1 bis 6 |
| Dauer | ein oder zwei Schuljahre |
| Stundenplan und Fehlzeiten | nur Schulen mit WebUntis |
| Bestehen und Vorrücken | nur nach der bayerischen Fachschulordnung (FSO), abschaltbar |
| Sprache | Deutsch |

Noch nicht möglich sind Notenpunkte von 0 bis 15, andere Notensysteme, mehr als zwei Schuljahre und andere Stundenplan-Programme. Noten kannst du auch ohne WebUntis verwalten.

Samwise ist ein privates Projekt und gehört nicht zu Untis. Alle Berechnungen sind ohne Gewähr, es gilt immer, was deine Schule sagt.

---

## Was sie kann

- **Noten:** eigene Fächer, Gewichtung von Schulaufgaben und Exen, Schnitt je Fach und Schuljahr, Abschlussfächer mit Prüfungsnoten, Zeugnis über beide Jahre
- **Notenrechner:** Noten ausprobieren, ohne sie zu speichern, und sehen, welche Note du für dein Ziel brauchst
- **Punkterechner:** Punkte in Noten umrechnen, mit eigenem Notenschlüssel (Start: `92 / 81 / 67 / 50 / 30 %`)
- **Stundenplan:** Tag und Woche aus WebUntis, mit Ausfall, Vertretung und Raumänderung, dazu eigene Termine
- **Fehlzeiten:** Anwesenheit in Prozent und Stunden mit eigener Zielgrenze (Start: `70 %`), und ein Planer, der zeigt, ob freie Tage noch drin sind
- **Sicherung:** Daten als Datei herunterladen (wieder einlesen kann Samwise die Datei noch nicht)
- Als App auf dem Handy installierbar, hell und dunkel

---

## Starten

Du brauchst [Node.js](https://nodejs.org/) ab Version 20.

```bash
git clone https://github.com/nicomirsberger/Samwise.git
cd Samwise
npm install
npm run build
npm start
```

Samwise läuft dann unter **http://localhost:8080**. Lege unter **Setup** deine Fächer an oder verbinde WebUntis und übernimm sie von dort.

Fächer, Noten und Termine liegen nur in diesem Browser. Löschst du die Browserdaten, sind sie weg. Unter **Setup → Sicherung** kannst du sie als Datei herunterladen. Samwise kann die Datei noch nicht wieder einlesen, du hast dann aber alle Werte zum Nachtragen.

So gestartet ist Samwise nur auf diesem Rechner erreichbar. Fürs Handy brauchst du die Cloud-Version weiter unten.

### Entwickeln

```bash
npm start        # Server für WebUntis, Port 8080
npm run dev      # in einem zweiten Terminal, http://localhost:5173
```

---

## WebUntis verbinden (App-Secret, ohne Passwort)

Samwise nutzt den offiziellen TOTP-App-Schlüssel aus WebUntis (wie Untis Mobile), sodass dein WebUntis-Passwort nie eingegeben oder gespeichert werden muss:

1. Öffne **WebUntis** im Browser und melde dich an.
2. Klicke unten links auf **Profil** → **Freigaben** → **Zugriff über Untis Mobile** → **Anzeigen**.
3. Gib in Samwise unter **Plan** oder **Setup → WebUntis verbinden** deinen Server (z. B. `schule.webuntis.com`), den Schulnamen, deinen Benutzernamen und den 16-stelligen **Schlüssel (App-Secret)** ein. Schneller geht es mit **QR-Code scannen**: Halte den Untis-Mobile-QR-Code vor die Kamera (nur über https oder `localhost`). Oder über **Screenshot wählen**: Mach ein Bildschirmfoto vom Untis-Mobile-QR-Code, Samwise liest ihn direkt im Browser aus (das Bild wird nicht hochgeladen). Alternativ kannst du die `untis://setschool?...`-Adresse über **Link einfügen** eintragen.

---

## An deine Schule anpassen

Unter **Setup → Deine Schule** stellst du ein, was sich von Schule zu Schule unterscheidet: ob es Abschlussfächer gibt und wie viele, die Gewichtung für neue Fächer, eigene Kürzel statt der Namen aus WebUntis und ob Samwise das Bestehen nach der bayerischen Fachschulordnung (FSO) prüft.

Betreibst du Samwise für dich selbst, kannst du die Startwerte auch als Datei hinterlegen: Kopiere `schule.example.json` nach `schule.json`, ändere die Werte und baue die App neu. Die Datei bleibt aus Git ausgeschlossen.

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
   Trage die Adresse, die Cloud Run dir nennt, in der Firebase-Konsole unter **Authentication → Einstellungen → Autorisierte Domains** ein, sonst klappt die Google-Anmeldung nicht. Google verlangt für Cloud Run in der Regel ein Rechnungskonto.

   Soll nur dein eigenes Konto den Server nutzen dürfen, setze beim Dienst die Umgebungsvariable `ALLOWED_UID` auf die Nutzer-ID deines Kontos (Firebase-Konsole → Authentication). Das sperrt nur den Server. Für die Datenbank musst du die Bedingung in `isAuthenticated()` in `firestore.rules` ebenso einschränken.

   Sobald eine gültige `firebase-applet-config.json` vorhanden ist, aktiviert Samwise automatisch den Cloud-Modus (Google-Anmeldung, Firestore-Sync und Firebase-ID-Token-Prüfung auf `/api/webuntis/sync`). Ohne `firebase-applet-config.json` startet die App automatisch im lokalen Browser-Modus.

---

## Datenschutz & Architektur

- **Kein Passwort, kein Secret in der Cloud:** Dein Schlüssel wird nur auf diesem Gerät gespeichert. Bei jedem Abgleich geht er verschlüsselt an deinen Samwise-Server, der ihn nicht speichert. In Firestore wird er nie abgelegt.
- **SSRF-Schutz:** Der Express-Backend-Endpunkt `POST /api/webuntis/sync` akzeptiert ausschließlich verifizierte `*.webuntis.com`-Hosts, meldet sich nach jedem Sync sofort wieder bei WebUntis ab (`logout()`) und speichert serverseitig keinerlei Zugangsdaten.
- **Lokaler Modus als Standard:** Ohne `firebase-applet-config.json` verlassen deine Noten und Termine deinen Browser überhaupt nicht.
- **Strikte Firestore-Regeln:** Im optionalen Cloud-Modus erzwingen die Regeln in `firestore.rules` strikte `ownerId`-Isolation pro angemeldetem Account.

---

## Scripts

```bash
npm run typecheck   # TypeScript-Prüfung (tsc --noEmit)
npm test            # Unit-Tests (Vitest)
npm run build       # Produktions-Build (Vite)
npm run lint:rules  # Sicherheitsprüfung für firestore.rules
```

---

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE).
