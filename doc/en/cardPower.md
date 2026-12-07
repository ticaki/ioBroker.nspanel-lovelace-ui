# Power page – configuration in the admin

The power page shows a house in the middle and up to **six energy flows** around it — photovoltaics, grid, battery, heat pump, wallbox. Every flow has an icon, a value and an **animation** whose speed follows the power. The centre is the virtual distribution box: all flows meet there, and above and below the house icon sits one value of its own each.

You create it in the **Page configuration** tab, page type **Power**. Several power pages are possible, and which panel a page appears on is set by the navigation assignment in the same tab — no configuration script is needed for that. Pages coming from the former table *Page Power* or from a script only reach this tab through the [Migration](Migration).

Contents:
- [Creating the page](#1-creating-the-page)
- [The grid: six tiles around the house](#2-the-grid-six-tiles-around-the-house)
- [Setting up a flow](#3-setting-up-a-flow)
- [Colour by value: the colour scale](#4-colour-by-value-the-colour-scale)
- [Speed and flow direction](#5-speed-and-flow-direction)
- [The two house values](#6-the-two-house-values)
- [The internal sum](#7-the-internal-sum)
- [What reaches the panel](#8-what-reaches-the-panel)
- [Panel assignment and navigation](#9-panel-assignment-and-navigation)
- [Pitfalls](#pitfalls)

## 1. Creating the page

1. Open the instance settings → tab **Page configuration**.
2. On the left pick the page type **Power**, enter a name, press **+**.
3. The page appears in the list and the editor opens on the right.

**Unique ID** above the grid is the page name; the field is read-only, the name is fixed once the page exists. **Headline** is the header line on the panel — creating the page fills in the page name, and an empty field shows the page name again on the panel.

> As with every card type the fields of the main form are locked while the instance is not running — without an explanation. For the three dialogs of this page that is only partly true, see [section 3](#3-setting-up-a-flow).

> If the page comes from the old table *Page Power* and has no navigation in the admin yet, a yellow box sits above the grid: *Migrated from the old table „Page Power": this page still gets its navigation from the script (page „…"). This is deprecated - assign a navigation here and remove the page from the script.* What is behind it is described under [Migration](Migration).

## 2. The grid: six tiles around the house

<img alt="The grid: six tiles around the house" src="../Pictures/pagePower/poweradmin-01-raster.png" width="100%"/>

The editor shows the card as a **three-by-three grid**: three tiles on the left, three on the right, in the middle at the top **Home top**, in the centre the house icon and below it **Home bottom**.

| Action | Effect |
|---|---|
| **Clicking one of the six tiles** | opens the dialog *Edit power slot: Power `n`*. |
| **Clicking Home top / Home bottom** | opens *Edit Home top* or *Edit Home bottom*. |
| **Dragging one tile onto another** | **swaps** the two contents. That way the flows can be rearranged without entering them again. |
| **Bin icon** | clears the tile. The button is grey while the tile is empty. |

An empty tile shows *(empty - click to configure)*, an occupied one shows the display name and the ID of the state below it. **There are always exactly six tiles** — no more, no fewer. Unused ones stay empty.

> Dragging only works with a pointing device and only while the instance is running; only the six tiles are swapped, not the two house fields.

> **The house icon itself cannot be configured.** The adapter always puts the icon `home` there, in white. A name next to the house is not possible: the field for it exists in the data model but is never filled, and the interface does not even offer it.

## 3. Setting up a flow

<img alt="Dialog of a power slot" src="../Pictures/pagePower/poweradmin-02-slot.png" width="100%"/>

In the *Edit power slot* dialog:

| Field | Effect |
|---|---|
| **Flow: line with animation** / **Icon and value only** | What the tile shows. *Flow* is the picture as before: icon, name, value and the line with the running dot. *Icon and value only* shows icon and value alone — for numbers that are no power, such as the daily energy in kWh or the state of charge in %. No line, no dot, no name; the section *Speed scale* disappears, and the tile **never** counts in the [internal sum](#7-the-internal-sum). Switching to *Icon and value only* clears the checkbox *Adjust the unit automatically*. |
| **Entity headline** | The label above the flow display, for example the name of the consumer. Left empty, there is **no** text on the panel; the tile in the editor then shows "Power" with its number instead. |
| **Icon** | The icon of the flow, from the icon list. The search suggests variants. |
| **Icon for a negative value** | A second icon shown as soon as the measurement is negative — *battery charging* against *battery discharging*, for instance. Empty = the same icon. |
| **Power data point** | The measurement. The picker only shows states of type number. **Without it the tile stays empty on the panel** — no warning is given. |
| **Decimal places** | 0, 1 or 2. |
| **Unit** | With *Adjust the unit automatically*: the unit the value has **in the state** — W, kW or MW, the adapter scales up or down to the fitting step by itself. Without the checkbox: a free text field whose content is appended to the value unchanged (`kWh`, `%`, `m³`). |
| **Adjust the unit automatically** | The automatic step W → kW → MW with six characters at most (see [section 8](#8-what-reaches-the-panel)). Off = the adapter formats the raw value with the decimal places and the typed unit, like the house values. **For every unit that is no power the checkbox has to be off**: the automatic step reads the first character of the unit as an SI prefix — `kWh` happens to work, `500 Pa` would become `500000 Ta`, `90 min` would become `0 in`. |
| **Color Settings** | Opens the colour dialog of the page items: colours for positive and negative values and the colour scale, see [section 4](#4-colour-by-value-the-colour-scale). Below it the dialog shows what applies right now. |

The same state feeds **value, colour and animation** at once.

<img alt="Power page with four flow tiles and two tiles in the mode Icon and value only: bottom left the grid in percent, bottom right the daily energy of the house in kWh — no line, dot or name, the value on the level of the icon (web panel)" src="../Pictures/pagePower/pagePower-wertkacheln.png" width="100%"/>

> ⚠️ **The unit describes the state, it is not a target unit.** The adapter reads it as the unit of the raw value and converts to the base unit: with **kW** it multiplies the value by 1000, with **MW** by a million. So for a state that delivers watts, **W** belongs here — with **kW** the panel shows values a factor of 1000 too high.

> **The unit chosen in the dialog applies.** A unit on the state (`common.unit`) is not read at runtime. It comes into play exactly once, namely when taking the page over from the old table (see [Migration](Migration)) — after that it sits as a value in the field. If the page comes from there and carries a unit other than W, kW or MW (kWh, for instance), the picker adds that unit as a fourth entry. Once it is deselected, it is gone from the list.

> **Generation and consumption are not configured**, they follow from the **sign** of the measurement and the checkbox *Reverse flow direction*. The convention is: generators flow **towards the house**, consumers **away from it**. That sentence appears nowhere in the interface — yet it is the key to a coherent display.

> The three dialogs of this page only have **close**, no cancel: every entry takes effect on the page immediately. And unlike the main form, the fields stay usable **even with a stopped instance** — with the exception of *Power data point* and *Icon*, which both need a running instance.

## 4. Colour by value: the colour scale

<img alt="Colour scale: the fields appear only with the checkbox" src="../Pictures/pagePower/poweradmin-03-farbskala.png" width="100%"/>

The button **Color Settings** opens the same colour dialog the page items of the other cards use — with every option of a page item. Below it the slot dialog shows what applies right now: the two colours and, when switched on, the scale with its mode and limits.

| Field | Effect |
|---|---|
| **Color Max** | The colour of the icon for a **positive** measurement — and with a scale the colour of its **upper** end. |
| **Color Min** | The colour for a **negative** measurement — and with a scale the colour of its **lower** end. Empty = like *Color Max*. |
| **Enable Color Settings** | Switches the colour scale on. Without a scale only the two fixed colours apply; the switch point is zero. |
| **Min Value** / **Max Value** | The ends of the scale, in the raw value of the state. |
| **Best Value** | The value that counts as "good". Empty = no best value. |
| **Color Best** | An own colour for the best value (only in the modes *Mixed*, *Hue* and *CIE*). |
| **Color Mode** | *Mixed* (RGB), *Hue* (HSV) and *CIE* run from *Color Min* to *Color Max*. *Tri-Gradient* is the fixed gradient red–yellow–green, *Quad-Gradient* red–yellow–green–blue — both ignore the own colours; the *anchored* variants put yellow or green on the best value. |
| **Logarithmic Scaling** | Linear, or log10 towards the min or max end — for values with a wide span. |

Pages created before this version show their previous scale in the dialog as *Tri-Gradient* with the three known limits. Nothing changes on the panel until something is changed.

The three usual settings in the mode *Tri-Gradient* (green on the best value, red at both ends):

- **Example 1 — 0 W green, 100 W red:** min value `0`, max value `100`, best value `0`.
- **Example 2 — 0 W red, 100 W green:** min value `0`, max value `100`, best value `100`.
- **Example 3 — −50 W red, 0 W green, 100 W red:** min value `-50`, max value `100`, best value `0`.

> **The limits apply to the raw value of the state**, not to the step shown. For a state in watts, `10000` is therefore 10 kW.

> **A measurement outside the span silently widens it.** If the value is below the minimum or above the maximum, the adapter computes with the measurement as the new end — so the colour does not "stick" at red, the gradient is stretched instead.

> The fields accept **any** number. If the max value is below the min value, the adapter swaps the two limits and **reverses the gradient** — then the *best value* gets red.

> **The two colours stay stored**, even while a gradient mode ignores them. Switch the scale off later or change the mode and they are back. With **no** *Color Max* set and the scale off, the panel draws the icon **white**.

> **Check pages coming from the old table:** there the fixed colour was only taken over when the checkbox for the colour scale was explicitly off. Rows whose checkbox was never touched arrive **without** a colour and the icon is white. The colour scale itself only counts as taken over when the checkbox was set **and** all three limits were numbers. So after a [Migration](Migration), go through the six tiles once.

## 5. Speed and flow direction

The **Speed scale** section controls the animation — it runs faster the greater the power.

| Field | Effect |
|---|---|
| **Minimum power** | The power from which the dot starts to move. Default 0. Both limits count with their **amount**: a pair of −4000 … 4000 for a battery is the same as 0 … 4000. |
| **Maximum power** | The power at which the animation runs at **100 %**, that is fastest. Default 10000. In between the speed grows evenly with the amount of the power. |
| **Reverse flow direction** | Reverses the direction of travel — for flows whose state carries the sign the other way round. |

**At zero the dot always stands still**, whatever the two limits are. The direction of travel comes from the **sign** alone: a negative measurement makes the dot run the other way, and the checkbox *Reverse flow direction* reverses both.

The sign is a **direction on the screen**, not a flow towards the house: a positive value moves the dot to the left in landscape and upwards in portrait — away from the house for the three tiles on the left, towards it for the three on the right.

> In the mode **Icon and value only** this section does not exist: no line, no dot, no direction. The stored limits are kept and apply again as soon as the tile is set back to *Flow*.

> **Above the *Maximum power* the adapter keeps computing**, but limits the value to the **±120** the display understands. Below the minimum power the dot stands still instead of running backwards. Both limits apply to the **raw value** of the state.

## 6. The two house values

Above and below the house icon sits one value each, configured through the tiles **Home top** and **Home bottom**. Both dialogs only know **Data point for Power Home top** or **Home bottom**, **Decimal places** and **Unit** — no icon, no name, no colour, no animation.

The **Unit** is a free text field here: `W`, `kWh`, `%`, `€` — whatever the state holds is appended unchanged. The only exception is **Home bottom** with the [internal sum](#7-the-internal-sum) switched on: there the choice stays W, kW or MW, because the sum adds bare power values.

Common practice: at the top the current consumption of the house, at the bottom the balance or the feed-in.

> ⚠️ **The house values neither convert nor shorten.** Unlike the six tiles they get no automatic unit step and no space check: the adapter formats the raw value with the configured decimal places and appends the chosen unit unchanged. So the unit has to match what is in the state here — 1234.5 W does **not** become 1.2 kW here but `1234,5 W`.

> A side effect of the same computation: the house values write a decimal **comma** (`1234,5 W`), the six tiles a decimal **point** (`1.2 kW`).

## 7. The internal sum

Instead of a state of its own, **Home bottom** can show a sum of the six flows. Tick **Use internal sum (Home bottom)** for that; the field for the state disappears and the multiple selection **Slots that contribute to the sum** with the entries **Power 1** to **Power 6** appears instead.

<img alt="Home bottom dialog with the internal sum switched on and the multiple selection of the tiles" src="../Pictures/cardPower/cardpower-04-haus-unten.png" width="100%"/>

The selected tiles are **added up**, the remaining ones count as zero. Nothing is negated: the selection only decides which tiles enter the sum at all.

> **An empty selection means "all six".** If you tick the box and select nothing, the adapter sums up **all** tiles. So the checkbox immediately delivers a result nobody selected.

> **The sum adds raw values.** It converts no units: a tile in kW and one in W are added as bare numbers. *Reverse flow direction* has no effect on the sum either — the checkbox only turns the animation around, not the sign of the summand. If you need a balance whose parts have different signs, you have to model that in the state itself.

## 8. What reaches the panel

The card has a fixed layout: headline, house icon with two values, six flows with icon, name, value and animation. It refreshes at most every two seconds.

<img alt="House with the two values" src="../Pictures/pagePower/pagePowerHome.png" width="100%"/>

> **Six characters are available for the value of a tile.** If the space is not enough, the adapter scales up to the next larger unit by itself — or down for very small values — and **cuts the decimal places if need be**. The *Decimal places* setting is therefore a wish, not a promise: `1234.5 W` will rather become `1.2 kW`. This applies **only to the six tiles with the automatic unit switched on**, not to the house values (see [section 6](#6-the-two-house-values)) and not to tiles whose *Adjust the unit automatically* is off — there the value arrives as it was formatted and overflows when it is too long.

> **Nothing on the card can be operated.** The power page has no page items and no popups; only the navigation arrows of the panel can be tapped.

## 9. Panel assignment and navigation

Panel, navigation targets, *Start page*, *Hidden* and *Screensaver behavior* live in the right-hand column, described under [PageConfig – Overview](PageConfig#panel-assignment-and-navigation).

The **Documentation** link at the bottom left of the tab builds its address from the **selected page type** — with **Power** it leads to this page. With the filter on *All* or *Main pages* it follows the card type of the selected entry.

If a page that still comes from a script is to be managed here, the way leads through the [Migration](Migration). That page also holds the rules for pages taken over from the old table *Page Power*, and why the adapter keeps warning as long as the navigation still comes from the script.

## Pitfalls

- **The unit describes the state, not the display.** **kW** on a watt state delivers values a factor of 1000 too high. The step of the display is chosen by the adapter itself.
- **`common.unit` on the state is ignored at runtime.** Only the choice in the dialog counts; the unit of the object was used once, during the [Migration](Migration).
- **Tri- and quad-gradient ignore the own colours.** Green sits on the *best value*, red on **both** ends. For own colours take *Mixed*, *Hue* or *CIE*; if you only want a rise from red to green, set the *best value* to the maximum (example 2).
- **Best value and max value on the same value are allowed but delicate.** If the measurement hits that value exactly, the adapter computes a division by zero and the colour is undefined for that cycle. A small gap between the two fields avoids it.
- **All limits for colour and speed apply to the raw value** of the state, not to the unit the panel shows.
- **Two positive limits are a dead band.** With a *Minimum power* above 0 the dot stands still for every amount below it — wanted for flows that should only be shown from a minimum power on.
- **Without *Color Max* and without the colour scale the icon is white.** On pages from the old table that is the normal case when the checkbox for the colour scale was never touched there.
- **A measurement outside the colour scale stretches it** instead of sticking at the end — the colours then shift for all other values too.
- **An energy or percentage tile in the mode *Flow* runs at full speed.** The speed scale works with the raw value; 5836 kWh are above any sensible *Maximum power*, so the dot runs at 100 % all the time. Such tiles belong on *Icon and value only*.
- **The automatic unit understands power only.** It reads the first character of the unit as an SI prefix — every unit starting with f, p, n, µ, m, k, M, G, T or P is converted and mangled (`Pa`, `min`, `m³`). For everything but W/kW/MW switch *Adjust the unit automatically* off.
- **The house values neither shorten nor convert.** A value that is too long overflows there, and a wrong unit goes unnoticed because nobody checks it.
- **The unit of the house values must not contain a space.** Panel and web panel split number and unit at the space — `kW h` would show as `kW` on the panel. The dialog therefore removes spaces while typing. On the portrait panel (us-p) the unit field is only 35 pixels wide; `kWh` wraps onto two lines there.
- **The internal sum checkbox without a selection sums all six tiles.**
- **The internal sum adds bare numbers** — mixed units and *Reverse flow direction* are not taken into account.
- **Without a state a tile stays empty on the panel**, without a hint in the admin.
- **The dialogs know no cancel.** Every entry takes effect immediately; only *Power data point* and *Icon* need a running instance, everything else can be changed with a stopped instance too.
- **Dragging the tiles needs a running instance** and a pointing device; the two house fields cannot be swapped.
