# Older changes
## 2.9.0 (2026-12-06)
- (ticaki) new page item kind "list" for grid pages, cardEntities and cardSchedule: one read-only item per matching state, labelled with the name of its device - battery overview (value.battery / lowbat) or states of chosen roles; rooms "-all-" (default), chosen rooms or none (no room restriction, narrow it with the path filter); filter by min/max, max. count and path, sorted and filtered when the page opens
- (ticaki) page item dialog: the kind is chosen with the tabs Standard | Special and a selection (device with details, Alexa timer, list)
- (ticaki) device with details: masks for icloud, matter, sonos, alexa2, homepilot20, nuki-extended, tuya and wled - a matter device is the folder of its node, homepilot20 takes the device name from the state `name`, alexa2 has separate masks for Echo and smart home devices
- (ticaki) cardThermo2: the heating circuit of an item is respected for state, navigation, raw and device items and for empty slots - before they showed up for every circuit and caused extra pages
- (ticaki) screensaver: indicators, favorite and left items no longer send texts the display does not show - fewer display updates

## 2.8.0 (2026-12-04)
- (ticaki) screensaver items: the date format "Custom (JSON)" can now be selected, works without expert mode and reports invalid input
- (ticaki) adapter crash fixed when several panels changed pages at the same time
- (ticaki) web panel: heating circuits of cardThermo2 can be selected
- (ticaki) web panel: tapping the mode text of cardThermo2 no longer sets the maximum temperature
- (ticaki) cardThermo2: headline of a circuit with a multilingual channel name
- (ticaki) cardThermo2: automatic items of a circuit no longer appear under the previous circuit after a circuit made of single states
- (@GermanBluefox) the used ports (MQTT server, web panels) are reported to js-controller 8, which warns when a port is used twice
- (ticaki) cardThermo2: default heating circuit per page, a page link can open another circuit
- (ticaki) screensaver: values computed by a read function (e.g. date calculations) are now refreshed at least every hour
- (ticaki) optimizations

## 2.7.1 (2026-11-30)
- (ticaki) much faster adapter start, especially with many objects and several panels
- (ticaki) memory leak fixed: timers were left behind for every page item of the admin configuration
- (ticaki) a panel without usable configuration no longer affects the panels after it on an adapter start

## 2.7.0 (2026-11-30)
- (ticaki) **please check:** light icons - on/off colors you set yourself now take precedence over the automatic lamp color; a switched-off dimmable lamp shows its off color; dimmed icons stay clearly visible in every color
- (ticaki) new page item kind "device with details": a tap operates the device, a long press (grid pages) or a tap on icon/name (cardEntities, TFT 6.3.0) opens a page with the states of the device you select - suggestions for Shelly, Sonoff, Zigbee2MQTT, HomeMatic and HomematicIP
- (ticaki) device page (TFT 6.3.0): instead of the detail page a device can open a page with big icon, status line, status icons and freely assignable values, buttons and switches - three layouts ("control", "progress", "values") for all panel models and the web panel; with an older TFT the detail page opens
- (ticaki) home battery: new alias channel `battery` (`ACTUAL` = charge level, optional `POWER` = charging/discharging) as page item and on the screensaver (template `text.battery.channel`)
- (ticaki) switching from the old script: a new button in the NSPanel settings converts the configuration of NSPanelTs.ts (v4.4 up to v5.1.1.x) into a configuration script of the adapter; what has no counterpart is marked as TODO
- (ticaki) trash page (.ics import): optional pickup time after which today's date disappears, without it an event with a time of its own ends at that time
- (ticaki) trash page (.ics import): up to 5 upcoming dates can be written to states, e.g. for own scripts - the documentation has an example that shows the next pickup as info icon next to the clock - fixed #954
- (ticaki) screensaver: indicators can be pinned to their place, other indicators no longer move up onto it
- (ticaki) screensaver: the color of the own info icon can be set with `cmd.screenSaver.infoColor`
- (ticaki) screensaver: several true/false states for the visibility of an item show and hide it instead of moving it to the first place
- (ticaki) Alexa media page: new toolbar item "Timer" for the selected Echo, option to leave the music on the old Echo when switching the speaker, suggestions and format check for playlists
- (ticaki) Alexa media page: the playlist selection goes to the currently selected Echo
- (ticaki) media page: order of the toolbar items by drag and drop, the headline can show only the active device
- (ticaki) timer page item: a running timer can show the remaining time instead of the icon
- (ticaki) page items: prefix and suffix of the name are always shown, also with a typed name and in the popup; selections and fans show the value of a name state instead of its ID
- (ticaki) alarm/unlock page: the lockout after wrong PINs can no longer be bypassed - every attempt during the lockout extends the wait, pages with shared status share it across all panels
- (ticaki) TFT 6.3.0: the background of a grid cell blinks as soon as the long press is recognized (eu, also device pages); 33 more large icons for the notification popup; us-p: the shutter popup can be opened from the schedule page
- (ticaki) pages keep their scroll position when a popup is closed; selection popups no longer show an empty entry as "error"
- (ticaki) web panel: the schedule page looks and works like on the real panel (unless the web panel extensions are enabled)
- (ticaki) panels are ready faster after an adapter start
- (ticaki) panel setup: understandable hint if the panel does not answer because its HTTP API is off (Tasmota 15.4.0.2 or newer: `SetOption128 1`), the log names the cause of network errors
- (ticaki) admin: single page items and screensaver items can be exported and imported in their dialogs
- (ticaki) admin fixes: clearing the state of a screensaver item no longer crashes the tab, item dialogs no longer lose settings when applied (e.g. icon for the value 0, heat circuit of an Alexa timer, long press of a media item), help links readable in light themes
- (ticaki) dependencies updated - fixed #960

