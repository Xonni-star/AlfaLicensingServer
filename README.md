# Alfa Lizenzserver

Eigenständiger Node-22-/Express-5-Lizenzserver mit PostgreSQL 16. Die Anwendung verwaltet Tenants, signierte Lizenzen, Entitlements, Aktivierungen, Widerrufe und Auditdaten ohne Demo-, Seed- oder Integrationsdaten.

## Voraussetzungen

- Node.js 22 oder neuer
- PostgreSQL 16 oder ein Docker-Compose-PostgreSQL-Container
- Docker Engine und Docker Compose für den Containerbetrieb
- Caddy für optionales HTTPS-Terminating

## Konfiguration

Beginnen Sie mit der Vorlage:

```sh
cp .env.example .env
```

Die folgenden Werte sind erforderlich:

- `LICENSE_DB_PASSWORD`: Datenbankpasswort
- `LICENSE_SIGNING_PRIVATE_KEY_PEM`: Ed25519-Privatschlüssel im PEM-Format
- `LICENSE_SIGNING_KEY_ID`: eindeutige Kennung des Signaturschlüssels
- `LICENSE_ADMIN_EMAIL`: Administrator-E-Mail
- `LICENSE_ADMIN_PASSWORD_HASH`: erzeugter scrypt-Passworthash
- `PRODUCT_KEY_HMAC_SECRET`: separates, mindestens 32 Zeichen langes HMAC-Secret fuer Produktschluessel
- `PUBLIC_BASE_PATH`: Basis-Pfad der Anwendung, Standard `/lizens/alfa/server`
- `PUBLIC_ORIGIN`: externe vollständige Public-URL, standardmäßig `https://alfasecuritysoft.de/lizens/alfa/server`
- `COOKIE_PATH`: Cookie-Pfad, für den Public-Betrieb `/lizens/alfa/server`
- `LICENSE_PUBLIC_DOMAIN`: externes Caddy-Domain-Schema, standardmäßig `alfasecuritysoft.de`

Echte Secrets dürfen nicht in Git, Images, Docker-Build-Kontexten, Compose-Dateien oder Logs gelangen. Verwenden Sie für den Betrieb einen Secret-Manager oder geschützte Environment-/Dateiablage. Der Signaturschlüssel kann als `LICENSE_SIGNING_PRIVATE_KEY_PEM` aus einer geschützten Environment-Datei oder einem gemounteten Secret bereitgestellt werden.

Ein neues Signaturschlüsselpaar und einen Passwort-Hash erzeugen Sie lokal mit:

```sh
npm run generate-keypair
npm run hash-password
```

Die Ausgabe enthält sensible Daten und darf nicht committed werden. Private Schlüssel und generierte `.env`-Dateien sind in `.gitignore` ausgeschlossen.

## Lokaler Betrieb

```sh
npm ci
npm test
npm audit
docker compose up -d --build
curl -fsS http://127.0.0.1:8096/api/health
curl -fsS http://127.0.0.1:8096/lizens/alfa/server/api/health
```

Die Adminoberfläche bleibt lokal sowohl unter `http://127.0.0.1:8096/admin` als auch unter `http://127.0.0.1:8096/lizens/alfa/server/admin` verfügbar. Die öffentlich konfigurierte Caddy-Route verwendet ausschließlich `/lizens/alfa/server` und Unterpfade; es wird kein stiller Alias eingerichtet.

Für den Produktiv-Compose-Overlay:

```sh
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile public up -d --build
```

Der öffentliche Caddy-Endpunkt verwendet `LICENSE_PUBLIC_DOMAIN`. Er dient nicht als Ersatz für echte TLS-Zertifikate, Secret-Verwaltung oder Datenbankzugriffskontrollen.

Die verbindliche öffentliche URL ist:

- Basis: `https://alfasecuritysoft.de/lizens/alfa/server`
- Admin: `https://alfasecuritysoft.de/lizens/alfa/server/admin`
- API: `https://alfasecuritysoft.de/lizens/alfa/server/api/v1/...`

Caddy leitet auf diesem Pfad zum App-Container weiter, ohne ihn vor dem Weiterreichen zu entfernen. Express mountet deshalb denselben Pfad intern.

DNS, Reverse-Proxy außerhalb von Caddy und TLS-Zertifikate werden nicht angenommen. Für den Produktivbetrieb müssen `alfasecuritysoft.de` auf den Host zeigen, Port 80/443 erreichbar sein und Caddy das Zertifikat ausstellen können.

## ALFA-Produkte

Der Lizenzserver verwaltet ausschließlich Produkte von ALFA Security Soft. Die Produktverwaltung legt echte Produkte mit eindeutigem Schlüssel, Namen und Status an:

- Produkt erstellen;
- Produktname und Schlüssel bearbeiten;
- Produkt deaktivieren;
- Lizenz nur für ein aktives verwaltetes Produkt ausstellen.

Beim ersten Start werden keine Produkte angelegt. Wachtwerk-Pro kann als reales erstes Produkt über die Adminoberfläche angelegt werden.

Beim Anlegen eines Produkts generiert der Server einen kryptografisch sicheren Schlüssel im Format `ALFA-<Produktpraefix>-<128-Bit-Entropie>` mit Base32-Entropie, zum Beispiel `ALFA-WAC-<26-Zeichen>`. Der Klartext wird nur einmal in der HTTP-Antwort angezeigt. Gespeichert werden ausschließlich der HMAC-SHA256-Wert mit `PRODUCT_KEY_HMAC_SECRET`, ein nicht-geheimer Schlüsselpräfix und das interne Produktfeld. Das Formular enthält kein Eingabefeld für Produktschlüssel. Der Klartext darf nicht in Auditdaten, Logs oder persistentem Browser-Code erscheinen.

