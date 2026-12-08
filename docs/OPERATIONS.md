# Lizenzserver Betrieb

## Voraussetzungen

- Docker Engine und Docker Compose;
- PostgreSQL-Datenbank im separaten Compose-Stack;
- Ed25519-Privatschlüssel als Secret;
- starker Administratorpassworthash;
- öffentlich erreichbarer HTTPS-Endpunkt.

## Geheimnisse

Die folgenden Werte dürfen nicht in Git, Images oder Datenbank-Logs liegen:

- `LICENSE_SIGNING_PRIVATE_KEY_PEM`
- `LICENSE_ADMIN_PASSWORD_HASH`
- `LICENSE_DB_PASSWORD`

Die privaten Schlüssel werden beim Deploy über Secret-/Environment-Mechanismus bereitgestellt. Der Public-Key-Endpunkt liefert nur den öffentlichen Schlüssel.

## Start

```sh
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile public up -d --build
docker compose ps
curl -fsS https://lizenz.example/api/health
```

Beim Start werden Migrationen angewendet und der öffentliche Signing-Key in der Datenbank aktualisiert. Es werden keine Demo- oder Seed-Daten angelegt.

`POST /api/v1/activate` und `POST /api/v1/status` benötigen kein Bearer-Token. Beide Requests müssen ein Ed25519-signiertes Lizenzartefakt enthalten. Die serverseitige Prüfung bindet Lizenz-ID, KID, Signatur, Produkt, Tenant, Ablaufdatum, Widerrufstatus und Aktivierungslimit.

## Öffentliche URL und Basis-Pfad

Der verbindliche öffentliche Pfad ist:

- `https://alfasecuritysoft.de/lizens/alfa/server/admin`
- `https://alfasecuritysoft.de/lizens/alfa/server/api/v1/...`
- `https://alfasecuritysoft.de/lizens/alfa/server/api/health`

Setzen Sie in der Deploy-Umgebung:

```text
PUBLIC_BASE_PATH=/lizens/alfa/server
PUBLIC_ORIGIN=https://alfasecuritysoft.de/lizens/alfa/server
COOKIE_PATH=/lizens/alfa/server
LICENSE_PUBLIC_DOMAIN=alfasecuritysoft.de
COOKIE_SECURE=true
```

Ein weiteres Pflicht-Secret ist:

```text
PRODUCT_KEY_HMAC_SECRET=<mindestens 32 zufaellige Zeichen>
```

Es muss außerhalb von Git in einem Secret-Manager oder einer geschützten Environment-/Dateiablage liegen. Eine Änderung invalidiert die Zuordnung vorhandener gespeicherter Produkt-Key-Hashes nicht automatisch; deshalb keine Rotation ohne Migrations-/Bereinigungsplan durchführen.

Caddy darf keine stillen Aliasse für andere Schreibweisen einrichten. Insbesondere wird kein `license`, `lizenz`, `licenses` oder anderer Weg ergänzt.

DNS/TLS sind externe Änderungen:

1. `alfasecuritysoft.de` auf den Lizenzserver-Host zeigen lassen.
2. HTTP/80 und HTTPS/443 zum Caddy-Container freigeben.
3. Das bestehende Reverse-Proxy-Routing außerhalb von Caddy auf `/lizens/alfa/server` weiterleiten.
4. Caddy auf TLS-Zertifikat-Ausstellung warten lassen.
5. Danach den öffentlichen Admin- und API-Health-Endpunkt testen.

Der Server prüft nicht, ob DNS oder Zertifikate extern korrekt eingerichtet sind.

## Logs

Container-Logs dürfen keine Signatursignaturen, privaten Schlüssel, Passwörter oder Aktivierungstokens enthalten. Request-IDs werden vom Server an Responses angehängt und in sicherheitsrelevanten Auditaktionen gespeichert.

## Backup

```sh
./scripts/backup.sh
```

Zusätzlich sind verschluesselter Offsite-Transport und Recovery-Tests erforderlich.

## Restore

```sh
./scripts/restore.sh backups/license-server-YYYYMMDD-HHMMSS.sql.gz
```

Ein Restore darf erst auf einer isolierten Testinstanz freigegeben werden.
