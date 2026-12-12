# Example scripts

Small scripts for the **javascript adapter** that connect states of the adapter. Copy a script into a new JavaScript script (not TypeScript), adjust the constants at the top and start it.

Contents:
- [Trash date as info icon next to the clock](#1-trash-date-as-info-icon-next-to-the-clock)
- [Adapter updates as popup](#2-adapter-updates-as-popup)
- [Dynamic indicator: trash date on the screensaver](#3-dynamic-indicator-trash-date-on-the-screensaver)
- [Entry delay with countdown on the alarm page](#4-entry-delay-with-countdown-on-the-alarm-page)

## 1. Trash date as info icon next to the clock

Shows the next trash date as [info icon](screensaver#18-tapping-the-info-icon) next to the clock of the screensaver: icon and color of the waste type, a tap on the icon shows all dates of that day, e.g. "Collected tomorrow: Organic waste, Paper". Outside the set days the icon disappears.

Requirement: the [trash page](cardTrash#12-dates-as-states) has the import type *Import via .ics file* and **Dates as states** is set to at least 1 there. The script only knows as many dates as are set there: if several waste types are collected on one day, choose accordingly more. The tap on the icon needs the **TFT 6.2.0**.

The script overwrites `infoIcon`, `infoColor` and `infoText` of the panel.

```javascript
// Trash date as info icon next to the clock

const PANEL = 'A0B1C2D3E4F5'; // folder name below nspanel-lovelace-ui.0.panels
const PAGE = 'Trash'; // folder name below nspanel-lovelace-ui.0.trash
const DAYS_BEFORE = 1; // 0 = only on the pickup day, 1 = from the day before, 2 = from two days before …

const DATES = 'nspanel-lovelace-ui.0.trash.' + PAGE + '.';
const INFO = 'nspanel-lovelace-ui.0.panels.' + PANEL + '.cmd.screenSaver.';

// days from today to the date: today = 0, tomorrow = 1 …
function daysUntil(time) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const day = new Date(time);
    day.setHours(0, 0, 0, 0);
    return Math.round((day.getTime() - today.getTime()) / 86400000);
}

function update() {
    // read the dates 0 … 4, skip missing and empty ones
    const dates = [];
    for (let n = 0; n < 5; n++) {
        const id = DATES + n + '.';
        if (!existsState(id + 'date') || !getState(id + 'date').val) {
            continue;
        }
        dates.push({
            date: getState(id + 'date').val,
            color: getState(id + 'color').val,
            icon: getState(id + 'icon').val,
            text: getState(id + 'text').val,
        });
    }

    // no date or still too far away: icon off
    if (dates.length === 0 || daysUntil(dates[0].date) > DAYS_BEFORE) {
        setState(INFO + 'infoIcon', '');
        return;
    }

    // all dates on the day of the first date
    const first = dates[0];
    const days = daysUntil(first.date);
    const names = dates.filter(d => daysUntil(d.date) === days).map(d => d.text);

    let when = 'Collected on ' + formatDate(first.date, 'DD.MM.');
    if (days === 0) {
        when = 'Collected today';
    } else if (days === 1) {
        when = 'Collected tomorrow';
    }

    setState(INFO + 'infoColor', first.color);
    setState(INFO + 'infoText', when + ': ' + names.join(', '));
    setState(INFO + 'infoIcon', first.icon);
}

// on every change of the dates, every night at 00:01 and when the script starts
on({ id: new RegExp('^nspanel-lovelace-ui\\.0\\.trash\\.' + PAGE + '\\.'), change: 'ne' }, async () => {
    await sleep(100); // wait a moment until all states changed at the same time are there
    update();
});
schedule('1 0 * * *', update);
update();
```

- **PANEL** is the folder of the panel in the object tree below `nspanel-lovelace-ui.0.panels`.
- **PAGE** is the folder of the trash page below `nspanel-lovelace-ui.0.trash` (the unique ID of the page; spaces, umlauts and special characters appear there as `_`).
- **DAYS_BEFORE** defines how many days before the pickup the icon appears; `0` shows it on the pickup day only.
- If the adapter runs as an instance other than `0`, change `nspanel-lovelace-ui.0` in the three places.

### Pitfalls

- **An info icon of your own is lost.** The script writes `infoIcon`, `infoColor` and `infoText` again on every change of the dates and every night; what was set there by hand or by another script is overwritten.
- **A timer icon stands there instead of the date.** A timer on the screensaver displaces your own info icon and its color, see [Tapping the info icon](screensaver#18-tapping-the-info-icon).

## 2. Adapter updates as popup

Shows the available adapter updates as [popup](pagePopup) on the panels, one line per adapter with the new and the installed version, e.g. `javascript: 9.1.0 (9.0.6)`. When there are no updates any more, the script removes the popup again.

Requirement: the admin adapter provides the list of updates in `admin.0.info.updatesJson` (it does so on its own). The script checks on every change of this state and when the script starts.

```javascript
// Adapter updates as popup on the panels

const ID = 'AdapterUpdates'; // name of the popup, so the script can remove it again

function update(json) {
    // one line per adapter: name: new version (installed version)
    const lines = [];
    try {
        const updates = JSON.parse(json);
        for (const name of Object.keys(updates)) {
            lines.push(name + ': ' + updates[name].availableVersion + ' (' + updates[name].installedVersion + ')');
        }
    } catch {
        // no valid JSON: treat it as no updates
    }

    if (lines.length > 0) {
        sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
            id: ID,
            headline: 'Adapter updates available',
            text: lines.join('\n'),
            buttonRight: 'OK',
            alwaysOn: false,
        });
    } else {
        // no updates (any more): remove the popup
        sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', { id: ID, priority: -1 });
    }
}

// on every change of the update list and when the script starts
on({ id: 'admin.0.info.updatesJson', change: 'ne' }, async obj => {
    await sleep(100); // wait a moment, as in all examples
    update(obj.state.val);
});
update(getState('admin.0.info.updatesJson').val);
```

- **Without `panel`** the popup goes to **all** panels and also wakes the display from the screensaver. To show it on one panel only, add `panel: 'Kitchen'` to the message – name, friendlyName or topic of the panel are allowed, for several panels an array like `panel: ['Kitchen', 'Hall']`.
- **`priority: -1`** with the same `id` removes the popup again. A new message with the same `id` replaces the existing popup, so nothing piles up.
- **OK** on the right finishes the popup; if it goes to several panels, it disappears on all of them. What the buttons do otherwise is described under [The three buttons](pagePopup#4-the-three-buttons-the-x-and-the-feedback-states).
- **`alwaysOn: false`** closes the popup on its own after the screensaver timeout of the panel; it is finished then. To keep it until someone presses OK, leave the line out.
- Many lines do not fit on the panel at once; the panel then pages through the text.
- If the admin or this adapter runs as an instance other than `0`, change `admin.0` or `nspanel-lovelace-ui.0` accordingly.

### Pitfalls

- **The update popup does not appear.** If no panel is online when the message is sent, the adapter drops it; the popup then only appears with the next change of the update list or after a restart of the script.

## 3. Dynamic indicator: trash date on the screensaver

Shows how to build a **dynamic indicator**: icon, color and visibility of an [indicator](screensaver#8-indicators-and-buttons) come from states of your own, and a script writes them. The use case is the next trash date:

- When a date is coming up, an indicator appears on the screensaver and switches every 3 seconds – between the **icon of the waste type** and the **pickup day** as text (`today`, `tmrw` or the date like `10.12.`).
- A **tap** on the indicator opens a popup with all upcoming dates, a **long press** opens the trash page.
- Without a date in the next days the indicator disappears; its place stays empty, the other indicators stay where they are.

| Icon | Pickup day | Popup after the tap |
|---|---|---|
| ![Screensaver tiles: at the top the fourth indicator with a blue trash can](../Pictures/exampleScripts/dynamic-indicator-icon.png) | ![The same screensaver three seconds later: instead of the trash can a red “morgen” (tomorrow)](../Pictures/exampleScripts/dynamic-indicator-date.png) | ![Popup with a big blue trash can, below it “morgen: Papier” (tomorrow: paper), on the right a green button with a check mark](../Pictures/exampleScripts/dynamic-indicator-popup.png) |

The pictures show the German texts of the script; the English script below writes `tmrw` and `tmrw: Paper`.

Requirements:

- The [trash page](cardTrash#12-dates-as-states) has the import type *Import via .ics file* and **Dates as states** is set to at least 1 there. The popup only knows as many dates as are set there.
- The screensaver has the version **Tiles** (`screensaver5`). It needs a TFT with this page, see [Requirement: a TFT with the page screensaver5](screensaver#requirement-a-tft-with-the-page-screensaver5). Only Tiles can show the text on the indicator in a smaller font (more below).
- The big icon in the popup needs the **TFT 6.2.0** (see [Big icon](pagePopup#6-big-icon-from-tft-620)); an older TFT shows the popup the classic way with a small icon.

The script creates its four states below `0_userdata.0.NSPanel.Trash` itself:

| State | Type | Content |
|---|---|---|
| `Icon` | string | What the indicator shows: an icon name like `trash-can` or a text like `tmrw¬1`. |
| `Color` | string | Color of the indicator as `#rrggbb`. |
| `Visible` | boolean | `true` while a date is coming up. |
| `Tap` | boolean | The adapter writes `true` here when someone taps the indicator. |

```javascript
// Dynamic indicator: trash date on the screensaver (version Tiles)

const PAGE = 'Trash'; // folder name below nspanel-lovelace-ui.0.trash
const DAYS_BEFORE = 3; // the indicator appears this many days before the pickup
const FOLDER = '0_userdata.0.NSPanel.Trash.'; // the script creates its states here
const SWAP = 3000; // icon and day switch every 3000 ms

const DATES = 'nspanel-lovelace-ui.0.trash.' + PAGE + '.';
const RED = '#FF0000';

let dates = []; // the upcoming dates, the next one first
let showDay = false; // false = icon, true = pickup day
let timer = null;

// days from today to the date: today = 0, tomorrow = 1 …
function daysUntil(time) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const day = new Date(time);
    day.setHours(0, 0, 0, 0);
    return Math.round((day.getTime() - today.getTime()) / 86400000);
}

// "today", "tmrw" or the date - "tomorrow" would be too wide for the tile
function when(time) {
    const days = daysUntil(time);
    if (days === 0) {
        return 'today';
    }
    if (days === 1) {
        return 'tmrw';
    }
    return formatDate(time, 'DD.MM.');
}

// read the dates 0 … 4: skip empty and past ones, only up to DAYS_BEFORE
function readDates() {
    dates = [];
    for (let n = 0; n < 5; n++) {
        const id = DATES + n + '.';
        if (!existsState(id + 'date') || !getState(id + 'date').val) {
            continue;
        }
        const date = {
            date: getState(id + 'date').val,
            color: getState(id + 'color').val,
            icon: getState(id + 'icon').val,
            text: getState(id + 'text').val,
        };
        if (daysUntil(date.date) < 0) {
            continue; // already over
        }
        if (daysUntil(date.date) > DAYS_BEFORE) {
            break; // still too far away, the following ones even more so
        }
        dates.push(date);
    }
}

// write the next date to the indicator: icon or day
function show() {
    const first = dates[0];
    if (showDay) {
        // ¬1 = font 1 (32 px): only then the text fits on the tile. The day is always red.
        setState(FOLDER + 'Icon', when(first.date) + '¬1', true);
        setState(FOLDER + 'Color', RED, true);
    } else {
        // the icon in the color of the waste type when the pickup is today or tomorrow, otherwise red
        setState(FOLDER + 'Icon', first.icon, true);
        setState(FOLDER + 'Color', daysUntil(first.date) <= 1 ? first.color : RED, true);
    }
}

// switch between icon and day
function swap() {
    showDay = !showDay;
    show();
}

function update() {
    readDates();
    clearInterval(timer);
    timer = null;
    showDay = false;

    // no date: hide the indicator, nothing switches
    if (dates.length === 0) {
        setState(FOLDER + 'Visible', false, true);
        return;
    }

    show();
    setState(FOLDER + 'Visible', true, true);
    timer = setInterval(swap, SWAP);
}

// tap on the indicator: popup with all upcoming dates
on({ id: FOLDER + 'Tap', val: true, change: 'any' }, async () => {
    await sleep(100); // wait a moment, as in all examples
    if (dates.length === 0) {
        return; // no date, nothing to show
    }
    const first = dates[0];
    sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
        id: 'TrashDates',
        global: true,
        headline: 'Trash dates',
        text: dates.map(d => when(d.date) + ': ' + d.text).join('\n'),
        icon: first.icon,
        iconColor: first.color,
        largeIcon: dates.length === 1, // one date: big icon, several: list
        textSize: 2,
        buttonRight: 'OK',
    });
});

// on every change of the dates and every night at 00:01 ("tmrw" becomes "today")
on({ id: new RegExp('^nspanel-lovelace-ui\\.0\\.trash\\.' + PAGE + '\\.'), change: 'ne' }, async () => {
    await sleep(100); // wait a moment until all states changed at the same time are there
    update();
});
schedule('1 0 * * *', update);

// when the script starts: create the own states (if they do not exist yet), then get going
async function start() {
    await createStateAsync(FOLDER + 'Icon', '', { name: 'Trash indicator: icon or text', type: 'string', role: 'text', read: true, write: true });
    await createStateAsync(FOLDER + 'Color', '', { name: 'Trash indicator: color', type: 'string', role: 'level.color.rgb', read: true, write: true });
    await createStateAsync(FOLDER + 'Visible', false, { name: 'Trash indicator: visible', type: 'boolean', role: 'indicator', read: true, write: true });
    await createStateAsync(FOLDER + 'Tap', false, { name: 'Trash indicator: tap', type: 'boolean', role: 'button', read: true, write: true });
    update();
}
start();
```

- **PAGE** is the folder of the trash page below `nspanel-lovelace-ui.0.trash` (the unique ID of the page; spaces, umlauts and special characters appear there as `_`).
- **DAYS_BEFORE** defines how many days before the pickup the indicator appears; `0` shows it on the pickup day only.
- **FOLDER** is where the four states live. The script creates them on its first start; you need their IDs in the admin in a moment. `createStateAsync` takes the full ID with `0_userdata.0.` – without this prefix the states end up below `javascript.0`.
- **SWAP** is the time in milliseconds after which icon and day switch. Switching runs as long as a date is coming up and stops as soon as there is none.
- **The colors:** the icon has the color of the waste type while the pickup is today or tomorrow – that is the bin that has to go out now. If the date is further away, the icon is red; the pickup day is always red.
- **The popup** goes to **all** panels without `panel`, `global: true` makes it disappear on all of them with **OK**. To show it only on one panel, add `panel: 'Kitchen'` (as in [chapter 2](#2-adapter-updates-as-popup)). With exactly one date it shows the big icon of the waste type and one line like `tmrw: Paper`, with several dates a list with a small icon. As a big icon the panel only knows a fixed list – `trash-can` and `calendar` are part of it, `trash-can-outline` only from TFT 6.3.0 –, any other icon appears there as `information-outline` (see [Big icon](pagePopup#6-big-icon-from-tft-620)).
- If the adapter runs as an instance other than `0`, change `nspanel-lovelace-ui.0` in the three places.

### The font of the day

The state `Icon` may hold an icon name or any text. A text appears in the font the indicator otherwise draws its icon in – on the tiles that is **font 4 (80 px bold)**. In it even **“today” is too long**: it needs 166 pixels, a tile is about 90 pixels wide.

That is why the script appends `¬1` to the text. If the value ends with `¬` and a font ID, the indicator uses this font – it wins over the setting **Icon font** of the item and over the defaults. The fonts:

| ID | Size | Icons | Characters |
|---|---|---|---|
| `0` | 24 px | no | many, also Greek and Cyrillic |
| `1` | 32 px | **yes** | Latin-1 with umlauts (no `€`) |
| `2` | 32 px | no | like `0` |
| `3` | 48 px | **yes** | like `1` |
| `4` | 80 px bold | **yes** | like `1` |
| `5` | 128 px bold | no | ASCII only |

For a short text on the indicator **font 1** is the right one: in it “today” is 61 pixels wide, “tmrw” 58 and `10.12.` 64 – that fits. “tomorrow” would need 110 pixels even here and no longer fits, so the script writes `tmrw`. An icon in the fonts 0, 2 or 5 cannot be drawn by the panel; there the adapter drops the suffix and the icon appears in the normal font.

Only the screensaver **Tiles** reads the suffix in its indicators. In the other versions the adapter removes it again and the text appears in the normal font of the indicator.

### Setting it up in the admin

Start the script once first, so it creates the states. Then open the entry with the version **Tiles** in the **Screensaver** tab and click, in the area **Indicators**, on the place where the trash indicator should be – place 4 in the picture. In the item dialog (see [Items: the item dialog](screensaver#4-items-the-item-dialog)):

1. **Source** *State*, **State** `0_userdata.0.NSPanel.Trash.Visible`.
2. **Icon (on / value):** in the icon selection choose the entry **Custom datapoint…**; the object selection opens, pick `0_userdata.0.NSPanel.Trash.Icon` there. Afterwards the field shows the ID with a datapoint symbol in front of it (hint on hover: *Datapoint: its value (icon name or text) is shown*); the button on the right of the field (**Select datapoint**) opens the selection again. When the value changes, the screensaver redraws. **Icon off (false / 0)** and **Icon font** stay empty.
3. **color from a state**, **state holding the color** `0_userdata.0.NSPanel.Trash.Color` (see [Color](screensaver#color)).
4. **Action on press** **button (writes true)**, **State written on press** `0_userdata.0.NSPanel.Trash.Tap`. This triggers the popup.
5. **Action on long press** **open a page** and choose the trash page (see [Action on long press](screensaver#action-on-long-press)). No script is needed for this.
6. Under **Visibility** (see [Visibility](screensaver#visibility)): **State that hides the item while false** `0_userdata.0.NSPanel.Trash.Visible` and set the checkbox **Pin to this slot**. Then the indicator always stands on its place; without a date the place stays empty instead of the other indicators moving up.
7. **Apply** and save the configuration.

Instead of `true`/`false` the visibility state can also hold a number that sets the place – see [A number in the state is a place](screensaver#a-number-in-the-state-is-a-place). For this example `true`/`false` with a pinned place is enough.

### Pitfalls

- **The day does not fit on the indicator.** The suffix `¬1` only works in the screensaver **Tiles**, see [The font of the day](#the-font-of-the-day).

## 4. Entry delay with countdown on the alarm page

The [alarm page](cardAlarm) itself has **no entry and no exit delay**: if the front door opens while the system is armed, nothing happens on the panel. This script adds both — with a popup that counts down every second, and the alarm if nobody has entered the PIN by then.

This is how it goes:

1. The system is armed (`.status` = `1`). The exit time starts: while it runs, opening the door does not count. If the door is still open afterwards, the countdown starts.
2. If the door opens while the system is armed, the script opens the alarm page (`cmd.goToNavigationPoint`) — out of the screensaver as well — and puts a popup on top: "Alarm in 60 s", one less every second.
3. The button **PIN** in the popup closes it; below it is the alarm page with the keypad. The countdown keeps running in the background.
4. Type the PIN and press **Disarm**: `.status` becomes `0`, the script stops within a second.
5. When the time is up and the system is still armed, the script sets `.status` to `4` — the card shows "Trig" with a red bell and flashes.

**Creating the script:** install the javascript adapter (if not done yet), open **Scripts** on the left in the admin and create a new script of the type **JavaScript**. Paste the text below, adjust the values at the top, save and start it with ▶. Errors show up in the log below the editor.

```javascript
// Entry and exit delay with countdown for an alarm page (cardAlarm)

const PANEL = 'A0_B7_65_12_34_56'; // folder name of the panel below nspanel-lovelace-ui.0.panels
const ALARM_PAGE = 'alarmsystem'; // unique name of the alarm page
const STATUS = 'nspanel-lovelace-ui.0.panels.A0_B7_65_12_34_56.alarm.alarmsystem.status'; // copy the full ID from the object view
const DOOR_CONTACT = '0_userdata.0.FrontDoor'; // state of the door contact
const DOOR_OPEN = true; // value the door contact reports when the door is open
const DELAY = 60; // seconds until the alarm (entry delay)
const EXIT = 30; // seconds after arming during which opening the door does not count

const BUTTON = 'nspanel-lovelace-ui.0.panels.' + PANEL + '.pagePopup.buttonMid'; // gets the popup id when the button "PIN" is pressed
const POPUP_ID = 'entrydelay';

let running = false;
let exitTimer = null;

// the countdown until the alarm
async function countdown() {
    // only while the system is armed (1) and no countdown is running
    if (running || getState(STATUS).val !== 1) {
        return;
    }
    running = true;
    setState(BUTTON, '', true); // true = only resets the display, the adapter does not react to it

    // open the alarm page first - it is then below the popup
    setState('nspanel-lovelace-ui.0.panels.' + PANEL + '.cmd.goToNavigationPoint', ALARM_PAGE);
    await sleep(1000); // give the panel time to change the page

    // runs while the system is armed (1) or disarming waits for the approval (3)
    let rest = DELAY;
    while (getState(STATUS).val === 1 || getState(STATUS).val === 3) {
        if (rest === 0 && getState(STATUS).val === 1) {
            setState(STATUS, 4); // time is up and still armed: alarm - without true, so the alarm page reacts to it
            break;
        }
        // after "PIN" send no more popups, otherwise it covers the keypad again
        if (rest > 0 && getState(BUTTON).val !== POPUP_ID) {
            sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
                id: POPUP_ID,
                panel: PANEL,
                priority: 1,
                headline: 'Alarm system',
                colorHeadline: '#ff0000',
                text: 'Alarm in ' + rest + ' s\nPlease enter PIN',
                textSize: 3,
                buttonMid: 'PIN',
                colorButtonMid: '#00ff00',
            });
        }
        if (rest > 0) {
            rest--;
        }
        await sleep(1000); // wait one second
    }

    // priority -1 removes the popup with this id
    sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', { id: POPUP_ID, panel: PANEL, priority: -1 });
    setState(BUTTON, '', true);
    running = false;
}

// arming starts the exit time, any other change ends it
on({ id: STATUS, change: 'ne' }, obj => {
    if (obj.state.val === 3 || obj.oldState.val === 3) {
        return; // disarming waits for the approval or was rejected: leave the exit time alone
    }
    clearTimeout(exitTimer);
    exitTimer = null;
    if (obj.state.val !== 1) {
        return;
    }
    exitTimer = setTimeout(() => {
        exitTimer = null;
        // door still open after the exit time: start the countdown
        if (getState(DOOR_CONTACT).val === DOOR_OPEN) {
            countdown();
        }
    }, EXIT * 1000);
});

// the door opens
on({ id: DOOR_CONTACT, val: DOOR_OPEN, change: 'ne' }, async () => {
    await sleep(100); // wait briefly until all states changed at the same time are there
    if (exitTimer) {
        return; // exit time still running
    }
    await countdown();
});

// script stopped: remove the popup
onStop(() => sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', { id: POPUP_ID, panel: PANEL, priority: -1 }));
```

The settings are at the top of the script:

| Constant | Meaning |
|---|---|
| `PANEL` | The folder name of the panel below `nspanel-lovelace-ui.0.panels`. In the object view a hardware panel shows its MAC address with underscores there (e.g. `A0_B7_65_12_34_56`), the panel name from the admin is in the column *Name*. |
| `ALARM_PAGE` | The unique name of the alarm page (see [creating the page](cardAlarm#1-creating-the-page)) — as it is written in the admin. |
| `STATUS` | The **full ID** of the state `.status` of this alarm page, copied from the object view. Typing it is not worth it: spaces and umlauts in the page name become `_` in the ID, and with *Shared status for all panels* the state lives under `nspanel-lovelace-ui.0.alarm.<page>` (see [one state for several panels](cardAlarm#7-one-state-for-several-panels)). |
| `DOOR_CONTACT` | The state of the door contact. |
| `DOOR_OPEN` | The value the door contact reports when the door is open. Not every contact reports `true`/`false`: open the door, look in the object view which value arrives, and enter exactly that one here. |
| `DELAY` | The entry delay: seconds from opening the door until the alarm. |
| `EXIT` | The exit time: seconds after arming during which opening the door does not count. |

Good to know:

- **The exit time exists only in the script.** Right after arming the card shows "armed" as usual; it does not go through `arming` for this. Only the script waits `EXIT` seconds before it watches the door. If the door is still open afterwards, the countdown starts — also when it was already open while arming.
- **Works with *Approved* as well.** The script never writes `.approve`. The exit time starts when `1` arrives after the approval. If disarming waits for the approval (`3`), the countdown keeps running; when the time is up, the approval decides: `0` ends it, `1` triggers the alarm (see [Approved](cardAlarm#6-approved-confirmation-from-outside)).
- **"Triggered" is only what the panel shows.** A siren, a light or a message to the phone come from a separate `on({ id: STATUS, val: 4 }, …)`.
- **Only this one panel.** Popup and page change happen only on the panel in `PANEL`.
- **The countdown rebuilds nothing.** Every second the script sends the same notification (same `id`) with a new text; the adapter replaces it in place and sends only the new content to the panel. Details on the popup are under [Popups](pagePopup).
- **Why the middle button:** it closes the popup and always returns to the page below, even if other notifications are waiting. The adapter writes the `id` of the notification to `panels.<panel>.pagePopup.buttonMid` (see [Popups – buttons and feedback](pagePopup#4-the-three-buttons-the-x-and-the-feedback-states)). That is how the script notices that someone wants to enter the PIN, and it stops sending the popup — otherwise it would be back over the keypad a second later.
- **The X does not help here.** It does close the popup, but it writes no state. The script does not notice, and with the next second the popup is back. To enter the PIN, use the button **PIN**.
- **Disarming some other way** — from a visualisation, an app or a script through `.status` — ends the countdown as well; a popup still shown disappears and the panel shows the alarm page again.
- **After the alarm** the card stays in `triggered`. The way back is only a new value in `.status` (see [states](cardAlarm#5-states-and-what-the-card-shows)).
- **Disarming at the panel with the PIN:** instead of `setState(STATUS, 4)` the script can also write `5` (`triggeredDisarmable`). The card then shows "triggered" as well, but offers the disarm buttons — PIN plus button disarms as in the state "armed", failed attempts are slowed down by the PIN lockout. An own `on({ id: STATUS, val: 4 }, …)` for the siren etc. then has to listen to `5`.
- **`pending` is no use as the countdown state.** In `pending` the card locks the keypad, so the PIN could not be entered. That is why the script leaves the card in `armed`.
- **Do not hide the alarm page.** A page set to *Hidden* is not opened by `cmd.goToNavigationPoint` while *Hide pages* is on for the panel — the panel shows "Page locked" instead (see [page details](PageConfig#page-details)).
- The popup also wakes the display from standby. To keep the alarm page from switching to the screensaver while the PIN is being entered, set *Never activate* under **Screensaver behavior** (see [panel assignment and navigation](cardAlarm#10-panel-assignment-and-navigation)).