Für Wachtwerk-Pro kann im Lizenzformular das Modul `Zeit-/Arbeitszeiterfassung` freigeschaltet werden. Das Ed25519-signierte Artefakt enthält dann `entitlements.time_tracking` mit `enabled: true` und dem gewählten `limitValue`. Optional können `deviceLimit` und `employeeLimit` gesetzt werden. Die Felder werden ebenfalls in der Datenbank persistiert und gegen positive Ganzzahlen bis `1000000` validiert.

## Dokumentation des time_tracking-Moduls

- [Lizenzmodell und signiertes Artefakt](docs/TIME_TRACKING_LICENSE.md)
- [Adminoberfläche und Lizenzverwaltung](docs/TIME_TRACKING_ADMIN.md)
- [Migration, Docker, Caddy und Redeploy](docs/TIME_TRACKING_DEPLOYMENT.md)
- [Lokale Test- und Docker-Ergebnisse](docs/TIME_TRACKING_TEST_REPORT.md)
- [16-Punkte-Abschlussbericht](docs/TIME_TRACKING_FINAL_REPORT.md)

## Betrieb des time_tracking-Moduls

Vor dem ersten Einsatz muss die aktualisierte Anwendung auf dem Zielhost deployed werden. Beim Start werden bestehende Migrationen einschließlich `0005_time_tracking.sql` angewendet. Die öffentliche Admin- und Public-UI ist erst nach dem Redeploy sichtbar; ein lokaler Docker-Build oder ein Git-Push aktualisiert den Live-Server nicht automatisch.

Vor einer echten Freischaltung sind erforderlich:

- Migration `0005_time_tracking` auf der tatsächlichen Datenbank prüfen;
- reale Signatur-, Admin- und Datenbank-Secrets geschützt bereitstellen;
- Caddy und HTTPS neu laden beziehungsweise die Container neu starten;
- `https://alfasecuritysoft.de/lizens/alfa/server/admin` nach dem Redeploy im Browser prüfen;
- eine echte Wachtwerk-Pro-Lizenz mit bewusst gewählten Limits ausstellen;
- Aktivierung und Statusprüfung mit einer autorisierten Installation durchführen.

SSH allein bestätigt keinen Deployment-Zugriff. DNS, TLS, Registry, Datenbankmigration und öffentliche UI müssen separat verifiziert werden. Keine privaten Schlüssel oder echte Geheimnisse in Git oder Dateien des Repositorys aufnehmen.

## Datenbank und Migrationen

Beim Start werden alle noch nicht angewendeten SQL-Migrationen aus `migrations/` in einer Einzelsql-Transaktion angewendet. Bereits angewendete Migrationen werden per SHA-256-Prüfsumme gegen Änderungen geschützt.

Neue Migrationen erhalten eine höhere, unveränderliche Versionsnummer. Die erste Migration legt keine Demo-, Tenant-, Lizenz- oder Aktivierungszeilen an.

## API

Die öffentliche API, Aktivierungs- und Status-Endpunkte sowie die Adminschnittstelle sind in [docs/API.md](docs/API.md) beschrieben.

Wichtige Betriebsregeln:

- Ed25519-signierte Lizenzartefakte enthalten eine KID-Angabe.
- Private Signaturschlüssel werden nur in der Laufzeitkonfiguration gehalten.
- Aktivierungs- und Adminschnittstellen sind getrennt.
- `POST /api/v1/activate` und `POST /api/v1/status` sind öffentlich, benötigen aber kein Bearer-Token; das Ed25519-signierte Artefakt und die registrierte Installation autorisieren die Anfrage.
- Aktivierungslimits werden pro Lizenz serverseitig erzwungen.
- Nicht lizenzpflichtige Sicherheits- und Objektberechtigungsfunktionen dürfen nicht still durch Lizenzserverausfälle verändert werden.

## Backup und Restore

```sh
./scripts/backup.sh
./scripts/restore.sh backups/license-server-YYYYMMDD-HHMMSS.sql.gz
```

Backups werden unter `backups/` mit Dateirechten `0600` erstellt. Das Verzeichnis ist von Git ausgeschlossen. Vor einem Restore muss die Datenbank isoliert und das Backup verschlüsselt übertragen bzw. verschlüsselt gespeichert sein.

Der Restore fordert eine manuelle Eingabe `JA` und führt das SQL in einer Einzelsql-Transaktion aus. Weitere Einzelheiten stehen in [docs/OPERATIONS.md](docs/OPERATIONS.md), [docs/MIGRATION.md](docs/MIGRATION.md) und [docs/KEY_ROTATION.md](docs/KEY_ROTATION.md).

## Sicherheit

- Keine privaten PEM-, P12-, PFX- oder Schlüsseldateien in Git
- Keine echten Datenbank-, Admin- oder Aktivierungstokens in der Umgebungsvorlage
- Keine Signaturen, privaten Schlüssel, Passwörter oder Aktivierungstokens in Logs
- Produktivbetrieb nur über HTTPS und geschützte Datenbankzugänge
- Regelmäßige Recovery-Tests und Rotation der Signaturschlüssel