## 2.6.0 (2026-11-22)
- (ticaki) web panel: cardPower moves the flow dots in the same direction as the NSPanel (positive speed = left / up, i.e. away from the house on the left / upper items)
- (tt-tom17) cardPower: the limits of the speed scale count with their amount, so a battery configured as -4000 … 4000 no longer shifts the zero point - zero power always stands still, the sign alone gives the direction and the speed is limited to the ±120 of the HMI
- (ticaki) alexa media page: choosing another Echo in the speaker popup switches the player again (also the first Echo of the list)
- (ticaki) Alexa timer: the screensaver can show the timers of an Echo device (alexa2) instead of the clock (new source "Alexa timer (alexa2)" in the time dialog), and page items get the kind "Alexa timer" - shows the running or ringing timer, starts a timer by text command and stops the shown one; needs the alexa2 option "Automatically query activity on device interaction"
- (ticaki) Alexa timer page item: can show an alarm of the Echo device instead ("Show: Alarm") - the next active alarm or a specific one as HH:MM with On/Off, the time of a specific alarm can be changed while it is off
- (ticaki) page item dialog: a channel without states whose role needs no data points (e.g. level.timer = internal timer) is no longer marked as faulty - "Apply" instead of "Details..." - and the adapter no longer logs "Dont finds states" warnings for it

## 2.5.1 (2026-11-21)
- (ticaki) the panel's own states `cmd.power1`, `cmd.power2` and the new button `cmd.TasmotaRestart` can be selected as data points (e.g. screensaver indicator) - they show and switch the relays / restart Tasmota
- (ticaki) fixed the wrong translations of the state name `safeboot` (fr, es, pt, ru, uk)

## 2.5.0 (2026-11-21)
- (ticaki) beta TFT 6.2.0, notification popup: new option `largeIcon` - big icon, one text line and up to two icon buttons (`buttonLeftIcon`/`buttonRightIcon`); older TFTs show the classic popup, without `largeIcon` nothing changes; the admin icon tab can filter these icons; `cmd.pagePopup.textSize` lists the available fonts and also accepts 0 and 8 (96 px clock font)
- (ticaki) screensaver: the long press of an indicator is sent when the finger is lifted (TFT 6.2.0 and web panel), after 500 ms the clock blinks yellow/green as a sign to let go; only indicators with a long press action detect it, new long press option "only trigger the state" - **note:** whoever used `buttons.indicatorLong-N` without a long press action must choose this option with TFT 6.2.0
- (ticaki) screensaver: new state `cmd.screenSaver.clockBlink` and sendTo `screensaverClockBlink` let the clock blink red/white until switched off (TFT 6.2.0 and web panel)
- (ticaki) screensaver: the info icon next to the clock can be tapped (TFT 6.2.0 and web panel) - timer and firmware icons explain themselves in a popup, the own info icon writes `buttons.infoIcon` and shows the new text `cmd.screenSaver.infoText` (font: `cmd.screenSaver.infoTextFont`); the own icon now takes precedence over the development firmware icon
- (ticaki) screensaver notifications: background area with three new colors in the color theme (headline, text, background) and new option "background blinks" with a second color (TFT 6.2.0 and web panel); a change of prefix, unit, suffix or icon states updates them, new content is sent at most every 30 s, a notification tapped away stays hidden until the screensaver shows again
- (ticaki) screensaver: with standby brightness 0 the first press on an indicator only wakes the display
- (ticaki) navigation: a locked (hidden) page shows a popup "page locked" instead of silently doing nothing, arrows and swipes go on from the page shown over the simple target; admin marks hidden pages with a closed eye
- (ticaki) navigation: reaching the long press of an arrow (0.5 s) lets heading and arrows blink yellow/green (TFT 6.2.0 and web panel, the web panel now knows the long press of the arrows too); cardThermo2 no longer repeats a held arrow, cardEntities and cardThermo2 no longer send an empty arrow press when the page loads
- (ticaki) hardware buttons: new mode "navigation" with target next/prev/home/parent - acts like the matching arrow of the page shown, an open popup is closed first, the screensaver is never left
- (ticaki) TFT 6.2.0: faster acknowledgement of large messages, no hanging display (0x24) after fast message sequences, more free page RAM for further features; messages bigger than the display can receive (1017 bytes) are dropped with an error log instead of hanging the display
- (ticaki) charts: a line chart with too many points (e.g. 24 h) is thinned out instead of staying black; the bar chart of the web panel follows the axis logic of the HMI #925
- (ticaki) web panel: shows only what the panel can by default (new option for web panel extensions), cuts long texts at the field border like the panel, a touch of the screensaver clears the notification like on the panel
- (ticaki) web panel clone: big icons no longer overwrite the info states of the hardware panel, the hardware buttons switch the target state only once
- (ticaki) states `cmd.pagePopup.activate`, `cmd.buttons.left`/`right` and `cmd.screenSaver.activate`: every write without ack triggers them, afterwards they are set back to `false`; `cmd.goToNavigationPoint` queues values written during a page change and executes only the newest
- (ticaki) adapter start no longer restarts a Tasmota that is flashing a TFT
- (tt-tom17) admin translations: 36 missing keys added to all nine translated languages (cardPower editor, navigation tabs, Tasmota tools, channel dialog), language files revised
- (ticaki) admin translations: remaining labels of the instance settings translated, outdated texts updated, own keys so that state values shown on the panel (e.g. `true`, `sunny`) are not translated by accident; vacuum status texts corrected - fixed #928
- (ticaki) admin: small fixes (frame of the color theme select, long press hint for TFT 6.2.0)

