# Datenbankmigrationen

## Ablauf

`src/db/migrate.js` liest numerisch sortierte SQL-Dateien unter `migrations/`, berechnet den SHA-256-Checksum und schreibt angewendete Versionen in `schema_migrations`.

- Eine bereits angewendete Migration mit verändertem Inhalt wird abgewiesen.
- Jede neue Migration wird in einer Einzelsql-Transaktion ausgeführt.
- Fehler führen zu einem Rollback der Migration.
- Es werden keine Demo-/Seed-Zeilen eingefügt.

## Neue Migration

Eine neue Datei erhält eine höhere Nummer und ist nicht veränderbar, sobald sie angewendet wurde. Beispiel:

```text
migrations/0002_activation.sql
```

Die Migration muss neue Tabellen, Indizes oder CHECK-Constraints vollständig enthalten. Down-SQL ist separat in der Betriebsdokumentation zu verwalten.

Migration `0003_product_keys` ergänzt die Produkt-Key-Felder `key_hash` und `key_prefix`. Bestehende Produktzeilen ohne Produktschlüssel-Hash werden deaktiviert, damit kein ungesicherter Legacy-Key als gültig behandelt werden kann. Neue Produkte erhalten den Hash erst über die serverseitige Generatorlogik.

Migration `0005_time_tracking` ergänzt an `license_entitlements` die optionalen Felder `device_limit` und `employee_limit`. Beide Felder akzeptieren nur positive Ganzzahlen bis `1000000` oder `NULL`. Die Migration enthält keine Produkt-, Tenant-, Lizenz- oder Demodaten.
