# Zeit-/Arbeitszeiterfassung: Lizenzmodell

Stand: 8. Dezember 2026

## Zweck

Das Modul `time_tracking` aktiviert die Zeit-/Arbeitszeiterfassung für Wachtwerk-Pro. Es ist kein separates Produkt und kein generiertes Demomodul: Die Freischaltung wird auf der vorhandenen Lizenz des verwalteten Produkts als Entitlement gespeichert und signiert.

## Datenmodell

Die Basis bleibt unverändert:

- Tenant;
- Produkt;
- Lizenz;
- Lizenz-Entitlements;
- Aktivierungen;
- Signaturschlüssel;
- Widerruf- und Auditdaten.

Migration `0005_time_tracking` erweitert `license_entitlements` um:

- `device_limit`: optionales Geräte-Limit;
- `employee_limit`: optionales Mitarbeiter-Limit.

Beide Spalten akzeptieren `NULL` oder eine positive Ganzzahl von `1` bis `1000000`. Die Migration enthält keine Datenzeilen, insbesondere keine Demo-Lizenzen oder Platzhalterprodukte.

## Freischaltung

Im Adminformular wird `time_tracking` über den Eintrag `Zeit-/Arbeitszeiterfassung` ausgewählt. Die Entitlement-Eingabe hat folgende logische Form:

```json
{
  "feature": "time_tracking",
  "enabled": true,
  "limitValue": "optional",
  "deviceLimit": "optional",
  "employeeLimit": "optional"
}
```

Nach Servervalidierung wird `enabled` als Boolean gespeichert. `limitValue` wird als Ganzzahl oder `null` gespeichert. Ein gesetztes `deviceLimit` beziehungsweise `employeeLimit` wird als Ganzzahl gespeichert; leere Eingaben werden nicht in das signierte Artefakt aufgenommen.

Die API-Importpfade akzeptieren außerdem die kompatiblen Schreibweisen `devicesLimit` und `employeesLimit`. Vor dem Signieren werden sie kanonisch auf `deviceLimit` beziehungsweise `employeeLimit` normalisiert.

## Signiertes Artefakt

Bei aktiver Freischaltung enthält der signierte Payload unter `entitlements.time_tracking` mindestens:

```json
{
  "enabled": true,
  "limitValue": 250
}
```

Bei gesetzten Limits zusätzlich:

```json
{
  "enabled": true,
  "limitValue": 250,
  "deviceLimit": 40,
  "employeeLimit": 100
}
```

Die Werte `250`, `40` und `100` sind ausschließlich ein nicht-produktives Schema-Beispiel. Der Lizenzserver übernimmt keine Produktivwerte und erzeugt keine Demodaten.

Das vollständige Artefakt enthält neben Entitlements auch Lizenz-ID, Tenant-ID, Produkt-ID, Produkt-Slug, Edition, Ausstellungs-/Ablaufdatum, Offline-Grenze, KID und Ed25519-Signatur. Das Backend prüft das Artefakt bei Aktivierung und Statusabfrage erneut gegen Signatur, bekannten KID, gespeichertes Produkt und Lizenzstatus.

## Persistenz und Ausgabe

Beim Anlegen einer Lizenz führt `createLicense` die Entitlement-Validierung durch und erstellt anschließend:

1. Die Lizenzzeile;
2. je Entitlement eine Zeile in `license_entitlements`;
3. das signierte Lizenzartefakt;
4. einen Audit-Eintrag.

Beim Auflisten wird für `time_tracking` zusätzlich das Geräte- und Mitarbeiterlimit ausgegeben:

```json
{
  "time_tracking": {
    "enabled": true,
    "limitValue": 250,
    "deviceLimit": 40,
    "employeeLimit": 100
  }
}
```

Die tatsächlichen Werte hängen von der erstellten Lizenz ab.

## Sicherheit

- Keine privaten Schlüssel oder Secrets werden in Migrationen, Dokumentation oder Tests committed.
- Die Signatur wird mit dem Ed25519-Laufzeitschlüssel erstellt.
- Das gespeicherte Artefakt muss mit dem vom Client übermittelten Artefakt übereinstimmen.
- Deaktivierte, abgelaufene, gesperrte oder widerrufene Lizenzen erhalten keine aktive Entitlement-Nutzung.
- `limitValue`, `deviceLimit` und `employeeLimit` werden serverseitig validiert; Clientwerte werden nicht allein vertraut.

## Aktueller Umfang

Der Implementierungsstand unterstützt Freischaltung, Limits, Persistenz, signiertes Artefakt und Aktivierungs-/Statusausgabe. Eine eigene Wachtwerk-Pro-Laufzeitintegration oder ein produktives End-to-End-Deployment ist damit nicht belegt.
