# Global settings

These settings apply to **all panels of the instance** together — unlike the page and screensaver configuration, which is made per panel.

<img alt="Global settings" src="../Pictures/globalSettings/global-01-uebersicht.png" width="100%"/>

## Settings

| Setting | Effect |
|---|---|
| **Beta firmware → use beta for TFT, Berry driver and Tasmota** | The tick switches all three firmware parts to their beta builds: *TFT UPDATE* in the [maintain](Maintain) tab installs the beta TFT instead of the stable one, the Berry install takes the beta driver (`berry-beta`), and *TASMOTA UPDATE* together with its version display follows the `tasmota-beta` entry of the version list — if that entry is missing, Tasmota stays on the stable version. Only usable in **expert mode**, and the box turns red while the tick is set — a deliberate warning. |
| **Colour theme** | Colour scheme of the panel: standard, tropical, technical, sunset, volcano or your own colours. With your own colours an additional tab appears in which every colour is set individually ([colour themes](colorTheme)). |
| **Weather entity** | The adapter instance the weather data comes from. The supported weather adapters are offered — brightsky, OpenWeatherMap, Pirate Weather and AccuWeather. |
| **Date format** | **Long weekday format** spells the weekday out, **month format** chooses between spelled out, abbreviated and numeric, **long year format** shows four digits instead of two. |
| **Shutter control** | Defines whether position 0 means *fully closed*. This convention differs between manufacturers — here it is switched for all shutter items. |
| **cardThermo2 → values in tenths** | Only affects `cardThermo2`: are minimum, maximum and step given in tenths (25 = 2.5 °C) or directly (2.5 = 2.5 °C). |
| **Service PIN** | Numeric PIN for the panel's service pages. Stored encrypted. |
| **Remember last page** | The panel remembers the page last opened and uses it as its start page — until the panel restarts. |
| **Switch the HTTP API of a panel on temporarily** | Default: on. For the Berry driver, the TFT via the Tasmota tools, restart, reset, setup and the firmware update of the NSKnob the adapter talks to the panel over HTTP. If the HTTP API is off there, it switches it on for the process and off again afterwards. Unticked, it does not carry out the process then and reports that the HTTP API is off. |

## Switching the HTTP API at the panel

The HTTP API of Tasmota (`SetOption128`) accepts commands from the network without MQTT. The adapter does not need it for normal operation. It can be switched while everything is running, without a restart:

- **At the panel:** on the service pages (`///unlock`, protected by the *Service PIN*) under *Overview* → *System* → **HTTP-API**. On the NSKnob the entry is in the same list.
- **By datapoint:** `panels.<id>.cmd.httpApi` (`true`/`false`, written without acknowledgement).

The state shown is always the one of the panel, also when somebody changes the option in the Tasmota console: the adapter reads it when the panel connects, when the service page is opened and every five minutes. Web panels without hardware do not have the switch.

The adapter does not know a **new** panel over MQTT yet. For the first setup the HTTP API therefore has to be switched on by hand ([adapter installation](Adapter-Installation)).

## Notes

- **Saving restarts the instance**, and that affects all panels at once.
- The fields are disabled while the instance is not running.
- The weather source has to exist as its own adapter instance; the field does not accept free input.
