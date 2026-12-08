# Zeit-/Arbeitszeiterfassung: Testbericht

Stand: 8. Dezember 2026

## Zusammenfassung

Die lokale Repository-Implementierung wurde mit echten lokalen Befehlen geprüft:

- `npm ci --ignore-scripts && npm test`: 29 Tests bestanden, 0 fehlgeschlagen;
- `npm audit --omit=dev`: 0 Schwachstellen;
- JavaScript-Syntaxprüfungen für die geänderten Dateien: erfolgreich;
- Docker-Build: erfolgreich.

Der Bericht enthält keine angenommenen Ergebnisse für Live-Deployment oder Produktivbetrieb.

## Teststatus

### Gesamtanzahl

Der lokale Lauf über `node --test` führte 29 Tests aus. Alle 29 waren erfolgreich. Es gab keine fehlgeschlagenen, abgebrochenen oder übersprungenen Tests.

### Ergänzte time_tracking-Prüfungen

Die Testabdeckung enthält unter anderem:

- Normalisierung von `time_tracking`;
- Verarbeitung von `limitValue`;
- Verarbeitung von `deviceLimit` und `employeeLimit`;
- kompatible API-Aliasnamen `devicesLimit` und `employeesLimit`;
- Abweisung ungültiger Geräte-/Mitarbeiterlimits;
- Signierung der Entitlements in einem Ed25519-Artefakt;
- Persistenz von allgemeinen, Geräte- und Mitarbeiterlimits;
- Sichtbarkeit von Formular- und Limitfeldern in der Adminoberfläche;
- Migrationsversion `0005_time_tracking`;
- keine Demodaten in Migrationen.

## Dependency-Audit

`npm audit --omit=dev` meldete 0 Schwachstellen. Dies ist ein Stand des lokalen Dependency-Audits zum Dokumentationszeitpunkt; es ersetzt keine laufende Produktivüberwachung.

## Docker-Build

Der Build wurde mit dem lokalen Docker-Daemon ausgeführt:

```text
docker build -t alfa-license-server:time-tracking-test .
Ergebnis: erfolgreich
```

Das erzeugte Image bestätigt, dass der Anwendungscontainer aus dem aktuellen Repository-Stand gebaut werden kann. Es bestätigt nicht:

- einen Push in eine Registry;
- ein Produktivredeploy;
- eine angewendete Migration auf einem Produktivserver;
- eine laufende Caddy-/HTTPS-Route;
- eine Wachtwerk-Pro-End-to-End-Integration.

## Öffentliche UI und lokale Route

Vor der Dokumentation wurden lokale HTTP-/Route-Prüfungen durchgeführt. In der bestehenden Verifikationsdokumentation sind dafür lokale erfolgreiche HTTP-200-Ergebnisse für:

- `/lizens/alfa/server/admin`;
- `/lizens/alfa/server/app.css`;
- `/lizens/alfa/server/api/health`

dokumentiert. Diese Ergebnisse betreffen einen temporären lokalen beziehungsweise Test-Stack und kein öffentlich erreichbares Produktivsystem.

Die öffentliche Admin-UI zeigt die neue Checkbox erst nach einem Redeploy der aktualisierten Anwendung. Der aktuelle Live-Status kann aus einem Repository-Push oder einem lokalen Docker-Build nicht abgeleitet werden.

## Live-/Deploymentstatus

Nicht als bestätigt gelten:

- Erreichbarkeit einer öffentlichen Wachtwerk-Pro-Lizenz;
- sichtbare `time_tracking`-Checkbox auf einem öffentlichen Server;
- angewendete Migration `0005_time_tracking` in einer Live-Datenbank;
- reales signiertes Produktivartefakt;
- registrierte Produktivaktivierung;
- End-to-End-Bestätigung durch Wachtwerk-Pro.

Insbesondere bestätigt SSH keinen Deployment-Zugriff: Es liegt keine verifizierte Live-Verbindung vor, daher wurden keine SSH- oder Produktivprüfbefehle behauptet oder ausgeführt.
