# Popups

**Two different things** are called popup in this adapter:

1. **The detail popup of a tile** — light, shutter, thermostat, timer, selection list. It opens from a page
   when you tap a tile, it belongs to that page item, and it is configured there (see
   [recurring dialogs](PageConfig-Dialoge)). The timer popup has a page of its own: [timer popup](popupTimer).
2. **The notification popup** — a page of its own that puts a message on top of everything else. That is
   what this page is about.

> **The notification popup is never created anywhere.** It is a **system page**: every panel gets two of
> them at start — one for the adapter's system messages and one for your own. The admin does not offer this
> page type, and neither does the configuration script. The page is driven **only** by **states** or by
> **`sendTo`**.

Contents:
- [Way 1: the states](#1-way-1-the-states)
- [Way 2: `sendTo`](#2-way-2-sendto)
- [The queue](#3-the-queue)
- [The three buttons, the X and the feedback states](#4-the-three-buttons-the-x-and-the-feedback-states)
- [How it looks on the panel](#5-how-it-looks-on-the-panel), [How long it stays](#how-long-it-stays)
- [Big icon (from TFT 6.2.0)](#6-big-icon-from-tft-620)
- [Fonts (textSize)](#7-fonts-textsize)
- [Icons in the texts (`${icon:name}`)](#8-icons-in-the-texts-iconname)
- [Signal (Sonoff NSKnob only)](#9-signal-sonoff-nsknob-only)
- [Pitfalls](#pitfalls)

## 1. Way 1: the states

Each panel carries a set of fields under
`nspanel-lovelace-ui.<instance>.panels.<panel>.cmd.pagePopup.`. You fill them and then trigger
**`activate`** — only that button reads **all** fields and sends the message off.

| State | Type | Default | Meaning |
|---|---|---|---|
| `id` | string | empty | Name used to recognise the message again. **Empty deletes all** stored popups. |
| `global` | boolean | false | Send to every panel instead of just this one. |
| `activate` | button | — | Triggers the send. |
| `priority` | number | 50 | Smaller = further to the front. **≤ 0 deletes** the popup with this `id`, **≤ −100** every popup whose `id` starts with it. |
| `type` | string | `information` | `information` or `acknowledge`. |
| `headline` / `colorHeadline` | string / json | empty / white | Headline and its colour. The headline is a single line; what does not fit is cut off. |
| `headlineFont` | number | empty | Font of the headline: empty/`0` standard, `1` icons, `2` all characters – TFT 6.4.0 or newer, see [Icons in the texts](#8-icons-in-the-texts-iconname). |
| `text` / `colorText` | string / json | empty / white | Message text and its colour. |
| `buttonLeft` / `buttonMid` / `buttonRight` (+ `colorButton…`) | string / json | empty / white | Label and colour of the three buttons. |
| `icon` / `iconColor` | string / json | empty | Icon to the left of the text; with `largeIcon` the big icon. |
| `iconBlinkColor` | json | empty | Second icon colour: the icon alternates between `iconColor` and this colour every second. Empty = no blinking. From TFT 6.4.0 and on the web panel, older TFTs ignore it. |
| `largeIcon` | boolean | false | Show the message with a big icon, see [Big icon](#6-big-icon-from-tft-620). |
| `buttonLeftIcon` / `buttonRightIcon` | string | empty | Only with `largeIcon`: icon on the left/right button. Left is "No / Next", right is "Yes / OK" – so the tick goes on the right. |
| `signal`, `blink`, `color1`, `color2` | boolean / json | false / empty | Sonoff NSKnob only: the whole display blinks instead of a text, see [Signal](#9-signal-sonoff-nsknob-only). |
| `textSize` | number 0–5, 8 | 3 | Font, and with it how many lines fit, see [Fonts (textSize)](#7-fonts-textsize). `6`/`7` count as `3`. |
| `buzzer` | boolean | false | One beep when the message appears. |
| `alwaysOn` | boolean | **true** | The popup stays until someone closes it or a script removes it. With `false` it closes after the screensaver timeout of the panel, see [How long it stays](#how-long-it-stays). |

On this path:

- **Without an `id` nothing appears.** The default is empty, and empty means "delete all". Filling in only `text`
  and triggering `activate` therefore shows no popup – an `id` must always be set.
- **The fields keep their value.** Once `alwaysOn` is set to `false`, the next `activate` again gives a popup that
  closes by itself.
- **Empty fields stay empty.** The substitutes *Missing Headline* / *Missing Text* only exist on the
  `sendTo` path.
- **The buzzer can only be on or off here.** A custom Tasmota pattern can only be passed through `sendTo` —
  and it only sounds at all when `cmd.isBuzzerAllowed` is set on the panel.

## 2. Way 2: `sendTo`

From a script this is the more convenient way, because everything goes in one call:

```javascript
sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
    id: 'test3',
    headline: 'test3',
    buttonLeft: 'next',
    buttonRight: 'oki',
    text: 'It is alive!!!'
});
```

In full, with every field the adapter evaluates:

```typescript
type PagePopupDataDetails = {
    id?: string;                 // missing → 'missing'
    priority?: number;           // missing → 50
    type?: 'information' | 'acknowledge';   // missing → 'information'
    headline: string;            // missing → 'Missing Headline'
    headlineFont?: 1 | 2;        // font of the headline: 1 icons, 2 all characters (TFT 6.4.0+); missing → standard
    text: string;                // missing → 'Missing Text'
    panel?: string | string[];   // missing → to every panel
    global?: boolean;            // only false switches global off
    colorHeadline?: { r: number; g: number; b: number } | string;
    buttonLeft?: string;
    colorButtonLeft?: { r: number; g: number; b: number } | string;
    buttonMid?: string;
    colorButtonMid?: { r: number; g: number; b: number } | string;
    buttonRight?: string;
    colorButtonRight?: { r: number; g: number; b: number } | string;
    colorText?: { r: number; g: number; b: number } | string;
    textSize?: string | number;  // 0–5, 8; missing → small font (24 px), not 3
    icon?: string;
    iconColor?: { r: number; g: number; b: number } | string;
    iconBlinkColor?: { r: number; g: number; b: number } | string; // the icon blinks (from TFT 6.4.0)
    largeIcon?: boolean;         // true → big icon (from TFT 6.2.0)
    buttonLeftIcon?: string;     // only with largeIcon: name of the icon
    buttonRightIcon?: string;    // only with largeIcon: name of the icon
    signal?: boolean;            // Sonoff NSKnob only: the whole display in one color
    blink?: boolean;             // only with signal: changes every second
    color1?: { r: number; g: number; b: number } | string; // only with signal
    color2?: { r: number; g: number; b: number } | string; // only with signal
    alwaysOn?: boolean;          // only the boolean false turns it off ('false' counts as true)
    buzzer?: boolean | string;   // true or a Tasmota pattern
};

const message: PagePopupDataDetails = {
    id: 'test3',
    priority: 49,
    headline: 'test3',
    buttonLeft: 'next',
    buttonRight: 'oki',
    text: 'It is alive!!!',
    type: 'information',
};

sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', message);
```

The colour fields take an `{r,g,b}` object **or** a string such as `#ff0000`. An unusable value silently
falls back to the default colour. If **no panel is online**, the adapter says so in the callback
(`{ error: 'No Panels Online' }`) – that is the only error answer. Otherwise the callback always gets `[]`, also
when a panel given in `panel` does not exist (that only ends up as an error in the log) or the message cannot be read.
`panel` takes the id, the name or the MQTT topic of a panel, or an array of them.

What is missing the adapter fills in. On the left a message without any field (only `panel`), on the right one with
three buttons, a small icon and `textSize: 3`:

| No fields | Three buttons and icon |
|---|---|
| ![Yellow headline "Missing Headline", small "Missing Text" below, the X at the top right](../Pictures/pageNotify/popupNotify-03-ohne-angaben.png) | ![Headline, orange doorbell icon to the left of the text, three buttons below in yellow, red and green](../Pictures/pageNotify/popupNotify-01-drei-knoepfe.png) |

```javascript
sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
    id: 'doorbell',
    type: 'acknowledge',
    headline: 'Front door',
    text: 'Doorbell',
    textSize: 3,
    icon: 'doorbell',
    iconColor: '#ff8000',
    buttonLeft: 'Later',
    buttonMid: 'Ignore',
    buttonRight: 'Open',
});
```

A complete script that shows available adapter updates as popup and removes it again is in [Example scripts](exampleScripts#2-adapter-updates-as-popup).

## 3. The queue

Several messages live side by side and are sorted **ascending by `priority`** — the smallest number comes
first. The panel shows the front one. With **equal priority** the newer one is in front; it
appears at once, and while others are waiting an unlabelled left button reads *Next*.

| Priority 40, shown first | After the left button: priority 60 |
|---|---|
| ![First message with three buttons](../Pictures/pageNotify/popupNotify-05-warteschlange-erste.png) | ![Second message with the same buttons](../Pictures/pageNotify/popupNotify-06-warteschlange-naechste.png) |

> **At most ten popups** are kept per panel; anything beyond that is dropped. Broken JSON (a string
> via `sendTo`) shows nothing on the panel; the log has the error `setPopupNotification: Invalid data format`.

## 4. The three buttons, the X and the feedback states

The three buttons are **answer buttons**: label and colour come from `buttonLeft`, `buttonMid`,
`buttonRight` and `colorButton…`; a button without a label is not shown. **Which colour a button gets without
an entry depends on the way:** over `sendTo` a colour that is not named stays open and the defaults apply –
left **yellow**, middle **red**, right **green**. Over the datapoints the three `colorButton…` hold **white**
and are always sent along – there every button and the headline are white ([picture](../Pictures/pageNotify/popupNotify-02-datenpunkte-weiss.png)) until you change the datapoints. What a press does is fixed – and different for each button:

| Button | Queue | Afterwards |
|---|---|---|
| **left** | An `acknowledge` message moves **to the end** of the queue ("later again"); an `information` message is done – with `global` on the other panels as well. | The popup shows the next message; if none is left it returns to the previous page. If more than one message is waiting and the field is empty, the adapter labels the button *Next* by itself. |
| **middle** | The message is done – but **only on this panel**; a `global` message stays on the other panels. | The popup closes and returns to the previous page, even if further messages are waiting. |
| **right** | The message is done, with `global` on **all** panels. With `type: 'acknowledge'` and no label of its own it reads **`ok`**. | The popup shows the next message; if none is left it returns to the previous page. |
| **X** | An `information` message is done; an `acknowledge` message stays in the queue and, with `alwaysOn`, comes back by itself after **five minutes**. | Closes the popup only on the panel where it was pressed. |

There is no "clear all" button – a script does that through the fields above: leaving `id` empty and triggering
`activate` empties the whole queue, `priority` ≤ 0 takes the message with this `id` out, ≤ −100 all whose
`id` starts like that (via `sendTo` `{ id: 'test3', priority: -1 }` is enough).

What was pressed ends up in states – **not** below `cmd`:

- per panel, always: `…panels.<panel>.pagePopup.id` gets the `id` of the message, and `.buttonLeft`,
  `.buttonMid` or `.buttonRight` – depending on the button – the `id` as well.
- for all panels together, **only with `global`**: `nspanel-lovelace-ui.<instance>.pagePopup.id` gets
  `<panel>.<id>` (with the name of the panel where it was pressed), `.buttonLeft`/`.buttonMid`/`.buttonRight`
  the plain `id`.

> Up to and including 2.2.0 the **left** button wrote the value with the panel name in front into the local
> state and did not write the global one at all. Since the version after it behaves like the other two – a
> script that tested for "ends with my id" keeps working; one that read the panel name from the local value has
> to switch to the global state.

## 5. How it looks on the panel

- **Line breaks.** From a script (`sendTo`, `setState`) you write `\n` into the text. Typed in the object browser,
  `\n` is stored as two characters – write `/r/n` there. Without your own line breaks the panel wraps by character,
  also within a word ([picture](../Pictures/pageNotify/popupNotify-04-datenpunkte-text.png)); the web panel wraps at
  word borders.
- **Long text scrolls.** If the text has more lines than `textSize` shows, the panel moves it on line by line (after
  3 seconds, then one line every 1.5 seconds) and then starts again from the top. Only lines separated by `\n`
  count: a single long line is cut off at the bottom – so split long texts with `\n`.
- **Only an empty icon field stays empty.** An unknown name is passed on to the panel unchanged; the log only gets a *debug* entry.
- **A tilde becomes a hyphen.** `~` separates the fields in the message to the panel, so the adapter replaces it
  with `-` in **every** field – in the headline, the text and the button labels alike.
- **The popup wakes the display** from the screensaver, even at standby brightness 0, and is lit with the active
  brightness. If the active brightness itself is 0, it stays dark. (A [headline](Screensaver-Notify), by contrast,
  does not wake the display.)

### How long it stays

| Message | Behaviour |
|---|---|
| `alwaysOn` missing or `true` | Stays lit until someone presses a button or the X or a script removes it. |
| `information`, `alwaysOn: false` | Closes after the screensaver timeout and is done. |
| `acknowledge`, `alwaysOn: false` | Closes after the screensaver timeout but stays unacknowledged in the queue. It does not come back by itself. |
| `acknowledge`, `alwaysOn: true`, closed with the X | Stays in the queue and comes back after five minutes. |

Leaving the screensaver by touch shows the front message still waiting.

## 6. Big icon (from TFT 6.2.0)

For messages you want to recognise from across the room – toilet occupied, severe weather, washing machine done:
with **`largeIcon: true`** the panel shows the message as a big icon with one line of text below it (two with `textSize 0`, more on US portrait), plus the X
and up to two buttons as vertical columns on the left and right; on US portrait they sit side by side along the bottom edge. There is no new interface – it is the fields of
way 1 and way 2 plus `largeIcon`. **Without `largeIcon` everything stays as before**: `icon` is then the small icon
to the left of the text.

| Severe weather with two buttons | Occupied, no buttons | Long text in one line | 24 px in two lines |
|---|---|---|---|
| ![Big orange thunderstorm icon, a grey button with an alarm clock (later) on the left, a green button with a tick (dismiss) on the right, "Unwetterwarnung" below](../Pictures/pageNotify/popupNotify3-01-unwetter.png) | ![Red prohibition sign without buttons, "WC besetzt" below](../Pictures/pageNotify/popupNotify3-02-besetzt.png) | ![Washing machine with an alert sign and one button on the right, "Waschmaschine: Störung" below across the full width](../Pictures/pageNotify/popupNotify3-03-waschmaschine.png) | ![With textSize 0 the text is smaller and in two lines](../Pictures/pageNotify/popupNotify3-04-zweizeilig-24px.png) |

It needs a panel with **TFT 6.2.0 or newer** or a web panel. A panel with an older TFT shows the same message the
classic way.

| Field | Meaning |
|---|---|
| **`largeIcon`** | `true` switches on the look with the big icon. |
| **`icon`** / **`iconColor`** | The big icon and its colour (default white). The panel only has the icons of the list below; so does a web panel, any other icon only with the instance option **Web panel: allow extensions over the hardware panel** (see [web panel](WebPanel#1-switching-on-and-address)); the option stays greyed out as long as **Enable web panels** is off, and it also applies to the **browser clone** of a hardware panel – that one then shows every icon although the panel itself only has the list below. Without a valid icon the info icon `information-outline` appears. |
| **`iconBlinkColor`** | Second colour: the icon alternates between `iconColor` and this colour every second (from TFT 6.4.0, web panel). Without it the icon stays steady. |
| **`text`** / **`colorText`** | The text. The adapter wraps it at word borders; text that is too long is cut with `...`, it does not page. `\n` or `/r/n` only works where there is room for more than one line, otherwise it becomes a space. After the line break a limit of **199 bytes** applies on top – UTF-8 bytes are counted, not characters, so an umlaut counts twice. Anything beyond that the adapter cuts off silently (no log entry). `headline` is not shown here. The classic popup of section 4 takes up to **500 bytes**. |
| **`textSize`** | `3` (default) = 48 px and `2` (also `1`) = 32 px, **one** line each; `0` = 24 px in **two** lines. `4`, `5` and `8` count as `3`. The upright us-p shows more lines. |
| **`buttonLeftIcon`** / **`colorButtonLeft`** | Left button: icon and background colour. Acts like the left button of section 4 – **"No / Next"**: feedback in `.buttonLeft`, an `acknowledge` message is **not** acknowledged. Fitting: `close-thick` or `alarm-snooze`. |
| **`buttonRightIcon`** / **`colorButtonRight`** | Right button: icon and background colour. Acts like the right button of section 4 – **"Yes / OK"**: feedback in `.buttonRight`, the message is acknowledged. Fitting: `check-bold`. |

Without a button icon a button follows the labels of section 4: if `buttonLeft` has a text, the left button shows
`close-thick`; if `buttonRight` has one (with `acknowledge` automatically `ok`), the right one shows `check-bold`. If
more messages are waiting, the left button shows `arrow-right-bold` ("next"). Otherwise the button is left out.
The other way round the **icon alone** is enough: a `buttonLeftIcon` or `buttonRightIcon` that is set creates the
button without any label – unlike the classic popup, where a button without text stays invisible.
Button icons that fit: OK `check-bold`, confirm `check-circle-outline`, later `alarm-snooze`, open `door-open` or
`lock-open-variant-outline`, decline `close-thick`.

> **Tick on the right.** The buttons keep their role from section 4, whatever icon they show: the **left** one is
> "No / Next" – it writes the `id` to `.buttonLeft`, and an `acknowledge` message is **not** acknowledged but put at
> the end of the queue; if it is the only one, it reappears at once. The **right** one is "Yes / OK" – it writes to
> `.buttonRight` and acknowledges the message. So a tick (`check-bold`) belongs on the right; on the left
> `close-thick` or `alarm-snooze` fit. The default icons are already arranged this way.

```javascript
sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
    id: 'storm',
    headline: 'Storm',                 // for panels with an older TFT
    text: 'Severe weather warning',
    largeIcon: true,
    icon: 'weather-lightning-rainy',
    iconColor: '#ff8000',
    buttonLeftIcon: 'alarm-snooze',     // left: remind me later
    colorButtonLeft: '#304850',
    buttonRightIcon: 'check-bold',      // right: acknowledge
    colorButtonRight: '#208020',
    type: 'acknowledge',
});
```

Blinking icon – red and white, changing every second:

```javascript
sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
    id: 'smoke',
    text: 'Smoke alarm kitchen',
    largeIcon: true,
    icon: 'smoke-detector-alert',
    iconColor: '#ff0000',
    iconBlinkColor: '#ffffff',
    type: 'acknowledge',
});
```

The panel has these big icons (names of the Material Design Icons):
`alert`, `information-outline`, `doorbell`, `package-variant-closed`, `mailbox-up`, `phone-ring`,
`shield-alert`, `alarm-light`, `window-open-variant`, `window-open-hinged-variant`, `window-shutter-alert`,
`door-open`, `garage-open`, `ev-station`, `power-socket-de`, `battery-alert-variant-outline`, `calendar`,
`calendar-alert`, `calendar-clock`, `bell-ring`, `trash-can`, `wifi-off`, `web-off`, `cloud-off-outline`,
`lan-disconnect`, `cancel`, `toilet`, `door-closed-lock`, `weather-rainy`, `weather-lightning`,
`weather-lightning-rainy`, `weather-hail`, `weather-pouring`, `weather-snowy-heavy`, `weather-windy`,
`weather-tornado`, `home-alert`, `subway-alert-variant`, `home-flood`, `snowflake-alert`, `sun-thermometer`,
`weather-fog`, `washing-machine`, `tumble-dryer`, `dishwasher`, `washing-machine-alert`, `tumble-dryer-alert`,
`dishwasher-alert`, `fridge-alert`, `water-boiler-alert`, `robot-vacuum-alert`, `radiator-off`, `water-alert`,
`smoke-detector-alert`, `fire-alert`

These icons only come with TFT 6.3.0 (together with the device page); on an older TFT the icon stays
empty:
`garage-variant`, `garage-open-variant`, `chevron-triple-up`, `chevron-triple-down`, `chevron-triple-left`,
`chevron-triple-right`, `school`, `gate-open`, `door-sliding-open`, `lock-open-alert`, `car-door`,
`garage-alert-variant`, `gate-alert`, `key-alert`, `molecule-co2`, `thermometer-alert`, `heat-wave`, `fan-alert`,
`flash-alert`, `car-battery`, `battery-charging-high`, `motion-sensor`, `cctv`, `lightbulb-alert`, `leak`,
`water-pump-off`, `pill`, `pill-multiple`, `medication`, `bus-school`, `stove`, `pot-steam`, `trash-can-outline`

The [icon overview](symbolOverview#large-notification-popupnotify3) in the admin shows exactly these icons with the
button **Large notification (popupNotify3)**.

## 7. Fonts (textSize)

`textSize` selects the font of the message text. Allowed are `0`–`5` and `8`; `6` and `7` are internal fonts of the
HMI and, like any invalid value, count as `3`. The lines apply to the classic popup and to the
[big icon](#6-big-icon-from-tft-620).

| Value | Font | Icons | Character set | Typical use | Lines classic | Lines big icon (landscape; portrait) |
|---|---|---|---|---|---|---|
| `0` | 24 px | no | large: Latin, Greek, Cyrillic, some CJK | long messages | 7 (web-p 20) | 2 (4) |
| `1` | 32 px | yes | Latin-1 (no `€`) + icons | text with embedded icons | 5 (web-p 15) | 1 (3), like `2` |
| `2` | 32 px | no | like `0` | medium-length messages | 5 (web-p 15) | 1 (3) |
| `3` | 48 px (default) | yes | Latin-1 (no `€`) + icons | short messages | 4 (web-p 10) | 1 (2) |
| `4` | 80 px bold | yes | Latin-1 (no `€`) + icons | one or two words | 2 (web-p 6) | 1 (2), like `3` |
| `5` | 128 px bold | no | ASCII only (no umlauts) | number or abbreviation | 1 (web-p 3) | 1 (2), like `3` |
| `8` | 96 px bold | no | ASCII only, built as a clock font | time, number | 1 (web-p 3) | 1 (2), like `3` |

- **Models:** fonts `1`, `3`, `4`, `5` and `8` are the same on all panels. `0` and `2` differ: the us-l has many
  more Chinese characters (kana and hangul are missing on all models), the us-p lacks e.g. the currency signs (`€`). The web panels draw with
  browser fonts and therefore show almost everything.
- **Missing characters do not appear.** If the font does not have a character, the panel silently leaves it out –
  without a gap. Example: `Größe` with `5` becomes `Gre`.
- **Icons in the text** (characters from the icon range) are shown only by `1`, `3` and `4`.

## 8. Icons in the texts (`${icon:name}`)

**Headline**, **text** and the **button texts** (`buttonLeft`, `buttonMid`, `buttonRight`) may contain `${icon:name}` – on both ways (states and `sendTo`). The adapter replaces the expression **once, when the notification is set**, by the icon, e.g. `headline: 'Front door ${icon:doorbell}'`. The names are listed in the [icon overview](symbolOverview). An unknown name stays as text. The field `icon` takes only the name as before (without `${…}`).

**`${icon:…}` in a script:** In normal quotes (`'…'` or `"…"`) the expression is written as it is, e.g. `headline: 'Front door ${icon:doorbell}'`. In a template literal (backticks) JavaScript evaluates `${…}` itself – there escape the `$` with a backslash: `` headline: `Front door \${icon:doorbell} – ${time}` `` (JavaScript inserts `${time}`, `\${icon:doorbell}` stays for the adapter).

Whether an icon shows depends on the **font of the field** – only the fonts `1`, `3` and `4` draw icons:

| Field | Font |
|---|---|
| Headline | EU, us-p: without icons; us-l: with icons. Free choice with `headlineFont` (see below). |
| Buttons | EU, us-p: without icons; us-l: with icons. |
| Text | by `textSize`, see [Fonts](#7-fonts-textsize). **Without `textSize`** (only possible by `sendTo`) it is the small font `0` – **without icons**. The state `textSize` is `3` by default (with icons). |
| Big icon | Icons in the text only without `textSize` or with `textSize` `3` or higher; `0`, `1` and `2` show no icons. This page shows no headline. |

The web panels follow EU (landscape) or us-p (portrait).

**Font without icons → the icon is removed.** The expression then disappears from the field without replacement, and the log gets a **warning** with panel, notification, field and icon name. An icon character inserted directly (without `${…}`) is left unchanged.

**Font of the headline (`headlineFont`):** state `cmd.pagePopup.headlineFont` or field `headlineFont` of `sendTo`:

| Value | Effect |
|---|---|
| empty / `0` | Standard – the headline has the font of the model (see table), nothing extra is sent. |
| `1` | **Icons** – Latin-1 only: umlauts yes, but no `€`, no Cyrillic, no Polish letters. |
| `2` | **All characters** – also Cyrillic and Polish, `€` except on us-p; without icons. |

This needs a **TFT 6.4.0 or newer**: the adapter appends `¬1` or `¬2` to the headline (and cuts it to at most 39 bytes for that); an older TFT shows these characters visibly. The same choice exists for the page headlines in the admin, see [Headline: icons and font](PageConfig#headline-icons-and-font).

## 9. Signal (Sonoff NSKnob only)

With **`signal: true`** the message fills the whole display of a Sonoff NSKnob with one colour, blinking if wanted. There
is no text, no button and no time limit: **a short press is the OK** and acts like the right button of section 4 (feedback
in `.buttonRight`, the message is acknowledged). A long press closes it without an answer. Turning does nothing. The brightness is 90 % meanwhile, afterwards the
configured one applies again.

| Field | Meaning |
|---|---|
| **`signal`** | `true` switches on this look. It goes before `largeIcon`. |
| **`blink`** | `true` = changes every second. Without it the background stays in `color1`. |
| **`color1`** | Colour of the background, default red. |
| **`color2`** | With an icon: colour of the icon, the background changes between `color1` and black. Without an icon: second colour of the background. The default is black; a black icon is only seen on `color1`. |
| **`icon`** | Big icon in the middle, any MDI icon. Empty = no icon. An unknown name shows `information-outline`. |

```javascript
sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
    id: 'water',
    signal: true,
    blink: true,
    color1: '#ff0000',
    color2: '#ffffff',
    icon: 'water-alert',
    headline: 'Water',                 // for all other panels
    text: 'Leak in the basement',
});
```

All other panels do not have this page. They ignore the four fields `signal`, `blink`, `color1` and `color2` and show the
message as usual – fill in `headline` and `text` for them, otherwise they show *Missing Headline* / *Missing Text*. Or send
the message only to the knob with `panel`. `signal` keeps its value as a state: set it back to `false` for a normal message
afterwards.

## Pitfalls

**A waiting message can hide new ones.** An `acknowledge` message closed with the X or run out keeps waiting. If a
message with a **larger** priority number arrives now, it ends up behind it and **does not appear** – not from standby
either (debug log: `not first in queue`). Only touching the screensaver brings the front one back, the new one follows
after it. Acknowledging with **OK** avoids this: the message is gone and the next one
appears. A message with an equal or smaller number always appears at once. ![Dimmed screensaver: the new message was not shown](../Pictures/pageNotify/popupNotify-08-standby-verdeckt.png)

**Without an `id` through the states nothing visible happens.** An empty `id` deletes all popups, see
[way 1](#1-way-1-the-states).

**No big icon without `largeIcon`.** An `icon` on its own stays the small icon to the left of the text – existing
scripts keep working unchanged.

**Older TFT: classic look.** If the panel has no TFT 6.2.0, it shows the message the classic way despite
`largeIcon`. The adapter writes a warning to the log once.

**Without a valid icon the info icon appears.** If `icon` is missing, the name is unknown or the icon is not in the
list of section 6, the panel shows `information-outline` and the adapter warns once in the log. An unknown button
icon is reported as well and replaced by the default icon; if the button has no default icon, it stays away.

**With the big icon, headline and middle button are missing.** `headline` and `buttonMid` are not shown there.
If you also serve older panels, fill in `headline` anyway.

**The tick belongs on the right button.** Left is "No / Next": an `acknowledge` message is not acknowledged there but
put at the end of the queue – if it is the only one, it is back at once. Put the tick on the left and you get a popup
that seemingly cannot be dismissed. Only the right button acknowledges.
