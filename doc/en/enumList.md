# List of rooms

A page item of the kind **List** fills a page by itself: you choose one or more **rooms** (the rooms of the ioBroker tab *Enumerations*), and the adapter creates an item of its own for every device in them that has a matching datapoint. With a single entry you get, for example, a **battery overview** of all battery devices in the house, a list of all temperatures or of all open windows.

The items of the list are **for viewing only**: tapping one does nothing. The adapter builds the list **at start**; a device you create or assign to a room afterwards only shows up after a restart of the adapter. The order is sorted again **every time the page is opened**.

In the admin the kind **List** exists on **cardGrid**, **cardGrid2**, **cardGrid3** and **cardEntities**. In the configuration script it is called `list` (see [section 9](#9-in-the-configuration-script)).

Contents:
- [1. Creating the item](#1-creating-the-item)
- [2. Rooms](#2-rooms)
- [3. Content and roles](#3-content-and-roles)
- [4. Sorting](#4-sorting)
- [5. Min, max and max. count](#5-min-max-and-max-count)
- [6. Which name the panel shows](#6-which-name-the-panel-shows)
- [7. Icon and colour](#7-icon-and-colour)
- [8. What happens on the panel](#8-what-happens-on-the-panel)
- [9. In the configuration script](#9-in-the-configuration-script)
- [Pitfalls](#pitfalls)

## 1. Creating the item

1. In the tab **Page configuration** choose a grid or entities page and click a free place. The [Pageitem Configuration](PageConfig-Dialoge#1-pageitem-configuration) opens.
2. At the top switch to the tab **Special** and at **Kind of item** choose **List** (see [Kind of item](PageConfig-Dialoge#kind-of-item-standard-or-special)).
3. Choose **Rooms** and **Content**, for numbers and on/off also the **Roles**.
4. **Apply**, then **Save** in the tab Page configuration.

![The Pageitem Configuration with the tab Special and the kind List: three rooms, content Batteries, the sorting fixed to ascending, the fields Min, Max and Max. count](../Pictures/enum-list/01-liste-batterien.png)

In the page editor such an entry shows as **"1: (List)"** — it takes one place, on the panel it becomes as many items as the adapter finds. What comes after the entry moves back accordingly on the panel.

![The page editor of an entities page with two list entries 1: (List) and 2: (List)](../Pictures/enum-list/05-seiteneditor.png)

## 2. Rooms

| Field | Meaning |
|---|---|
| **Rooms** | One or more rooms (`enum.rooms.*`). The selection shows all rooms the running adapter knows. Without a room the item cannot be applied. |

![The selection of the rooms is open and shows the rooms of the installation](../Pictures/enum-list/02-raeume-auswahl.png)

The adapter searches every **member** of the rooms: if the member itself is a matching datapoint, it counts; if it is a device, channel or folder, the matching datapoints **below** it count. "Below" really means below: a member `…Akku` does not take the datapoint `…Akku2` along.

A device in **two rooms** (or once as device and once as a single datapoint) still gets only **one** item.

## 3. Content and roles

| Field | Meaning |
|---|---|
| **Content** | **Batteries**, **Numbers (chosen roles)** or **On/off (chosen roles)**. Changing it empties the roles. |
| **Roles (type number)** / **Roles (type boolean)** | Numbers and on/off only: the roles of the datapoints, several allowed. The selection shows all roles that exist in your installation on datapoints of type `number` or `boolean`. Without a role the item cannot be applied. |

**Batteries** looks for datapoints with the role `value.battery` (type number, charge level in %) and the warnings `indicator.lowbat` and `indicator.maintenance.lowbat` (type boolean). If a device has **both**, the list only shows the charge level. A warning counts like a charge level: **low battery (true) = 5 %**, **ok (false) = 100 %**.

**Numbers** and **On/off** take every datapoint of the matching type with one of the chosen roles, e.g. `value.temperature` for a temperature list or `sensor.window` and `sensor.door` for open windows and doors.

![A list with content Numbers, the role value.temperature, descending sorting and the icon thermometer](../Pictures/enum-list/03-liste-zahlen.png)

## 4. Sorting

| Field | Meaning |
|---|---|
| **Sorting** | **None** (order of the rooms and their members), **Ascending** or **Descending**. Batteries are always sorted ascending — the weakest battery comes first; the field is locked then. |

Sorting happens **when the page is opened**, not while it is open: if a value changes, the item does not jump, only at the next call. Items **without a value** come last. On/off is sorted as 1 (on) and 0 (off).

Only the items of **this** list are sorted, on their own places. Other items of the page stay where they are; two lists on one page are each sorted on their own.

## 5. Min, max and max. count

| Field | Meaning |
|---|---|
| **Min** | An item is only shown if its value is **at least** this. Empty = no lower bound. |
| **Max** | An item is only shown if its value is **at most** this. Empty = no upper bound. |
| **Max. count** | At most this many items of this list — the first ones after filter and sorting. Empty = all. With **6** a battery list fills exactly one cardGrid page with the six weakest batteries. |

The comparison uses the **value** of the datapoint:

- numbers and charge level: the number,
- on/off: **true = 1**, **false = 0** — with **Min 1** the list only shows what is "on", e.g. only open windows,
- battery warning: **low = 5**, **ok = 100** — with **Max 20** a battery list shows all batteries below 20 % and all devices that report "low battery".

An item **without a value** is never filtered out. The bounds apply continuously: if a battery drops below max, it appears the next time the page is redrawn; the order only changes at the next call ([section 4](#4-sorting)).

![An on/off list with the roles sensor.window and sensor.door, Min 1 and own icons for open and closed](../Pictures/enum-list/04-liste-ein-aus.png)

## 6. Which name the panel shows

Every item shows the name of its **device**, in the language of the system. The adapter finds the device like this:

1. **Adapter with a known device level** (e.g. Shelly, Sonoff, zigbee2mqtt, Homematic, HomematicIP — the same as for [Device with details](deviceDetails)): if the room member lies below a device, it takes the device on that level, e.g. `shelly.0.<device>` even if only `shelly.0.<device>.sensor` is in the room.
2. **The member is the device itself or lies above it:** the name of the member.
3. **All other adapters:** from the datapoint upwards the first object of type **device**, otherwise the nearest **channel** or **folder** — never the instance (`adapter.0`) and never a `meta` object. If it finds nothing, the name of the member is shown.

If an object has no name, the last part of its ID is shown.

## 7. Icon and colour

**Batteries** have a fixed look: the icon shows the charge level (empty, 10 % … 90 %, full), the colour goes from **red (10 % and below)** to **green (50 % and above)**. On cardEntities the value with `%` stands on the right. Own icons and colours do not exist for them.

**Numbers** and **On/off** take icon and colour from the fields **Condition is true** and **Condition is false** of the dialog (see [Icon and colour](PageConfig-Dialoge#icon-and-colour-for-true-and-false)) and from the [colour options](PageConfig-Dialoge#6-color-options) with colour scale. Without an own icon they show `numeric` (numbers) or `toggle-switch` (on/off). On cardEntities numbers show the value with the unit of the datapoint on the right, on/off only icon and colour.

On grid pages a tile shows icon and name, no value.

## 8. What happens on the panel

![A battery overview on a cardGrid page: first the devices with a weak battery in red, then orange and green, sorted by charge level](../Pictures/enum-list/06-panel-batterien.png)

The battery list of [section 1](#1-creating-the-item) on a **cardGrid**: the door contact reports "low battery" and counts as 5 %, the heating has 8 %, the thermometer 15 % (it also has a warning, but the charge level is shown). The full batteries come last; a seventh device is on the next page.

![A cardEntities page with a temperature list (descending, with value and unit) and below it an on/off list that only shows the open window](../Pictures/enum-list/07-panel-temperaturen.png)

Two lists on one **cardEntities**: at the top the temperatures descending, below the on/off list with **Min 1** — of window and door only the open window is left.

- Tapping an item does nothing.
- If not all items fit on one page, the page pages as usual ([paging](pageMenu#7-paging-of-the-page-items)).
- If the adapter finds no datapoint for a list, the log says `List item in <page>: no states found in <rooms>`.

## 9. In the configuration script

In the script a list is a page item with an empty `id`, the rooms in `enums` and the settings in `list`:

```ts
{
    id: '',
    enums: ['enum.rooms.living_room', 'enum.rooms.kitchen'],
    list: {
        kind: 'battery', // 'battery' | 'number' | 'boolean'
        // roles: ['value.temperature'], // number / boolean only
        // sort: 'desc',                 // number / boolean only
        maxValue: 20,
        maxItems: 6,
    },
},
```

`icon`, `icon2`, `onColor`, `offColor` and `colorScale` apply as for other items, but only for `number` and `boolean`.

## Pitfalls

**New devices only show up after a restart.** The list is created when the adapter starts. Whoever adds a device to a room restarts the adapter (or saves the page configuration).

**The room has to contain the device, a matching name is not enough.** The adapter only searches the members of the chosen rooms (tab *Enumerations*). A device without a room is missing from the list.

**The dialog loads rooms and roles from the running adapter.** If the instance is stopped, the dialog shows "The adapter does not answer - rooms and roles cannot be loaded. Start the instance." and the selection stays empty; rooms and roles already chosen are kept.

**Battery warnings count as 5 and 100.** A battery list with **Min 10** therefore hides all devices with "low battery" — for "weak batteries only" set **Max**, not Min.

**The order does not jump while the page is open.** Only at the next call of the page the items stand in the new order.
