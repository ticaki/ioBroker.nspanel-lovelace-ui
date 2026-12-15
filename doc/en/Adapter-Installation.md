# Adapter installation and putting the panel into service

Only **Tasmota** is flashed by hand. Everything else is done by the adapter: it pushes the MQTT and Tasmota settings to the panel, installs the **Berry driver** and uploads the **TFT firmware** to the display. All the panel needs is an MQTT connection and internet access of its own.

Contents:
- [1. Prerequisites](#1-prerequisites)
- [2. Setting up the MQTT connection](#2-setting-up-the-mqtt-connection)
- [3. Creating and initialising the panel](#3-creating-and-initialising-the-panel)
  - [3.1 Updating a panel](#31-updating-a-panel)
- [4. What the initialisation does](#4-what-the-initialisation-does)
- [5. After the initialisation](#5-after-the-initialisation)
- [6. When it does not work](#6-when-it-does-not-work)
- [Pitfalls](#pitfalls)

## 1. Prerequisites

- **Tasmota** is running on the panel ([flashing the NSPanel](NSPanel-flashen)). Do **not** install the Berry driver or the TFT firmware by hand.
- Tasmota's **HTTP API is enabled** — see the note below.
- The panel has a **fixed IP** (reserve it in the router) and **internet access** — it downloads the Berry driver and the TFT file itself.
- An **MQTT broker** is reachable: either the adapter's built-in server or an external one (Mosquitto, MQTT adapter).
- The adapter is installed and an instance exists.

> [!IMPORTANT]
> **Enable the HTTP API!** Since Tasmota **15.4.0.2** it is **off** after flashing. The adapter transfers the settings via HTTP (`http://<IP>/cm?cmnd=…`) — without the HTTP API the initialisation fails immediately. Enable it in the Tasmota web interface under **Configuration → Configure Other → "HTTP API enable"** or on the Tasmota console with `SetOption128 1`.

> ⚠️ **Was the panel connected to a different host before?** Run `reset 4` once on the Tasmota console so the old connection is forgotten.
> **After restoring an ioBroker backup**, delete the panels from the configuration and create them again — the TLS certificates are regenerated, otherwise pairing fails.

## 2. Setting up the MQTT connection

Instance settings → tab **MQTT server settings**.

<img alt="MQTT server settings" src="../Pictures/Installation/install-01-mqtt-server.png" width="100%"/>

- **The adapter's own MQTT server** (recommended): tick the box and press **fill in the MQTT credentials and port automatically**. The adapter picks a free port so it does not clash with other adapters (Shelly, Sonoff …); if its own server is already running, it keeps that port. During the later initialisation **all** MQTT settings in Tasmota are overwritten and pointed at this server.
- **External broker** (Mosquitto or the MQTT adapter): fill in the four fields yourself.
  - *IP of the external MQTT server* — with the MQTT adapter, the IP of the ioBroker host.
  - *MQTT port* — the port the external broker listens on: usually 1883 with Mosquitto, or whatever is configured in the MQTT adapter.
  - *MQTT user name* and *MQTT password* — the panel uses them to log in to the broker.
- **Use the Tasmota WebUI password**: only needed if the panel's web interface is password protected. The adapter needs that access to install the Berry driver.

Save, then switch to the *NSPanel settings* tab.

## 3. Creating and initialising the panel

Instance settings → tab **NSPanel settings**.

<img alt="NSPanel settings with the initialisation section" src="../Pictures/Installation/install-02-nspanel-einstellungen.png" width="100%"/>

Fill in the **NSPanel initialisation** section:

| Field | Meaning |
|---|---|
| *IP of ioBroker* | shown **only** when the built-in MQTT server is used: the address under which the panel reaches ioBroker |
| *IP of the panel* | the panel's fixed IP on the network |
| *Panel name (unique)* | free to choose, later used for the script and the states |
| *MQTT topic (unique)* | the topic the panel publishes and listens on |
| *NSPanel hardware model* | EU landscape, US portrait or US landscape |
| *Time zone* | the panel's time zone |

Then press **NSPanel initialisation** and confirm the prompt. ⚠️ **At the end a dialog with "save" and "cancel" appears — only "save" adds the panel to the configuration.** After that it appears as a card in the list below — with connection state, MAC address, IP, topic and model, plus a pencil to edit, a bin to delete and **open Tasmota console** to jump straight into the panel's web interface.

### 3.1 Updating a panel

A panel that already exists can be transferred again at any time. Press the **pencil** on its panel card: IP, panel name, topic and model are copied into the form above, and its frame flashes briefly. Since the topic already exists, the button is now called **NSPanel configuration update**.

<img alt="Panel card with the pencil and the form filled by it, with the button NSPanel configuration update" src="../Pictures/Installation/install-03-panel-aktualisieren.png" width="100%"/>

Clicking the button brings up a confirmation; only **Start** sets the update going, **Cancel** leaves everything as it is.

<img alt="Confirmation before updating the NSPanel configuration" src="../Pictures/Installation/install-04-rueckfrage-aktualisieren.png" width="100%"/>

The update runs **the same three steps** as the first setup ([4. What the initialisation does](#4-what-the-initialisation-does)): transfer the MQTT credentials, transfer the basic settings including the NSPanel template and the time zone, reinstall the Berry driver and the TFT firmware and create the scripts. It therefore takes just as long — about ten minutes. The roughly 40 seconds in the confirmation are the time the adapter is locked, not the duration of the whole update. The admin reports the same three milestones. ⚠️ **Here too, only "save" in the dialog at the end puts the result into the configuration.**

What the update is needed for:

- **new MQTT credentials** or a **different broker** (change the *MQTT server settings* tab, save, then update),
- a **new time zone** — it only reaches the panel during setup or an update,
- after **restoring a backup**,
- the panel was **renamed** or has a **new IP** (change it in the form, the topic stays),
- the **display stays black because Tasmota lost the NSPanel template** — the update sets the template and `Module 0` again (see [Pitfalls](#pitfalls)).

What the form, the pencil and the confirmation do in detail is described under [NSPanel settings → Creating or updating a panel](NSPanelsetting#2-creating-or-updating-a-panel).

## 4. What the initialisation does

The admin reports the progress in **three steps**; the whole run takes about **ten minutes**, most of it for the TFT firmware.

| Message | What happens behind it |
|---|---|
| **Step 1 of 3 done: MQTT credentials transferred, the panel has restarted** | The adapter writes the MQTT credentials into Tasmota and restarts it. |
| **Step 2 of 3 done: basic settings and time zone transferred** | The remaining Tasmota options, the **NSPanel template** and the chosen time zone go to the panel, then Tasmota restarts. It is sent as a backlog with `template {"NAME":"<panel name>","GPIO":[0,0,0,0,3872,…],"FLAG":0,"BASE":1}; Module 0; <time zone>; restart 1`. The `3872` in fifth place sets **GPIO4 to "Output Lo"** — this output switches on the **power for the display**. `Module 0` activates the template. |
| **Panel initialised successfully** (step 3) | The long one: fetch the version list, **check the panel's internet access** (it must reach `raw.githubusercontent.com`), **install the Berry driver** (the existing `autoexec.be` is kept as `autoexec.old`, Tasmota downloads the matching version itself via `UrlFetch`, followed by a restart), **upload the TFT firmware** (`FlashNextionAdv0` with the `.tft` file for the model), **create and start the scripts**, activate the panel. |

Every sub-step can be followed in the instance **log**. Once it is done, the panel shows the screensaver.

## 5. After the initialisation

- The **Maintain** tab shows the installed **Tasmota version**, **TFT version** and **script version** per panel, each with a button to update; *update scripts for all panels* does them in one go. These buttons are also the way to reinstall the Berry driver or the TFT firmware later.
- Create pages — **in the admin** ([standard pages](Pages)). Every page type has an editor there.
- Set up the screensaver: screensaver – admin.
- The configuration script is only needed by **experienced users in special cases**; as a starting example there is [example_sendTo_script_iobroker.ts](https://github.com/ticaki/ioBroker.nspanel-lovelace-ui/blob/main/script/example_sendTo_script_iobroker.ts).
- **If a setting is missing in the admin, please report it to the development team** ([issue](https://github.com/ticaki/ioBroker.nspanel-lovelace-ui/issues)).

## 6. When it does not work

| Symptom | Cause and remedy |
|---|---|
| Right after confirming the initialisation: *Request to the panel failed*, the log shows `Error in nsPanelInit step 1 … TypeError: fetch failed` | Tasmota's **HTTP API is off** (default since Tasmota 15.4.0.2) → tick "HTTP API enable" under *Configuration → Configure Other* or run `SetOption128 1` on the console, then initialise again. If that does not help: check the IP and whether the ioBroker host can reach the panel at all (different VLAN/subnet, firewall). |
| The panel does not connect to the broker | It was attached to another host before → run `reset 4` on the Tasmota console, then initialise again. |
| No connection after restoring an ioBroker backup | Delete the panels from the configuration and create them again (the TLS certificates are regenerated). |
| The installation stalls at the Berry driver | The panel has no internet access (DNS, firewall, guest Wi-Fi) — the adapter checks this beforehand with a ping to `raw.githubusercontent.com`. |
| Message *no download confirmation from Tasmota after the Berry install* | Tasmota did not fetch the file — check internet access and, with a protected WebUI, the stored password, then repeat step 3. |
| Message *TFT firmware version could not be determined online* | The **adapter** itself cannot reach the version list (internet or proxy on the ioBroker host). |
| The adapter cannot reach the Tasmota interface | Enable **use the Tasmota WebUI password** in the *MQTT server settings* tab and store the password. |
| You want a test build of the TFT firmware | The *Global Settings* tab has the **beta TFT** switch. For testing only, leave it off in normal operation. |
| Versions in the *Maintain* tab stay at `???` | The panel is not answering over MQTT — check the connection, the topic and the power supply. After an adapter start it takes a moment for the values to arrive. |
| Tasmota runs, but the **display stays black** | Usually Tasmota has lost the NSPanel template (`Module 1` instead of `0`, GPIO4 not "Output Lo") → run **NSPanel configuration update** ([3.1](#31-updating-a-panel)) or enter the backlog command from the log message in the Tasmota console. Details under [Pitfalls](#pitfalls). |
| A panel should be removed completely | The bin on the panel card removes the entry from the configuration. The device itself keeps its Tasmota settings — to really wipe it, use the factory reset in *tasmotaTools* (expert mode). |

## Pitfalls

- **Enable the HTTP API after flashing.** Since 15.4.0.2 Tasmota ships with it switched off; the adapter then cannot reach the panel at all. The error message (*fetch failed*) does not say so — it looks like a network problem. Remedy: `SetOption128 1` or tick "HTTP API enable" under *Configuration → Configure Other*.
- **Display stays black although Tasmota is running.** Tasmota is reachable, the web interface works, but the display shows nothing. The usual cause is that Tasmota has **lost the NSPanel template** and is on `Module 1` (ESP32-DevKit). Then GPIO4 is not "Output Lo" and the display gets **no power**. A frequent trigger is Tasmota's **boot loop protection**: after several quick restarts in a row (power cut, loose contact) Tasmota resets settings; the Tasmota log then shows `FRC: Some settings have been reset`.
  - *Detect:* enter `Module` on the Tasmota console — the answer must be `0` (`{"Module":{"0":"…"}}`). `Gpio 255` lists all GPIOs; GPIO4 must show `"Output Lo":3872`. The adapter checks this itself: if the display does not answer for about a minute, it queries Tasmota and, with a wrong configuration, writes an **error to the log** — roughly: *Tasmota is online, but the display has not answered for … s. Wrong Tasmota configuration: Module is 1 (ESP32-DevKit) instead of 0 (NSPanel template); GPIO4 is "None" instead of "Output Lo" (3872). Without GPIO4 = "Output Lo" the display gets no power and stays black.* It is followed by the matching command `Backlog template {…}; Module 0` to copy. If the Tasmota configuration is correct, the adapter instead says to check the TFT firmware, the connection between ESP32 and display or the power supply.
  - *Remedy:* run **NSPanel configuration update** ([3.1](#31-updating-a-panel)) — it sets the template and `Module 0` again. Alternatively enter the backlog command from the log message in the Tasmota console; Tasmota restarts and the display should come on.
  - *Special case safeboot:* if Tasmota is in **safeboot** (the version contains "safeboot", every command answers `Command: Unknown`), neither helps. First install the normal Tasmota via OTA — in the Tasmota web interface under **Firmware Upgrade** or on the console with `OtaUrl <address>` and `Upgrade 1` — then update. The adapter reports this state in the log as well.

Questions: [ioBroker forum](https://forum.iobroker.net/topic/80055/alphatest-nspanel-lovelace-ui-v0-1-1) or [GitHub issues](https://github.com/ticaki/ioBroker.nspanel-lovelace-ui/issues).
