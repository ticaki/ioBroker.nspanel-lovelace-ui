# Adapterinstallation und Inbetriebnahme des Panels

Von Hand geflasht wird **nur Tasmota**. Alles weitere erledigt der Adapter: Er schiebt die MQTT- und Tasmota-Einstellungen auf das Panel, installiert den **Berry-Treiber** und spielt die **TFT-Firmware** auf das Display. Dafür muss das Panel nur über MQTT erreichbar sein und selbst ins Internet kommen.

Inhalt:
- [1. Voraussetzungen](#1-voraussetzungen)
- [2. MQTT-Verbindung einstellen](#2-mqtt-verbindung-einstellen)
- [3. Panel anlegen und initialisieren](#3-panel-anlegen-und-initialisieren)
  - [3.1 Panel aktualisieren](#31-panel-aktualisieren)
- [4. Was die Initialisierung tut](#4-was-die-initialisierung-tut)
- [5. Nach der Initialisierung](#5-nach-der-initialisierung)
- [6. Wenn es klemmt](#6-wenn-es-klemmt)
- [Fallstricke](#fallstricke)

## 1. Voraussetzungen

- **Tasmota** läuft auf dem Panel ([NSPanel flashen](NSPanel-flashen)). Berry-Treiber und TFT-Firmware **nicht** von Hand aufspielen.
- Die **HTTP API von Tasmota ist eingeschaltet** — siehe Hinweis unten.
- Das Panel hat eine **feste IP** (im Router reservieren) und **Internetzugang** — es lädt den Berry-Treiber und die TFT-Datei selbst herunter.
- Ein **MQTT-Broker** ist erreichbar: entweder der eingebaute Server des Adapters oder ein externer (Mosquitto, MQTT-Adapter).
- Der Adapter ist installiert und eine Instanz angelegt.

> [!IMPORTANT]
> **HTTP API einschalten!** Seit Tasmota **15.4.0.2** ist sie nach dem Flashen **aus**. Der Adapter überträgt die Einstellungen aber per HTTP (`http://<IP>/cm?cmnd=…`) — ohne HTTP API scheitert die Initialisierung sofort. Einschalten in der Tasmota-Weboberfläche unter **Configuration → Configure Other → „HTTP API enable"** oder auf der Tasmota-Konsole mit `SetOption128 1`.

> ⚠️ **War das Panel schon einmal mit einem anderen Host verbunden?** Dann auf der Tasmota-Konsole einmal `reset 4` ausführen, damit die alte Verbindung vergessen wird.
> **Nach dem Einspielen eines ioBroker-Backups** die Panels aus der Konfiguration löschen und neu anlegen — die TLS-Zertifikate werden dabei neu erzeugt, sonst scheitert die Kopplung.

## 2. MQTT-Verbindung einstellen

Instanz-Einstellungen → Tab **MQTT-Server Einstellungen**.

<img alt="MQTT-Server Einstellungen" src="../Pictures/Installation/install-01-mqtt-server.png" width="100%"/>

- **Eigener MQTT-Server des Adapters** (empfohlen): Haken setzen und auf **Fülle automatisch MQTT-Anmeldeinformationen und Port aus** klicken. Der Adapter sucht einen freien Port, damit es keinen Streit mit anderen Adaptern gibt (Shelly, Sonoff …); läuft sein eigener Server schon, behält er dessen Port. Bei der späteren Initialisierung werden **alle** MQTT-Einstellungen im Tasmota überschrieben und auf diesen Server gezogen.
- **Externer Broker** (Mosquitto oder MQTT-Adapter): die vier Felder selbst ausfüllen.
  - *IP zum externen MQTT-Server* — beim MQTT-Adapter die IP des ioBroker-Hosts.
  - *MQTT-Port* — der Port, auf dem der externe Broker lauscht: bei Mosquitto in der Regel 1883, beim MQTT-Adapter der dort eingestellte Port.
  - *MQTT-Benutzername* und *MQTT-Passwort* — damit meldet sich das Panel am Broker an.
- **Tasmota WebUI-Passwort verwenden**: nur nötig, wenn die Weboberfläche des Panels durch ein Passwort geschützt ist. Der Adapter braucht diesen Zugang, um den Berry-Treiber zu installieren.

Danach **speichern** und auf den Tab *NSPanel-Einstellungen* wechseln.

## 3. Panel anlegen und initialisieren

Instanz-Einstellungen → Tab **NSPanel-Einstellungen**.

<img alt="NSPanel-Einstellungen mit dem Bereich NSPanel-Initialisierung" src="../Pictures/Installation/install-02-nspanel-einstellungen.png" width="100%"/>

Im Bereich **NSPanel-Initialisierung** ausfüllen:

| Feld | Bedeutung |
|---|---|
| *IP von ioBroker* | erscheint **nur**, wenn der eingebaute MQTT-Server genutzt wird: die Adresse, unter der das Panel den ioBroker erreicht |
| *IP des Panel* | die feste IP des Panels im Netz |
| *Panelname (eindeutig)* | frei wählbar, taucht später als Name des Skripts und der Datenpunkte auf |
| *MQTT-Topic (eindeutig)* | das Topic, unter dem das Panel sendet und lauscht |
| *NSPanel-Hardwaremodell* | EU-Querformat, US-Hochformat oder US-Querformat |
| *Zeitzone* | Zeitzone des Panels |

Dann den Knopf **NSPanel-Initialisierung** drücken und die Rückfrage bestätigen. ⚠️ **Am Ende erscheint ein Dialog mit „Speichern" und „Stornieren" — erst „Speichern" übernimmt das Panel in die Konfiguration.** Danach erscheint es als Karte in der Liste darunter — mit Verbindungsstatus, MAC-Adresse, IP, Topic und Modell, dazu ein Stift zum Bearbeiten, ein Papierkorb zum Löschen und **Tasmota-Konsole öffnen** für den direkten Sprung in die Weboberfläche des Panels.

### 3.1 Panel aktualisieren

Ein bereits angelegtes Panel lässt sich jederzeit neu übertragen. Dazu auf der Panelkachel den **Stift** drücken: IP, Panelname, Topic und Modell werden nach oben ins Formular kopiert, der Rahmen blinkt kurz. Weil es das Topic schon gibt, heißt der Knopf jetzt **NSPanelkonfiguration aktualisieren**.

<img alt="Panelkachel mit Stift und das per Stift gefüllte Formular mit dem Knopf NSPanelkonfiguration aktualisieren" src="../Pictures/Installation/install-03-panel-aktualisieren.png" width="100%"/>

Nach dem Klick auf den Knopf kommt eine Rückfrage; erst **Starten** setzt die Aktualisierung in Gang, **Abbrechen** lässt alles, wie es ist.

<img alt="Rückfrage vor dem Aktualisieren der NSPanelkonfiguration" src="../Pictures/Installation/install-04-rueckfrage-aktualisieren.png" width="100%"/>

Die Aktualisierung läuft **dieselben drei Schritte** wie die Ersteinrichtung ([4. Was die Initialisierung tut](#4-was-die-initialisierung-tut)): MQTT-Zugang übertragen, Grundeinstellungen samt NSPanel-Template und Zeitzone übertragen, Berry-Treiber und TFT-Firmware neu aufspielen und die Skripte anlegen. Sie dauert deshalb genauso lange — rund zehn Minuten. Die etwa 40 Sekunden in der Rückfrage sind die Zeit, in der der Adapter gesperrt ist, nicht die Dauer der ganzen Aktualisierung. Der Admin meldet dieselben drei Meilensteine. ⚠️ **Auch hier übernimmt erst „Speichern" im Dialog am Ende das Ergebnis in die Konfiguration.**

Wofür man die Aktualisierung braucht:

- **neue MQTT-Zugangsdaten** oder ein **anderer Broker** (Tab *MQTT-Server Einstellungen* ändern, speichern, dann aktualisieren),
- eine **neue Zeitzone** — sie geht nur beim Einrichten oder Aktualisieren an das Panel,
- nach dem **Wiederherstellen eines Backups**,
- das Panel wurde **umbenannt** oder hat eine **neue IP** (im Formular ändern, das Topic bleibt),
- das **Display bleibt schwarz, weil Tasmota das NSPanel-Template verloren hat** — die Aktualisierung setzt Template und `Module 0` neu (siehe [Fallstricke](#fallstricke)).

Was das Formular, der Stift und die Rückfrage im Einzelnen tun, steht unter [NSPanel-Einstellungen → Panel anlegen oder aktualisieren](NSPanelsetting#2-panel-anlegen-oder-aktualisieren).

## 4. Was die Initialisierung tut

Der Admin meldet den Fortschritt in **drei Schritten**, der ganze Durchlauf dauert **rund zehn Minuten** — das meiste davon entfällt auf die TFT-Firmware.

| Meldung | Was dahinter passiert |
|---|---|
| **Schritt 1 von 3 erledigt: MQTT-Zugang übertragen, das Panel ist neu gestartet** | Der Adapter schreibt die MQTT-Zugangsdaten in das Tasmota und startet es neu. |
| **Schritt 2 von 3 erledigt: Grundeinstellungen und Zeitzone übertragen** | Die übrigen Tasmota-Optionen, das **NSPanel-Template** und die gewählte Zeitzone gehen auf das Panel, danach startet Tasmota neu. Gesendet wird ein Backlog mit `template {"NAME":"<Panelname>","GPIO":[0,0,0,0,3872,…],"FLAG":0,"BASE":1}; Module 0; <Zeitzone>; restart 1`. Die `3872` an fünfter Stelle setzt **GPIO4 auf „Output Lo"** — dieser Ausgang schaltet den **Strom für das Display** ein. `Module 0` macht das Template aktiv. |
| **Panel wurde erfolgreich initialisiert** (Schritt 3) | Der lange Schritt: Versionsliste holen, **Internetzugang des Panels prüfen** (es muss `raw.githubusercontent.com` erreichen), **Berry-Treiber installieren** (die vorhandene `autoexec.be` wird als `autoexec.old` gesichert, Tasmota lädt die passende Version per `UrlFetch` selbst herunter, danach Neustart), **TFT-Firmware aufspielen** (`FlashNextionAdv0` mit der zum Modell passenden `.tft`-Datei), **Skripte anlegen und starten**, Panel aktivieren. |

Im **Log** der Instanz lässt sich jeder Teilschritt mitlesen. Ist alles durch, zeigt das Panel den Bildschirmschoner.

## 5. Nach der Initialisierung

- Im Tab **Wartung** steht je Panel die installierte **Tasmota-Version**, die **TFT-Version** und die **Skriptversion**, jeweils mit einem Knopf zum Aktualisieren; *Skripte für alle Panels aktualisieren* macht das in einem Rutsch. Diese Knöpfe sind auch der Weg, den Berry-Treiber oder die TFT-Firmware später neu aufzuspielen.
- Seiten anlegen — **im Admin** ([Standard Pages](Pages)). Alle Seitentypen haben dort einen Editor.
- Den Bildschirmschoner einrichten: Screensaver – Admin.
- Das Konfigurationsskript ist nur für **erfahrene Nutzer in besonderen Konstellationen** nötig; als Einstiegsbeispiel gibt es [example_sendTo_script_iobroker.ts](https://github.com/ticaki/ioBroker.nspanel-lovelace-ui/blob/main/script/example_sendTo_script_iobroker.ts).
- **Fehlt im Admin eine Einstellung, bitte beim Entwicklerteam melden** ([Issue](https://github.com/ticaki/ioBroker.nspanel-lovelace-ui/issues)).

## 6. Wenn es klemmt

| Symptom | Ursache und Abhilfe |
|---|---|
| Direkt nach dem Bestätigen der Initialisierung: *Anfrage an das Panel fehlgeschlagen*, im Log `Error in nsPanelInit step 1 … TypeError: fetch failed` | Die **HTTP API von Tasmota ist aus** (Standard seit Tasmota 15.4.0.2) → unter *Configuration → Configure Other* „HTTP API enable" anhaken oder `SetOption128 1` auf der Konsole, dann neu initialisieren. Hilft das nicht: IP prüfen und ob der ioBroker-Host das Panel überhaupt erreicht (anderes VLAN/Subnetz, Firewall). |
| Panel verbindet sich nicht mit dem Broker | Das Panel hing vorher an einem anderen Host → `reset 4` auf der Tasmota-Konsole, danach neu initialisieren. |
| Nach einem ioBroker-Backup bleibt die Verbindung aus | Panels aus der Konfiguration löschen und neu anlegen (TLS-Zertifikate werden neu erzeugt). |
| Die Installation bleibt beim Berry-Treiber stehen | Das Panel kommt nicht ins Internet (DNS, Firewall, Gast-WLAN) — der Adapter prüft das vorher mit einem Ping auf `raw.githubusercontent.com`. |
| Meldung *Keine Download-Bestätigung von Tasmota nach der Berry-Installation erhalten* | Tasmota hat die Datei nicht geholt — Internetzugang und, bei geschütztem WebUI, das hinterlegte Passwort prüfen, dann Schritt 3 wiederholen. |
| Meldung *TFT-Firmware-Version konnte nicht online ermittelt werden* | Der **Adapter** selbst kommt nicht an die Versionsliste (Internet oder Proxy auf dem ioBroker-Host). |
| Der Adapter kommt nicht an die Tasmota-Oberfläche | Im Tab *MQTT-Server Einstellungen* **Tasmota WebUI-Passwort verwenden** einschalten und das Passwort hinterlegen. |
| TFT-Firmware soll eine Testversion sein | Im Tab *Globale Einstellungen* gibt es den Schalter für die **Beta-TFT**. Nur für Tests, im Normalbetrieb aus lassen. |
| Versionen im Tab *Wartung* bleiben auf `???` | Das Panel antwortet nicht über MQTT — Verbindung, Topic und Stromversorgung prüfen. Nach einem Adapterstart dauert es einen Moment, bis die Werte da sind. |
| Tasmota läuft, aber das **Display bleibt schwarz** | Meist hat Tasmota das NSPanel-Template verloren (`Module 1` statt `0`, GPIO4 nicht „Output Lo") → **NSPanelkonfiguration aktualisieren** ([3.1](#31-panel-aktualisieren)) oder den Backlog-Befehl aus der Logmeldung in die Tasmota-Konsole eingeben. Details unter [Fallstricke](#fallstricke). |
| Ein Panel soll ganz weg | Papierkorb auf der Panel-Karte entfernt den Eintrag aus der Konfiguration. Das Gerät selbst behält seine Tasmota-Einstellungen — soll es wirklich leer sein, hilft nur der Werksreset aus den *tasmotaTools* (Expertenmodus). |

## Fallstricke

- **HTTP API nach dem Flashen einschalten.** Tasmota liefert sie seit 15.4.0.2 ausgeschaltet aus; der Adapter kommt dann gar nicht erst an das Panel. Die Fehlermeldung (*fetch failed*) sagt das nicht — sie sieht aus wie ein Netzwerkproblem. Abhilfe: `SetOption128 1` oder Haken bei „HTTP API enable" unter *Configuration → Configure Other*.
- **Display bleibt schwarz, obwohl Tasmota läuft.** Tasmota ist erreichbar, die Weboberfläche geht, aber das Display zeigt nichts. Ursache ist meist, dass Tasmota das **NSPanel-Template verloren** hat und auf `Module 1` (ESP32-DevKit) steht. Dann ist GPIO4 nicht „Output Lo" und das Display bekommt **keinen Strom**. Ein häufiger Auslöser ist der **Boot-Loop-Schutz** von Tasmota: Nach mehreren schnellen Neustarts hintereinander (Stromausfall, Wackelkontakt) setzt Tasmota Einstellungen zurück; im Tasmota-Log steht danach `FRC: Some settings have been reset`.
  - *Erkennen:* auf der Tasmota-Konsole `Module` eingeben — die Antwort muss `0` sein (`{"Module":{"0":"…"}}`). `Gpio 255` zeigt alle GPIOs; bei GPIO4 muss `"Output Lo":3872` stehen. Der Adapter prüft das selbst: Antwortet das Display rund eine Minute lang nicht, fragt er Tasmota ab und schreibt bei falscher Konfiguration eine **Fehlermeldung ins Log** — sinngemäß: *Tasmota ist online, aber das Display antwortet seit … s nicht. Falsche Tasmota-Konfiguration: Module ist 1 (ESP32-DevKit) statt 0 (NSPanel-Template); GPIO4 ist „None" statt „Output Lo" (3872). Ohne GPIO4 = „Output Lo" bekommt das Display keinen Strom und bleibt schwarz.* Dahinter steht der passende Befehl `Backlog template {…}; Module 0` zum Kopieren. Stimmt die Tasmota-Konfiguration, meldet der Adapter stattdessen, dass TFT-Firmware, Verbindung zwischen ESP32 und Display oder die Stromversorgung zu prüfen sind.
  - *Abhilfe:* **NSPanelkonfiguration aktualisieren** laufen lassen ([3.1](#31-panel-aktualisieren)) — das setzt Template und `Module 0` neu. Alternativ den Backlog-Befehl aus der Logmeldung in die Tasmota-Konsole eingeben; Tasmota startet neu, danach sollte das Display angehen.
  - *Sonderfall Safeboot:* Steht Tasmota im **Safeboot** (die Version enthält „safeboot", jeder Befehl antwortet `Command: Unknown`), hilft beides nicht. Erst das normale Tasmota per OTA aufspielen — in der Tasmota-Weboberfläche unter **Firmware-Upgrade** oder auf der Konsole mit `OtaUrl <Adresse>` und `Upgrade 1` — und danach aktualisieren. Auch diesen Zustand meldet der Adapter im Log.

Bei Fragen: [ioBroker-Forum](https://forum.iobroker.net/topic/80055/alphatest-nspanel-lovelace-ui-v0-1-1) oder [GitHub Issues](https://github.com/ticaki/ioBroker.nspanel-lovelace-ui/issues).
