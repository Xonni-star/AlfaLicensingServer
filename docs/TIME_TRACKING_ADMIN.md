# Zeit-/Arbeitszeiterfassung: Adminbetrieb

Stand: 8. Dezember 2026

Diese Anleitung beschreibt die derzeit implementierte Adminoberfläche des Lizenzservers. Die UI wird erst nach einem erfolgreichen Redeploy des aktualisierten Containers angezeigt.

## Voraussetzungen

- Administrator-Login funktioniert.
- Ein aktiver Tenant ist vorhanden.
- Ein aktives verwaltetes Produkt ist vorhanden.
- Für die Umgebung sind Migration und Signaturschlüssel konfiguriert.
- Für Wachtwerk-Pro ist kein automatischer Seed oder keine Demoanlage vorgesehen.

## Lizenz erstellen

1. Unter `Lizenzen` das Formular `Lizenz ausstellen` öffnen.
2. Einen Tenant auswählen.
3. Das verwaltete Wachtwerk-Pro-Produkt auswählen.
4. Edition eingeben.
5. Ablaufdatum auswählen.
6. Optional ein Aktivierungslimit setzen.
7. Das Modul `Zeit-/Arbeitszeiterfassung` auswählen.

Wenn das Modul ausgewählt ist, werden zusätzlich angezeigt:

- Allgemeines Limit;
- Geräte-Limit;
- Mitarbeiter-Limit.

Jedes Limit ist optional. Zulässig sind positive Ganzzahlen von `1` bis `1000000`. Leere Felder bedeuten kein separates Limit für dieses Feld.

Nach `Lizenz signieren und speichern`:

- erstellt der Server die Lizenz;
- persistiert die Entitlements;
- signiert das Ed25519-Artefakt;
- schreibt einen Audit-Eintrag;
- zeigt die Lizenz in der Tabelle.

Das Formular darf keine Geheimnisse oder privaten Schlüssel enthalten.

## Entitlement prüfen

In der Lizenzliste zeigt die Entitlement-Spalte aktive Freischaltungen. Bei `time_tracking` werden zusätzlich:

- allgemeines Limit;
- Geräte-Limit;
- Mitarbeiter-Limit

sofern sie gesetzt sind, dargestellt.

Das gespeicherte Artefakt kann über `Artefakt laden` heruntergeladen werden. Das Artefakt soll für aktiviertes `time_tracking` mindestens enthalten:

```json
"time_tracking": {
  "enabled": true,
  "limitValue": "im Formular gesetzter Wert",
  "deviceLimit": "optional gesetzter Wert",
  "employeeLimit": "optional gesetzter Wert"
}
```

Die Feldwerte sind echte Lizenzwerte der jeweiligen Ausgabe. Keine Beispiel-, Demo- oder Platzhalterwerte dürfen als reale Lizenzdaten verwendet werden.

## Aktivierungs- und Statusprüfung

Die Wachtwerk-Pro-Installation verwendet die öffentliche Lizenz-API:

- `POST /api/v1/activate`;
- `POST /api/v1/status`.

Die Requests benötigen kein Bearer-Token; Autorisierung erfolgt über das Ed25519-signierte Artefakt und die registrierte Installations-ID. Die Installation erhält daraus Status und Entitlements.

## Lizenz verlängern

Im aktuellen Repository gibt es weder eine Adminformularaktion noch einen API-Endpunkt zum Verlängern einer bestehenden Lizenz durch Änderung des Ablaufdatums. Für eine neue Gültigkeit ist der vorgesehene Ablauf:

1. Eine neue Lizenz über das bestehende Formular ausstellen;
2. Die neue Lizenz an den vorgesehenen Tenant und das vorgesehene Wachtwerk-Pro-Produkt binden;
3. `time_tracking` mit den gewünschten Limits erneut freischalten;
4. Das neue signierte Artefakt an die Installation übergeben.

Direkte Datenbankänderungen am Ablaufdatum oder am Artefakt sind keine Ersatzfunktion für einen dokumentierten Verlängerungsprozess.

## Lizenz sperren

Der Datenbankstatus enthält einen Status `gesperrt`, aber die aktuelle UI stellt hierfür keine eigene Sperraktion bereit. Eine Sperrung darf nicht als Widerruf oder Ablauf simuliert werden. Dafür ist eine klar freigegebene Implementierung von Status- oder Sperr-API und UI erforderlich.

Bis diese Aktion implementiert ist:

- nicht den gespeicherten Signaturschlüssel ändern;
- nicht das Artefakt manuell verändern;
- keine nicht dokumentierte Datenbankänderung als Produktsperre verwenden.

## Lizenz widerrufen

Die aktuelle Adminoberfläche bietet für aktive Lizenzen die Aktion `Widerrufen`.

1. In der Lizenzliste `Widerrufen` auswählen.
2. Einen Widerrufsgrund mit mindestens drei Zeichen eingeben.
3. Die Aktion bestätigen.

Der Server setzt Status `widerrufen`, Widerrufszeit und Grund, widerruft aktive Aktivierungen und schreibt ein Audit-Ereignis. Das Artefakt wird damit nicht mehr als aktive Lizenz verwendet.

Der entsprechende API-Endpunkt ist:

```text
POST /admin/api/licenses/:id/revoke
```

Mutierende Requests benötigen CSRF-Token und Same-Origin-Prüfung.

## Artefakt herunterladen

Das Menü `Artefakt laden` liefert das signierte JSON-Artefakt als Download. Private Schlüssel dürfen dabei nicht mitgeliefert oder angezeigt werden.
