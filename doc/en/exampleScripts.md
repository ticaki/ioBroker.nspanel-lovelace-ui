# Example scripts

Small scripts for the **javascript adapter** that connect states of the adapter. Copy a script into a new JavaScript script (not TypeScript), adjust the constants at the top and start it.

Contents:
- [Trash date as info icon next to the clock](#1-trash-date-as-info-icon-next-to-the-clock)
- [Pitfalls](#pitfalls)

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

## Pitfalls

- **An info icon of your own is lost.** The script writes `infoIcon`, `infoColor` and `infoText` again on every change of the dates and every night; what was set there by hand or by another script is overwritten.
- **A timer icon stands there instead of the date.** A timer on the screensaver displaces your own info icon and its color, see [Tapping the info icon](screensaver#18-tapping-the-info-icon).
