# Screensaver – configuration in the admin

The screensaver is created in the admin: tab **Screensaver** in the instance settings. One entry describes one screensaver – its version, the panels that show it and the items on its places. The editor draws the panel the way the chosen version shows it; every place can be clicked and opens the matching settings.

Below the list of entries the link **Documentation** leads to this page. The messages that cover the screensaver are described under [Screensaver-Notify](Screensaver-Notify). A screensaver that is already set up is not taken over by the admin on its own – that only works through the [Migration](Migration) from a script.

Contents:
- [Creating a screensaver](#1-creating-a-screensaver)
- [The editor at a glance](#2-the-editor-at-a-glance)
- [Version and panels](#3-version-and-panels)
- [Items: the item dialog](#4-items-the-item-dialog)
  - [Exporting and importing an item](#exporting-and-importing-an-item)
- [Templates as items](#5-templates-as-items)
- [Raw data (JSON)](#6-raw-data-json)
- [More items than places: windows and paging](#7-more-items-than-places-windows-and-paging)
- [Indicators and buttons](#8-indicators-and-buttons)
- [Status icons](#9-status-icons)
- [Time and date](#10-time-and-date)
  - [Timer instead of the clock](#timer-instead-of-the-clock)
  - [Date](#date)
- [Weather](#11-weather)
- [Options: rotation and swipe](#12-options-rotation-and-swipe)
- [Notifications](#13-notifications)
- [Saving – what the adapter does with it](#14-saving--what-the-adapter-does-with-it)
- [Showing the screensaver at once](#15-showing-the-screensaver-at-once)
- [Tiles](#16-tiles)
- [Blinking clock](#17-blinking-clock)
- [Tapping the info icon](#18-tapping-the-info-icon)
- [Reporting standby](#19-reporting-standby)
- [Pitfalls](#pitfalls)

## 1. Creating a screensaver

1. Open the instance settings → tab **Screensaver**.
2. On the left, type a name into the field **New screensaver** and click **+** (or press Enter). The name has to be unique – otherwise the field says *A screensaver with this name already exists* and the button stays disabled. The name only serves the list and the log.
3. The entry appears in the list, the editor opens on the right. A new entry starts as version **Standard** without a panel – the places appear as soon as a panel is chosen (see [Version and panels](#3-version-and-panels)).

Every row of the list names the version and the assigned panels below the name, with no panel *no panel*. The bin on a list entry appears on hover and deletes it with a confirmation. Below the list stand the **Panels without screensaver entry (they keep the screensaver of the script)**.

## 2. The editor at a glance

![Editor](../Pictures/screensaverAdmin/admin-01-ueberblick.png)

| Element | Meaning |
|---|---|
| **Name** | Name of the entry (can be renamed, has to stay unique). |
| **Version** | `Standard`, `Alternate`, `Advanced`, `Easyview` or `Tiles` – the card (`screensaver`, `screensaver2`, `screensaver3`, `screensaver5`) follows from it. The line below names the card and the panel model the places are drawn for. For **Tiles** see [section 16](#16-tiles). |
| **Panels** | Multi select of the panels that show this screensaver. A panel can have only one. |
| **Panel picture** | The places of the chosen version and panel model: **Favorite**, **Left**, **Bottom**, **Indicators** or **Alternate**. Dashed with **+** = free (a click adds an item), occupied = a click edits it. |
| **Dragging** | An item can be dragged onto another place – also into another area. If an item lies there already, the two **swap** places. |
| **Label of an item** | The icon in its colour and a readable name below it (see below). The tooltip names the full name and how to operate the place. |
| **Bin on an item** | Appears on hover in the top right corner and deletes the item from the place. |
| **Eye on an item** | Small yellow eye icon: the item is only shown under a condition. The tooltip of the place names it in plain words – *Shown only while … is true* or *Shown only while: …*. |
| **`{ }` in front of the label** | The item is configured through [raw data](#6-raw-data-json). |
| **Paging arrows** | If a list area has more than one window, arrows with a counter stand to its left and right (above and below with narrow columns) – see [windows and paging](#7-more-items-than-places-windows-and-paging). |
| **Frame of the indicators** | grey = no action, red = button, green = switch, orange = cycle values, blue = open page. The frame shows the **short** press only – an action on long press does not color it (see [Indicators](#8-indicators-and-buttons)). |
| **Time**, **Date** | A click opens the dialog for 12h/24h and the [timer instead of the clock](#timer-instead-of-the-clock), or the date format. |
| **Two status icons** | `mrIcon1` and `mrIcon2`; a click opens their dialog, grey = not used. Where they sit depends on the version: with Standard, Alternate and Easyview in the upper corners, with Advanced at the bottom next to the date, with Tiles as two color bars at the lower edge. |
| **Button bar below the picture** | **Notifications** (with the number of messages switched on for this screensaver) and **Options** (rotation time, swipe gestures, indicator buttons). Up to 2.0.2 both buttons sat **in** the panel picture as a bell and a gear. |
| **Weather** (right column) | Weather adapter and its extra items, see [Weather](#11-weather). |

The label of an item in the panel picture follows an order of precedence – a regular expression is **never** shown as such:

1. the **headline** of the item (its `ScreensaverEntityText` for a raw data item),
2. the **name of the object** (`common.name`) as long as it is loaded, otherwise the last part of the id,
3. the **template name without the type** (`text.pirate-weather.favorit` → `pirate-weather favorit`),
4. the last part of the readable beginning of a search pattern (`/^pirate-weather\.0\.weather\.currently\./` → `currently`).

The tooltip shows the full text in the form *short name (template · state)*, for example `Window kitchen (window isOpen · alias.0.Window)`. If none of this is set, `?` stands there.

The note below the panel picture reminds that a panel assigned here gets this screensaver when the adapter starts – instead of the screensaver of its script.

## 3. Version and panels

![Panels](../Pictures/screensaverAdmin/admin-02-panels.png)

- **Panels**: The list shows all panels of the instance (tooltip with topic, IP and model). The **model of the first chosen panel** decides how many places the areas have – `eu` and `us-l` in landscape, `us-p` in portrait with a layout of its own. If the chosen panels have different models, the editor says which one it draws for. If a panel stands in two entries, the first one in the list wins; the editor and the log warn about it. Without a panel the editor says *No panel selected - this screensaver is not used*.
- **Changing the version**: Items that no longer have an area in the new version are kept and reported at the top – the button **Remove them** deletes them at once. Whoever switches back to the old version has them again.

![Version change](../Pictures/screensaverAdmin/admin-14-version-wechsel.png)

Places per version (model `eu`, differing values in brackets):

| Version | Favorite | Alternate | Left | Bottom | Indicators | Status icons |
|---|---|---|---|---|---|---|
| **Standard** | 1 | – | – | 4 | – | 2 |
| **Alternate** | 1 | 1 | – | 3 | – | 2 |
| **Advanced** | 1 | – | 3 | 6 | 5 | 2 |
| **Easyview** | – | – | – | 3 (`us-p`: 4) | – | 2 |
| **Tiles** | – | – | – | 5 (`us-p`: 4) | 7 (`us-p`: 8) | 2 |

The number holds per window: **Left**, **Bottom**, **Indicators** and **Alternate** take more items than they have places (see [windows and paging](#7-more-items-than-places-windows-and-paging)). Only **Favorite** holds exactly one item. The version **Tiles** has the areas **Bottom** and **Indicators** only – see [Tiles](#16-tiles).

## 4. Items: the item dialog

A click on a free place opens the item dialog, a click on an occupied item edits it. The title names the area and the place (*Item · Bottom · place 2 of 4*). The fields follow the place and the type of the state; on the right a preview draws the item the way the place shows it (as a sample value it calculates with 23.456 × factor).

![New item](../Pictures/screensaverAdmin/admin-03-item-neu.png)

**Source**: *State* (one state with fields of its own) or *Template* (a page item template of the adapter, see [Templates](#5-templates-as-items)). At the top right of the title the button `{ }` for [raw data](#6-raw-data-json) sits in addition, to its left the two buttons for [exporting and importing](#exporting-and-importing-an-item) the item.

**State**: The id can be typed or picked from the object tree via **...**. It has to be a **state** (`type: state`) – a channel or device is refused with a hint, as is an id that does not exist. As soon as the state is known, the dialog shows *Name · type · unit* as well as the role and reveals the fields that fit the type:

![Item with an on/off state](../Pictures/screensaverAdmin/admin-04-item-datenpunkt.png)

| Type of the state | Fields |
|---|---|
| **boolean** | **Icon (on / value)** and **Icon off (false / 0)**, **Color on / value** and **Color off**, **Text while true** / **Text while false** |
| **number** | **Icon (on / value)** and **Icon off (false / 0)**, additionally **Icon per value…**, fixed color or **color scale by value**, **Unit (empty = of the state)**, **Factor**, **Decimals** |
| date/time (role `date`/`time`) | Icon, color, **Date format** (seven presets to choose from, preset *Adapter default (short date)*; plus *Custom (JSON)* with a field for free `Intl.DateTimeFormatOptions`) |
| other (string …) | Icon, color |

The item dialog needs no **expert mode**, all fields are open without it. With *Custom (JSON)* the field below the date format reports invalid input, the last valid format then stays in effect.

Depending on the place, fields are added or dropped: **Bottom** has the **Headline (empty = name of the state)**, **Indicators** show the icon only and have the **Action on press** instead (see [Indicators](#8-indicators-and-buttons)); value and text fields are dropped there – except for an indicator of the version Tiles with **Show text below the icon**, which also gets the field **Text (empty = value of the state)** (see [Tiles](#text-below-the-icon)).

**Remove item** at the bottom left deletes the item from the place.

### Icon

An item needs an icon – without an icon and without an icon list the panel cannot draw it, the dialog says *Without an icon the panel cannot draw the item - please choose an icon* and does not allow **Apply**. **Default icons are preset** from the role (and stay editable): the role of the channel above the state counts first (a `light` channel gives the bulb also for its `.ACTUAL`), otherwise the role of the state itself (`value.humidity`, `switch.light`, `sensor.door`, `value.temperature` …). The line "Role: …" names both. If the role knows no icons, the dialog says so.

With a **number**, **Icon off (false / 0)** applies while the value is exactly 0. If the field stays empty, the normal icon also stands at 0; it is not preset for numbers. If it is filled, the dialog shows a second preview for the value 0 below the preview. It is not enough on its own – the item still needs an **Icon (on / value)** or an icon list.

### Color

*Fixed colors* (separate on/off for boolean, picker or hex value), for numbers alternatively *color scale by value* – **Edit scale…** opens the dialog with the scale, minimum/maximum, best value and mode (like the page items, see [PageConfig-Dialoge](PageConfig-Dialoge)):

![Number with a color scale](../Pictures/screensaverAdmin/admin-05-item-zahl-skala.png)

Third choice *color from a state*: a state whose value is the color – `#rrggbb`, `{"r":…,"g":…,"b":…}` (also as a JSON string) or a decimal number. On on/off states it applies to "on", "off" takes the default color. The state has to exist and be a state.

![Color from a state](../Pictures/screensaverAdmin/admin-06-item-farbe-datenpunkt.png)

### Icon per value range

**Icon per value range** (numbers only): Instead of one fixed icon a list "up to value → icon" can be stored – the panel then changes the icon with the value. The button **Icon per value…** sits below the icon field as soon as the state is a number; expert mode is not needed for it. A stored list is shown next to it with its icons and the number of entries and can be deleted again with **Remove icon list** (bin).

![Icon per value range](../Pictures/screensaverAdmin/admin-15-item-icon-wertebereich.png)

- Every row consists of **up to value** and an **icon**. An icon applies **up to and including** its value, above the highest value its icon stays. In the picture: up to 5 `snowflake-thermometer`, up to 18 `thermometer-low`, up to 24 `thermometer`, above that `thermometer-high` – so 23.5 °C shows the icon `thermometer`.
- **Add entry** appends a row, the bin on the right removes it. **Sort by value** (from two rows on) orders the list for the overview only – the order does not matter, the adapter sorts it itself.
- **Apply** stays disabled while a started row is incomplete (*Every entry needs a numeric value and an icon*); rows without a value **and** without an icon are ignored. If a value appears twice, the dialog reports it – only one of those entries then takes effect, but it is not disabled because of it. An empty list removes the setting.
- The list **replaces the icon** of the field **Icon (on / value)** – not the **Icon off (false / 0)**: if that is set, it stands at the value 0 instead of the list. The list counts as the icon: an item with an icon list needs no icon of its own. Color or color scale, unit, factor and decimals keep working as before.

### Blind (position)

If the chosen state is the position of a blind, the dialog treats it in its own way. A position is a **number** with the role `level.blind` or `value.blind` as well as a number below a channel or device with the role `blind` (the dialog then takes its `.ACTUAL` or `.SET`). A tilt (`tilt`) is no position.

- Without an icon of its own (**Icon off (false / 0)** is empty as well) **the icon follows the position** – five icons from closed to open. Such an item therefore needs no icon, **Apply** stays open. Icons of your own or an icon list keep working as before.
- The value stands in **%** without decimals as long as **Unit** and **Decimals** stay empty. Whether 0 % means "closed" or "open" is decided by the **Shutter control** in the [Global Settings](globelSettings).
- A tap opens **no** popup and never moves the blind. On an indicator only the configured **Action on press** runs.
- Below the fields the note says *Blind: without an icon of its own the icon shows the position (5 icons from closed to open); bottom and left show the position in %. Tapping an indicator only does the chosen action, it never moves the blind.* – with icons of your own it ends with *Remove the icons to get the icon by position.* instead.

![An item with the position of a blind](../Pictures/screensaverAdmin/admin-27-item-rollladen.png)

### Text instead of the value

**Text instead of the value** (boolean): Instead of `true`/`false` the panel shows the **Text while true** or **Text while false**. Each field may also hold the **id of a state** – then its value is shown. An empty field keeps the raw value.

### Visibility

This block stands below the other fields as soon as the state is known (with a template, as soon as the template and – if needed – the object are entered). It needs **no expert mode** either. It has two fields and – with state items only – a checkbox:

| Field | Effect |
|---|---|
| **State that hides the item while false** | While this state is `false`, the item does not appear on the panel. |
| **Condition over val (shown while true)** | JavaScript expression over `val`. If a visibility **state** is entered in the field above, `val` is the value of that state, otherwise the value of the item's state – without a visibility state `val > 0` therefore shows the item for positive values only. With a template the condition only works together with a visibility state; without one it has no effect. |
| **Fill free slots even when hidden** | A hidden item steps in when a place in the area would otherwise stay empty. Default: off. Templates do not have this checkbox. See [Filling free slots](#filling-free-slots). |

An item with a condition carries the eye icon in the panel picture and **takes no place on the panel** while the condition is not met – the other items move up.

![The complete item dialog with icon list and visibility](../Pictures/screensaverAdmin/admin-16-item-icon-und-sichtbarkeit.png)

#### A number in the state is a place

If the visibility state holds a **number** instead of `true`/`false` (also as text, for example `"3"`), it decides on which place of the area the item appears. Counting starts **at 0**:

| Value | Effect |
|---|---|
| below 0 | hidden |
| `0` | **hidden** as well – 0 counts as `false` |
| `1`, `2`, `3` … | the item stands on place 2, 3, 4 … and **overwrites** what would be there, even a pinned item |
| `true` / `false` | shown and hidden as usual, the place comes from the list |

**Place 1 cannot be reached with a number.** Use `true`/`false` in the state instead (or no state at all): an indicator or a bottom item at the first position of the list with the checkbox **Pin to this slot** always stands on place 1 – while hidden the place stays **empty**, nothing moves up. In the other areas and without the checkbox an item stands on place 1 as long as no visible item comes before it; while hidden the next visible item moves up.

To only show and hide an item, use a state of type `boolean`. If it is a number, a condition that results in `true` or `false` helps, for example `val > 0` (`val` is the value of this state here) – the number then does not count as a place.

#### Filling free slots

The checkbox **Fill free slots even when hidden** stands right below the condition. It exists for state items only, not for templates. It concerns items that are hidden at the moment – by the state that hides the item while false, or by the condition.

- **Off (default):** A hidden item stays hidden, even if a place stays empty because of it.
- **On:** If the area has fewer visible items than places, the hidden item steps in as a gap filler. It shows its normal content – icon, color and text just as usual.

Only as many items step in as there are free places, in the order of the list. A gap filler stands at its own position in the list, not appended at the end. Exception: an indicator or a bottom item with **Pin to this slot** never steps in while hidden – its own place stays empty even with this checkbox, and no other gap filler takes it.

**Example:** The area **Indicators** has 5 places on an EU panel. It holds 6 items, 3 of them are hidden at the moment, and all 3 have the checkbox. 3 items are visible, so 2 places are free. The first 2 hidden items of the list fill these places, the third one stays away. Without the checkbox, 2 places would stay empty.

In the script this setting is called `ScreensaverEntityFillIfBelowMin`. There it is **on** when not given. When [taking over from the script](Migration#screensaver), only an explicit `true` becomes a ticked checkbox. If the script has no entry, the checkbox is off afterwards – hidden items then no longer fill gaps. If you want the old behavior, tick the checkbox at the items concerned.

### Exporting and importing an item

A single item can be saved to a file and read back in on another place – in the same screensaver, in another one or in another installation. For this, two buttons sit in the title row of the item dialog, to the left of `{ }`:

| Button | Effect |
|---|---|
| **Export item as file** (arrow down) | Downloads the item the way **Apply** would store it, so with the changes that are in the dialog at the moment. While **Apply** is disabled, this button is disabled as well. |
| **Import item from file** (arrow up) | Reads such a file into the open dialog. |

- **The file** holds the one item with all its settings, including template, visibility, actions and [raw data](#6-raw-data-json), plus its area. States and pages are in it by their id or name only – in another installation they have to exist already.
- **The file name** is `<panel>-<screensaver>-<area><place>.json`, for example `Kitchen-Standard-indicator4.json`. The panel is the name of the assigned panel, `multiple` with several and `unassigned` without a panel; if the panel has no name, this part is missing. The area is `favorit`, `alternate`, `left`, `bottom` or `indicator`. Characters other than letters, digits, `_` and `-` become `_`.
- **Every place accepts an item from every area.** What the area does not have – for example the headline outside **Bottom** or the actions outside the **Indicators** – is dropped on import. Only a template that does not belong in the area is refused; while the dialog does not have the template list, this check is skipped.
- **A page item cannot be read in here**, it has other fields and [an export of its own](PageConfig-Dialoge#exporting-and-importing-an-item).
- **Missing fields:** If, for a state item, the new area offers fields the old one did not have, a hint names them: *The item comes from the area "%s". This area also offers fields the file does not bring along: %s. They may stay empty.* (`%s` stands for the area and the fields).
- **Overwriting:** If there already is an item on the place or something was entered in the dialog, the question **Overwrite the item?** comes first – *The item in this dialog is replaced by the item from the file. It is only saved when you apply the dialog.* – with **Cancel** and **Overwrite**. On an empty place the file is read in immediately.
- **The import only fills the dialog.** The item gets onto the place with **Apply** and takes effect when the instance settings are saved. **Cancel** discards it. The checks of the dialog apply as always: if the state does not exist, **Apply** stays disabled.

If a file cannot be read in, the dialog stays unchanged and gives the reason at the top:

| Message | Meaning |
|---|---|
| *The file is no item export of this adapter.* | Another JSON file, for example the export of a whole [panel](panelConfigTransfer). |
| *The file is no valid JSON: …* | The content cannot be read. |
| *The file was written by a newer adapter (format version …), please update the adapter.* | The format is newer than the adapter. |
| *The file is damaged or incomplete (at …).* | A field is missing or has an invalid content. |
| *The file holds a page item, it cannot be used on the screensaver.* | The file comes from the [Pageitem Configuration](PageConfig-Dialoge#exporting-and-importing-an-item). |
| *The template "…" is not made for the screensaver area "…".* | The template is not intended for this area. |

## 5. Templates as items

With the source **Template** a place takes a page item template of the adapter (for example `text.clock`, `text.lock`, `script.light`, `shutter.basic`, the `pirate-weather.*` templates). The template brings icon, colors and texts itself – icon, color, text and value fields are dropped for that reason; the **visibility** settings hold for template items too.

![Template](../Pictures/screensaverAdmin/admin-07-item-template.png)

- The list of templates is delivered by the **running adapter** (grouped by prefix). If the instance is not running, the dialog says *The template list comes from the running adapter - it is not reachable right now*.
- Below the selection stand *Type · expects role · adapter*.
- Most templates search their states **below an object**: then a **Channel or alias the template searches its states in** is chosen (the object tree shows channels, devices and folders), and the dialog names what the template searches for below it (for example `.ACTUAL`, `switch.lock | state`). A single state in this spot is reported as a warning.
- Templates without an object (`text.clock`, `text.wlan`, `button.service.*` …) need none – then it says *This template needs no object - it brings its own data*.
- The list offers **only the templates that fit the place**: text and button templates fit every place unless the template restricts the places itself; a template already stored stays selectable. Typed text finds an entry by its technical name as well.
- If the states lie below an **adapter instance** – `text.battery.bydhvs` below `bydhvs.0`, for example – the fitting instances stand behind *Instances of the adapter:* as buttons below the object field; with exactly one and an empty field the dialog enters it right away. Such an instance often does not exist as an object of its own – the field is filled in correctly all the same, the dialog does not warn in this case.
- Templates with **options** show fields of their own below the selection, for example **SOC lower limit (%)** and **SOC upper limit (%)** with `text.battery.bydhvs` (the charge level is stretched over that range). An empty field removes the option again; changing the template drops the options of the old one.
- Below the selection it says **what the template searches for below the object** – with `text.battery.bydhvs` these are `.State.SOC` and `.State.Power`. A **negative** value in `.State.Power` counts as charging: the icon then switches to the charging one (`battery-charging-…`).
- For a **home battery or storage of any make** there is `text.battery.channel`. As the object an alias channel with the role `battery` is chosen ([Alias Table](ALIAS#battery)); below it the template searches two states by their role: `ACTUAL` (`value.battery`, charge level in %, required) and `POWER` (`value.power`, charging / discharging power, optional). For `POWER` the rule is: **negative = charging, positive = discharging, exactly 0 = neither**. If the device delivers the sign the other way round, it is inverted in the alias. The icon shows the charge level in steps of ten (`battery-outline`, `battery-10` … `battery-90`, `battery`), with a flash while charging (`battery-charging-…`). The color does not depend on the charge level but on the power: **green** while charging, **red** while discharging and the **neutral color** of the [color theme](colorTheme) when the battery neither charges nor discharges – with a full or an empty battery, for example. Without `POWER`, or while the state has no value, it stays the icon without flash in the neutral color. The value at the icon is the charge level in %. The same channel also works without a template as a page item on a card page – there the role of the channel is enough.
- On an **indicator** place a template has the **Action on press** too (see [Indicators](#8-indicators-and-buttons)) – for example **open a page** leading to the [power page](cardPower) – and the **Action on long press** as well.
- In the panel picture a template item is named after its template without the type, for example `battery bydhvs`; an instance such as `bydhvs.0` gives no name.
- `text.espresense.room` and `text.espresense.device` (areas **bottom**, **indicator** and **left**) show the room a device of the **ESPresense** adapter is in. The object is the device, for example `espresense.0.devices.ipad_tim`. The template list shows them as *ESPresense: room as icon* and *ESPresense: device as icon*. `text.espresense.room`: icon of the room (by the standard room of ioBroker, otherwise by the name), first the device name, then the room name. `text.espresense.device`: icon of the device, at the bottom also first the device name, then the room name. An indicator shows the icon only, left shows the icon and one text (`text.espresense.room`: device name, `text.espresense.device`: room name), bottom all three. When the device is not at home, a gray icon appears and *away* instead of the room. The field **Remove text from the room name** (in a script `readOptions: { removeText: 'room' }`) shortens the room name that is shown: with `room`, *Bedroom* becomes *Bed*; upper and lower case do not matter, the icon stays the same, and when nothing would be left of the name, the full name is shown.
- `text.trash.next` and `text.trash.afterNext` (**bottom** area only) show the next and the one after next date of a [trash page](cardTrash): icon and color of the date, the name of the date above (the optional name, otherwise the waste type), below it today, tomorrow or the weekday as on the page, a date in short form as day.month (`06.12`). The template list shows them as *Next date (page)* and *Date after next (page)*, once per trash page, the technical name is in the tooltip of the entry and in the help text below; without a trash page these entries do not exist. An older item without a page keeps showing the first configured trash page and appears in the list as its entry. An item whose page no longer exists stays visible as an entry of its own with the stored ID (*unknown page: ID*) and is not moved to another page. Without a date or with an unknown page the item hides itself. A long name can be cut off in the bottom area; the optional name of the waste type can shorten it. A **visibility** setting of your own replaces this hiding.

![A place with the template `text.battery.bydhvs` and its two SOC fields](../Pictures/screensaverAdmin/admin-26-item-template-soc.png)

## 6. Raw data (JSON)

For items the dialog does not put into fields, the item dialog takes the configuration **as JSON** – exactly as with the page items (see [PageConfig-Dialoge](PageConfig-Dialoge)). This is also where the items end up that the [Migration](Migration) took over from a script as raw data.

![The dialog "Raw data of the item" on a screensaver item](../Pictures/screensaverAdmin/admin-17-rohdaten-dialog.png)

- **The button**: `{ }` at the top right in the title of the item dialog, tooltip *Enter the item as raw data (JSON)*. It is pale as long as the item is configured through the fields, and **orange** as soon as raw data is active.
- **The dialog** is called **Raw data of the item**. At the top the format choice, below it a help text for the chosen format, then a JSON editor with **Format JSON**. Invalid text is outlined in red and reported with *Invalid JSON: …* or *The configuration has to be a JSON object { ... }*; **Apply** then stays disabled.
- **Preset**: If the standard fields are filled in completely, the dialog opens the element the adapter would build from them, in the format **script**. Otherwise it starts empty (`{}`) in the format **native**.

| Format | What belongs in it |
|---|---|
| **native (runtime item)** | The runtime item of the screensaver, for example `{ template, dpInit, data }`. It is taken over unchanged. |
| **script (as in the script)** | The screensaver element with `type` `'script'`, `'template'` or `'native'`. The adapter converts it exactly as it converts an element of a script configuration. |

Example in the format **native** – a template with a search pattern:

```json
{
  "template": "text.pirate-weather.favorit",
  "dpInit": "/^pirate-weather\\.0\\.weather\\.currently\\./"
}
```

Example in the format **script** – a single state with fields of its own:

```json
{
  "type": "script",
  "ScreensaverEntity": "hm-rpc.0.ABC.1.TEMPERATURE",
  "ScreensaverEntityText": "Outside",
  "ScreensaverEntityIconOn": "thermometer",
  "ScreensaverEntityUnitText": "°C"
}
```

Example in the format **script** – a template with an option on an indicator place whose tap opens the power page `cardPower_Haus` (this is how it would stand in the configuration script as well):

```json
{
  "type": "template",
  "template": "text.battery.bydhvs",
  "dpInit": "bydhvs.0",
  "readOptions": { "min": 5 },
  "modeScr": "indicator",
  "ScreensaverEntityNaviToPage": "cardPower_Haus"
}
```

- **The area comes from the place**: `modeScr` is always set to the area the item lies in in the editor. A differing `modeScr` in the input is overwritten – otherwise the item would stand somewhere else on the panel than in the editor. With a `script` element of the type `'script'` the area follows from the list anyway.
- **The standard fields do not apply**: while raw data is active, the source switch and all fields disappear; in their place stands the note *Raw configuration active (format …)* with the button **Edit raw data**. A raw data item needs neither a state nor an icon – **Apply** is never disabled.
- **The way back**: **Remove raw data (back to standard)** in the dialog. After that the standard fields apply again; an item that was created as raw data from the start holds nothing there – not even a visibility condition – and has to be filled in anew.
- **In the panel picture**: the label starts with `{ }` (`{ } Outside`, just `{ }` without a recognisable name). The editor reads `enabled` / `ScreensaverEntityEnabled` and `visibleCondition` / `ScreensaverEntityVisibleCondition` from the raw data as well (up to ten levels deep) and sets the eye icon.

## 7. More items than places: windows and paging

The editor draws the list areas **Left**, **Bottom**, **Indicators** and **Alternate** in **windows** of as many places as the version and the panel model allow. When the last window is full, it appends another one – so any number of items beyond the number of places can be created.

![The bottom area with the paging counter and the button bar below it](../Pictures/screensaverAdmin/admin-18-bereich-unten.png)

- **Paging in the editor**: From the second window on, arrows stand next to the places (above and below with narrow columns), tooltips *Previous places* and *Next places*. Next to them stands the counter `1/3`, whose tooltip writes it out: *Places 1-4 · page 1 of 3*.
- **Moving items between windows**: Drag an item over an arrow – the editor pages on while doing so (about one window per three quarters of a second) and the item can be dropped in the target window.
- **Note below the panel picture**: one line per area with more items than places, for example *Bottom: 7 items on 4 places - only visible items (condition met) take places, the panel pages through them. Here the arrows next to the places page.*
- **Paging on the panel**: The panel changes the window at the beat of the **rotation time** (see [Options](#12-options-rotation-and-swipe)).
- **Conditional items take no place**: An item whose visibility condition is not met drops out completely – the number of windows on the panel follows the visible items only. Exception: an item with [Filling free slots](#filling-free-slots), as long as the area would otherwise have gaps.
- **Pin to this slot** (item dialog, areas **Bottom** and **Indicators**): the item stands on its place in the list on every window (empty places before it included); while hidden the place stays empty. The other items fill the free places in their order and page through these only. Only the places of the first window can be pinned – behind them the checkbox is greyed out. Without the checkbox the items move up as usual. The [weather items](#11-weather) in the area **Bottom** count among the other items.

Surplus items are therefore **not an error**. The warning *… item(s) have no place in this version* only concerns areas the chosen version **does not have at all** – indicators after switching from Advanced to Standard, for example.

## 8. Indicators and buttons

The indicators (versions Advanced and [Tiles](#16-tiles)) show an icon only. For them the item dialog has the **Action on press**:

![The item dialog of an indicator with the choice “Action on press” opened: none, button, switch, values to cycle through, open a page](../Pictures/screensaverAdmin/admin-08-indikator-aktion.png)

| Action | Effect |
|---|---|
| **none** | From the TFT 6.0.9 on a tap acts like a tap on the background, up to the TFT 6.0.8 it leads to the main page (see [short tap and long press](#short-tap-and-long-press-with-the-tft-609)). |
| **button (writes true)** | writes `true` into the chosen state. |
| **switch (toggles)** | toggles the chosen state between `true` and `false`. |
| **values to cycle through** | writes the next value of a list of your own into the chosen state on every press. |
| **open a page** | opens the chosen page of the instance. |

Button, switch and values to cycle through need a **writable** state; if it is not writable, the dialog says *… is not writable (common.write) - this action needs a writable state* and does not allow applying. In the panel picture the frame shows the action: red = button, green = switch, orange = cycle values, blue = page, grey = no action. A [template](#5-templates-as-items) on an indicator place gets the action as well – its icon becomes a button with it.

**Values to cycle through.** This action switches a state through a list of values of your own, one after the other. Below the field **State written on press** the button **Edit values…** stands for it; next to it the dialog shows the list in its order (`-1 → 0 → 1 ↺`) or *No values yet – at least one is required*. The action works in every version with indicators.

![An indicator with the action "values to cycle through"](../Pictures/screensaverAdmin/admin-20-item-werte-umschalten.png)

In the dialog **Values to cycle through** every row has a field **Value**, a handle to drag it in front of it and the arrows **Move up** / **Move down**, the bin behind it. **Add value** appends a row; empty rows are left out when it is applied. The order counts: every press writes the next value, after the last one it starts again with the first. A single value is allowed – every press then writes the same value.

![The dialog "Values to cycle through"](../Pictures/screensaverAdmin/admin-21-werte-dialog.png)

The typed text is converted by the **type of the state**: for a number a number (a comma counts as the decimal separator), for an on/off state `true` and `1` as true, `false` and `0` as false, for text the text as typed. If the state has no fixed type, `true` and `false` become booleans, numbers become numbers, and anything else stays text. If a value does not fit the type, the dialog says *At least one value does not fit the type of the state (…)* and **Apply** stays disabled – in the value dialog as well as in the item dialog. Without a state or without a single value the item cannot be applied either.

Which value comes next is read by the adapter from the state: it looks for the current value in the list and writes the entry after it. If the value is not in the list – no value yet, or set to something else from outside – the next press starts with the first entry again. The place written last counts first as long as its value is still in the state; that is why the same value may stand in the list several times (`0`, `1`, `0`, `-1`).

> **Example:** A number state `0_userdata.0.scene` lies on the screensaver as an indicator, with an icon per scene through **Icon per value…**. The action **Values to cycle through** with `-1`, `0` and `1` switches the scenes one after the other, and the icon follows the new value.

**One state per indicator.** The adapter creates a state of its own for every indicator item: `panels.<panel>.buttons.indicator-1`, `-2`, `-3` … in the order in which the items stand in the area **Indicators**. The states are `boolean`, read-only and carry the role `button.press`. A tap on the indicator **always** writes `true` into its state – independently of the option. That makes them usable as triggers for own scripts, even without an action in the dialog. A long press writes a state of its own, see [action on long press](#action-on-long-press).

**Only an action that is set has an effect.** An indicator switches nothing by itself: without an **Action on press** nothing happens to its state, even when that state is writable. A [blind](#blind-position) is never moved by a tap.

> Up to version 2.1.0 there was the option **Indicators act as buttons** for this. It is gone: a stored value is ignored, and a state that is merely writable is no longer switched by accident.

**The result appears at once.** Between two updates of the screensaver the adapter keeps a short pause. A press on an indicator ends it – the new icon and the new color go to the panel without a wait.

**One press, one event.** Up to the TFT 6.0.7 an indicator reported its press twice, when the finger touched it and when it was lifted; a long press therefore switched twice. From the TFT 6.0.8 on it reports exactly one press – in both versions with indicators (**Tiles** `screensaver5` and **Advanced** `screensaver2`) and on all three models `eu`, `us-l` and `us-p`. From the TFT 6.0.9 on the press arrives when the finger is **lifted**, and a long press is an event of its own.

**Advanced on `us-l` and `us-p`.** On the two US models the indicators of the version **Advanced** did nothing at all before: the fields of the page had neither code nor ids there, a press had no effect and wrote no state either. That is fixed with the TFT 6.0.8 as well. Both reach the panel with the beta **6.0.9** (see [Requirement: a TFT with the page screensaver5](#requirement-a-tft-with-the-page-screensaver5)).

### Short tap and long press with the TFT 6.0.9

From the TFT 6.0.9 on the panel reports the press on an indicator when the finger is **lifted** and sends the number of taps with it; taps on indicators and on the background are counted **together**. For the short tap that means:

- **If the indicator is a key**, its action runs. It is a key exactly when an **Action on press** is set – button, switch, values to cycle through or open a page.
- **If it is no key**, the tap acts like a tap on the **background** of the screensaver: it follows the double click setting, switches a [timer](#timer-instead-of-the-clock) back to the clock, acknowledges a [notification](#13-notifications) and counts for the gestures. The screensaver is no longer left at once.
- `panels.<panel>.buttons.indicator-<n>` is still written on **every** tap.
- A **swipe** that starts on an indicator sends the gesture only.
- **With standby brightness 0 the first press only wakes the display.** When the screensaver display is dark (the standby brightness of the current mode – day or night – is 0), the first press on an indicator only turns the light on – short or long: no action, no popup, no state `indicator-<n>` or `indicatorLong-<n>`; from the TFT 6.2.0 on the time does not blink either. Only the second press works as usual. So a touch in the dark (at the front door, say) triggers nothing.

With an older TFT the press arrives without the counter: an indicator **with** an action runs it, an indicator **without** one sends the panel to the main page.

### Action on long press

In the item dialog of an indicator a second block **Action on long press** stands below the **Action on press**. It works in the versions Advanced and Tiles on all three models and needs the **TFT 6.0.9**; the dialog says so itself: *Needs TFT 6.0.9 or newer. Without an action here, every press counts as a short tap: up to TFT 6.1.x a long press acts like a short one, from 6.2.0 on the panel then detects no long press.*

| Choice | Effect |
|---|---|
| **none** | A long press acts like a short tap. From the TFT 6.2.0 on the indicator then knows no long press at all: the time does not blink, letting go is always a tap. |
| **button (writes true)** | writes `true` into the chosen state. |
| **switch (toggles)** | toggles the chosen state between `true` and `false`. |
| **open a page** | opens the chosen page of the instance. |
| **Open popup** | opens the popup of the device the indicator belongs to. Only in the choice when the device has one, see [Open popup](#open-popup). |
| **Only trigger the state** | only writes `true` into `panels.<panel>.buttons.indicatorLong-<n>` (see below) – nothing else happens, no tap either. For own scripts that react on the long press. |

![The item dialog of an indicator with the choice “Action on long press” opened – the six entries from “none” to “Only trigger the state”](../Pictures/screensaverAdmin/admin-29-item-langer-druck.png)

- From the TFT **6.2.0** on the long press fires only when the finger is **lifted**: after **500 ms** of holding the time blinks yellow and green – you can let go now; afterwards the time gets its colour back. Letting go earlier is a short tap; a swipe drops the long press too. With the TFT 6.0.9 to 6.1.x it fires after 500 ms, while the finger is still down. With an action set **only** that action runs – the action of the short press stays out.
- From the TFT **6.2.0** on only indicators with an **Action on long press** blink (**Only trigger the state** included). With all others the time stays calm, and holding long is a short tap when the finger is lifted. The adapter tells the panel which indicators are meant; with an older TFT every indicator still has a long press – the time never blinks there.
- **Values to cycle through** does not exist for the long press.
- Button and switch need a **writable** state; otherwise the dialog says the same as for the action of the short press and does not allow applying. If the state is missing at runtime or is not writable, the adapter warns in the log (*the long press state … does not exist or is not writable - a long press acts like a tap*), and the long press acts like a short one.
- A [template](#5-templates-as-items) on an indicator place gets the long press as well.
- In the [raw data](#6-raw-data-json) and in the configuration script the fields are called `ScreensaverEntityLongPressButton`, `ScreensaverEntityLongPressSwitch`, `ScreensaverEntityLongPressNaviToPage`, `ScreensaverEntityLongPressPopup` (`true`) and `ScreensaverEntityLongPressTrigger` (`true`, **Only trigger the state**); with several of them set, that is the order.

> **Example:** An indicator **Light** switches the light on a short tap (**switch**) and opens a page on a long press (**open a page**) – two functions on the same tile.

**A state of its own.** Every long press writes `true` into `panels.<panel>.buttons.indicatorLong-<n>` – the same order as `indicator-<n>`, type `boolean`, read-only, role `button.long`. With the TFT 6.0.9 to 6.1.x it is written **always**, even without an action set; without an action the long press acts like a tap on top of that there, so **both** states arrive. That makes the long press usable as a trigger for own scripts even without an action in the dialog.

> **From the TFT 6.2.0 on the state needs an action.** An indicator without an **Action on long press** then knows no long press any more, `indicatorLong-<n>` stays empty. Whoever used the state as a trigger without an action so far chooses **Only trigger the state**.

The indicator tiles of the [web panel](WebPanel) send the long press as well – like the TFT 6.2.0 only for indicators with an action on long press.

#### Open popup

With **Open popup** a long press operates the device behind the indicator straight from the screensaver: the panel opens the same popup as on a card page, for example the light popup of a lamp or the shutter popup. There is no extra field for it – which device is meant follows from the state of the item:

- If the state (for a [template](#5-templates-as-items) the object) is itself a **channel** or **device**, the popup belongs to it.
- If it is a **state**, the popup belongs to the channel or device directly above it.

![A shutter indicator with “Open popup” as action on long press; the channel above the state has the role blind](../Pictures/screensaverAdmin/admin-30-item-popup-oeffnen.png)

The dialog offers **Open popup** only when the role of this channel or device leads to a popup:

| Role of the channel | Popup |
|---|---|
| `light`, `dimmer`, `ct`, `rgb`, `rgbSingle`, `hue` | light |
| `blind` | shutter: with tilt states (`TILT_OPEN`, `TILT_CLOSE`, `TILT_STOP`) `popupShutter`, without them `popupShutter2` – the popup only for roller shutters without tilt |
| `lock` | shutter (`popupShutter`) |
| `level.mode.fan` | fan |
| `select` | selection list |
| `level.timer` | [timer](popupTimer) |

All other roles have no popup that can be opened from the screensaver – a gate (`gate`) neither; then the entry is missing from the choice. If an item with **Open popup** later changes to a state without a matching channel, the choice shows **none** again, and the long press is dropped on applying.

On the panel:

- The long press opens the popup above the screensaver. It is operated like on a card page.
- **Back** closes the popup, and so does the end of the panel timeout (`cmd.screenSaver.timeout`, see [Panel info](Panelinfo)). After that the screensaver is back, completely redrawn. With a timeout of `0` the popup stays open until **Back** is pressed – like on a card page.
- The short tap is unchanged: it runs the **Action on press** or acts like a tap on the background.
- `buttons.indicatorLong-<n>` is written on every long press here as well.
- If the adapter finds no popup for the indicator at startup – there is no channel or device above the state, or its role leads to no popup –, it writes a warning to the log (*Screensaver indicator …: no channel or device above the state for the popup - a long press acts like a tap* or *… has no popup - a long press acts like a tap*), and the long press acts like a short tap.
- The [web panel](WebPanel) opens the popup as well.

In the configuration script this is `ScreensaverEntityLongPressPopup: true` on the indicator. If a button, a switch or a page is set for the long press as well, that one takes precedence – the popup only opens without them.

> **Example:** An indicator shows the state `on` of a light channel (role `light`). The short tap switches the light (**switch**), the long press opens the light popup (**Open popup**) – for the brightness, for example.
## 9. Status icons

The two status icons (`mrIcon1`, `mrIcon2`) each follow one state: **Icon on** while `true`, otherwise **Icon off**, each with a **Color on** / **Color off** of its own. An optional second **State shown as value (optional)** next to it is shown with **Decimals** and **Unit**. Without a state the icon stays unused and is grey in the panel picture. A newly created entry fills both status icons with the relays of the panel (`Relay.1` and `Relay.2`, bulb on/off) – so the panel shows a color from the start; both can be changed or switched off by emptying the state.

![Status icon](../Pictures/screensaverAdmin/admin-09-statussymbol.png)

In the version **Tiles** the panel shows only the color of a status icon – as a bar at the lower edge, without icon, value and unit (see [Tiles](#16-tiles)).

## 10. Time and date

Click on the time: **Adapter default**, **24 hours** or **12 hours**, with a preview.

![Time](../Pictures/screensaverAdmin/admin-10-uhr.png)

### Timer instead of the clock

If a timer runs somewhere – an egg timer on a page, a script timer or a timer on the Echo –, the screensaver can show **the remaining time instead of the clock**. Once the timer is over and stopped, the clock is back. A step-by-step guide is under [Quick start: remaining time on the screensaver](popupTimer#quick-start-remaining-time-on-the-screensaver).

In the dialog of the time, below the format choice, stands the checkbox **Show timer**. While a timer is active, the panel shows its remaining time in the place of the clock; without an active timer the clock stands there as usual. This holds for every version of the screensaver and for the [web panel](WebPanel) as well.

![The dialog of the time with the timer switched on](../Pictures/screensaverAdmin/admin-22-uhrzeit-timer.png)

With the checkbox the field **Source of the timer** appears with three choices:

| Source | What is behind it | When to take it |
|---|---|---|
| **Data points or slot patterns** | Two states a script of your own maintains – or, behind **Advanced**, two patterns for timers in changing slots. | A script manages the timers itself. |
| **Page item with timer popup** | A timer item from a page of this panel, see [timer popup](popupTimer). | The timer is set on the panel, e.g. an egg timer. |
| **Alexa timer (alexa2)** | The timers of an Echo device of the alexa2 adapter. | The timers are set by voice on the Echo. |

**Apply** stays disabled while the timer is incomplete – the dialog says *A timer needs both data points or two valid patterns.*, with the Alexa source *Choose the alexa2 instance and the Echo device.*

#### Source: two states

| Field | Meaning |
|---|---|
| **On/off state (true = timer is active)** | Only while this state is true there is a timer. While it is false the timer counts as done – whatever the data says – and there is no alarm. |
| **Data state (end time or remaining time)** | When the timer ends or how long it still runs. The adapter detects the format itself. |

What the data state may hold:

| Value | Meaning |
|---|---|
| number from 100 000 000 000 | end as a timestamp in milliseconds |
| number from 1 000 000 000 | end as a timestamp in seconds |
| smaller number above 0 | remaining seconds of a state that counts down by itself – with the unit `ms` milliseconds |
| text | an ISO date (`2026-11-07T18:30`) or a clock time `HH:MM`; if that time has passed today, it means tomorrow |
| empty or other text | no timer |

**The value 0 with on/off true:** If the timer has counted since the start of the adapter, 0 means expired. If the state carries the unit `s`, `sec` or `ms` or the role `value.timer` or `level.timer`, 0 always means expired – also right after a restart of the adapter. Otherwise 0 means "no timer yet", and the panel shows the clock.

The help text in the dialog sums it up: *Formats are detected automatically: end time as Unix ms or Unix seconds (0 = no timer), remaining seconds of a state counting down (unit ms: milliseconds), ISO date or HH:MM. The time is over: 0.0 with an alarm icon until the on/off state is false. The display shows the remaining minutes, e.g. 125.5, from 1000 minutes 1234.*

**Advanced – timers in changing slots:** The button **Advanced** opens the dialog **Timers in changing slots**, a special case for scripts that keep their timers below a fixed path in changing sub folders. Instead of the two states two patterns are entered, **Pattern on/off** and **Pattern data**, each with exactly one `*` and a path in front of it:

```text
javascript.0.timer.global.*.aktiv
javascript.0.timer.global.*.targetTs
```

- On/off and data belong together when the part in the place of the `*` is the same.
- Shown is an expired active slot, otherwise the running slot with the shortest remaining time. Slots that come into being later are recognised by the adapter on its own.
- The dialog checks the patterns and says *Both patterns are required.*, *Each pattern needs exactly one \*.*, *The \* needs a path before it, e.g. adapter.0.\*.* or *The two patterns must be different.* Leave both fields empty to use the two states again.
- With patterns set, the time dialog says so: *Slot patterns are set in Advanced - they replace the two data points above.*

![The dialog "Timers in changing slots"](../Pictures/screensaverAdmin/admin-23-timer-slots.png)

#### Source: page item with timer popup

![The clock dialog with a page item as the source of the timer](../Pictures/screensaverAdmin/admin-24-timer-quelle-pageitem.png)

The field **Page item** lists the timer items on the pages of the panels of this screensaver, as *page - name of the item* (items of the same name on one page with their place number behind it). Offered are only items that really count down: internal timers and external timers with `STATUS`. Alarm clocks, plain time displays and items with the checkbox **Use the timer of the screensaver** are missing from the list. The chosen item works even if its page has never been opened.

- *Some timers can only be selected after a page has been changed and saved.* – older items get their internal id with the next save in the Page configuration tab and appear in the list then.
- The link stays when the item is moved within its page or renamed. An item cannot be moved to another page, only copied – the copy is a new item and has to be chosen anew.
- If the item is deleted, the panel shows the clock, the log warns once, and the dialog says *The chosen item no longer exists or no longer fits. On the panel the clock stays until another one is chosen.*
- Without a fitting item it says *No suitable page item on the pages of the panels of this screensaver.*

**No circle:** A screensaver cannot take an item as its source that itself uses the timer of this screensaver. The dialog does not offer such items, and in the item dialog the checkbox is locked as soon as the screensaver uses this item as its source. Should it happen all the same, the panel shows the clock, the log warns, and the item has no buttons. Allowed is the chain: item A uses the screensaver, the screensaver uses another item B.

#### Source: Alexa timer (alexa2)

![The dialog of the time with the source Alexa timer: alexa2 instance and Echo device](../Pictures/screensaverAdmin/admin-32-timer-quelle-alexa.png)

| Field | Meaning |
|---|---|
| **alexa2 instance** | The alexa2 instance with the Echo device. All installed instances are offered. |
| **Echo device** | The device whose timers the screensaver shows. Only devices whose `Info.capabilities` contains `TIMERS_AND_ALARMS` are offered, labelled with `Info.name` and the serial number. |

While one of the two fields is empty, the dialog says *Choose the alexa2 instance and the Echo device.* The screensaver shows timers only, no alarms.

**Important – option in alexa2:** If the option **Automatically query activity on device interaction** (`autoQueryActivityOnTrigger`) is off in the chosen alexa2 instance, the dialog says *In this alexa2 instance the option "Automatically query activity on device interaction" is off: timers set by voice never show up. Switch it on in the settings of the alexa2 instance.* Without the option, timers set by voice never show up in alexa2 and so not on the panel either.

- Shown is a ringing timer, otherwise the running one with the shortest remaining time. The adapter counts the remaining time from the end time of the timer.
- A timer set by voice shows up on the panel about 10 seconds later – that is how long alexa2 takes. Started through a page item it is about 6 seconds.
- A ringing timer stands as `0.0` in red until it is stopped – on the Echo by voice or through a page item.
- There is no pause; the info icon `timer-pause` does not occur with this source.
- Page items with **Use the timer of the screensaver** start and stop the timer through the Echo device, as described in the [timer popup](popupTimer#7-alexa-timer-alexa2). A page item of the kind **Alexa timer** with the same device works the same way. The toolbar item **Timer** of a [media page](cardMedia#timer-alexa-only) shares the timer as long as the page controls the same Echo.
- If the device cannot be found, the panel shows the clock and the log warns; further pitfalls under [Pitfalls of the Alexa timer](popupTimer#pitfalls-of-the-alexa-timer).

![The web panel shows the remaining time 1.3 of an Alexa timer on the screensaver, with the hourglass as info icon](../Pictures/screensaverAdmin/admin-33-timer-alexa-restzeit.png)

#### Display on the panel

![The screensaver shows the remaining time instead of the clock](../Pictures/screensaver/screensaverTimer.png)

The remaining time stands in **minutes with a point**, so it cannot be mistaken for the clock:

| Remaining time | Display |
|---|---|
| below 1000 minutes | one decimal, always with a point, rounded up to 6 seconds: 90 s → `1.5`, 7 s → `0.2`, the last 6 s → `0.1`, 125 min 30 s → `125.5` |
| from 1000 minutes | whole minutes rounded up, e.g. `1234`, at most `9999` |
| expired | `0.0` |

| State | Time field | Info icon |
|---|---|---|
| running | remaining time in orange | `timer-sand` in orange |
| paused (only with a page item as source) | standing remaining time in orange | `timer-pause` in orange |
| expired | `0.0` in red | `timer-alert` in red |
| tapped away | the clock in its normal colour | stays as long as the timer is active |

- The info icon of the timer takes precedence over the own info icon and over the update symbols.
- There is no AM/PM with the timer, not even in the 12-hour format.
- In the version **Advanced** the time and the info icon keep their usual color up to the **TFT 6.0.9** – that page of the panel does not know the color command yet. From the **TFT 6.1.0** on and in the [web panel](WebPanel) they take the color of the timer.

**Expired** stays until the on/off state becomes false. New data only ends the alarm when it lies in the future. With a page item as source it ends with **Finish** on the item, with the Alexa source as soon as the timer is stopped.

**Tapping:** The first tap on a shown timer switches to the clock – also without double click and before a notification is tapped away. It triggers neither a gesture nor a page change. The panel keeps counting the taps until the display dims, though: with the double click active (`cmd.screenSaver.doubleClick`) the next tap therefore leads to the main page as soon as it comes more than a second later. The timer appears again as soon as the screensaver starts anew or a new timer begins.

### Date

Click on the date: format of **Weekday**, **Month** and **Year** (long, short, numeric, two digits …). *Global setting* takes the format from the instance settings; a value here holds for this screensaver only. The preview shows the result with today's date.

![Date](../Pictures/screensaverAdmin/admin-11-datum.png)

## 11. Weather

To the right of the panel picture stands the **Weather adapter** of this screensaver:

![Weather](../Pictures/screensaverAdmin/admin-12-wetter.png)

- **Global setting** – the weather instance from the instance settings (named in brackets), **No weather**, or one of the installed weather instances. Supported are `accuweather`, `openweathermap`, `pirate-weather` and `brightsky`; if none of them is installed, the editor says so.
- With a chosen adapter, tick boxes for its **Extra items at the bottom** appear (sunrise/sunset, forecast today, forecast day …, wind speed, gusts, wind direction, UV index, solar radiation). A tick puts the weather item as a **normal item of the list** on the **first empty place** in the area **Bottom**, if there is none behind the last item. From then on it can be **moved** (dragged, also into another window) and **deleted** like any other item; removing the tick deletes it as well, wherever it stands. Each weather item stands at most once in the list. If not all items fit on the places any more, the panel pages through them (rotation time behind the button **Options**).
- A click on a weather item opens a small dialog with its name and **Remove item** – it has no further settings, no **Pin to this slot** either. Weather items exist in the area **Bottom** only: they can neither be dragged nor imported into another area; importing a weather item that is in the list already is skipped.
- If the chosen weather instance does not offer a weather item of the list (for example after switching to another adapter), the editor shows it struck through as *not available*; the panel leaves it out and the other items move up.
- **Older entries:** the ticks set so far are turned into such list items when the entry is opened – in the previous order behind the last own item, so the panel looks as before. This is stored with the next save. In the configuration script `weatherAddDefaultItems` stays as it is: there the items are still appended at the end.
- The **Favorite** shows the current weather as long as no own item lies there – an own item replaces it.
- **Forecast today** shows the icon, the low and the high of today – meant above all for the mode with tiles (screensaver5), which has no favorite place for the current weather. Only `pirate-weather` and `brightsky` have this item (data points `daily.00`); with `accuweather` and `openweathermap` the script key `forecastDay1` already is today – there the admin labels it **Forecast today** and counts the following days from **Forecast day 1** (`forecastDay2`); `forecastToday` does not exist with these two adapters. The item is off by default; in a script it only comes with `weatherAddDefaultItems: { forecastToday: true }`, `weatherAddDefaultItems: true` (all) does **not** add it.
- An instance that is entered but no longer installed is reported (*The instance "…" is not installed (anymore).*).

## 12. Options: rotation and swipe

The button **Options** below the panel picture opens two settings (up to 2.0.2 it was the gear in the picture):

![Options](../Pictures/screensaverAdmin/admin-13-optionen.png)

| Field | Effect |
|---|---|
| **Rotation time (s)** | The beat at which the panel pages on through the windows of an area with more items than places. `0` = off; values of 1 and 2 seconds are treated as 3 seconds by the adapter. |
| **Swipe gestures on the screensaver** | A gesture on the screensaver writes its number into `panels.<panel>.buttons.screensaverGesture`: `2` = leave (bExit), `3` = up, `4` = down, `5` = left, `6` = right. |

The gesture number only arrives when the state `panels.<panel>.cmd.screenSaver.doubleClick` of the panel is on as well (default: on). If it is off, the adapter sets `buttons.screensaverGesture` to `0` (`inactive`) at the start and writes nothing into it afterwards.

## 13. Notifications

The button **Notifications** below the panel picture (up to 2.0.2 the bell in the picture) opens them: two lines that cover the screensaver while a state is "on". All screensavers share one common list; the tick box **Show on this screensaver** decides where a notification appears. The number on the button tells how many are switched on for this screensaver. The button only works while the instance is running.

> Everything else – content, conditions, priority, dismissing and the buzzer – is on a page of its own: [Screensaver-Notify](Screensaver-Notify).

## 14. Saving – what the adapter does with it

**Save** or **Save and close** at the bottom; the instance restarts. At the start the adapter looks for the first entry that holds the topic of each panel and builds the screensaver from it. The log then says, for example:

```
Screensaver 'Wohnzimmer' (advanced) from the admin configuration replaces the script screensaver of panel 'NSPanel-Wohnzimmer'
```

If the panel had no screensaver of its own before, the line ends with `is used by panel '…'`. If a panel stands in several entries, the log warns in addition (*… is listed in several screensavers (…) – '…' is used*).

- The screensaver of the script is replaced for this panel; panels without an entry keep it.
- Version, rotation time, swipe gestures and indicator buttons come from the entry; the states `panels.<panel>.cmd.screenSaver.layout` and `…rotationTime` follow it (they do not overwrite the entry).
- An item without an icon and without an icon list gets the default icons of its role, without a known role `help-circle-outline` – the dialog does not let it through without an icon in the first place, though.
- For every indicator item `panels.<panel>.buttons.indicator-<n>` is created.
- A timer on the clock that cannot run (state missing, pattern invalid, item gone) is dropped with a warning in the log – the panel then shows the clock.
- `panels.<panel>.cmd.screenSaver.activate` shows the screensaver at once (see [section 15](#15-showing-the-screensaver-at-once)).
- A [web panel](WebPanel) is a copy of its panel: the entry is found through the topic of the real panel and holds for both.
- The stored form lies in `native.screensaverConfig` of the instance (one object per entry). The **notifications** are kept separately from it in `native.screensaverNotify`; the entry only remembers the ids of those that are to appear on it.

## 15. Showing the screensaver at once

The screensaver can also be called up without waiting for the timeout of the panel – with the same behaviour as when the timeout runs out. Four ways lead there:

| Way | Where |
|---|---|
| **Slot of a page** | In the [Pageitem Configuration](PageConfig-Dialoge#1-pageitem-configuration) the choice of the **Target page** – also for the long press – holds the entry **Screensaver**. |
| **Navigation of a page** | The four fields *prev*, *next*, *home* and *parent* under [panel assignment and navigation](PageConfig#panel-assignment-and-navigation) offer **Screensaver** as well. The arrow on the panel shows the icon `power-sleep` for it. |
| **State** | Set `panels.<panel>.cmd.screenSaver.activate` (role `button`) — every write triggers it, the value does not matter; the adapter resets it to `false` afterwards. |
| **Navigation flow** | In the [navigation flow](naviFlow) a node **Screensaver** of its own appears as soon as something leads there – a target only, not editable. |

Limits: there is no such target for the start page, and for the action of an indicator on the screensaver itself it is not offered. If the panel is offline or shows the screensaver already, nothing happens.

> **Two quick taps on a navigation arrow:** The second tap can arrive before the new page is fully drawn and then hits the symbol in the same place of the new page. If that symbol leads to the screensaver, it looks as if the screensaver had activated by itself. Observed with 0.26 s between two taps – the adapter only discards taps that arrive within 0.2 s after the page change.

## 16. Tiles

The version **Tiles** draws the screensaver as a grid of areas: a row of indicators at the top, a large clock with the date in the middle, a row of values below it and two color bars at the lower edge. Behind it stands the card `screensaver5`.

### Requirement: a TFT with the page screensaver5

This version needs a TFT that holds the page `screensaver5`. The stable TFT of the version list – **5.1.1**, model `us-p`: **5.1.3** – does not have it, and neither does the official `nspanel-v6.0.7.HMI`. The **beta 6.0.9** has it: the version list names it for all three models, and the TFT server holds `nspanel-v6.0.9.tft`, `nspanel-us-l-v6.0.9.tft` and `nspanel-us-p-v6.0.9.tft`. With the tick for the beta the **TFT UPDATE** therefore leads to a TFT with the page.

- The **TFT UPDATE** in the tab [Maintain](Maintain) loads the file `nspanel[-model]-v<version>.tft` from the TFT server; the version comes from the version list, from the tick box *Beta firmware* or from the pinned version in the [Global Settings](globelSettings). For the tiles the beta has to be switched on – without it the update loads the stable 5.1.1 or 5.1.3 without the page.
- The page `screensaver4` of the official HMI 6.0.7 is an unrelated animation and has nothing to do with this version.
- The admin does **not** check the TFT: the version can be chosen even when the panel does not have the page. The adapter then sends `pageType~screensaver5` to a panel that does not know the page – what it shows afterwards is not documented.
- The project files `nspanel[-model]-v6.0.8.screensaver5.HMI` in the repository (`HMI/`, `HMI/us-l/`, `HMI/us-p/`) are the preliminary stage: compared to 6.0.7 an indicator reports its press exactly once, and on `us-l`/`us-p` the indicators of the version Advanced react at all (see [indicators and buttons](#8-indicators-and-buttons)). A published TFT 6.0.8 does not exist; all of it reaches the panel with the 6.0.9.

### Setting it up

Tab **Screensaver** → choose or create an entry → **Version** to **Tiles** → assign the **panels** → fill the places. As in the other versions the **model of the first chosen panel** decides how many places the areas have; the line below the version then names `card screensaver5` and the model the places are drawn for.

### Places and the layout on the panel

| Model | Favorite | Alternate | Left | Bottom | Indicators | Status icons |
|---|---|---|---|---|---|---|
| `eu`, `us-l` | – | – | – | 5 | 7 | 2 |
| `us-p` | – | – | – | 4 | 8 | 2 |

From top to bottom:

| `eu`, `us-l` (landscape, 5 columns) | `us-p` (portrait, 4 columns) |
|---|---|
| indicators 1 to 5 | indicators 1 to 4 |
| indicator 6, time with the info icon, date, indicator 7 | time with the info icon |
| | date |
| | indicators 5 to 8 |
| bottom values 1 to 5 | bottom values 1 to 4 |
| two status bars | two status bars |

The order of the items in the area **Indicators** decides the place. On `eu` and `us-l` the places 6 and 7 are the areas left and right of the clock. More items than places are paged through by the panel as in the other versions – in the area **Bottom** just as with the indicators (see [windows and paging](#7-more-items-than-places-windows-and-paging)).

![The editor with the version Tiles](../Pictures/screensaverAdmin/admin-19-kacheln-editor.png)

![The editor with the version Tiles on a `us-p` panel](../Pictures/screensaverAdmin/admin-28-kacheln-editor-us-p.png)

### What the places show

![The screensaver in the version Tiles](../Pictures/screensaver/screensaverTiles.png)

**Indicators:** An indicator shows its icon only, without a headline and without a value (except with [text below the icon](#text-below-the-icon)); the whole tile is the touch area. Everything from [indicators and buttons](#8-indicators-and-buttons) holds unchanged – the **Action on press**, the **Action on long press** and the states `panels.<panel>.buttons.indicator-<n>` and `indicatorLong-<n>`.

#### Text below the icon

An indicator can move its icon **to the top** and show its **value as text** below it – for example `21.5 °C` below the thermometer. The icon keeps its size.

- **Switching it on:** the checkbox **Show text below the icon** in the item dialog of the indicator. It is only offered in the version **Tiles** and only in the area **Indicators**, for states and templates. While it is on, the dialog also shows the fields of the value (unit, factor, decimal places or **Text while true** / **Text while false**). In the configuration script it is `ScreensaverEntityShowText: true`.
- **Which text:** the value as for an item **at the bottom** – with unit and decimal places, for on/off states the **Text while true** or **Text while false** – only if it is set, otherwise the line stays empty (never `true`/`false` or `1`/`0`) –, for a template its value. Instead of the value an **own text** can be shown, see below. The text is one line, centred, in the colour of the bottom value of the same column. About 8–9 characters are visible on `eu`/`us-l`, about 5–6 on `us-p` (`21.5 °C` fits, `geschlossen` not completely); the panel cuts off the rest at the edge of the tile. The adapter sends at most 14 bytes. An empty value leaves the line empty.
- **Own text:** for a state item the field **Text (empty = value of the state)** appears below the checkbox. It takes a fixed text (e.g. `Outside`) or the id of a state – typed in or chosen with **...**. What is shown below the icon and which value fields the dialog shows:

  | field **Text** | below the icon | value fields in the dialog |
  |---|---|---|
  | empty | the value of the indicator itself; for true/false only a **Text while true/false** that is set, otherwise nothing | as before by its type (unit, factor, decimal places or **Text while true/false**) |
  | id of a state of type number | its value, e.g. `21,5°C` | section **Value**; it applies to this state, an empty **Unit** = the unit of its object (`common.unit`) |
  | fixed text | the text, whatever type the state of the indicator has | none – stored values are kept but do not apply |
  | id of a state with text or a date | its content in the standard format (with its unit) | none (as above) |
  | id of a true/false state | nothing – the line stays empty | none (as above) |

  Numbers look like the bottom values: decimal comma, without **decimal places** at most three (`21.456789` with `°C` becomes `21,457°C`). Icon, colour, colour scale and **Icon per value…** always follow the state of the indicator. A change of the text state updates the screensaver; while it has no value the line stays empty. An empty line does not change the layout: the icon stays at the top. Here too at most 14 bytes go to the panel, value and unit together. A template does not have this field. In the configuration script it is `ScreensaverEntityText`: for an indicator with `ScreensaverEntityShowText: true` a non-empty `ScreensaverEntityText` is shown below the icon instead of the value, by the same rules.
- **Which indicators:** on `eu` and `us-l` only the top row, indicators 1 to 5 – places 6 and 7 next to the clock always show the big icon. On `us-p` all 8. In the [web panel](WebPanel) likewise: `web-l` the top row, `web-p` all.
- **The whole view switches:** as soon as one indicator of these places has the checkbox, **all** icons of these places move up – indicators without the checkbox then show their icon at the top without a text below it. This way the icons of a row are always at the same height. With more indicators than places this applies per window: a window without an indicator with the checkbox shows the big icons (see [windows and paging](#7-more-items-than-places-windows-and-paging)).
- **Look:** on `eu` and `us-l` icon at the top and the text in the small font (24 px) close below it; on `us-p` the text in the larger font (32 px).
- The whole tile stays the touch area, actions and long press work as before.
- **Requires TFT 6.4.0.** An older TFT keeps showing the big icon only – the checkbox does no harm there.

**Bottom values:** Headline, icon and value as in the other versions. A notification covers exactly this row (see [notifications](#13-notifications)).

**Status icons:** `mrIcon1` and `mrIcon2` do not appear as icons here but as the two color bars at the lower edge. Only the color is visible (**Color on** / **Color off**); icon, value and unit are not shown by the panel in this version. A status icon without a state leaves its bar black. In the panel picture of the editor the two therefore stand as wide bars at the bottom as well (see [status icons](#9-status-icons)).

**Time and date:** The clock is larger than in the other versions and has a font of its own; the info icon stands to the left of the time. The [timer instead of the clock](#timer-instead-of-the-clock) works here too, and the time and the info icon take the color of the timer – unlike in the version Advanced, which only does so from the TFT 6.1.0 on (see [display on the panel](#display-on-the-panel)).

**No favorite:** Tiles has no favorite place. With it the current weather the other versions show there is gone as well – the **Extra items at the bottom** from [weather](#11-weather), on the other hand, stand as items in the area **Bottom** as usual.

**Blind:** A blind can be used here as an indicator or at the bottom as in the other versions; without an icon of its own the icon follows the position, at the bottom the position stands in % (see [blind](#blind-position)).

### Limits and changing the version

- Items in areas Tiles does not have (**Favorite**, **Alternate**, **Left**) are kept on the change and reported at the top of the editor (see [version and panels](#3-version-and-panels)). They do not reach the panel; back on Standard, Alternate or Advanced they are there again.
- **Switching at runtime:** The state `panels.<panel>.cmd.screenSaver.layout` takes the version as a number – `0` Standard, `1` Alternate, `2` Advanced, `3` Easyview, `4` Tiles. When it is written, the panel changes the version at once; the stored entry stays as it is and applies again with the next start of the adapter.
- **Older adapter version (downgrade):** An adapter version that does not know Tiles shows the screensaver as **Standard** and writes a warning into the log (`mode 'tiles' (card 'screensaver5') is not known to this adapter version - using 'standard' instead. The stored configuration stays unchanged.`). The stored configuration stays unchanged, after an upgrade Tiles applies again.
- **Web panel:** The [web panel](WebPanel) draws Tiles as well – since the portrait layouts also for `us-p` and for the smartphone model `web-p` (four columns at the bottom instead of five). How many places there are follows the model, as on the panel (see [web panel](WebPanel)).

## 17. Blinking clock

A script or an automation can let the clock of the screensaver **blink red and white** – for example as a hint that something needs attention. Each phase lasts half a second. The blinking goes on until it is switched off; then the clock has its usual colour again. A new colour for the clock that arrives meanwhile (from a timer, for example) is kept by the panel and shown after the blinking.

Two ways switch it on and off:

| Way | Value |
|---|---|
| **Datapoint** | `panels.<panel>.cmd.screenSaver.clockBlink` (role `switch`, writable): `true` blinks, `false` ends it. The value survives a restart of the adapter. |
| **`sendTo`** | `sendTo('nspanel-lovelace-ui.0', 'screensaverClockBlink', { panel: '<topic of the panel>', enabled: true });` – `enabled: false` ends it. The panel is found **only by its MQTT topic** (a single string) – unlike `screensaverNotify` and `setPopupNotification`, which also take the id or the name of the panel, or an array of them. |

- It works for the versions Standard, Alternate, Advanced, Easyview and Tiles and needs the **TFT 6.2.0**; older TFTs do not get the command and do not blink. The [web panel](WebPanel) blinks as well.
- **The long press has priority:** While an indicator with a long press is held in Advanced or Tiles, the clock blinks yellow and green as usual. After releasing it, it blinks red and white again as long as the datapoint is on.
- After a page change and when the screensaver comes back, the clock blinks again at once.

## 18. Tapping the info icon

The info icon next to the clock can be tapped with the **TFT 6.2.0** – also in the [web panel](WebPanel). The tap is sent on release as with an indicator, and a swipe that starts on the icon stays a swipe. Unlike a tap on the background it does not count for the double click and does not switch a timer back to the clock; a notification shown is nevertheless taken as seen. Without an icon the spot is part of the background. A tap on the clock itself works as before (with a timer it switches to the clock, see [Timer instead of the clock](#timer-instead-of-the-clock)).

| Icon | What the tap shows |
|---|---|
| `timer-sand`, `timer-pause`, `timer-alert` | A popup with the icon: *A timer is running.*, *A timer is paused.* or *A timer has expired.* |
| `cog-refresh-outline` | A popup: *The display is running a development firmware.* |
| `wrench-clock` | A popup: *A firmware update is available for the display.* |
| own info icon (`panels.<panel>.cmd.screenSaver.infoIcon`) | While the own icon is shown, the adapter writes `true` to `panels.<panel>.buttons.infoIcon` (read only, role `button.press`). A popup with the own icon opens only when `panels.<panel>.cmd.screenSaver.infoText` (text, writable) is not empty – the text of the popup is its content. |

- **Which icon is shown follows this order:** a running timer displaces everything, then comes the own info icon, last the system icons (development firmware before firmware update) – so the cog and the update icon appear only when no own info icon is set. A tap on a timer or system icon does not write the state `buttons.infoIcon`. A [web panel](WebPanel) has no TFT firmware and never shows the two firmware icons.
- The popup is the usual notification popup with a small icon (see [Popups](pagePopup)). It closes with the cross or after the timeout of the panel; then the screensaver is back.

![The popup of your own info icon on the panel: the blue bell on the left, the text from infoText next to it, the cross at the top right; at the bottom left the button Next, because another message is waiting](../Pictures/screensaverAdmin/admin-31-infoicon-popup.png)
- The icon in the popup has the color the info icon has on the screensaver at that moment (orange or red with the timer).
- The text uses font 2 (32 px) – one size above the 24 px font the panel takes without a setting – and is wrapped at word borders, not inside a word. If it does not fit completely, the lines change every few seconds as in every popup. Your own line breaks: `/r/n` in the state, `\n` from a script.

| Datapoint | Meaning |
|---|---|
| **`panels.<panel>.cmd.screenSaver.infoIcon`** | Your own icon (text, writable). Expected is the **name of a Material Design icon** – the value list of the datapoint offers nine common ones: empty for *no icon*, `clock-alert-outline`, `weather-sunny-alert`, `bell-ring-outline`, `calendar-alert`, `alarm`, `information-outline`, `alert-circle-outline` and `alert-circle`. The list is only a help, any other icon name is accepted just as well. **A name the adapter does not know is passed on to the panel unchanged** – that text then stands next to the clock, with only a *debug* line in the log. Empty means no icon; tapping the spot then does nothing. |
| **`panels.<panel>.cmd.screenSaver.infoTextFont`** | Font of the text of the own info icon (number, writable): `0` 24 px, `1` 32 px (Western European characters only), `2` 32 px, `3` 48 px (Western European characters only), `4` 80 px bold (Western European characters only), `5` 128 px bold (ASCII only). Empty or any other value gives `2`; the adapter acknowledges the datapoint with the font used. Applies to `infoText` only – the texts of the adapter (timer, firmware) always use font `2`. |
| **`panels.<panel>.cmd.screenSaver.infoColor`** | Color of the own info icon (text, writable): `#rrggbb` or an RGB object `{"r":255,"g":0,"b":0}`. Empty or invalid gives the default color; the adapter acknowledges the datapoint with the color used as `#rrggbb` (empty = default). Applies only while the own icon is shown – a running, paused or expired timer still colors the info icon orange or red. |

- **With standby brightness 0 the first tap only wakes the display**, as with the indicators: no popup, no state. Only the second tap works.
- `cmd.screenSaver.infoText`, `cmd.screenSaver.infoTextFont` and `cmd.screenSaver.infoColor` are transferred together with the info icon by [export and import](panelConfigTransfer).

## 19. Reporting standby

The datapoint **`panels.<panel>.info.standby`** (boolean, read-only) shows whether the display is dimmed in the screensaver. It turns **true** as soon as the screensaver reaches its standby brightness – the TFT reports that from 6.4.0 on, and so does the web panel. It turns **false** on every touch of the screensaver (background, indicators, info icon – short and long), on a change to another page or into a popup, on a restart of the display and when the panel goes offline. An older TFT never reports the standby brightness – there the datapoint always stays false.

## Pitfalls

- **The Screensaver tab is missing:** It only appears once the MQTT settings are complete (server or IP, port and credentials) **and at least one panel** stands in the panel table under [NSPanelsetting](NSPanelsetting). Central credentials only count as long as the adapter does **not** provide the MQTT server itself – in server mode the user name and the password have to stand in the fields.
- **Everything greyed out:** The instance is not running. The editor only works with a running instance, and the template list comes from the running adapter too.
- **No places in the panel picture:** No panel chosen yet.
- **Apply stays disabled:** state missing or not a state (channel chosen?), no icon and no icon list, no writable state for button/switch/values to cycle through, with *values to cycle through* in addition an empty list or a value that does not fit the type of the state, no valid state for *color from a state*, a missing template or a missing object with a template – the dialog names the reason in a yellow line. A raw data item is not affected by this.
- **The icon does not change with the value:** An icon list exists for number states only, and every icon applies up to and including its value – above the highest value its icon stays. Duplicate values are reported by the dialog, only one of them takes effect.
- **Wrong icon preset:** The role of the channel above the state counts first – just change the icon.
- **The panel shows the script screensaver:** The panel stands in no entry, or it stands in a second entry further down (the first wins) – see the log.
- **The panel always shows the same items although more are created:** With **rotation time 0** the panel does not page – it stays on the first window. Set a rotation time for surplus items.
- **An item is missing on the panel but has a place in the editor:** If it carries the eye icon, its condition is not met – the tooltip of the place names it.
- **A hidden item still stands on the panel:** **Fill free slots even when hidden** is ticked for it, and the area has fewer visible items than places. Untick it if the item should really disappear – see [Filling free slots](#filling-free-slots).
- **Places stay empty after taking over the script:** In the script, hidden items filled free places on their own; in the admin only with the checkbox. Tick **Fill free slots even when hidden** at these items.
- **Items are reported after a version change:** They lie in areas the new version does not have (message at the top of the editor); switch the version back or **Remove them**. More items than places **in an existing** area does not trigger this message.
- **A long press on an indicator does nothing, and the clock does not blink with it:** Which indicators have a long press is something the adapter tells the panel in a field of its own – and only if the panel has **reported its display version** and that version is **6.2.0 or newer**. Without the version the panel knows no long press at all and treats every hold as a short tap. This affects the time right after the start, until the panel has reported in, and permanently a developer firmware (version `0.0.0`). With the next build-up of the screensaver the adapter sends everything again; if the panel never reports in, the short tap is all there is. [Web panels](WebPanel) are not affected, they always get the field.
- **Easyview has no favorite:** For Easyview the editor only draws the area **Bottom**. A favorite item from another version is therefore reported as an item without a place on the change.
- **Tiles is chosen, the panel does not show it:** The TFT of the panel does not have the page `screensaver5`. The admin does not warn about it – see [Tiles](#16-tiles).
- **Tiles shows no weather in the middle:** This version has no favorite place, the one the others show the current weather on. The weather items in the area **Bottom** still arrive.
- **A status icon looks empty with Tiles:** Only its color is visible there; without a state the bar stays black.
- **A tap on the indicator does nothing:** Then no **Action on press** is set – a writable state alone is not enough. The state `panels.<panel>.buttons.indicator-<n>` arrives nevertheless; from the TFT 6.0.9 on the tap acts like one on the background, with an older TFT the panel jumps to the main page.
- **The long press does nothing:** It needs the **TFT 6.0.9** (the dialog says so). `buttons.indicatorLong-<n>` stays empty then. From the TFT 6.2.0 on it also needs an **Action on long press** – without one the time does not blink and the state stays empty; for the state alone choose **Only trigger the state**. If the state of the action is not writable or does not exist, the log warns and the long press acts like a tap.
- **"Open popup" is missing from the choice:** The channel or device of the item has no role that leads to a popup – or the item is a state without a channel above it. Which roles work is listed under [Open popup](#open-popup); a gate (`gate`) is deliberately not among them.
- **The long press opens no popup but acts like a tap:** At startup the adapter found no popup for the channel – the log names the reason. Or in the script a button, a switch or a page is set for the long press as well; those take precedence.
- **The indicator always writes the same value:** The list of the action **Values to cycle through** has one entry only – or something else keeps setting the state to a value that is not in the list; then every press starts with the first entry again.
- **`buttons.screensaverGesture` stays empty:** Either **Swipe gestures on the screensaver** is off or the state `cmd.screenSaver.doubleClick` of the panel is.
- **After "Remove raw data" the item is empty:** The standard fields come back, not the contents of the JSON – an item originally created as raw data has to be filled in anew afterwards. Save the JSON before removing it.
- **The panel shows the clock instead of the timer:** The on/off state is not true, the data state is empty or holds unknown text, or it stands at 0 without the timer having counted since the adapter start (with a number without a unit of time 0 means "no timer"). With the source *page item* the item no longer exists – the log warns once, the time dialog says so. See [timer instead of the clock](#timer-instead-of-the-clock).
- **The timer stays at `0.0` in red:** That is the alarm. It only ends when the on/off state becomes false or new data lies in the future; a tap only brings the clock back, the red info icon stays.
- **Apply in the time dialog is disabled:** *Show timer* is set, but a state is missing, a pattern is invalid or no page item is chosen. Untick the checkbox or fill the fields.
- **A timer item on a page has no buttons:** It uses the timer of the screensaver, but that one has no complete timer – or it is its source at the same time (circle). The log names the reason once; details under [timer popup](popupTimer).
- **The clock does not blink:** The panel has a TFT before 6.2.0 – the adapter does not send the command then. Or a long press is running; it has priority (see [Blinking clock](#17-blinking-clock)).
- **A tap on the own info icon opens no popup:** `cmd.screenSaver.infoText` is empty – then only the state `buttons.infoIcon` comes. With standby brightness 0 the first tap only wakes the display.
- **Easyview on `us-p` shows no info icon:** On the portrait panel the page has no room for it – clock, date and the four entries fill it. The icon does not appear there and cannot be tapped; the [web panel](WebPanel) does not draw it in this model either.
