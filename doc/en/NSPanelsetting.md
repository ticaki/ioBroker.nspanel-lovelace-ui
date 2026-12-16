# NSPanel settings

The **NSPanel settings** tab is the panel management of the adapter: at the top sits the setup form with which an NSPanel is created or transferred again, next to it the button for a web panel, and below it one card for every known panel. The card also holds the two settings that only exist since 2.0.0: the **Panel uses no script** checkbox and one button each for the **action of the two hardware buttons** below the display.

![The NSPanel settings tab with the setup form and two panel cards](../Pictures/nspanelSetting/tab-uebersicht.png)

**What takes effect when** — this holds for the whole tab:

- Panel name, topic, model, the *Panel uses no script* checkbox and the actions of the hardware buttons are part of the instance configuration (`native.panels[]`). They only become valid with **saving the instance settings**, and saving restarts the adapter.
- **Decoupling** a hardware button, by contrast, is a state (`panels.<ID>.cmd.detachLeft` / `.detachRight`). The switch in the dialog acts immediately and independently of saving.

Contents:
- [When the tab appears](#1-when-the-tab-appears)
- [Creating or updating a panel](#2-creating-or-updating-a-panel)
- [Adding a web panel](#3-adding-a-web-panel)
- [The panel card](#4-the-panel-card)
- [Panel uses no script](#5-panel-uses-no-script)
- [The hardware buttons: two buttons, two dialogs](#6-the-hardware-buttons-two-buttons-two-dialogs)
- [Decoupling the relay](#7-decoupling-the-relay)
- [The action types](#8-the-action-types)
- [Colour of the buttons on the card](#9-colour-of-the-buttons-on-the-card)
- [Converting the old NSPanelTs script](#10-converting-the-old-nspanelts-script)
- [Pitfalls](#pitfalls)

## 1. When the tab appears

The tab is visible as soon as the MQTT settings are complete: a broker (the built-in server **or** a broker address), a port and a login — with an external broker a central credentials ID is enough instead of user and password. A panel does not have to exist yet, because this is where the first one is created. The fields for it are in the [MQTT server settings](General) tab.

Above the form sits the red link **Help for adapter installation** (opens the wiki in a new tab). If the beta TFT is switched on in the [Global Settings](globelSettings) tab, the warning *Beta version in use* appears here as well.

## 2. Creating or updating a panel

| Field | Meaning |
|---|---|
| **IP of the ioBroker** | Only with the built-in MQTT server: the address under which the panel reaches ioBroker. A select list with the addresses of the ioBroker host; while nothing is selected the field shows the placeholder *Select an IP address*. If the admin finds no addresses, it becomes a text field. Has to be a complete IPv4 address. |
| **IP of the panel** | The panel's fixed IP; checked for a complete IPv4 format. |
| **Panel name (unique)** | Name of the panel; it appears as the name of the states and of the configuration script. |
| **Mqtt topic (unique)** | Topic of the panel. At least four characters, starts with a letter, then letters, digits, `_` and `/`. |
| **NSPanel Hardwaremodel** | EU landscape, US landscape or US portrait. |
| **Timezone** | A search field with all Tasmota time zones. The setting applies **instance-wide** and is transferred in the second setup step to the panel that is currently being set up. A help text below the field says so: the value is sent only during setup or update, and only the saved value — save first, then set up. |

The button below reads **NSPanel initialisation** when the topic is new, and **NSPanel configuration update** when a panel with that topic already exists. It is only active while the instance is running and every field is valid — including the MQTT settings from the other tab.

While the admin has unsaved changes (in any tab), the button is disabled and a hint *"Unsaved changes – please save first …"* is shown below it: the setup sends the form values to the panel, but the running adapter works with the saved configuration, and the save at the end would discard changes to the panel table (see [Pitfalls](#pitfalls)). After the confirmation three steps run one after the other; the admin reports a milestone after each step. If the adapter does not answer for more than 30 seconds, the admin says so and the setup keeps running in the background — the instance log shows the progress. What the steps do in detail (MQTT access, basic settings and time zone, Berry driver, TFT firmware, scripts) is described under [adapter installation](Adapter-Installation).

⚠️ **At the end a dialog with "Save" and "Cancel" appears: only "Save" adds the panel to the configuration.** This saving sets the **whole panel table** to the state the adapter knows — see [Pitfalls](#pitfalls).

## 3. Adding a web panel

Next to the initialisation button sits **Add web panel**. The button only appears when the web panels are switched on, and it does not need a running instance: a web panel is a pure configuration entry without hardware. The dialog asks for the name, the topic (which becomes the path of the address) and the hardware model, and shows the finished address for checking.

Everything else — address, operation in the browser, PIN and HTTPS, the limits of a web panel — is on the [web panel](WebPanel) page.

## 4. The panel card

![Two panel cards with the two HW button buttons in green, orange and blue](../Pictures/nspanelSetting/panelkachel-hw-buttons.png)

The head of the card holds the panel name, for a web panel the **Web** label, and below it the connection state (see [panel status](PanelStatusBadge)). To the right of it sit the icon buttons:

| Control | Effect |
|---|---|
| **⧉ (Open web panel in a new tab)** | Appears when the web panels are switched on and the panel has a topic — for a real NSPanel as well. Opens `http(s)://<host>:<port>/<topic>` in a new tab; a stored PIN is built into the address by the admin. More under [web panel](WebPanel). |
| **↓ (Export panel configuration)** | Writes the configuration of this panel as a JSON file — pages, screensaver, hardware buttons and panel settings. Only active when the panel has an id and a topic. See [export and import a panel configuration](panelConfigTransfer). |
| **↑ (Import panel configuration)** | Reads such a file back in. Before applying it, the admin shows a review with every single page, the import mode and the conflicts. See [export and import a panel configuration](panelConfigTransfer). |
| **⇄ (Convert the old NSPanelTs script)** | Only for an NSPanel and with the instance running; hidden while *Panel uses no script* is checked. Converts the configuration of the old standalone script *NSPanelTs.ts* into a new, disabled configuration script for this panel. See [Converting the old NSPanelTs script](#10-converting-the-old-nspanelts-script). |
| **Pencil** | For an NSPanel: copies IP, name, topic and model up into the form, the frame blinks briefly. **The change itself only happens** when *NSPanel configuration update* is run afterwards. For a web panel the pencil opens its dialog — that works with the instance stopped as well. |
| **Bin** | Asks for confirmation and then removes the entry **from the panel table**. Only with the instance running. The device keeps its Tasmota settings; to really wipe it, use the factory reset in the [Tasmota tools](tasmotatools). |

Below, for information only, the **MAC address** (for a web panel the automatically generated **ID** `web_…`), the **IP** (NSPanel only), the **Mqtt topic** and the **hardware model**. Then follow the *Panel uses no script* checkbox, the two buttons **HW button left** and **HW button right** and — only for an NSPanel — **Open Tasmota console**, which opens the console of the Tasmota web interface in a new tab.

With the instance stopped the card is pale and almost everything is locked. What stays operable is the checkbox and the two hardware button buttons: both are configuration and need no running panel.

## 5. Panel uses no script

The checkbox (`native.panels[].noScript`) puts the panel into **admin operation**: it is built from the admin configuration and the global script only. The tooltip puts it briefly: *The panel is configured in the admin (and by the global script) only. A panel script sent for it is rejected, no script update is offered.*

| Effect | In detail |
|---|---|
| **Panel scripts are rejected** | If a script sends a configuration for this topic, the adapter does not store it and does not reload the panel. It writes an error into the log and sends it back to the sender: deactivate or delete the script in the JavaScript adapter, otherwise it sends again on every start. The **global script** is never affected; it keeps applying and on changes is even loaded into the running panels. Old scripts that send the complete command topic (`<topic>.cmnd.CustomSend`) are recognised along with the others. |
| **A stored script configuration stays where it is** | The last stored configuration of the panel is no longer used when the adapter starts — not even as a secondary supplier for the pages of the other panels. It is not deleted: removing the checkbox brings it back. |
| **Built from an empty template** | Instead of the placeholder start page ("the void") the adapter starts with an empty page list and takes the pages from the admin; if a start page is missing, it adds its own and writes an info into the log. |
| **No version check, no update offer** | In the [Maintain](Maintain) tab *Script version* reads **Script disabled**, the *SCRIPT UPDATE* button is not shown, and *Update scripts for all panels* leaves the panel out. A request to create the panel script is rejected with a message; on initialisation the adapter only creates the global script. In the [panel info](Panelinfo) tab the script name also reads *Script disabled*. |
| **Take-over blocked** | With the checkbox set the adapter rejects *Take script over into admin*: remove the checkbox, convert, then set it again. |
| **Hardware buttons need the admin** | Without a script there is nobody who could decide for a button. If its action is set to *not configured here*, the button has no function; the dialog points that out. |

The right order when moving over from a script — take over, check, switch the script off, then set the checkbox — is on the [Migration](Migration) page.

## 6. The hardware buttons: two buttons, two dialogs

The two buttons below the display can be configured in the admin since 2.0.0. **HW button left** and **HW button right** on the card each open a dialog *Hardware button left/right – <panel name>*; the result is stored as `buttonLeft` respectively `buttonRight` of the panel.

![The Hardware button left dialog with a decoupled relay and a chosen action](../Pictures/nspanelSetting/hw-button-dialog-entkoppelt.png)

With the action **Navigation (like an arrow of the page)** the field **Arrow** appears below it: *next*, *prev*, *home* or *parent*. The button then acts like the navigation arrow of the page currently shown — *next* like a short press on the right arrow, *home* like a long one. An open popup is closed first; on the screensaver nothing happens.

![The same dialog with the action “Navigation (like an arrow of the page)” and the additional field Arrow, here on “next”](../Pictures/nspanelSetting/hw-button-dialog-pfeil.png)

**The admin overrides the script.** When building the panel configuration the adapter lays the actions of the admin over those of the configuration script, separately for each side:

- A side configured in the admin **wins** against the script.
- A side that was never touched in the admin (*not configured here*) keeps the value from the script. A panel configured by script therefore behaves unchanged as long as nobody uses the dialog.
- An unusable admin entry (a state ending in a dot, for instance) is discarded; the adapter writes a warning into the log and keeps the script value.

The dialog only closes through its own buttons — a click next to it does not close it. **Save** is disabled as long as the entries are incomplete; **Cancel** discards the entries, but not a decoupling switch flipped in the meantime.

## 7. Decoupling the relay

A hardware button of the NSPanel switches **its relay** out of the box and does not report to the adapter. That is why the dialog offers the decoupling first and the action only afterwards.

| Element | Meaning |
|---|---|
| **Decouple the button from its relay** | Switches `panels.<ID>.cmd.detachLeft` respectively `.detachRight`. The adapter thereupon sends the matching Tasmota rule straight away, which publishes the key press as an event. The dialog reads the state live and always shows the real condition. The switch needs a **running instance**. |
| Note **"Decouple the button first, then the action can be configured."** | Appears as long as the button is coupled and no action is stored. The action selection is not shown at all. |
| Note **"The action stored for this button is kept"** | Appears when an action for the coupled button is already in the configuration. It is not deleted and works again as soon as the button is decoupled. |
| **Save with the relay coupled** | Only closes the dialog. There is nothing to save: the decoupling was already written when the switch was flipped, and the stored action is left untouched. |
| **Instance not running** | A warning in the dialog, the switch is disabled. The action can be configured all the same — it lives in the configuration, not in the panel. |
| **Web panel** | Has no relay. The dialog says so and always offers the action; the two button bars in the browser trigger it directly. |

The decoupling survives adapter restarts (the adapter reads the state back when the panel starts), the default is **coupled**. Two side effects are useful to know:

- For every decoupled side the state `panels.<ID>.cmd.buttons.left` respectively `.right` is created. Writing it triggers the configured action as if the button had been pressed. Once both sides are coupled again, the whole branch disappears.
- Every press of a decoupled button additionally writes `panels.<ID>.buttons.left` respectively `.right` to `true` — regardless of whether an action is configured. That makes the button usable in your own scripts or scenes as well. Like every `button.press` state ("button as sensor") it is updated with `true` on every press and never reset: trigger on updates, not on value changes (`change: 'ne'` fires only once).

> **Tasmota `SetOption13 1`:** without it, a double press on the decoupled **left** button still switches **relay 2** (Tasmota's own double-press function). The panel setup sets `SetOption13 1` from adapter **> 2.11.0** on. Existing panels get it only by running **NSPanel configuration update** again with such an adapter version — or by entering `SetOption13 1` in the Tasmota console. With adapter ≤ 2.11.0 running the update does not help, only the Tasmota console does.

## 8. The action types

The **Action** field has nine entries besides *not configured here*:

| Action | What the button does |
|---|---|
| **not configured here** | The admin configures nothing; what the configuration script says about this button applies. On saving, the field is removed from the configuration. With *Panel uses no script* this means: no function. |
| **Go to a navigation point** | The panel jumps to the chosen page. |
| **Navigation (like an arrow of the page)** | The button acts like a navigation arrow of the page shown, see below. |
| **Show screensaver** | The panel shows the screensaver at once, as at the end of the timeout (the same as the state `cmd.screenSaver.activate`). An open popup is closed first, as with *Navigation*; if the screensaver is already shown, nothing happens. No further field. |
| **Flip a datapoint** | Toggles a boolean state. |
| **Set a datapoint to true** | Sets the state to `true` (push-button behaviour). |
| **Set true, back to false after the delay** | Sets `true` immediately, `false` after the delay. |
| **Set false, back to true after the delay** | Sets `false` immediately, `true` after the delay. |
| **Set true after the delay** | Sets `true` only once the delay has elapsed. |
| **Set false after the delay** | Sets `false` only once the delay has elapsed. |

Depending on the choice, the matching fields appear:

- **Navigation point** — a select list with the navigation points of this panel; these are exactly the values the state `cmd.goToNavigationPoint` knows, including the system pages (names with `///`). If the list is empty, the dialog offers a text field with the note to enter the name as it appears in `cmd.goToNavigationPoint`. A stored name the panel does not (any longer) report stays visible in the list and is not lost.
- **Arrow** — only for *Navigation*: which arrow of the page shown is pressed; default *Next (next)*. *Next (next)* = right arrow short, *Back (prev)* = left arrow short, *Home page (home)* = right arrow long, *Parent (parent)* = left arrow long. The targets are the [navigation targets](PageConfig#navigation-targets) of the page in question, and the rules of the arrow apply: if only one of the two targets of the arrow is set, the button leads there, whether *next* or *home* (or *prev* or *parent*) is chosen; if none is set, nothing happens. On a menu page with more entries than it shows, *next* and *prev* first turn the pages within it, like a short press of the arrow – but only with *Paging of the page items* = *Classic*; with *Arrow* and *Automatic* the button leaves the page at once.
  - **A popup is open** (detail popup of an entry, notification, sub page such as the speaker list): the press closes it and then navigates from the page below — both with one press. A notification is put away as with its close button.
  - **The screensaver is active:** it is never left, there is no navigation. If a popup lies on top of it (the popup of an indicator after a long press, a notification), the press closes it like its close button and the screensaver is shown again. Without a popup nothing happens. The state `buttons.left` or `buttons.right` is still set, as for every action.
- **Datapoint** — chosen from the object tree; only **writable** states are offered.
- **Delay (s)** — only for the four delay types. Empty means **0.25 s**; allowed are 0.001 to 2,147,483 seconds. A value outside those limits disables *Save*; should an unusable value reach the panel all the same, it computes with 250 ms. Pressing the button again during the delay restarts the running time.

### Double press

Below the action the dialog offers a second select, **Double press**, for the same button. It is configured in the admin only — the configuration script has no double press.

| Double press | What happens |
|---|---|
| **None** (default) | Everything as before: every press acts **at once**, there is no waiting. The state `buttons.leftDouble` / `.rightDouble` does not exist (it is removed). |
| **Only datapoint** | A double press only writes `panels.<ID>.buttons.leftDouble` respectively `.rightDouble` to `true`. |
| one of the actions above | A double press writes the state and runs the action, with the same fields and rules as above. |

With a double press configured, the adapter waits **500 ms** after the first press: if no second press follows, it is a single press as before (`buttons.left`/`.right` and the action above). If a second press follows in time, it is a double press: only `buttons.leftDouble`/`.rightDouble` and the double press action — **no** single press. A third press starts over. The single press therefore comes 500 ms later as soon as a double press is configured. Like `buttons.left`, the double state is updated with `true` on every double press and never reset. This applies to presses on the panel, in the web panel and through `cmd.buttons.left`/`.right`; presses through `cmd.buttons.*` and presses on the display are counted separately.

On an NSPanel the double press only works cleanly with **`SetOption13 1`** in Tasmota — otherwise a double press on the left button also switches relay 2, see section *7. Decoupling the relay*.

## 9. Colour of the buttons on the card

The two buttons sit **one below the other** across the full width of the card and show by their colour
where you stand. Every colour has a tooltip of its own that spells the state out:

| Colour | Meaning |
|---|---|
| **Green** | An action is configured in the admin and can take effect: the button is decoupled from its relay — or it is a web panel, which has none at all. |
| **Orange** | An action is configured, but the button is still attached to its relay: *An action is configured, but the button is coupled to its relay - it works only after decoupling.* |
| **Blue** | **Nothing** is configured in the admin for this side, but the relay is **decoupled** — so the key press reaches the adapter, and what the configuration script says about this button applies. |
| **Grey** | Nothing configured and the button switches its relay — the factory state. |

If the decoupling cannot be read — with the instance stopped, for instance — it counts as decoupled; the button is green then. The dialog uses the same rule when it decides whether to offer the action.

## 10. Converting the old NSPanelTs script

Whoever ran the panel with the old standalone script **NSPanelTs.ts** of the javascript adapter (project joBr99 / Armilar) does not have to type the pages in again. The **⇄** button on the panel card turns the configuration of that script into a **new configuration script of the adapter** for the panel of the card.

> This is **not** about the configuration script that belongs to the adapter (folder `script.js.nspanel-lovelace-ui_0`), but about the old script with the header *"TypeScript v… zur Steuerung des SONOFF NSPanel mit dem ioBroker"*.

**Prerequisites**

- The old script is **version 4.4 or newer** (up to 5.1.1.x). The version is in the line `const scriptVersion: string = 'v…';`. Older and unknown newer versions are refused with the reason.
- Only the **configuration part** of the script is converted (everything up to the end of `export const config`). Changes further down in the script are not part of the result.
- The panel is set up in the adapter and the instance is running.
- **Panel uses no script** is **not** checked on the card – otherwise the button is hidden (right when the box is checked, even before saving).

**Steps**

1. Click **⇄** on the card of the panel. First a **warning** explains what this is about. **Cancel** closes, **Continue** goes on to the selection.

   ![Warning before the conversion](../Pictures/Migration/nspanelts-01-warnung.png)

2. The dialog lists all old NSPanelTs scripts with name, version, state (running/stopped), detected topic and whether it can be converted. Click a script.
3. Below it is the field **Topic**, filled with the MQTT topic of the old script (from `NSPanelReceiveTopic`, e.g. `mqtt.0.SmartHome.NSPanel_1.tele.RESULT` → `SmartHome/NSPanel_1`), and below that the topic of the panel in the adapter. The field can be changed; its value is written as `panelTopic` into the new script. **If the two differ**, the dialog shows a hint: the script only works if its `panelTopic` matches the topic of the panel. **Use topic of the panel** puts the panel's topic into the field. The dialog never changes the topic of the panel itself – that is done in the setup form above. If no topic could be read, the field is empty and required.

   ![Script selection with topic field and hint about a different topic](../Pictures/Migration/nspanelts-02-auswahl.png)

4. **Convert**. The dialog then shows the id of the new script, the number of pages taken over, the number of **TODOs**, the pages only kept as TODO and the dropped service pages.

   ![Result of the conversion](../Pictures/Migration/nspanelts-03-ergebnis.png)

5. Open the new script in the javascript adapter (folder `nspanel-lovelace-ui_0`, name = panel name, or `<panel>_NSPanelTs` if that exists already) and review it.
6. **Stop the old script**, then activate the new one. Running both at the same time sends everything twice to the panel.
7. To maintain the pages in the admin, use [Take script over into admin](Migration) afterwards as usual.

The dialog activates and stops **nothing**, and the old script stays unchanged. An existing script is never overwritten.

**What is taken over**

- All pages of the types *cardEntities*, *cardSchedule*, *cardGrid*, *cardGrid2*, *cardGrid3*, *cardThermo*, *cardThermo2* and *cardMedia* (Alexa, Sonos, Squeezebox, MPD, Spotify) with their items, colors and navigation. The pages get the variable name of the old script as `uniqueName`; the first main page is called `main` in the adapter.
- Pages the old script only reached by a reference (not listed in `pages`/`subPages`) are added to the subpages – with a TODO to check them.
- Screensaver (left, bottom, indicators, MR icons), the colors, the hardware buttons in mode *page* and *toggle*, the weather from `weatherAdapterInstance`.
- For a media player the dialog builds the device id from instance and `mediaDevice`; the alias the old script created is not needed any more.

**Approximated instead of TODO**

Principle: what the adapter can do **almost the same way** is taken over – even if it is not exactly the same. Such places only carry a one-line comment `// note: …` saying what is different; nothing has to be done there. Approximated are:

| Old script | In the new script |
|---|---|
| `colorScale` (page items) and `ScreensaverEntityIconColor` as scale | scale with `mode: 'hue'` between the end colors of the old palette (green `{99,190,123}`, red `{248,105,107}`); `onColor`/`offColor` or `ScreensaverEntityOnColor`/`OffColor` are set for it. Green and red sit where they used to; the transition is continuous instead of 11 steps. |
| *cardThermo2* (`thermoItems` [0] thermostat, [1] temperature, [2] humidity, [3] mode) | one heating circuit `{ thermoId1, thermoId2, modeId, set: '<[0]>.SET', minValue, maxValue, stepValue }`; with the instance option *values in tenths* the limits are written ×10. The color of the mode text is dropped. |
| `showOnlyPlayerHeadline: true` | `media.headlineMode: 'device'` |
| `crossfade: false` (media) | `media.deactivateDefaultItems: { crossfade: true }` |
| `playerMediaIcon`, `equalizerSlider` | dropped – the adapter shows the logo of the player and its own equalizer item |
| `interpolateColor: true` | dropped – the adapter dims the color of a light by its brightness itself |
| `setThermoDestTemp2` | dropped – the adapter shows `SET2` of an airCondition channel as second set point |
| `shutterType` | dropped – the adapter chooses the shutter popup itself |
| `shutterZeroIsClosed` | instance-wide in the adapter (option *shutterClosedIsZero* in the admin) |
| hardware button *set* without `setOn`/`setOff`, with `true`/`false` on the same state or only `setOn` = `true` | no action, *switch* or *button* |

`useColor` (page and item) deliberately does not exist in the adapter; it is left out without a comment.

**What TODO means**

`// TODO: …` is only written where the adapter has **nothing comparable**; the original value is next to it. Search the script for "TODO" and decide each place yourself:

- Fields without counterpart (e.g. `hideEntity2`, `iconArray`, `customIcons`, `monobutton`, `popUpThermoName`, `inSel_ChoiceState: false`).
- References to states the old script created itself (`0_userdata.0.NSPanel.…`, aliases below `alias.0.NSPanel.<n>.Config`, `.Sensor` …) – the adapter does not update them.
- Pages the old script only reached by a reference.
- Whole pages the configuration script of the adapter does not know: *cardAlarm*, *cardUnlock*, *cardQR*, *cardPower*, *cardChart*, *cardLChart*, a *cardThermo2* without thermostat, temperature or mode, and unsupported media players (Volumio, Bose). They are kept as commented-out block with the original; create them in the admin under the same name.
- Hardware buttons *set* with other values (e.g. two texts alternately) and unsupported weather adapters.

**What is dropped**

The **service pages** of the old script (`NSPanel_Service`, `NSPanel_Infos`, `Unlock_Service` etc.) – the adapter solves this differently. References of other pages to them (navigation, jump targets, buttons, screensaver) are removed silently; an item that only jumped to a service page is dropped completely. If a page is left without navigation by that, the adapter's default applies. The result dialog lists the dropped service pages for information.

## Pitfalls

- **Save before the initialisation.** The "Save" in the success dialog sets the panel table to the list the **adapter** knows — that is, to the stored state plus the new panel. Changes in the cards that have not been saved yet (a *Panel uses no script* checkbox just set, a new button action, a web panel just created) are gone afterwards. That is why *NSPanel initialisation* and *NSPanel configuration update* are disabled while there are unsaved changes.
- **Decoupling acts immediately, the action only after saving.** The switch writes a state; *Cancel* does not take it back. The action, by contrast, lives in the instance configuration and only takes hold once it is saved and the adapter has rebuilt the panel.
- **The time zone only goes along during setup.** The adapter reads the **stored** time zone and sends it in the second step to exactly the panel that is being set up. So save a newly chosen time zone first; other panels set up long ago only get it through *NSPanel configuration update*. The help text below the field says so itself by now.
- **Topic already in use:** two panels must not share a topic. Otherwise the button switches to *NSPanel configuration update* and transfers to the existing panel. If IP and topic belong to different entries, the adapter stops with a message.
- **The button does nothing although an action is configured:** if the given state does not exist when the panel starts (renamed, deleted, alias gone), the adapter discards the action silently — the button stays without effect. Second cause: the button is still on its relay, in which case the button on the card is orange.
- **Wrong navigation point:** a name the navigation of the panel does not know only leads to a warning in the log; nothing happens on the panel. Better to pick it from the list than to type it.
- **The checkbox blocks the take-over.** *Take script over into admin* rejects a panel with *Panel uses no script* — take over first, then set the checkbox ([Migration](Migration)).
- **The panel was attached to another host before:** run `reset 4` on the Tasmota console once before initialising.
- **No internet on the panel:** the third step checks whether the panel reaches the download address and otherwise stops with a note — the panel downloads the Berry driver and the TFT firmware itself.
- **Connection after restoring from a backup:** check the topic and the IP in the form and run *NSPanel configuration update*; that sends the MQTT access and the basic settings to the panel again. The certificate of the built-in broker lives in the instance object and is not regenerated in the process — the panel does not check it anyway.
