# Browser-Testanweisungen

Diese Prüfschritte gelten fuer den Lizenzserver. Kein Schritt erzeugt Demo-, Seed- oder Platzhalterdaten.

## Lokal

1. `.env` mit echten lokal verwalteten Secrets und einem eigenen Test-Ed25519-Schluessel erstellen.
2. `docker compose up -d --build`.
3. `http://127.0.0.1:8096/admin` öffnen.
4. Alternativ `http://127.0.0.1:8096/lizens/alfa/server/admin` pruefen.
5. Mit den konfigurierten Administratorzugangsdaten anmelden.
6. Unter **Produkte** ein reales Testprodukt anlegen.
   - Kein Produktschlüsselfeld ist sichtbar.
   - Nach erfolgreicher Anlage wird der automatisch erzeugte Klartext einmalig angezeigt.
   - Der Klartext darf nicht nachladebar im Browser, Log oder Audit erscheinen.
7. Unter **Tenants** einen realen Tenant anlegen.
8. Unter **Lizenzen** das Testprodukt auswählen und eine Lizenz ausstellen.
9. Produkt bearbeiten und deaktivieren; eine Lizenz darf danach nicht mehr fuer das deaktivierte Produkt ausgestellt werden.

## Cookie und CSRF

- Die Browser-Entwicklerwerkzeuge müssen fuer den Public-Betrieb einen HttpOnly-Session-Cookie mit `Path=/lizens/alfa/server` anzeigen.
- Mutierende Requests müssen ein gültiges `X-CSRF-Token` senden.
- Requests mit falschem oder fehlendem CSRF-Token müssen HTTP 403 erhalten.
- Der Login und alle Mutationen müssen nur mit dem konfigurierten Origin funktionieren.

## Öffentlich

Erst nach DNS- und TLS-Einrichtung testen:

1. `https://alfasecuritysoft.de/lizens/alfa/server/admin` öffnen.
2. `https://alfasecuritysoft.de/lizens/alfa/server/api/health` als Health-Endpunkt prüfen.
3. Assets aus `/lizens/alfa/server/app.css` und `/lizens/alfa/server/app.js` prüfen.
4. Adminanmeldung, Produktanlage, Produktbearbeitung, Deaktivierung und Lizenzanlage prüfen.
5. Keine Weiterleitung oder Rewrite-Version fuer eine andere Schreibweise testen oder einbauen.