## 2.4.1 (2026-11-18)
- (ticaki) TFT 6.1.1: popups opened from the screensaver (Advanced and Tiles, long press of an indicator) show the full name as heading - the light popup with color showed "change model conf to us-l/p", other popups cut the name after 11 characters
- (ticaki) Web panel: a browser that kept the page open over an adapter update reloads itself once and gets the new frontend
- (ticaki) Web panel: the long press of a screensaver indicator no longer operates the popup it opens (releasing the finger moved the shutter or picked a color)
- (ticaki) admin developer: download the configuration of a single page with its page items (stored and runtime) for support
- (ticaki) web panel: colour temperature slider of the light popup was inverted
- (ticaki) colour temperature with min/max of the state was set mirrored
- (ticaki) colour temperature: fallback to the state's min/max or the defaults when the scale is missing, values outside are limited

## 2.4.0 (2026-11-17)
- (ticaki) screensaver: new long press action "Open popup" for indicators (Advanced and Tiles, TFT 6.0.9+) - opens the popup of the light, shutter, fan, selection or timer channel and returns to the screensaver afterwards (script: `ScreensaverEntityLongPressPopup: true`)
- (ticaki) screensaver notifications: tapping away a dismissible notification with a group ID writes that ID to `panels.<panel>.screensaverNotify.id` and `screensaverNotify.id`; sendTo `screensaverNotify` finds the panel given in `panel` (topic) again and answers with `result: 'ok'`
- (ticaki) panel setup: an existing panel is recognized by its MAC address - changing topic, name or IP updates it instead of creating a duplicate and moves its pages, screensaver and navigation assignments, its script configuration and its configuration script along (fixed #899)
- (ticaki) admin: panel names and topics must be unique, orphaned panel assignments of pages and screensavers are marked and can be removed, a duplicated panel entry can be deleted on its own and is skipped with a warning on start
- (ticaki) admin, screensaver items: new option to fill free slots even while hidden - by default a hidden item no longer fills a free slot
- (ticaki) admin, panel cards (Maintain, Panelinfo, panel overview): one "?" per card for its documentation, buttons and fields link their help in the tooltip; a long panel title no longer widens the Panelinfo card
- (ticaki) gate channel: a boolean status (`sensor.gate`) or a channel with only SET is shown, up/down work again; with a boolean status up is disabled when open and down when closed, stop no longer depends on the status
- (ticaki) fixes: a temperature offset set in Tasmota (`TempOffset`) is taken over instead of overwritten; the internal MQTT server matches topics exactly and no longer mistakes a panel whose name starts with the name of another one; a failed Berry driver download restores the previous driver
- (ticaki) log: no error without configured panels, no "Update detected" on every MQTT connect, panel name in the screensaver message, clearer script update errors, "setActivePage called but nothing changed" only as debug

## 2.3.1 (2026-11-16)
- (ticaki) Admin: help links to the documentation at many settings, in the ioBroker system language
- (tt-tom17) Admin, developer tab: flashing a custom TFT also works with an external MQTT broker - the box asks for the "IP of the ioBroker" itself
- (ticaki) color scale: with a best value and a best color, the range above the best value is no longer inverted - the colors now run min color → best color → max color; no more invalid color when the best value equals the max value (fixed #896)
- (ticaki) Admin, color options: in the gradient modes (triGrad, quadriGrad and their anchor variants) the color fields Min/Max/Best are disabled, as these modes do not use them

## 2.3.0 (2026-11-16)
- (ticaki) panel: with the TFT 6.1.0 and the berry driver 12 the display confirms every message with its checksum and the adapter sends the next one right away instead of waiting 250 ms - pages and the screensaver build up noticeably faster; the screensaver takes its colors with the page change (no black flash), screensaver advanced follows the color theme
- (ticaki) berry driver 12 (also the emulator berry): faster checksum, takes it ready-made from the adapter, a message split over two serial reads is no longer lost; the maintain tab shows the berry driver of every panel and offers an update
- (ticaki) screensaver: changes arriving right after each other are sent together, weatherUpdate at most once per second instead of every 2 s, outdated values no longer pile up in the send queue; the update symbol only shows for a TFT older than the recommended one
- (ticaki) screensaver notification at standby brightness 0: the first tap wakes the display, the second clears the notification, the third leaves the screensaver
- (ticaki) adapter start: one startup per panel instead of a startup storm; an adapter restart during a TFT update no longer breaks the update
- (ticaki) changed state texts and display values (`common.states`, unit, min, max, step, name) are picked up at runtime without an adapter restart
- (ticaki) icons: media player logos `alexa`, `mpd`, `sonos`, `bose` and `volumio` (TFT 6.1.0)
- (ticaki) admin: flash a custom TFT on one or all panels (tab developer, expert mode); page name filter in the page config, search in the navigation flow, readable zoom buttons in the dark theme
- (ticaki) Admin >= 8.1.0 required; dependencies updated (MQTT broker aedes 1.2.0 with security fixes)
- (tt-tom17) popup notification: the left button writes the plain id to `setStateID` and the id with the panel name to `setGlobalID` like the other buttons - **check scripts that read the local datapoint**; a missing `textSize` falls back to 3
- (tt-tom17) cardThermo/cardThermo2: mode row also with `common.states` as object, fan mode `FAN_ONLY` shown, no outline A on inactive modes, no doubled wrench; fan and dry mode translated by what they do (de: `Lüften`/`Trocknen`)
- (tt-tom17) screensaver: a tap on a notification that cannot be dismissed is no longer lost; an acknowledged notification of the ioBroker host no longer comes back
- (tt-tom17) admin: color scale checkbox for item colors, value condition for more navigation roles, "navigation" and "custom button" exclude each other, clearer start page summary and notices, failed script updates are reported, timezone hint, warning about unsaved panels

## 2.2.0 (2026-11-12)
- (ticaki) web panel: smartphone models `web-p` and `web-l`, portrait layout for all cards, popups and screensavers on us-p/web-p, hardware buttons can be switched off, many layout fixes; no crash on the first connection, less log noise without browser
- (ticaki) admin: export and import the configuration of one panel (merge or overwrite completely, conflict review, secrets only on request)
- (ticaki) screensaver: long press action and own icon font for indicators (TFT 6.0.9), new indicator action "values to cycle through", trash date templates `text.trash.next` / `text.trash.afterNext`
- (ticaki) screensaver: an indicator only acts when an action is configured, the option "indicators act as buttons" is removed - **check your indicators**
- (ticaki) screensaver: only changed values are sent, a press shows its result at once; fixes for TFT 6.0.8/6.1.0 indicators, Bright Sky sunrise, battery icons and the color scale in the admin
- (ticaki) admin: colors follow the color theme of the instance, developer tab with "Create test states"
- (ticaki) navigation: a missing target opens the system page "Nav error"; the service page no longer mixes up the navigation of several panels
- (ticaki) panel: Tasmota safeboot is detected, messages longer than 1017 bytes are reported, long headlines are shortened with …
- (ticaki) fixes: status datapoint of new alarm/unlock pages, emulator detection, less info logging at startup
- (tt-tom17) admin: QR, chart, trash and menu page editors reworked (clearer labels, menu preview like the panel, trash "Apply selection" fills the page completely), remaining fixed texts translated
- (tt-tom17) pageQR: WPA2 is the default wifi encryption

## 2.1.0 (2026-11-05)
- (ticaki) screensaver: a timer can replace the clock - from an on/off and a data state, from patterns for timers in changing slots or from a page item with a timer popup; it shows the remaining minutes in the color of the timer, the first tap switches to the clock; all screensaver modes and the web panel
- (ticaki) popupTimer repaired: an internal timer shows its time in the list, stays at 00:00 with Finish until confirmed and can be controlled through SET and STATUS; external timers count in seconds (ms with unit ms), the alarm clock uses local time and On/Off; a `level.timer` item can use the timer of the screensaver of its panel
- (ticaki) screensaver: new mode tiles with 5 values, 7 indicators (portrait panel: 4 values, 8 indicators), a larger clock, the info icon and two status bars; needs a TFT with the page screensaver5; the web panel draws the mode as well
- (ticaki) screensaver: a blind can be used as element - it shows one of 5 position icons and its position in %; tapping it as indicator only runs the configured action, it never moves the blind
- (ticaki) screensaver: new target "Screensaver" for page items and for prev, next, parent and home of a page (`///screensaver` in the script), new state `panels.<panel>.cmd.screenSaver.activate` shows it at once
- (ticaki) screensaver: a mode this adapter version does not know (e.g. after a downgrade) falls back to `standard` with a warning instead of breaking the screensaver, the stored configuration stays unchanged
- (ticaki) cardPChart: new page type "Pie chart" in the page configuration (needs the beta TFT 6.0.5 or newer on the EU panel) - up to five slices from numeric states with name, unit and color, optionally the average over a time range from a history/sql/influxdb instance, alternatively a script data point with the finished text; the web panel renders the card as well
- (ticaki) admin screensaver: page item templates can be configured per place, with the instances of the adapter as suggestions and template options (e.g. SOC limits of `text.battery.bydhvs`); on an indicator a template can act on tap; a new screensaver starts with two status icons coupled to the relays of the panel
- (ticaki) admin screensaver: uniform paging arrows for all areas except favorit, the alternate area can hold several items the panel rotates through, the notifications and options buttons moved below the panel picture; items of areas the chosen version does not show are no longer reported as a problem
- (ticaki) admin navigation: a start page no longer has a prev/next/parent of its own, its neighbours follow from the pages pointing at it (stored values are kept and apply again without the flag); a page named `main` without the flag counts as start page and asks for the flag in the log; empty fields show the neighbours the adapter resolved, a click on the label opens the target page, conflicting links get a warning; an explicit `next` is no longer overwritten when other pages chain in behind it
- (tt-tom17) page configuration: the unique id of a page is fixed once it was created, because renaming left the navigation of other pages pointing at the old name; the delete confirmation names the pages pointing at the page and offers to connect its previous and next page
- (tt-tom17) cardQR: a page with "No Password" (or free text, url or telephone code) no longer sends the stored wifi password to the panel - it was shown in clear text and was part of the scanned code
- (tt-tom17) cardThermo: the set temperature reached the panel multiplied by the step width (19.0 °C became 79.0 °C with a step of 0.5 °C)
- (tt-tom17) cardThermo2: the humidity row uses its own unit, the unit of the first row also applies to the set temperature
- (tt-tom17) cardAlarm: the disarm buttons also work without an arm button in the same row; a new page starts with "Arm" and "Disarm" filled in, the top button of both columns is mandatory, because the card cannot be left without them (the type "unlock" still needs one button only)
- (ticaki) panel: fewer page updates (at most one list update per 2 s for running timers, at least 1 s between updates of a page)
- (ticaki) the beta option now also applies to Tasmota: update and update indicator use the `tasmota-beta` version
- (tt-tom17) admin: the two hardware button buttons of a panel tile sit one below the other and show the relay state in their color, with a tooltip
- (tt-tom17) documentation: rewritten for the admin, complete in English as well and published on GitHub Pages, the admin links point there; missing translations of the page configuration are filled in

## 2.0.2 (2026-11-01)
- (ticaki) admin: page item text size shows the pixel size of each font; icons only offer fonts 1, 3 and 4 (the others have no icons), font 5 is marked "ASCII only"
- (ticaki) admin: the "..." button next to the item name is now "Dynamic name" (used only while the name is empty) and no longer offers unit and date format, which were ignored
- (ticaki) admin: on cardThermo2 and cardMedia the name field notes that the name is only the popup title
- (ticaki) admin: screensaver item dialog: "icon per value range" and the visibility settings are available without expert mode
- (ticaki) web panel: the font `¬<n>` of page items works on every card; cardThermo2 uses the slot sizes and positions of the HMI

## 2.0.1 (2026-11-01)
- (ticaki) screensaver editor: areas with more items than places page with arrows instead of hiding the extra items, they are no longer reported as "no place in this version"; items with a condition (enabled / visible condition, also in raw data) are marked
- (ticaki) admin: the "..." button of the media page player opens a list of all players found (alexa2 Echo devices, sonos speakers, squeezebox players, spotify-premium/mpd instances) grouped by adapter with search instead of the object tree; the id can still be typed by hand
- (ticaki) admin: screensaver items show readable names (headline, object name or template name) instead of regex fragments; the full name is in the tooltip
- (ticaki) admin: a script weather instance with a trailing dot (`pirate-weather.0.`) is recognized as installed and saved without the dot

## 2.0.0 (2026-10-31)
- (ticaki) maintain: new button "Take script over into admin" on every panel tile - converts the pages, the screensaver and the hardware buttons of a panel script into the admin configuration (preview with all problems, backup of the script, pages of the global script per panel, items the editor cannot express are taken over as raw data)
- (ticaki) a configuration script is no longer required; new panel option "Panel uses no script" - the panel is configured in the admin only and a script sent for it is rejected
- (ticaki) page configuration: new page types "Media player" (cardMedia), "Thermostat (classic)" (cardThermo) and "Page link"; paging of menu, thermostat and media pages can be set
- (ticaki) page configuration: the old tabs "Page Power" and "Page Chart" are moved into the page configuration automatically at adapter start
- (ticaki) item dialog: raw data (JSON) for page and screensaver items, many more fields (value conditions, slider ranges, `secondRow`, `colormode`, target page for buttons); long press is offered on grid pages only, like on the HMI
- (tt-tom17) panel settings: the hardware buttons (relay decoupling and action) are configured in the panel tile
- (ticaki) navigation flow: edit mode for prev/next/home/parent links (also for script pages, stored as override), auto layout, collapsible sub trees
- (ticaki) icons: Material Design Icons 7.4.47 (546 new icons), own window and shutter icons, blinds show their position as icon - needs HMI/TFT 6.0.2 (beta TFT EU is 6.0.2)
- (ticaki) global script: an admin page assigned to a panel replaces the global page of the same name
- (ticaki, tt-tom17) web panel: tap and hold behave like on the HMI (grid tiles, cardMedia, cardThermo2, list rows), hardware buttons 20px higher
- (ticaki) error in the log when Tasmota runs but the display never answers (hint to the NSPanel template / GPIO4)
- (ticaki) fix: prefix and suffix of admin page item values were swapped - if you entered them the other way round, swap them back
- (ticaki) fixes: `colorScale.color_best` ignored, font size lost while an item is off, long press also triggered the short press, media item of an admin page without media sub page, screensaver clock stopped, "show system pages" in the navigation flow
- (tt-tom17) fixes: deactivated panels (`cmd.activated`) are left alone at adapter start and report `deactivated`, `cmd.hideCards` keeps its value at adapter start

## 1.7.0 (2026-10-25)
- (ticaki) web panels: the panel UI in a web browser via http://<host>:8090/<topic>, no Tasmota needed - one web panel per address, all browsers on it stay in sync (new admin tab "Web panels")
- (ticaki) web panels: a real panel can be opened in the browser - the clone navigates on its own and shares the states tree `panels.<id>` with the panel
- (ticaki) web panels: standalone web panels without hardware - "Add web panel" in the panel overview (name, topic, model), configured by topic like a real panel
- (ticaki) web panels: optional PIN (`webPin`) for all web panels, asked once per browser; HTTPS with the ioBroker certificates (`webSecure`); a FIDO2 security key can replace the PIN (HTTPS only)
- (ticaki) web panels: look of the HMI - Noto Sans, Nextion font sizes, all page types, popups, the four screensaver layouts and the boot animation
- (ticaki) web panels: a lost connection to the adapter is shown (greyed out page), the browser reconnects after an adapter restart on its own
- (ticaki) admin: a button opens the web panel of a panel in a new tab (Maintain, panel settings, panel info), the host name of the links is configurable (`webHost`)
- (ticaki) screensaver: the indicator buttons (and the state `buttons.indicator-N`) work again when the screensaver is the first page of the configuration
- (ticaki) screensaver: a tap on an indicator sets `buttons.indicator-N` again when the indicators do not act as buttons, and the command of the indicator runs once instead of twice (a switch was flipped back at once)
- (ticaki) a panel that is offline gets the startup page offered every 5 s again (the panel loop never rescheduled itself)
- (ticaki) script config: `fontSize: 0` on a grid item is no longer ignored

## 1.6.0 (2026-10-24)
- (ticaki) panel: tapping the screensaver several times no longer ends in a black page - a resent page got its pageType but no content
- (ticaki) template text.battery.bydhvs: charging icon is now shown when the battery is charging (negative power)
- (ticaki) admin screensaver: notifications (bell next to the gear) - headline, text, states with condition, priority, dismiss group and buzzer
- (ticaki) admin screensaver: one notification list shared by all screensavers - a checkbox switches a notification on per screensaver (switched on ones first, then by priority)
- (tt-tom17) admin: the credential selection (MQTT, Tasmota WebUI, wifi password of a QR page) shows its default `use login / password field` again instead of an empty field
- (tt-tom17) admin: global settings - the weather instance is visible again; the list of instances is loaded when the page opens and not only when the field is opened, and a stored instance stays visible even if its adapter is gone

## 1.5.0 (2026-10-20)
- (ticaki) screensaver: weather forecast items (2 values) no longer lose icon and weekday when the temperature is 0°
- (ticaki) panel: a repeated acknowledgement from tasmota (bad wifi, mqtt broker like mosquitto 2) no longer drops the next message - e.g. screensaver colors and weather updates got lost
- (ticaki) mqtt: no overlapping subscriptions at the broker anymore, so every message arrives only once
- (ticaki) templates: brightsky bottom items show the hourly weather icon again (brightsky sets role `text` on `hourly.xx.icon`), unknown weather icons fall back to `alert-circle-outline`
- (tt-tom17) admin: the MQTT login of an external broker, the Tasmota WebUI password and the wifi password of a QR page can come from the central credentials (Admin → System settings → Credentials). Optional - without a selection the fields keep working as before. Only the id is stored; changed values restart the adapter, renaming a credential does not
- (tt-tom17) fix: the Tasmota WebUI password field of the MQTT settings stored the change event instead of the typed text

## 1.4.0 (2026-10-14)
- (tt-tom17) admin: new tab `Screensaver` - configure the screensaver without script: version (standard / alternate / advanced / easyview), the panels that use it, every place of the card with its own dialog (state or page item template, icons incl. icon per value range, colors, value, text, indicator action), MR icons, clock and date format, weather instance, rotation time, swipe and indicator buttons. The entry replaces the screensaver of the script for the listed panels. Documentation `doc/de|en/Screensaver-Admin.md`
- (ticaki) admin: page configuration - panel filter `All panels` and new page type `Main pages`; a field label cut off with `…` shows its full text on mouse over

## 1.3.0 (2026-10-13)
- (ticaki) cardMedia: support for the squeezeboxrpc adapter (Logitech Media Server) – media id `squeezeboxrpc.X.Players.<name>`; speaker grid to sync other rooms (control follows the sync master), group volume changes every member by the same amount, 3-step shuffle, seek via logo, favorites, saved playlists (requested from the LMS) and current playlist
- (ticaki) fix: a page `main` in the panel script was reported as coming from the global script configuration when the global configuration also has a page `main` (log message and colour in the admin navigation view); the page of the panel script was used, only its origin was wrong
- (tt-tom17) admin: thermostat pages (`cardThermo2`) can be created in the PageConfig tab like the other page types. The editor draws the page like the panel: tabs for up to eight heat circuits (an airCondition channel gives two), a click on the headline, the set temperature, the value lines or the mode text opens the settings of that spot (alias channel or single data points, headline, min/max/step, icons, colors, units, mode list, circuit icon), the nine slots around the ring (the ninth between - and +) show the real order of the panel - selector slots, the buttons the adapter generates from the alias, then the configured items, each bound to one heat circuit or to all (new field `Heat circuit` in the item dialog, `filter` of the script), with paging and the `sortOrder` of the slots. The admin page goes through the same code as the script page (`PageThermo2.getPage`), so the result on the panel is identical
- (tt-tom17) fix: the MAINTAIN indicator of `cardThermo2` was added twice to the page items

## 1.2.0 (2026-10-11)
- (tt-tom17) fix: the item role `lock` accepts `sensor.lock` as role of the ACTUAL state in addition to `state`; before, an ACTUAL state with `sensor.lock` was skipped and the item silently showed the SET state instead. The log now reports when a channel falls back to its alternate state (e.g. ACTUAL → SET)
- (tt-tom17) admin: chart pages (column and line) can be created in the PageConfig tab like the other page types; the page gets its own editor with chart type, color, data source (script states or a history/sql/influxdb instance), range, factor, x-axis ticks and labels. The classic way (script page plus the `Page Chart` tab) keeps working, both share one code path in the adapter. The DB instance is stored in the short form (`influxdb.0`); the alive check accepts both forms. The history query now asks for averages (bar: one per hour, line: 5-minute grid) instead of raw values, the x-axis is computed from the time stamps, line values keep one decimal
- (tt-tom17) fix: the line chart scales large values automatically — the panel prints a y-axis tick with at most two characters, so 152 W used to show up as "15"; values are now divided by 10, 100, … until the ticks fit and the y-axis label shows the factor (e.g. `W x10`). The y-ticks use round 1-2-5 steps from the minimum to the maximum of the data; the former two extra ticks below the minimum are gone — the panel never showed them, but they forced the factor on a winter day (-5 … 3 °C ended up as `°C x10`)
- (tt-tom17) admin: the timezone field of the panel setup sits in the same row and has the same width as the other fields again
- (tt-tom17) admin: light items with the roles rgbSingle, rgb, ct and hue get a `Mode list` dialog in the item editor to configure `inSel_Alias` (a writable string state) and `modeList` (one entry per line); items with the role select get the same dialog with the list only, they select through the channel's SET state and, without a list, the adapter uses its common.states. The dialog checks the state, warns about `?` in entries, about more than 48 entries and about lists longer than 900 characters, and can take the list from the state's `common.states` (a state with own `common.states` is listed by the adapter directly from them, the mode list is only a fallback); the `Color Settings` and `Mode list` buttons turn green once they hold data
- (tt-tom17) fix: the popup of a select item with a configured mode list showed the raw value of ACTUAL (the index) as current mode instead of the list entry, so no entry was marked; the entry is looked up by index now, `label?value` entries by their value
- (tt-tom17) fix: selecting an entry of a mode list configured for a select item wrote the index into the read-only ACTUAL state (Forbidden write attempts on a read-only state); the writeable SET state is used now, light items are unaffected because both point to inSel_Alias

## 1.1.2 (2026-09-18)

- (ticaki) fix: a panel could get stuck in "wait for connection" after a WiFi drop or a burst of screensaver updates, because the display's serial buffer overflowed. The adapter now spaces out messages to the display, sends screensaver updates at most every 3 seconds, and restarts tasmota automatically when the display reports an overflow

## 1.1.1 (2026-09-16)
- (tt-tom17) fix: a cardPower page created in the admin tab showed white icons although the color scale was switched on. The scale was only built when both its lower and its upper bound had been typed in; a bound that was left at its displayed default was never stored. The defaults of the classic accordion (0 / 10000 / 0) apply now
- (tt-tom17) admin: a newly added power slot of a cardPower page stores its color and speed scale bounds explicitly (0 / 10000 / 0 and 0 / 10000), the same way the classic accordion did, instead of only displaying them
- (tt-tom17) the expert tab `Navigation Overview` has been removed. It never made it into productive use; the navigation of a panel is configured in its script or in the `Navigation Flow` tab
- (ticaki) a page named `main` in the global script configuration is used as start page of every panel that has none of its own. That is unchanged, but it is now logged and the navigation view of the admin marks such pages as `page from the global script configuration`
- (tt-tom17) admin: the navigation assignment panel can show system pages (the `///`-prefixed ones) in the prev/next/parent/home dropdowns via a new checkbox; `///unlock` is always listed
- (tt-tom17) admin: the navigation flow tab remembers the last selected panel and restores it on reload, instead of always jumping back to the first one
- (tt-tom17) fix: the info panel of the navigation flow left the icon row out whenever the icon was read from a state instead of being set as a constant. It now shows the icon the panel really displays - the current value of that state, together with a hint which state it comes from, or `empty` when the state holds nothing
- (tt-tom17) fix: setting the prev or next of a page to the service page `///unlock` in the admin had no effect. The dropdowns offer page names, the adapter resolves navigation node names, and the service entry point is the one place where the two differ - it is mapped now

## 1.1.0 (2026-09-06)
- (ticaki) fix: a panel card marked with `Check!` was hard to read - white text on the beige card in the dark themes, almost invisible input frames in the new light one. The icons of the icon picker were invisible in the `blue` theme
- (ticaki) fix: passwords no longer reach the log in plain text
- (ticaki) fix: setting a panel up failed with `Invalid response from adapter` or `the message from the admin is incomplete`. It runs as three steps now and shows how far it got
- (ticaki) fix: the timezone dropdown froze the browser, is a searchable field now, and the chosen zone reaches the panel at last
- (ticaki) fix: a switched off panel was marked as such in english and german only, and hard to tell from an offline one
- (ticaki) the start page can now be set in the admin: a checkbox marks any admin page as start page, it replaces the one from the configuration script and is marked with `(main)`
- (ticaki) a panel no longer needs a page named `main` in the configuration script, so it can be set up in the admin alone (script version 0.21.1)
- (ticaki) navigation flow: nodes are coloured by origin, pages linked with `next` and `prev` share one edge, a long press target and a navigation target read from a state get a connection of their own, and hovering or clicking highlights what belongs together
- (ticaki) navigation flow: an option shows the states and channels each page works with as nodes of their own, with an info panel listing what a page item makes of them
- (ticaki) navigation flow: the page info starts with the page name and its headline and links to the page configuration of an admin page
- (ticaki) admin: the navigation assignment marks a navigation target that does not exist on an assigned panel
- (ticaki) fixed: replacing a script page from the admin tore the navigation apart and could cut off the access to the service pages
- (ticaki) fixed: a panel without its own start page could show the start page of another panel
- (ticaki) fixed: after sending the configuration script the reloaded panel lost the pages of all other panels until the adapter was restarted
- (ticaki) fixed: a `cardQR`, `cardAlarm` or `cardUnlock` page in the configuration script stopped all following pages from being created
- (ticaki) fixed: the page configuration of a cardTrash page did not open when the entry carries no waste types yet
- (ticaki) fixed: the state `mainNavigationPoint` was not translated

## 1.0.1 (2026-09-01)
- (tt-tom17) cardChart (line): the x-axis no longer uses a fixed 24 h window, it now follows the configured hours range
- (tt-tom17) admin: the trash page now shows a status line after an .ics upload, including the number of appointments found
- (ticaki) admin: fixed the target page selection in the page item dialog – the dropdown stayed empty and could crash the page config tab (`null is not an object (evaluating 'x.current.removeAttribute')`)

## 1.0.0 (2026-08-18)
- (copilot) **BREAKING:** Adapter requires node.js >= 22 now
- (GermanBluefox) **BREAKING:** Admin UI migrated to React 19 / MUI 9 / `@iobroker/gui-components` – requires admin 8.0.0 or newer
- (ticaki) cardPower configuration migrated to the new react based page config tab
- (ticaki) admin: previous/next buttons in the navigation assignment panel were swapped
- (ticaki) berry driver generation 11 added (beta), the automatic berry driver update was removed

## 0.17.8 (2026-04-25)
- (ticaki) fixed: Cannot read properties of undefined (reading 'trim')

## 0.17.7 (2026-04-24)
- (ticaki) Added `panels.{id}.cmd.activated` state to enable/disable a panel; toggle visible in TabMaintain and TabPanelinfo admin UI
- (ticaki) Fixed `textSize`/`fontSize` value `0` being rejected by the admin and ignored in some cases

## 0.17.6 (2026-04-22)
- (ticaki) Added `useValueConditions` to `pageItem`. This can be used to set conditions for when the value and when the icon should be displayed.
- (ticaki) textSize=0 was rejected by the admin

## 0.17.5 (2026-04-18)
- (ticaki) When the panel was restarted by the script, the model was set to ‘eu’

## 0.17.4 (2026-04-16)
- (ticaki) The admin navigation has been assembled incorrectly.
- (ticaki) Improved selection of custom button IDs
- (tt-tom17) fixed: ChannelConfigDialog bottom cut off on small laptop screens (save/color buttons not reachable)

## 0.17.3 (2026-04-14)
- (ticaki) fixed: textSize/fontSize 0-5 and tooltip, us-p admin layout, not update emu berry, textSize for custom item, activate trigger for custom id

## 0.17.2 (2026-04-13)
- (ticaki) bugfix: pageitem name / icon as id for most roles / textSize

## 0.17.1 (2026-04-12)
- (ticaki) bugfix: longpress

## 0.17.0 (2026-04-12)
- (tt-tom17) added: ChannelColorDialog
- (ticaki) added: customItem, longPress, targetPageLongPress, icons as id, div.

## 0.16.2 (2026-04-09)
- (ticaki) fixed: channel duplicate error
- (tt-tom17) fixed: ChannelConfigDialog – error messages (datapointErrors, datapointDuplicates, checkResult) are now properly reset when reopening the dialog

## 0.16.1 (2026-04-09)
- (ticaki) The native configuration in pageitems is available to everyone. It corresponds exactly to the script configuration for a page item.

## 0.16.0 (2026-04-09)
- (ticaki) feat: new visual page editor in the admin UI – configure cardGrid, cardGrid2, cardGrid3, cardEntities and cardSchedule pages including their items directly in the admin.

## 0.15.4 (2026-04-04)
- (tt-tom17) fixed: iCal / trash page – date display year format (2-digit vs. 4-digit) was swapped for short and long item lists
- (ticaki) fixed: panel rule timer increased from 120 s to 140 s to reduce false "panel disconnected" events after startup
- (ticaki) fixed: `setPopupNotification` now returns `{ error: 'No Panels Online' }` via callback when no panel is online instead of silently ignoring the call

## 0.15.2 (2026-03-26)
- (tt-tom17) added: message dialog when berry installation fails due to missing internet access on the panel
- (ticaki) added: improved offline detection for panels
- (ticaki) improved: version info caching (15–60 min) to reduce external API calls
- (ticaki) fixed: admin panel info tab now displays state labels in the correct system language

## 0.15.1 (2026-03-18)
- (ticaki) added: internet access check for Tasmota device before berry installation

## 0.15.0 (2026-03-16)
- (ticaki) added: `ScreensaverEntityFillIfBelowMin` – fills screensaver slots when too few items are visible (default: true)
- (ticaki) fixed: various bug fixes and improvements in the admin UI

## 0.14.0 (2026-03-14)
- (tt-tom17) refactored: timezone selection code moved from adapter to admin handler (internal, no UI changes)
- (ticaki) added: TempOffset configurable in objects and admin tab (#629)
- (ticaki) added: "Update scripts for all panels" button in Maintain tab

## 0.13.4 (2026-03-07)
- (ticaki) added: buttonOnDelayOff / buttonOffDelayOn / buttonDelayOn / buttonDelayOff modes for HW button actions

## 0.13.3 (2026-03-04)
- (ticaki) fixed critical bug when using internal MQTT server

## 0.13.2 (2026-03-02)
- (ticaki) Maintain table: proper semver comparison for Tasmota and TFT versions (upgrade vs. downgrade detection)
- (ticaki) TabPanelinfo: openTasmotaConsole button fixed
- (ticaki) Some minor fixes (settings model, tab model, field types)

## 0.13.1 (2026-03-01)
- (ticaki) New Admin tab for quick overview and minor settings
- (tt-tom17)(ticaki) Panel status system with badge (online/offline/setup/flashing states)
- (tt-tom17) Panel management improvements (IP selector, delete/edit panels, init button)
- (tt-tom17) MQTT configuration UI design improvements
- (tt-tom17)(ticaki) Various fixes (badge flickering, tab focus, jsonConfig, translations, hex colors)

## 0.12.1 (2026-02-20)
- (ticaki) fixed: brightsky template
- (ticaki) fixed: malfunction of the update icon in the screensaver
- (ticaki) fixed: When sending the script, the restart was confirmed with the wrong panel name.

## 0.12.0 (2026-02-19)
- (ticaki) NSPanel TFT version is displayed correctly depending on the model.
- (ticaki)(tt-tom17) Option to write Tasmota telemetry data into states.  
- (tt-tom17) Admin-Tab globalSetting convert to React  
- (tt-tom17) Admin-Tab Maintain convert to React  
- (tt-tom17) Add icon selector to trash entries

## 0.10.0 (2026-01-17)
- (ticaki) Confirmation click for role button
- (ticaki) Some duplicate unique names were overlooked during script transfer.
- (tt-tom17) bug fixes for role 'blind'
- (ticaki) minor bug fixes

## 0.9.1 (2025-11-29)
- (ticaki) Fixed: Under certain circumstances, the adapter crashes when a pop-up is called.

## 0.9.0 (2025-11-21)
- (armilar) HMI: long press added (v5.1.1)
- (ticaki) Replace double-click with long press 
- (ticaki) pageItem type=button long press added
- (ticaki) custom pageitem added
- (ticaki) script ID is found uniquely

## 0.8.1 (2025-11-15)
- (ticaki) first Version at latest
- (ticaki) New attempt to get MQTT TLS keys into the backup

## 0.8.0 (2025-11-13)
- (Armilar) IMPORTANT: update to TFT Version 5.1.0
- (ticaki) pagePopup added
- (ticaki) color for brightsky favorit/bottom day fixed
- (ticaki) unlock pin fail fixed
