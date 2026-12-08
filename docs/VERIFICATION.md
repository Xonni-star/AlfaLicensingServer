# Verifikation

Stand: 8. Dezember 2026

## Ausgeführte Prüfungen

- `npm ci --ignore-scripts`: erfolgreich; 86 Pakete installiert.
- `npm test`: 9 Tests bestanden, 0 fehlgeschlagen.
- `npm audit`: 0 Schwachstellen.
- `bash -n scripts/backup.sh scripts/restore.sh`: erfolgreich.
- `node --check src/app.js`: erfolgreich.
- `node --check src/licensing/license-service.js`: erfolgreich.
- `node --check public/app.js`: erfolgreich.
- Docker Compose-Konfiguration mit temporären Validierungswerten: erfolgreich.
- Docker-Image `xonni-star-upgraded-system-app`: erfolgreich gebaut.
- Temporärer Compose-Stack mit PostgreSQL 16 und Lizenzserver: erfolgreich gestartet.
- `npm test`: 25 Tests bestanden, 0 fehlgeschlagen, einschließlich Öffentlichkeits-/Bearer-freier Aktivierung, manipulierte Signaturen, falsche KID, fremde Lizenz-ID, unbekannte Installation, Aktivierungslimit und Replay.
- Produktschlüssel-Test: Format, Zufallsentropie, HMAC-SHA256, Collision-Retry und fehlende Klartextpersistenz in Auditdaten geprüft.
- Public-Base-Path-Test für `/lizens/alfa/server/admin`, `/lizens/alfa/server/api/health` und `/lizens/alfa/server/app.css`: erfolgreich.
- Docker-Image wurde erfolgreich gebaut.
- Temporärer PostgreSQL-16-/Lizenzserver-Stack wurde erfolgreich gestartet.
- `/lizens/alfa/server/api/health`: HTTP 200.
- `/lizens/alfa/server/admin`: HTTP 200.
- `/lizens/alfa/server/app.css`: HTTP 200.
- `/lizens/alfa/server/api/v1/public-key/validation-only-key`: HTTP 200.
- Migrationen `0001_initial` und `0002_products` wurden auf der temporären Datenbank angewendet.
- Migration `0003_product_keys` wurde auf der temporären Datenbank angewendet.
- Migration `0004_activation_limit` wurde auf der temporären Datenbank angewendet.
- Docker-Smoke wurde mit einem temporären `PRODUCT_KEY_HMAC_SECRET` ausgeführt.
- Temporäre Container und Datenbankvolumen wurden nach dem Smoke-Test entfernt.
- `GET /api/health`: HTTP 200 mit `ok: true`.
- `GET /api/v1/public-key/validation-only-key`: HTTP 200 mit Ed25519-Public-Key.
- Initialmigration `0001_initial`: erfolgreich angewendet.
- Temporäre Container und das temporäre Datenbankvolumen wurden nach dem Smoke-Test entfernt.

## Docker-Ergebnis

Der Docker-Daemon ist verfügbar.

```text
Docker Server: 29.10.1
```

Das Anwendungsimage wurde mit dem Produktiv-Compose-Overlay und temporär gesetzten Validierungsumgebungsvariablen gebaut. Die temporären Werte waren keine produktiven Secrets und wurden nicht in Dateien des Repositorys gespeichert.

## Live-Security-Prüfung

Der Smoke-Test verwendete einen neu erzeugten Ed25519-Testschlüssel, einen temporären Scrypt-Administratorhash, ein temporäres Datenbankpasswort und ein temporäres Aktivierungstoken. Die Konfiguration existiert nach dem Test nicht mehr.

Keine privaten Schlüssel, `.env`-Dateien mit echten Werten oder sonstigen echten Secrets wurden in das Repository übernommen.

## Nicht ersetzt durch die Verifikation

Vor einem echten Produktivbetrieb sind zusätzlich erforderlich:

- ein isolierter PostgreSQL-Produktiv- oder Staging-Stack;
- echte Secret-/Environment-Verwaltung;
- HTTPS-Domain- und Zertifikatkonfiguration;
- verschlüsselter Offsite-Backup-Transport;
- mindestens ein Recovery-Test auf einer isolierten Datenbank;
- Rotation und Widerruf des ersten realen Signaturschlüssels.
