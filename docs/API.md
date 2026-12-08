# Lizenzserver-API

Alle Antworten verwenden JSON. Request-IDs werden als `x-request-id` gesetzt oder übernommen.

Die öffentliche Anwendung verwendet `/lizens/alfa/server` als Basis-Pfad:

- `https://alfasecuritysoft.de/lizens/alfa/server/admin`
- `https://alfasecuritysoft.de/lizens/alfa/server/api/v1/...`

Lokal bleiben zusätzlich Port-Root-Routen wie `/admin` und `/api/v1/...` für Tests erreichbar.

## Betrieb

### `GET /api/health`

Prüft Datenbankverbindung und antwortet bei Erreichbarkeit mit HTTP 200.

## Öffentliche Schlüssel

### `GET /api/v1/public-key/:kid`

Gibt Algorithmus und öffentlichen PEM-Schlüssel des aktiven KID zurück.

## Aktivierungs-API

Diese öffentlichen Endpunkte benötigen kein Bearer-Token. Die Autorisierung erfolgt ausschließlich über das Ed25519-signierte Lizenzartefakt, die Lizenz-ID, den aktiven Lizenz-/Tenant-/Produktstatus und die serverseitig registrierte Installation.

### `POST /api/v1/activate`

Eingabe:

```json
{
  "artifact": {
    "alg": "Ed25519",
    "kid": "key-id",
    "payload": {},
    "signature": "base64url-signatur"
  },
  "installationId": "installationskennung"
}
```

Prüfungen:

- Ed25519-Signatur;
- bekannter KID;
- Lizenz-ID in der Lizenzdatenbank;
- aktiver Tenant und Lizenzstatus;
- Ablaufdatum;
- nicht widerrufene Aktivierung;
- produktgebundene Lizenz-ID;
- aktives Aktivierungslimit;
- keine Manipulation des gespeicherten Artefakts;
- keine mehrfache separate Aktivierung derselben Installation;
- bekannte Entitlements.

### `POST /api/v1/status`

Eingabe:

```json
{
  "artifact": {},
  "installationId": "installationskennung"
}
```

Die Antwort enthält Status, Entitlements, Ablaufdatum und Offline-Grenze.

## Admin-API

Die Admin-API verwendet eine HttpOnly-Session und CSRF-Token.

- `POST /admin/api/login`
- `POST /admin/api/logout`
- `GET /admin/api/me`
- `GET /admin/api/tenants`
- `POST /admin/api/tenants`
- `GET /admin/api/products`
- `POST /admin/api/products`
- `PATCH /admin/api/products/:id`
- `GET /admin/api/licenses`
- `POST /admin/api/licenses`
- `GET /admin/api/licenses/:id/artifact`
- `POST /admin/api/licenses/:id/revoke`
- `GET /admin/api/audit`

Mutierende Admin-Requests benötigen `X-CSRF-Token`. `Origin` muss dem Host oder der konfigurierten öffentlichen Adresse entsprechen.

`POST /admin/api/products` akzeptiert ausschließlich `name`. Der Server generiert einen eindeutigen Produktschlüssel, speichert nur dessen HMAC-SHA256-Wert und gibt den Klartext einmalig als `product.oneTimeKey` zurück. Das Feld darf nicht in Audit- oder Logdaten übernommen werden.
