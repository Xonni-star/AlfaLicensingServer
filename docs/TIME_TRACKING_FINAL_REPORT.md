# Zeit-/Arbeitszeiterfassung: Abschlussbericht

Stand: 8. Dezember 2026

## 16-Punkte-Abschlussbericht

1. **Umfang:** Das Eigenmodul `time_tracking` wurde für Wachtwerk-Pro in den bestehenden Lizenzserver integriert. Es ist kein separates Produkt und erzeugt keine Demodaten.

2. **Architektur:** Der bestehende Stand verwendet Express 5, PostgreSQL 16, Ed25519-signierte Lizenzartefakte, Admin-Session-/CSRF-Schutz, öffentliche Aktivierungs- und Statusrouten sowie Docker/Caddy.

3. **Datenmodell:** `license_entitlements` bleibt die zentrale Entitlement-Tabelle. Migration `0005_time_tracking.sql` ergänzt optional `device_limit` und `employee_limit` mit CHECK-Bereichen von `1` bis `1000000`.

4. **Migration:** Die Migration enthält nur Schemaänderungen, keine Inserts und keine Produkt-, Tenant-, Lizenz- oder Aktivierungsdaten. Der Startprozess wendet noch fehlende Migrationen in einer Einzelsql-Transaktion an.

5. **Policy:** `src/licensing/license-policy.js` kennt `time_tracking` als Feature `Zeit-/Arbeitszeiterfassung`. Allgemeine und optionale Limits werden serverseitig als positive Ganzzahlen validiert.

6. **Kompatible Eingaben:** Beim API-Import werden `devicesLimit` und `employeesLimit` akzeptiert und vor der Persistenz beziehungsweise Signatur zu `deviceLimit` und `employeeLimit` normalisiert.

7. **Persistenz:** `createLicense` schreibt `limit_value`, `device_limit` und `employee_limit` in `license_entitlements`. Die Lizenzliste gibt diese Werte über JSON-Felder zurück.

8. **Signiertes Artefakt:** Aktiviertes `time_tracking` wird als `entitlements.time_tracking` mit `enabled: true` und `limitValue` signiert. Optional gesetzte `deviceLimit`- und `employeeLimit`-Werte werden ebenfalls signiert.

9. **Admin-UI:** `public/index.html` enthält die Checkbox `Zeit-/Arbeitszeiterfassung`; `public/app.js` sendet allgemeines, Geräte- und Mitarbeiterlimit. Die Aktualisierung erscheint erst nach einem Redeploy.

10. **Lizenzformular:** Tenant, Produkt, Edition, Ablaufdatum und Aktivierungslimit bleiben erforderlich beziehungsweise optional wie zuvor. Das neue Modul wird im Entitlement-Feld der Lizenzanlage gewählt.

11. **Lizenzverwaltung:** Aktive Lizenzen können über die bestehende Widerrufaktion außer Betrieb gesetzt werden. Die Dokumentation trennt klar zwischen Widerruf, Ablauf und dem noch nicht implementierten generischen Sperr-/Verlängerungsworkflow.

12. **API:** `POST /admin/api/licenses` erzeugt und signiert die Lizenz. `POST /api/v1/activate` und `POST /api/v1/status` geben aktive Entitlements über das signierte Artefakt zurück.

13. **Sicherheit:** Keine privaten Schlüssel oder echten Secrets wurden committed. Signatur, gespeichertes Artefakt, Produktbindung, Lizenzstatus, Ablauf und Aktivierungsgrenzen werden weiterhin serverseitig geprüft.

14. **Tests:** Der abschließende lokale Lauf bestand 29 von 29 Tests. `npm audit --omit=dev` meldete 0 Schwachstellen. Die geänderten JavaScript-Dateien bestanden Syntaxprüfungen.

15. **Docker:** Das lokale Docker-Image `alfa-license-server:time-tracking-test` wurde erfolgreich gebaut. Temporäre Compose-/Public-Base-Path-Prüfungen waren in der Repository-Verifikation dokumentiert. Das bestätigt keine Produktivpublikation.

16. **Bekannter Live-Status und offene Punkte:** Ein Live-Redeploy, eine angewendete Migration `0005_time_tracking`, eine sichtbare öffentliche Checkbox und eine reale Wachtwerk-Pro-Aktivierung sind nicht bestätigt. SSH bestätigt keinen Deployment-Zugang. Vor einem echten Betrieb sind HTTPS-/Caddy-Redeploy, Secret-Konfiguration, Datenbankmigration, Public-/Admin-Browserprüfung und End-to-End-Prüfung erforderlich.
