# List from rooms

A page item of the kind **List** fills a page by itself: the adapter creates an item of its own **for every matching datapoint**, **labelled with the name of its device** — in **all rooms** (default), in chosen **rooms** (the rooms of the ioBroker tab *Enums*) or without any room restriction. With a single entry you get, for example, a **battery overview** of all battery devices in the house, a list of all temperatures or of all open windows.

The items of the list are **for viewing only**: tapping one does nothing. The adapter builds the list **at start**; a device you create or assign to a room afterwards only shows up after a restart of the adapter. Which items are shown and in which order is decided again **at every call of the page** (also when you come back after a popup or the screensaver).

In the admin the kind **List** exists on **cardGrid**, **cardGrid2**, **cardGrid3**, **cardEntities** and **cardSchedule**. In the configuration script it is called `list` (see [section 9](#9-in-the-configuration-script)).

Contents:
- [1. Creating the item](#1-creating-the-item)
- [2. Rooms](#2-rooms)
  - [Path filter](#path-filter)
- [3. Content and roles](#3-content-and-roles)
- [4. Sorting](#4-sorting)
- [5. Min, max and max. count](#5-min-max-and-max-count)
- [6. Which name the panel shows](#6-which-name-the-panel-shows)
- [7. Icon and colour](#7-icon-and-colour)
- [8. What happens on the panel](#8-what-happens-on-the-panel)
- [9. In the configuration script](#9-in-the-configuration-script)
- [Pitfalls](#pitfalls)

## 1. Creating the item

1. In the tab **Page configuration** choose a grid, entities or schedule page and click a free place. The [Pageitem Configuration](PageConfig-Dialoge#1-pageitem-configuration) opens.
2. At the top switch to the tab **Special** and at **Kind of item** choose **List** (see [Kind of item](PageConfig-Dialoge#kind-of-item-standard-or-special)).
3. Choose the **Content**, for numbers and on/off also the **Roles**. **Rooms** already shows **-all-**; to take certain rooms only, choose them there.
4. **Apply**, then **Save** in the tab Page configuration.

![The Pageitem Configuration with the tab Special and the kind List: three rooms, content Batteries, the sorting fixed to ascending, path filter and the fields Min, Max and Max. count](../Pictures/enum-list/01-liste-batterien.png)

In the page editor such an entry shows as **"1: (List)"** — it takes one place, on the panel it becomes as many items as the adapter finds datapoints. What comes after the entry moves back accordingly on the panel.

![The page editor of an entities page with two list entries 1: (List) and 2: (List)](../Pictures/enum-list/05-seiteneditor.png)

## 2. Rooms

| Field | Meaning |
|---|---|
| **Rooms** | **-all-** (default of a new item): the members of all rooms (`enum.rooms.*`). One or more **single rooms**: only their members. **Empty**: no room restriction — every datapoint of the installation with a matching role, narrowed with the [path filter](#path-filter). The selection shows **-all-** and all rooms the running adapter knows. |

![The selection of the rooms is open: at the top the fixed entry -all-, below the rooms of the installation](../Pictures/enum-list/02-raeume-auswahl.png)

**-all-** and single rooms exclude each other: choosing **-all-** replaces the single rooms; choosing a room replaces **-all-**. An empty field is allowed and means "no room" — the hint "Empty = no room restriction …" then shows below it. Lists that already have single rooms stay as they are.

![The field Rooms is empty, below it the hint that the list then takes every datapoint with a matching role](../Pictures/enum-list/11-raeume-leer.png)

**Creating rooms and assigning devices** happens in ioBroker itself, not in the adapter: in the tab **Enums** under **Rooms** create a room and drag devices, channels or single datapoints from the object tree into it — or enter the room in the column **Room** of the tab **Objects**. Everything assigned to a room this way is called a **member** of the room.

With **-all-** and single rooms the adapter searches every member: if the member itself is a matching datapoint, it counts; if it is a device, channel or folder, the matching datapoints **below** it count. "Below" really means below: a member `…Akku` does not take the datapoint `…Akku2` along.

Without a room every datapoint with a matching role counts, sorted by its ID; the list then finds the name starting at the datapoint ([section 6](#6-which-name-the-panel-shows)).

If a datapoint comes up several times (in **two rooms**, or once as device and once as single datapoint), **every datapoint counts only once**. A device with **two matching datapoints**, however, gets two items with the same name (see [Pitfalls](#pitfalls)).

### Path filter

| Field | Meaning |
|---|---|
| **Path filter** | Only datapoints whose ID matches the pattern. `*` stands for any characters, e.g. `alias.0.*` for all aliases or `zigbee.0.*` for all devices of a zigbee instance. The whole ID has to match. Empty = all datapoints (default). |

The filter applies when the list is created. Typical case: a device **and** its alias are in the room — without the filter it shows up twice, with `alias.0.*` only the alias remains. Without a room the path filter is the way to narrow the list, e.g. to `zigbee.0.*`.

## 3. Content and roles

| Field | Meaning |
|---|---|
| **Content** | **Batteries**, **Numbers (chosen roles)** or **On/off (chosen roles)**. Changing it empties the roles. |
| **Roles (type number)** / **Roles (type boolean)** | Numbers and on/off only: the roles of the datapoints, several allowed. The selection shows all roles that exist in your installation on datapoints of type `number` or `boolean`; typing in the field filters the list. Without a role the item cannot be applied. |

You see role and type of a datapoint in the tab **Objects** in the columns **Role** and **Type** (or in the properties of the datapoint).

**Batteries** looks for
- datapoints with the role `value.battery` of type **number** (charge level in %) and
- the warnings `indicator.lowbat` and `indicator.maintenance.lowbat` of type **boolean**.

If a device has **both**, the list only shows the charge level. This means the device the datapoint belongs to — if a whole folder with several devices is in the room, every device keeps its own warning. A warning counts like a charge level: **low battery (true) = 5 %**, **ok (false) = 100 %**. Datapoints with another role or type are missing — if a battery does not show up, check its role and type first.

**Numbers** and **On/off** take every datapoint of the matching type with one of the chosen roles, e.g. `value.temperature` for a temperature list or `sensor.window` and `sensor.door` for open windows and doors. A contact stored as a **number** (e.g. 0 = closed, 1 = open) belongs under **Numbers**, not under On/off.

Choose the roles **as precisely as possible**: general roles such as `state` or `switch` occur in many datapoints and quickly make the list very long.

![A list with content Numbers, the role value.temperature, descending sorting and the icon thermometer](../Pictures/enum-list/03-liste-zahlen.png)

## 4. Sorting

| Field | Meaning |
|---|---|
| **Sorting** | **None**, **Ascending** or **Descending**. Batteries are always sorted ascending — the weakest battery comes first; the field is locked then. |

**None** means: in the order of the chosen rooms and their members, within one member alphabetically by the ID of the datapoint.

Sorting happens **when the page is called** — also when you come back to the page after a popup or the screensaver. In between nothing jumps: if a value changes, the item keeps its place until the next call. Items **without a value** come last. On/off is sorted as 1 (on) and 0 (off).

Only the items of **this** list are sorted, on their own places. Other items of the page stay where they are; two lists on one page are each sorted on their own.

## 5. Min, max and max. count

| Field | Meaning |
|---|---|
| **Min** | An item is only shown if its value is **at least** this. Empty = no lower bound. |
| **Max** | An item is only shown if its value is **at most** this. Empty = no upper bound. |
| **Max. count** | At most this many items of this list — the first ones after filter and sorting. Empty = all. With **6** a battery list fills exactly one cardGrid page with the six weakest batteries. |

The comparison uses the **value** of the datapoint:

- numbers and charge level: the number,
- on/off: **true = 1**, **false = 0** — with **Min 1** the list only shows what is "on", e.g. only open windows. Some adapters report **true = closed** for contacts; then **Max 0** shows the open ones,
- battery warning: **low = 5**, **ok = 100** — with **Max 20** a battery list shows all batteries below 20 % and all devices that report "low battery".

An item **without a value** is never filtered out. Like the sorting, min, max and max. count are applied **when the page is called** — also when you come back after a popup or the screensaver. In between no items are added and none disappear; the values, icons and colours shown keep updating, though. If a battery drops below max, it is included at the next call of the page.

![An on/off list with the roles sensor.window and sensor.door, Min 1 and own icons for open and closed](../Pictures/enum-list/04-liste-ein-aus.png)

## 6. Which name the panel shows

Every item shows the name of its **device**, in the language of the system. The adapter finds the device like this:

1. **Adapters with their own mask** — e.g. **shelly**, **zigbee2mqtt**, **hm-rpc**, **hmip**, **matter** or **alexa2**, the same as for [Device with details – Adapters with their own mask](deviceDetails#adapters-with-their-own-mask); the mask knows the level the devices lie on: if the room member lies below a device, it takes the device on that level, e.g. `shelly.0.<device>` even if only `shelly.0.<device>.sensor` is in the room. If the member is the device itself or lies above it (e.g. a whole folder), the name of the member is shown.
   Without a room the datapoint itself is the member: the list takes the device on the level of the mask.
2. **All other adapters:**
   - If the member itself is an object of type **device**, its name is shown.
   - Otherwise it looks from the datapoint upwards for the first object of type **device**. If that device lies **below** the member (the member is e.g. a folder with many devices), the name of the member is shown, otherwise the name of the device.
   - Without a device it takes the nearest **channel** or **folder** above the datapoint.
   - Never the instance (`adapter.0`) and never a `meta` object. If it finds nothing, the name of the member is shown.

For some adapters the name is in a datapoint of its own below the device — for **homepilot20** in `name` (e.g. "Kitchen" instead of "DuoFern-Rohrmotor: Kitchen (Device ID 2)"). Then the list takes this text, like the detail page; if it is empty, the name of the object applies. If an object has no name, the last part of its ID is shown.

## 7. Icon and colour

**Batteries** have a fixed look: the icon shows the charge level (empty, 10 % … 90 %, full), the colour goes from **red (10 % and below)** to **green (50 % and above)**. On cardEntities and cardSchedule the value with `%` stands on the right. Devices that only report "low battery" show **5 %** or **100 %** there — that is not a measurement but the warning. Own icons and colours do not exist for batteries.

**Numbers** and **On/off** take icon and colour from the fields **Condition is true** and **Condition is false** of the dialog (see [Icon and colour](PageConfig-Dialoge#icon-and-colour-for-true-and-false)) and from the [colour options](PageConfig-Dialoge#6-color-options). Without an own icon they show `numeric` (numbers) or `toggle-switch` (on/off).

- For **numbers** every value **other than 0** counts as "true" and **0** as "false" — a temperature of exactly 0 °C therefore gets icon and colour of "false". For a colour that follows the value, switch on the **colour scale** in the colour options.
- On cardEntities and cardSchedule numbers show the value with **one decimal place** and the unit of the datapoint on the right, on/off the state as text (**on** / **off** in the language of the system).

On grid pages a tile shows icon and name, no value.

## 8. What happens on the panel

![A battery overview on a cardGrid page: first the devices with a weak battery in red, then orange and green, sorted by charge level](../Pictures/enum-list/06-panel-batterien.png)

The battery list of [section 1](#1-creating-the-item) on a **cardGrid**: the door contact reports "low battery" and counts as 5 %, the heating has 8 %, the thermometer 15 % (it also has a warning, but the charge level is shown). The full batteries come last; a seventh device is on the next page.

![A cardEntities page with a temperature list (descending, with value and unit) and below it an on/off list that only shows the open window with the text on](../Pictures/enum-list/07-panel-temperaturen.png)

Two lists on one **cardEntities**: at the top the temperatures descending, below the on/off list with **Min 1** — of window and door only the open window is left, with its state on the right.

- Tapping an item does nothing.
- If not all items fit on one page, you page through them as usual ([paging](pageMenu#7-paging-of-the-page-items)).
- If the adapter finds **no** datapoint for a list, the log says `List item in <page>: no states found in <rooms>`, and the list takes no place on the panel.
- If min, max or the path filter filter out **all** items, the list shows nothing as well — then there is nothing in the log.

## 9. In the configuration script

In the script a list is a page item with an empty `id`, the rooms in `enums` and the settings in `list`. The rooms:

| Script | Admin | Meaning |
|---|---|---|
| `list: { …, allRooms: true }` | **-all-** | members of all rooms (`enums` does not count then) |
| `enums: ['enum.rooms.…', …]` | single rooms | these rooms only |
| leave `enums` out or `[]` | empty | no room restriction — every datapoint with a matching role |

`allRooms` is a field of its own instead of a special value in `enums`: `enums` stays a plain list of room IDs as before, old scripts keep working, and an empty `enums` means in the script the same as the empty field in the admin.

```ts
{
    id: '',
    enums: ['enum.rooms.living_room', 'enum.rooms.kitchen'],
    list: {
        kind: 'battery', // 'battery' | 'number' | 'boolean'
        // roles: ['value.temperature'], // number / boolean only, required
        // sort: 'desc',                 // number / boolean only
        maxValue: 20,
        maxItems: 6,
        // pathFilter: 'alias.0.*',      // only datapoints with a matching ID
    },
},
```

- The room IDs (`enum.rooms.…`) are in the tab **Enums** or in the tab **Objects** under `enum.rooms`.
- `icon`, `icon2`, `onColor`, `offColor` and `colorScale` apply as for other items, but only for `number` and `boolean`.
- Sorting and filtering happen on the menu pages (in the admin: **cardGrid**, **cardGrid2**, **cardGrid3**, **cardEntities** and **cardSchedule**).
- For `number` / `boolean` without a role the log reports `List item: no roles for a number list!` or `… for a boolean list!`.

Example **battery overview of the whole house** — all rooms, the six weakest batteries below 30 %:

```ts
{ id: '', list: { kind: 'battery', allRooms: true, maxValue: 30, maxItems: 6 } },
```

Without a room, but zigbee devices only: `{ id: '', list: { kind: 'battery', pathFilter: 'zigbee.0.*' } }`.

## Pitfalls

**New devices only show up after a restart.** The list is created when the adapter starts. Whoever adds a device to a room restarts the adapter (or saves the page configuration).

**With rooms the room has to contain the device, a matching name is not enough.** With **-all-** and single rooms the adapter only searches the members of the rooms (tab *Enums*); a device without a room is missing then. To include devices without a room, leave the field **Rooms** empty.

**Empty room field = whole installation.** Without a room and without a path filter a list with general roles finds very many datapoints. Choose the roles precisely or set the path filter.

**Two matching datapoints → two items with the same name.** Every matching datapoint becomes an item with the name of its device. If a device has, for example, two temperatures, it shows up twice. Remedy: put only the wanted datapoint into the room instead of the whole device, or give the other datapoint another role through an alias.

**Device and alias in the same room → twice.** If a device and its alias are both in the room, the list finds both. With the [path filter](#path-filter) `alias.0.*` only the alias remains.

**A whole folder or instance in the room → all items have the same name.** If the member lies above the devices, the list takes the name of the member ([section 6](#6-which-name-the-panel-shows)). Better put the single devices into the room.

**The dialog loads rooms and roles from the running adapter.** If the instance is stopped, the dialog shows "The adapter does not answer - rooms and roles cannot be loaded. Start the instance." and the selection stays empty; rooms already chosen then appear with their ID instead of their name, chosen roles are kept.

**Battery warnings count as 5 and 100.** A battery list with **Min 10** therefore hides all devices with "low battery" — for "weak batteries only" set **Max**, not Min.

**The list does not jump while you look at the page.** Order and selection are decided at every call of the page — also when you come back after a popup or the screensaver. In between no items appear and none drop out.
