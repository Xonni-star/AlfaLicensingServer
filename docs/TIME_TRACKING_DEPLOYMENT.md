# Zeit-/Arbeitszeiterfassung: Deployment

Stand: 8. Dezember 2026

Diese Anleitung beschreibt die notwendigen Deployment-Schritte. Sie bestätigt kein Live-Deployment und enthält keine echten Produktivwerte.

## Wesentliche Feststellung

Die Implementierung ist im Repository und auf dem Branch `xonni-star-zeiterfassung-time-tracking` vorhanden. Die öffentliche Admin- und Public-UI ist erst sichtbar, nachdem Code und Container auf dem Zielhost neu deployed wurden. Ein lokaler Docker-Build oder ein Repository-Push aktualisiert die öffentliche UI nicht automatisch.

SSH ist weder von diesem Repository noch von der bisherigen Dokumentation als bestätigter Deployment-Zugang nachgewiesen. Ein tatsächlicher SSH-Zugriff muss separat geprüft und autorisiert werden.

## 1. Anwendung aktualisieren

Auf dem berechtigten Deployment-Host den gewünschten Commit oder Branch auschecken:

```sh
git fetch origin
git switch xonni-star-zeiterfassung-time-tracking
git pull --ff-only origin xonni-star-zeiterfassung-time-tracking
```

Die konkrete Deployment-Methode des Hosts kann davon abweichen. Vor Änderungen muss der Betreiber den aktuellen Commit und die Datenbankkopplung kennen.

## 2. Abhängigkeiten und Image prüfen

Die lokale Abhängigkeitsbasis ist durch `package-lock.json` festgelegt:

```sh
npm ci --ignore-scripts
npm test
npm audit --omit=dev
docker build -t alfa-license-server:time-tracking-test .
```

Der lokale Teststand ist 29 bestandene Tests und 0 fehlgeschlagene Tests. Das Docker-Image `alfa-license-server:time-tracking-test` wurde erfolgreich lokal gebaut. Dieser lokale Image-Name bestätigt keine Veröffentlichung oder kein Produktivdeployment.

## 3. Secrets vorhalten

Vor dem Start müssen die echten Werte in geschützter Environment-/Secret-Verwaltung bereitgestellt werden:

- `LICENSE_DB_PASSWORD`;
- `LICENSE_SIGNING_PRIVATE_KEY_PEM`;
- `LICENSE_SIGNING_KEY_ID`;
- `LICENSE_ADMIN_EMAIL`;
- `LICENSE_ADMIN_PASSWORD_HASH`;
- `PRODUCT_KEY_HMAC_SECRET`;
- `PUBLIC_BASE_PATH`;
- `PUBLIC_ORIGIN`;
- `COOKIE_PATH`;
- `COOKIE_SECURE`;
- `LICENSE_PUBLIC_DOMAIN`.

Keine privaten PEM-Schlüssel, echten Administratorpasswörter, Datenbankpasswörter oder HMAC-Secrets in Git, Dockerfile, Compose-Datei, Caddy-Konfiguration oder Dokumentation übernehmen.

## 4. Migration 0005 anwenden

Beim Start führt `src/app.js` `migrate()` aus und liest alle SQL-Migrationen aus `migrations/`. Beim Start der aktualisierten Anwendung wird daher `0005_time_tracking.sql` angewendet, sofern sie noch nicht angewendet ist.

Vor dem Neustart sollte ein Datenbank-Backup existieren:

```sh
./scripts/backup.sh
```

Die Anwendung nach dem Code-Update neu starten. Bei Docker Compose kann je nach Betreiberkonfiguration `docker compose up -d --build` oder das produktive Overlay verwendet werden.

Nach dem Start prüfen:

```sh
docker compose exec db psql -U license_server -d license_server \
  -c "SELECT version, checksum FROM schema_migrations WHERE version = '0005_time_tracking';"

docker compose exec db psql -U license_server -d license_server \
  -c "SELECT column_name FROM information_schema.columns WHERE table_name = 'license_entitlements' AND column_name IN ('device_limit','employee_limit') ORDER BY column_name;"
```

Die Migration darf nur einmal angewendet werden. Änderungen an einer bereits angewendeten Migration werden vom Checksumsschutz abgewiesen.

## 5. Caddy, HTTPS und Redeploy

Der aktuelle Caddy-Endpunkt verwendet ausschließlich die Pfade:

- `/lizens/alfa/server`;
- `/lizens/alfa/server/*`.

Bei einem Deployment:

1. Aktualisiertes Image bauen oder aus der freigegebenen Registry laden.
2. App-Container mit den geschützten Secrets neu starten.
3. Migration beim App-Start ablaufen lassen.
4. Caddy-Konfiguration nach Bedarf laden oder neu starten.
5. TLS-Zertifikat und Domainbindung prüfen.
6. Browser-Cache für die geprüfte öffentliche URL leeren.

Caddy und HTTPS müssen weiterhin auf `LICENSE_PUBLIC_DOMAIN` sowie die extern erreichbaren Ports 80 und 443 ausgerichtet sein.

## 6. Öffentliche UI prüfen

Nach dem Redeploy die folgenden URLs prüfen:

- `/lizens/alfa/server/admin`;
- `/lizens/alfa/server/app.css`;
- `/lizens/alfa/server/app.js`;
- `/lizens/alfa/server/api/health`;
- `/lizens/alfa/server/api/v1/public-key/<konkrete-kid>`.

Erst nach erfolgreichem Redeploy sollte die Adminoberfläche die Checkbox `Zeit-/Arbeitszeiterfassung` enthalten. Eine Prüfung, ob `time_tracking` auf einer konkreten öffentlichen UI sichtbar ist, wurde nicht als Live-Status dokumentiert.

Nach Login prüfen:

- Modul `time_tracking` auswählbar;
- allgemeines, Geräte- und Mitarbeiterlimit sichtbar;
- Lizenzformular sendet Limits;
- signiertes Artefakt enthält aktiviertes `time_tracking`;
- optional gesetzte Geräte-/Mitarbeiterlimits stimmen mit Eingaben überein;
- Widerruf setzt die Lizenz außer Betrieb.

## 7. Aktuelle Live-Grenze

Bekannt ist der lokale Docker-Build und der lokale öffentliche Basis-Pfad-Test. Nicht bestätigt ist:

- ob 0005 auf einem Produktivserver angewendet ist;
- ob Caddy mit neuem Container neu geladen wurde;
- ob die öffentliche Admin-UI die Checkbox enthält;
- ob ein produktives Signaturartefakt existiert;
- ob Wachtwerk-Pro ein produktives Artefakt erfolgreich verarbeitet;
- ob SSH auf einen Zielhost Deployment-Zugriff gewährt.

Diese Punkte sind erst nach einer autorisierten Live-Prüfung abzuschließen.
