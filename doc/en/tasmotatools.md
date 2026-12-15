# Tasmota tools

A toolbox for when something goes wrong. It can restart a panel, let it relearn the MQTT TLS fingerprint, open its web interface, reinstall the **Berry driver** or the **TFT firmware** individually and — in expert mode — reset Tasmota to factory settings.

> **The tab is only visible in expert mode.** Toggle it with the head icon at the bottom left of the admin sidebar; the setting applies to the current browser session only. It can be made permanent in the ioBroker system settings.

<img alt="Tasmota tools in expert mode" src="../Pictures/tasmotaTools/tasmotatools-01-expertenmodus.png" width="100%"/>

Above the tools sits the red button **Help on the Tasmota tools**; it opens this page in the browser.

**Normal operation needs none of this.** When a panel is set up, the [NSPanel initialisation](Adapter-Installation) does all of it automatically; these tools exist for the case that one of those steps has to be repeated.

## The tools

First pick the device in the **IP of the panel** field — the list suggests the known panels, and a foreign IP can be typed in. Only then do the buttons become active.

| Button | Effect |
|---|---|
| **Restart** | Restarts Tasmota on the panel. Asks for confirmation first, see [The confirmation dialogs](#the-confirmation-dialogs). |
| **Relearn TLS fingerprint** | Deletes the MQTT TLS fingerprint stored on Tasmota and restarts the device; on the next connection Tasmota adopts the fingerprint of the internal MQTT server. Asks for confirmation first, see [The confirmation dialogs](#the-confirmation-dialogs) and [When it does not work](#when-it-does-not-work). |
| **Open Tasmota WebUI** | Opens the panel's web interface in a new tab. |
| **Install Berry driver** | Installs the Berry driver again. The panel downloads the file **itself from the internet** — without internet access it fails. |
| **Install TFT firmware** | Reinstalls the display firmware, matching the hardware model and the *beta TFT* setting. Takes a few minutes and restarts the panel. |
| **Reset Tasmota MQTT** (section *Expert Mode*) | ⚠️ **Factory reset of the Tasmota configuration.** The admin asks first, see [The confirmation dialogs](#the-confirmation-dialogs). The Wi-Fi credentials survive; everything else — MQTT, topic, template — is gone and the panel has to be initialised again. This is exactly the command needed when a panel was attached to another host before. |

## The confirmation dialogs

Three buttons ask before they act. All dialogs follow the language of the admin:

| Button | Title | Text |
|---|---|---|
| **Restart** | *Restart Tasmota* | *Restart the NSPanel running Tasmota?* |
| **Relearn TLS fingerprint** | *Relearn MQTT TLS fingerprint* | *Delete the stored MQTT TLS fingerprint on Tasmota and restart the device? …* |
| **Reset Tasmota MQTT** | *Reset NSPanel* | *Resets the Tasmota configuration of the panel to factory defaults (Wi-Fi is kept).* |

## When it does not work

- **Buttons stay grey:** no IP is selected, or the instance is not running.
- **Berry install without a success message:** the panel has no internet access, or the web interface is password protected and the password is missing in the [MQTT server settings](General).
- **Tasmota log shows `MQT: TLS connection error`, the panel never connects:** Tasmota checks the fingerprint of the internal MQTT server and still has an old one stored — typically after reinstalling the adapter, because that creates new keys. Press **Relearn TLS fingerprint** (or initialise the panel again, which relearns it too).
- **The panel is silent after the factory reset:** that is expected — initialise it again through [NSPanel settings](NSPanelsetting).
