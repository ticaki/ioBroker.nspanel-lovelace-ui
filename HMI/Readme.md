# NSPanel Lovelace UI

The HMI Project of this project is only used to display stuff, navigation ist mostly up to the backend. This allows to be way more flexible.

Messages to the Panel can be send through the Command `CustomSend`, which is implemented in the berry driver.
You can issue this command through MQTT by sending messages to the `cmnd/XXX/CustomSend` Topic.
Messages from the Panel are send to the `tele/XXX/RESULT` Topic, encoded in json `{"CustomRecv":"message_from_screen"}`


## Message size limits

Measured 2026-11-08 (emulator, test HMI):

- **To the display:** the Nextion receive buffer holds 1023 bytes. A frame adds 6 bytes (`55 BB`, length, CRC), so a `CustomSend` payload may be at most **1017 bytes**. Longer payloads stay incomplete in the buffer. Tasmota itself drops MQTT packets above 1200 bytes (payload ≤ 1195 − topic length). Several messages sent back to back (e.g. 5 × 300, 2 × 1000 bytes) all arrive.
- **From the display:** payloads up to about 244 bytes arrive in one `CustomRecv`; from about 254 bytes on the berry driver splits the message and characters get lost. Keep events below ~250 bytes.

# Table of contents

  - [Message size limits](#message-size-limits)
  - [Startup](#startup)
    - [Some preperation before we are acually navigating away:](#some-preperation-before-we-are-acually-navigating-away)
    - [Navigate from the startup page to the screensaver, by sending this command to the CustomSend Topic.](#navigate-from-the-startup-page-to-the-screensaver-by-sending-this-command-to-the-customsend-topic)
    - [Exit Screensaver](#exit-screensaver)
  - [Messages to Nextion Display](#messages-to-nextion-display)
    - [General Commands, implemented on all pages](#general-commands-implemented-on-all-pages)
    - [screensaver page](#screensaver-page)
    - [screensaver5 page (Tiles)](#screensaver5-page-tiles)
    - [cardEntities Page](#cardentities-page)
    - [cardGrid Page](#cardgrid-page)
    - [cardMedia](#cardmedia)
    - [cardThermo](#cardthermo)
    - [cardAlarm](#cardalarm)
    - [cardQR](#cardqr)
    - [cardPower](#cardpower)
    - [cardPChart Page](#cardpchart-page)
    - [cardDevice1, cardDevice2, cardDevice3 (device pages)](#carddevice1-carddevice2-carddevice3-device-pages)

## Startup

On startup the panel will send `{"CustomRecv":"event,startup,55,eu,4.6.2"}` every few seconds.

```
event,   #Every message from the screen will start with `event`
startup, #Startup Event
55,      #Current HMI Project Version
eu       #Current HMI Project Model
4.6.2    #Current HMI Release
```

You can answer this message in many different ways, but in general the goal is to navigate way from the startup page. In the following example we will navigate to the screensaver page.

Send the following messages to the CustomSend Topic. (You can also send them on tasmota console for testing)

### Some preperation before we are acually navigating away:

Send this every minute: `time~18:17`
- add Icon or Text with `time~18:17~tTimeAdd` (tTimeAdd used for bell-symbol (Adapter Nofifications))

Send this at least once at midnight: `date~Donnerstag, 25. August 2022`

Send theese message once after receiving the startup event (parameters will be explained later):

`timeout~20` (timeout~numValueInSeconds)

`dimmode~10~100~6371~65535~1` (dimmode~DimBrightness~ActiveBrightness~BackgroundColore~TextColor~SwitchToNewLightPopup)

### Navigate from the startup page to the screensaver, by sending this command to the CustomSend Topic.

`pageType~screensaver` (Standard & Alternate Screensaver)
`pageType~screensaver2` (Advanced Screensaver)
`pageType~screensaver3` (EasyView Screensaver)
`pageType~screensaver5` (Tiles Screensaver, needs a HMI with this page, see [screensaver5 page](#screensaver5-page-tiles))

After sending this command you should already see the time and date.
To also show weather data you have to send them with weatherUpdate, but we will skip this for now.

### Exit Screensaver

Touching the panel on the screensaver will result in this MQTT Message on the result topic:

`event,buttonPress2,screensaver,bExit,1`

You can answer this by sending theese commands to the CustomSend Topic.

`pageType~cardEntities`

`entityUpd~test~~button~navigate.prev~<~65535~~~button~navigate.next~>~65535~~~~light~light.schreibtischlampe~X~17299~Schreibtischlampe~0~text~sensor.server_energy_power~Y~17299~Server ENERGY Power~155 W~shutter~cover.rolladenfenster_cover_1~Z~17299~Fenster Eingang~A|B|C|disable|enable|enable~switch~switch.bad~D~63142~Bad~1`

## Messages to Nextion Display

### General Commands, implemented on all pages

set brightness of screensaver and active-brightness:

`dimmode~0~100~BackgroundColor~TextColor - (screen off)`

`dimmode~100~100~BackgroundColor~TextColor - (screen on with full brightness)`

set current time:

`time~22:26` no Notificatiion
`time~22:26~XYZ` with Notification (Text or Icon)

set current date:

`date~Di 24. Februar`

set screensaver timeout (set time in sec~ max 65):

`timeout~15 - timeout after 15 seconds`

`timeout~0 - disable screensaver` (Dimmode is not working)

change the page type:

`pageType~pageStartup`

`pageType~cardEntities`

`pageType~cardSchedule`

`pageType~cardGrid`

`pageType~cardGrid2`

`pageType~cardGrid3`

`pageType~cardThermo`

`pageType~cardMedia`

`pageType~cardQR`

`pageType~cardAlarm`

`pageType~popupLight~Schreibtischlampe~light.schreibtischlampe`

`pageType~popupNotify`

`pageType~screensaver` or `pageType~screensaver2` or `pageType~screensaver3`

font suffix `¬<font id>` (icon fields and page heading):

An icon field of an item (`type~intName~icon~…`) may end with `¬<font id>`: the icon is shown in that font, the
suffix is removed. From 6.4.0 the same works for the page heading `tHeading` on every page that has one (all card
pages with a heading: `entityUpd` field 1; popupNotify: `entityUpdateDetail` field 2). `¬` is U+00AC, followed by one
digit as the last character, e.g. `entityUpd~Wohnzimmer ¬1~…` shows `Wohnzimmer ` in font 1 (icons exist only in fonts
1, 3 and 4). Without the suffix the heading has the page's own font (EU mostly font 2) - the font is set back with
every heading, so a suffix applies only to the heading that carries it. An older TFT shows the suffix as text.
The heading may be 39 bytes plus the suffix (`tHeading.txt_maxl` 42; 40 before, the buffer of a text object costs `ceil((txt_maxl+2)/4)*4` = 44 bytes either way). `HMI/tools/heading_font_suffix.py`.

### screensaver page (Standard & Alternative)

<table>
<thead>
  <tr>
    <th>Parameter Number</th>
    <th>Category</th>
    <th>Location</th>
    <th>Type</th>
    <th>Field</th>
    <th>Addional Information</th>
  </tr>
</thead>
<tbody>
  <tr>
    <td>0</td>
    <td>instruction</td>
    <td></td>
    <td>instruction</td>
    <td>weatherupdate</td>
    <td></td>
  </tr>
  <tr>
    <td>1</td>
    <td></td>
    <td rowspan="6">Main Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>2</td>
    <td></td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>3</td>
    <td></td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>4</td>
    <td></td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>5</td>
    <td></td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>6</td>
    <td></td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>7</td>
    <td></td>
    <td rowspan="6">First Forecast Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>8</td>
    <td></td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>9</td>
    <td></td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>10</td>
    <td></td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>11</td>
    <td></td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>12</td>
    <td></td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>13</td>
    <td></td>
    <td rowspan="6">Second Forecast Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>14</td>
    <td></td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>15</td>
    <td></td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>16</td>
    <td></td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>17</td>
    <td></td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>18</td>
    <td></td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>19</td>
    <td></td>
    <td rowspan="6">Third Forecast Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>20</td>
    <td></td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>21</td>
    <td></td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>22</td>
    <td></td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>23</td>
    <td></td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>24</td>
    <td></td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>25</td>
    <td></td>
    <td rowspan="6">Fourth Forecast Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>26</td>
    <td></td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>27</td>
    <td></td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>28</td>
    <td></td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>29</td>
    <td></td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>30</td>
    <td></td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>31</td>
    <td></td>
    <td rowspan="6">Alternative Layout Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>32</td>
    <td></td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>33</td>
    <td></td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>34</td>
    <td></td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>35</td>
    <td></td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>36</td>
    <td></td>
    <td>optionalValue</td>
    <td></td>
  </tr>
</tbody>
</table>

`color~background~tTime~timeAMPM~tDate~tMainText~tForecast1~tForecast2~tForecast3~tForecast4~tForecast1Val~tForecast2Val~tForecast3Val~tForecast4Val~bar~tMainTextAlt2~tTimeAdd`

<table>
<thead>
  <tr>
    <th>Parameter Number</th>
    <th>Category</th>
    <th>Location</th>
    <th>Type</th>
    <th>Field</th>
    <th>Addional Information</th>
  </tr>
</thead>
<tbody>
  <tr>
    <td>0</td>
    <td colspan="3">instruction</td>
    <td>color</td>
    <td></td>
  </tr>
  <tr>
    <td>1</td>
    <td></td>
    <td></td>
    <td></td>
    <td>background</td>
    <td></td>
  </tr>
  <tr>
    <td>2</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tTime</td>
    <td></td>
  </tr>
  <tr>
    <td>3</td>
    <td></td>
    <td></td>
    <td></td>
    <td>timeAMPM</td>
    <td></td>
  </tr>
  <tr>
    <td>4</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tDate</td>
    <td></td>
  </tr>
  <tr>
    <td>5</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tMainText</td>
    <td></td>
  </tr>
  <tr>
    <td>6</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tForecast1</td>
    <td></td>
  </tr>
  <tr>
    <td>7</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tForecast2</td>
    <td></td>
  </tr>
  <tr>
    <td>8</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tForecast3</td>
    <td></td>
  </tr>
  <tr>
    <td>9</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tForecast4</td>
    <td></td>
  </tr>
  <tr>
    <td>10</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tForecast1Val</td>
    <td></td>
  </tr>
  <tr>
    <td>11</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tForecast2Val</td>
    <td></td>
  </tr>
  <tr>
    <td>12</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tForecast3Val</td>
    <td></td>
  </tr>
  <tr>
    <td>13</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tForecast4Val</td>
    <td></td>
  </tr>
  <tr>
    <td>14</td>
    <td></td>
    <td></td>
    <td></td>
    <td>bar</td>
    <td></td>
  </tr>
  <tr>
    <td>15</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tMainTextAlt2</td>
    <td></td>
  </tr>
  <tr>
    <td>16</td>
    <td></td>
    <td></td>
    <td></td>
    <td>tTimeAdd</td>
    <td></td>
  </tr>
</tbody>
</table>

`notify~heading~text`

`statusUpdate~icon1~icon1Color~icon2~icon2~icon2color~icon1font~icon2font`

### screensaver5 page (Tiles)

Screensaver in a grid of tiles. The page is part of these project files, the official `nspanel-v6.0.7.HMI` does not have it:

| Panel | File | Page size | Grid |
|---|---|---|---|
| eu | `HMI/nspanel-v6.0.8.screensaver5.HMI` (before: `HMI/nspanel-v6.0.7.screensaver5.HMI`) | 480 x 320, used x 0..449 | 5 columns of 90 px |
| us-l | `HMI/us-l/nspanel-us-l-v6.0.8.screensaver5.HMI` (before: `HMI/us-l/nspanel-us-l-v6.0.7.screensaver5.HMI`) | 480 x 320, used x 15..464 | 5 columns of 90 px |
| us-p | `HMI/us-p/nspanel-us-p-v6.0.8.screensaver5.HMI` (before: `HMI/us-p/nspanel-us-p-v6.0.7.screensaver5.HMI`) | 320 x 480 | 4 columns of 80 px |

6.0.8 differs from 6.0.7 only in the version text and in this: an indicator sends its event once per press, see [screensaver page](#screensaver-page) in the events. On us-l and us-p the indicators of `screensaver2` send this event from 6.0.8 on, before they had no event.

The page `screensaver4` of the official HMI 6.0.7 is an unrelated animation without an entry in the `pageType` switch.

The generators in `HMI/tools` create the files: `screensaver5.py` (eu), `screensaver5_usl.py`, `screensaver5_usp.py`. `indicator_single_press.py` makes 6.0.8 out of their result or a 6.0.7 file, `advanced_indicators_us.py` then adds the indicator events of `screensaver2` to the us-l and us-p files.

Layout from top to bottom:

| eu, us-l | us-p |
|---|---|
| indicators f1..f5 | indicators f1..f4 |
| f6, info icon, time and AM/PM, date, f7 | info icon, time and AM/PM |
| | date |
| | indicators f5..f8 |
| bottom items e1..e5 | bottom items e1..e4 |
| two status bars | two status bars |

An indicator shows its icon only (or icon and value with bit 8 of the mask, see below), the whole tile is the touch area. A bottom item shows name, icon and value.

`weatherUpdate~` has 12 slots of 6 fields, `type~id~icon~color~name~value`. Numbers are the parameter numbers, 0 is the instruction:

| Field | eu, us-l: 5 bottom, 7 indicators | us-p: 4 bottom, 8 indicators |
|---|---|---|
| bottom icon | 3 + 6k, k = 0..4 | 3 + 6k, k = 0..3 |
| bottom icon color | 4 + 6k | 4 + 6k |
| bottom name | 5 + 6k | 5 + 6k |
| bottom value | 6 + 6k | 6 + 6k |
| indicator id | 32 + 6j, j = 0..6 | 26 + 6j, j = 0..7 |
| indicator icon | 33 + 6j | 27 + 6j |
| indicator icon color | 34 + 6j | 28 + 6j |
| indicator value (text layout only) | 36 + 6j | 30 + 6j |
| mask (behind the last slot) | 73 | 73 |

The mask (from 6.2.0, `HMI/tools/indicator_long_press_mask.py`) is a decimal bit mask, empty or missing = 0:

- bits 0..7: bit N-1 = indicator N has a long press (only then the clock blinks and the release sends `buttonPress3`).
- bit 8 (value 256, from 6.4.0, `HMI/tools/screensaver5_indicator_text.py`): text layout of the indicators. Instead of the big icon centred in the tile, the tile shows the icon (field `icon`, with font suffix `¬<font id>` like before, color field `color`) at the top and the **value field** of the slot below it (eu and us-l: icon box 68 px, 24 px text (font 0) top-aligned in a 26 px box below it; us-p: icon box 80 px, 32 px text (font 2) centred in a 32 px box below it; one line, centred, the HMI keeps 14 bytes of the icon field and of the value, the panel clips at the tile width). An empty value is normal, the icon stays at the top. The bit switches the whole view at once (eu, us-l: f1..f5, the top row - f6 and f7 beside the clock always keep the big icon; us-p: all 8), never single indicators. The text takes the color of the bottom values (`color~` 10..13: eu/us-l f<n> like item n, us-p f1..f4 and f5..f8 like item 1..4 of the same column). The whole tile stays the touch area: the icon and text fields forward their touch to the tile (`click f<n>Icon,1/0`), so tap and long press work on every part of it; hidden (without the bit) they take no touch. Without the bit (and on older TFTs, which only test bits 0..7) the indicators look as before. The value field is read only in the text layout.

`color~` like the standard screensaver: 1 background, 2 time, 3 AM/PM, 4 date, 6..9 names of item 1..4, 10..13 values of item 1..4, 16 info icon. On eu and us-l item 5 uses 9 and 13. From 6.4.0 (`HMI/tools/screensaver5_line.py`) field 14 (bar) colors a 2 px separator line above the bottom row like the bar of `screensaver`/`screensaver3` (eu x 10..439, us-l x 25..454, y 214; us-p x 10..309, y 366); it is hidden while a notification is shown.

`statusUpdate~icon1~color1~icon2~color2~...`: only the colors are used, fields 2 and 4 color the two status bars like on `screensaver3`. An empty color makes the bar black.

`time~HH:MM` uses an own font (height 96) with the ASCII characters U+0020 to U+007E like font 5, the timer of the adapter shows `125.5` with it. `time~HH:MM?PM` shows the part behind `?` as AM/PM. `time~HH:MM~icon` shows the info icon left of the time, like on the other screensavers.

`notify~` covers the row of the bottom items.

### cardEntities Page

Structure (Category): `entityUpd~title~[navigation]~[entity_information]`
Example with 4 Entities: 
```
entityUpd~LightTest~button~navigate.prev~<~65535~~~button~navigate.next~>~65535~~~light~light.bed_light~A~17299~Bed Light~0~light~light.ceiling_lights~B~52231~Ceiling Lights~1~switch~switch.ac~C~17299~AC~0~switch~switch.decorative_lights~D~65222~Decorative Lights~1
```

Possible entities on cardEntities/cardGrid:

`~light~light.entityName~1~17299~Light1~0`

`~shutter~cover.entityName~0~17299~Shutter2~iconUp|iconStop|iconDown`

`~delete~~~~~`

`~text~sensor.entityName~3~17299~Temperature~content`

`~button~button.entityName~3~17299~bt-name~bt-text`

`~switch~switch.entityName~4~17299~Switch1~0`

`~number~input_number.entityName~4~17299~Number123~value|min|max`

`~input_sel~input_select.entityName~3~17299~sel-name~sel-text`


<table>
<thead>
  <tr>
    <th>Number</th>
    <th>Category</th>
    <th>Location</th>
    <th>Type</th>
    <th>Field</th>
    <th>Addional Information</th>
  </tr>
</thead>
<tbody>
  <tr>
    <td>0</td>
    <td>instruction</td>
    <td></td>
    <td>instruction</td>
    <td>entityUpd</td>
    <td></td>
  </tr>
  <tr>
    <td>1</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td></td>
  </tr>
  <tr>
    <td>2</td>
    <td rowspan="12">Navigation</td>
    <td rowspan="6">Upper Left Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>3</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>4</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>5</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>6</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>7</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>8</td>
    <td rowspan="6">Upper Right Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>9</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>10</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>11</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>12</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>13</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>14</td>
    <td rowspan="36">Entities</td>
    <td rowspan="6">First Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>15</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>16</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>17</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>18</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>19</td>
    <td colspan="2">optionalValue</td>
  </tr>
  <tr>
    <td>20</td>
    <td rowspan="6">Second Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>21</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>22</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>23</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>24</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>25</td>
    <td colspan="2">optionalValue</td>
  </tr>
  <tr>
    <td>26</td>
    <td rowspan="6">Thrid Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>27</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>28</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>29</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>30</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>31</td>
    <td colspan="2">optionalValue</td>
  </tr>
  <tr>
    <td>32</td>
    <td rowspan="6">Forth Entiry</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>33</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>34</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>35</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>36</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>37</td>
    <td colspan="2">optionalValue</td>
  </tr>
  <tr>
    <td>38</td>
    <td rowspan="6">Fifth Entiy (US Portrait&nbsp;&nbsp;&nbsp;Version)</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>39</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>40</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>41</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>42</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>43</td>
    <td colspan="2">optionalValue</td>
  </tr>
  <tr>
    <td>44</td>
    <td rowspan="6">Sixth Entiy (US Portrait&nbsp;&nbsp;&nbsp;Version)</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>45</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>46</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>47</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>48</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>49</td>
    <td colspan="2">optionalValue</td>
  </tr>
</tbody>
</table>

### cardGrid Page

cardGrid is using the exact same messageformat like cardEntities does. The only difference is, it ignores the information supplied in optionalValue, because it isn't needed for cardGrid.

<table>
<thead>
  <tr>
    <th>Parameter&nbsp;&nbsp;&nbsp;Number</th>
    <th>Category</th>
    <th>Location</th>
    <th>Type</th>
    <th>Field</th>
    <th>Addional Information</th>
  </tr>
</thead>
<tbody>
  <tr>
    <td>0</td>
    <td>instruction</td>
    <td></td>
    <td>instruction</td>
    <td>entityUpd</td>
    <td></td>
  </tr>
  <tr>
    <td>1</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td></td>
  </tr>
  <tr>
    <td>2</td>
    <td rowspan="12">Navigation</td>
    <td rowspan="6">Upper Left Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>3</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>4</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>5</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>6</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>7</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>8</td>
    <td rowspan="6">Upper Right Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>9</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>10</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>11</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>12</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>13</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>14</td>
    <td rowspan="36">Entities</td>
    <td rowspan="6">First Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>15</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>16</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>17</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>18</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>19</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>20</td>
    <td rowspan="6">Second Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>21</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>22</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>23</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>24</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>25</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>26</td>
    <td rowspan="6">Thrid Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>27</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>28</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>29</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>30</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>31</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>32</td>
    <td rowspan="6">Forth Entiry</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>33</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>34</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>35</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>36</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>37</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>38</td>
    <td rowspan="6">Fifth Entiy (US Portrait&nbsp;&nbsp;&nbsp;Version)</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>39</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>40</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>41</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>42</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>43</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>44</td>
    <td rowspan="6">Sixth Entiy (US Portrait&nbsp;&nbsp;&nbsp;Version)</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>45</td>
    <td colspan="2">intNameEntity</td>
  </tr>
  <tr>
    <td>46</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>47</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>48</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>49</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
</tbody>
</table>

### cardMedia

Example without icons in bottom row: `entityUpd~Kitchen~button~navigation.up~U~65535~~~delete~~~~~~media_player.kitchen~I'm a Hurricane~~Wellmess~~100~A~64704~B~media_pl~media_player.kitchen~C~17299~Kitchen~`

<table>
<thead>
  <tr>
    <th>Parameter&nbsp;&nbsp;&nbsp;Number</th>
    <th>Category</th>
    <th>Location</th>
    <th>Type</th>
    <th>Field</th>
    <th>Addional Information</th>
  </tr>
</thead>
<tbody>
  <tr>
    <td>0</td>
    <td>instruction</td>
    <td></td>
    <td>instruction</td>
    <td>entityUpd</td>
    <td></td>
  </tr>
  <tr>
    <td>1</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td></td>
  </tr>
  <tr>
    <td>2</td>
    <td rowspan="12">Navigation</td>
    <td rowspan="6">Upper Left Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>3</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>4</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>5</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>6</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>7</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>8</td>
    <td rowspan="6">Upper Right Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>9</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>10</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>11</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>12</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>13</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>14</td>
    <td rowspan="9">cardMedia specific</td>
    <td></td>
    <td rowspan="9">cardMedia specific</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>15</td>
    <td rowspan="2">1st text row</td>
    <td>title</td>
    <td></td>
  </tr>
  <tr>
    <td>16</td>
    <td>titleColor</td>
    <td></td>
  </tr>
  <tr>
    <td>17</td>
    <td rowspan="2">2nd text row</td>
    <td>author</td>
    <td></td>
  </tr>
  <tr>
    <td>18</td>
    <td>authorColor</td>
    <td></td>
  </tr>
  <tr>
    <td>19</td>
    <td>slider</td>
    <td>volume</td>
    <td>0-100</td>
  </tr>
  <tr>
    <td>20</td>
    <td>icon middle</td>
    <td>playPauseIcon</td>
    <td></td>
  </tr>
  <tr>
    <td>21</td>
    <td>icon right side</td>
    <td>onOffBtn</td>
    <td>"disable" or color</td>
  </tr>
  <tr>
    <td>22</td>
    <td>icon left side</td>
    <td>iconShuffle</td>
    <td>"disable" or icon</td>
  </tr>
  <tr>
    <td>23</td>
    <td rowspan="36">Entities</td>
    <td rowspan="6">upper left corner media&nbsp;&nbsp;&nbsp;icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>24</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>25</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>26</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>27</td>
    <td>displayName</td>
    <td>only used for popups</td>
  </tr>
  <tr>
    <td>28</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>29</td>
    <td rowspan="6">First Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>30</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>31</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>32</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>33</td>
    <td>displayName</td>
    <td>only used for popups</td>
  </tr>
  <tr>
    <td>34</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>35</td>
    <td rowspan="6">Second Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>36</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>37</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>38</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>39</td>
    <td>displayName</td>
    <td>only used for popups</td>
  </tr>
  <tr>
    <td>40</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>41</td>
    <td rowspan="6">Thrid Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>42</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>43</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>44</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>45</td>
    <td>displayName</td>
    <td>only used for popups</td>
  </tr>
  <tr>
    <td>46</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>47</td>
    <td rowspan="6">Forth Entiry</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>48</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>49</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>50</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>51</td>
    <td>displayName</td>
    <td>only used for popups</td>
  </tr>
  <tr>
    <td>52</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>53</td>
    <td rowspan="6">Fifth Entiy</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>54</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>55</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>56</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>57</td>
    <td>displayName</td>
    <td>only used for popups</td>
  </tr>
  <tr>
    <td>58</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
</tbody>
</table>

### cardThermo

Serial Protocol of cardThermo is about to change; table will be completed later

<table>
<thead>
  <tr>
    <th>Parameter Number</th>
    <th>Location</th>
    <th>Type</th>
    <th>Field</th>
    <th>Addional Information</th>
  </tr>
</thead>
<tbody>
  <tr>
    <td>0</td>
    <td></td>
    <td>instruction</td>
    <td>entityUpd</td>
    <td></td>
  </tr>
  <tr>
    <td>1</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td></td>
  </tr>
  <tr>
    <td>2</td>
    <td rowspan="6">Upper Left Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>3</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>4</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>5</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>6</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>7</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>8</td>
    <td rowspan="6">Upper Right Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>9</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>10</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>11</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>12</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>13</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>14</td>
    <td></td>
    <td></td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>15</td>
    <td colspan="2">2nd text box</td>
    <td>currentTemp</td>
    <td></td>
  </tr>
  <tr>
    <td>16</td>
    <td colspan="2">target temperature</td>
    <td>dstTemp</td>
    <td>multiplied by 10</td>
  </tr>
  <tr>
    <td>17</td>
    <td colspan="2">Text 4th Box Left Side</td>
    <td>status</td>
    <td></td>
  </tr>
  <tr>
    <td>18</td>
    <td colspan="2">Min Temp</td>
    <td>minTemp</td>
    <td>multiplied by 10</td>
  </tr>
  <tr>
    <td>19</td>
    <td colspan="2">Max Temp</td>
    <td>maxTemp</td>
    <td>multiplied by 10</td>
  </tr>
  <tr>
    <td>20</td>
    <td colspan="2">Temperature Steps</td>
    <td>tempStep</td>
    <td>multiplied by 10</td>
  </tr>
  <tr>
    <td>21</td>
    <td rowspan="4">bottom hvac_action 1</td>
    <td rowspan="4">Hvac Action</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>22</td>
    <td>iconColorActive</td>
    <td></td>
  </tr>
  <tr>
    <td>23</td>
    <td>buttonState</td>
    <td></td>
  </tr>
  <tr>
    <td>24</td>
    <td>intName</td>
    <td></td>
  </tr>
  <tr>
    <td>25</td>
    <td rowspan="4">bottom hvac_action 2</td>
    <td rowspan="4">Hvac Action</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>26</td>
    <td>iconColorActive</td>
    <td></td>
  </tr>
  <tr>
    <td>27</td>
    <td>buttonState</td>
    <td></td>
  </tr>
  <tr>
    <td>28</td>
    <td>intName</td>
    <td></td>
  </tr>
  <tr>
    <td>29</td>
    <td rowspan="4">bottom hvac_action 3</td>
    <td rowspan="4">Hvac Action</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>30</td>
    <td>iconColorActive</td>
    <td></td>
  </tr>
  <tr>
    <td>31</td>
    <td>buttonState</td>
    <td></td>
  </tr>
  <tr>
    <td>32</td>
    <td>intName</td>
    <td></td>
  </tr>
  <tr>
    <td>33</td>
    <td rowspan="4">bottom hvac_action 4</td>
    <td rowspan="4">Hvac Action</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>34</td>
    <td>iconColorActive</td>
    <td></td>
  </tr>
  <tr>
    <td>35</td>
    <td>buttonState</td>
    <td></td>
  </tr>
  <tr>
    <td>36</td>
    <td>intName</td>
    <td></td>
  </tr>
  <tr>
    <td>37</td>
    <td rowspan="4">bottom hvac_action 5</td>
    <td rowspan="4">Hvac Action</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>38</td>
    <td>iconColorActive</td>
    <td></td>
  </tr>
  <tr>
    <td>39</td>
    <td>buttonState</td>
    <td></td>
  </tr>
  <tr>
    <td>40</td>
    <td>intName</td>
    <td></td>
  </tr>
  <tr>
    <td>41</td>
    <td rowspan="4">bottom hvac_action 6</td>
    <td rowspan="4">Hvac Action</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>42</td>
    <td>iconColorActive</td>
    <td></td>
  </tr>
  <tr>
    <td>43</td>
    <td>buttonState</td>
    <td></td>
  </tr>
  <tr>
    <td>44</td>
    <td>intName</td>
    <td></td>
  </tr>
  <tr>
    <td>45</td>
    <td rowspan="4">bottom hvac_action 7</td>
    <td rowspan="4">Hvac Action</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>46</td>
    <td>iconColorActive</td>
    <td></td>
  </tr>
  <tr>
    <td>47</td>
    <td>buttonState</td>
    <td></td>
  </tr>
  <tr>
    <td>48</td>
    <td>intName</td>
    <td></td>
  </tr>
  <tr>
    <td>49</td>
    <td rowspan="4">bottom hvac_action 8</td>
    <td rowspan="4">Hvac Action</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>50</td>
    <td>iconColorActive</td>
    <td></td>
  </tr>
  <tr>
    <td>51</td>
    <td>buttonState</td>
    <td></td>
  </tr>
  <tr>
    <td>52</td>
    <td>intName</td>
    <td></td>
  </tr>
  <tr>
    <td>53</td>
    <td colspan="2">Currently Label 1th Text Box</td>
    <td>tCurTempLbl</td>
    <td></td>
  </tr>
  <tr>
    <td>54</td>
    <td colspan="2">State Label 3th Text Box</td>
    <td>tStateLbl</td>
    <td></td>
  </tr>
  <tr>
    <td>55</td>
    <td></td>
    <td></td>
    <td>tALbl</td>
    <td>deprecated; ignored</td>
  </tr>
  <tr>
    <td>56</td>
    <td colspan="2">Temperature Unit (Celcius/Farhenheit)</td>
    <td>tCF</td>
    <td></td>
  </tr>
  <tr>
    <td>57</td>
    <td>Second Destination Tempature (Heat/Cool)</td>
    <td></td>
    <td>second temp</td>
    <td>; multiplied by 10</td>
  </tr>
  <tr>
    <td>58</td>
    <td colspan="2">additonal detail button to open another page</td>
    <td>btDetail</td>
    <td>"1" to hide</td>
  </tr>
</tbody>
</table>

### cardAlarm

<table>
<thead>
  <tr>
    <th>Parameter Number</th>
    <th>Category</th>
    <th>Location</th>
    <th>Type</th>
    <th>Field</th>
    <th>Addional Information</th>
  </tr>
</thead>
<tbody>
  <tr>
    <td>0</td>
    <td>instruction</td>
    <td></td>
    <td>instruction</td>
    <td>entityUpd</td>
    <td></td>
  </tr>
  <tr>
    <td>1</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td></td>
  </tr>
  <tr>
    <td>2</td>
    <td rowspan="12">Navigation</td>
    <td rowspan="6">Upper Left Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>3</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>4</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>5</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>6</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>7</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>8</td>
    <td rowspan="6">Upper Right Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>9</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>10</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>11</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>12</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>13</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>14</td>
    <td rowspan="16">cardAlarm specific</td>
    <td colspan="2">card intNameEntity</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>15</td>
    <td colspan="2" rowspan="2">1st button right side</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>16</td>
    <td>intId</td>
    <td></td>
  </tr>
  <tr>
    <td>17</td>
    <td colspan="2" rowspan="2">2nd button right side</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>18</td>
    <td>intId</td>
    <td></td>
  </tr>
  <tr>
    <td>19</td>
    <td colspan="2" rowspan="2">3rd button right side</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>20</td>
    <td>intId</td>
    <td></td>
  </tr>
  <tr>
    <td>21</td>
    <td colspan="2" rowspan="2">4th button right side</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>22</td>
    <td>intId</td>
    <td></td>
  </tr>
  <tr>
    <td>23</td>
    <td colspan="2" rowspan="2">icon next to code display</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>24</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>25</td>
    <td colspan="2">numpad</td>
    <td>numpadStatus</td>
    <td>"disable" or "enable"</td>
  </tr>
  <tr>
    <td>26</td>
    <td colspan="2">flashing of icon next to code</td>
    <td>flashing status</td>
    <td>"enable" or "disable"</td>
  </tr>
  <tr>
    <td>27</td>
    <td colspan="2" rowspan="3">button bottom left corner</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>28</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>29</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
</tbody>
</table>


### cardQR

Example: `entityUpd~Guest Wifi~button~navigate.prev~<~65535~~~button~navigate.next~>~65535~~~WIFI:S:test_ssid;T:WPA;P:test_pw;;~text~iText.test_ssid~���~17299~Name~test_ssid~text~iText.test_pw~���~17299~Password~test_pw`

<table>
<thead>
  <tr>
    <th>Parameter&nbsp;&nbsp;&nbsp;Number</th>
    <th>Category</th>
    <th>Location</th>
    <th>Type</th>
    <th>Field</th>
    <th>Addional Information</th>
  </tr>
</thead>
<tbody>
  <tr>
    <td>0</td>
    <td>instruction</td>
    <td></td>
    <td>instruction</td>
    <td>entityUpd</td>
    <td></td>
  </tr>
  <tr>
    <td>1</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>2</td>
    <td rowspan="12">Navigation</td>
    <td rowspan="6">Upper Left Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>3</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>4</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>5</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>6</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>7</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>8</td>
    <td rowspan="6">Upper Right Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>9</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>10</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>11</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>12</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>13</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>14</td>
    <td colspan="3">cardQR specific</td>
    <td>qrcode text</td>
    <td>max. 151 bytes (80 up to 6.4.0), longer text is cut</td>
  </tr>
  <tr>
    <td>15</td>
    <td rowspan="12">Entities</td>
    <td rowspan="6">1st Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>16</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>17</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>18</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>19</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>20</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>21</td>
    <td rowspan="6">2nd Entity</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td></td>
  </tr>
  <tr>
    <td>22</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>23</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>24</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>25</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>26</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
</tbody>
</table>


### cardPower

```entityUpd~PowerTest~x~navUp~A~65535~~~delete~~~~~~text~sensor.power_consumption~B~17299~Power consumption~100W~1~text~sensor.power_consumption~C~17299~Power consumption~100W~1~text~sensor.today_energy~D~17299~Total energy 1~5836.0kWh~0~delete~~~~~~0~text~sensor.today_energy~E~17299~Total energy 1~5836.0kWh~-30~delete~~~~~~0~text~sensor.today_energy~F~65504~Total energy 1~5836.0kWh~90~text~sensor.today_energy~G~17299~Total energy 1~5836.0kWh~10```

<table>
<thead>
  <tr>
    <th>Parameter Number</th>
    <th>Location</th>
    <th>Type</th>
    <th>Field</th>
    <th>Addional Information</th>
  </tr>
</thead>
<tbody>
  <tr>
    <td>0</td>
    <td></td>
    <td>instruction</td>
    <td>entityUpd</td>
    <td></td>
  </tr>
  <tr>
    <td>1</td>
    <td>title</td>
    <td>title</td>
    <td>title</td>
    <td></td>
  </tr>
  <tr>
    <td>2</td>
    <td rowspan="6">Upper Left Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>3</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>4</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>5</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>6</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>7</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>8</td>
    <td rowspan="6">Upper Right Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>(ignored)¹</td>
  </tr>
  <tr>
    <td>9</td>
    <td>intNameEntity</td>
    <td></td>
  </tr>
  <tr>
    <td>10</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>11</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>12</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>13</td>
    <td>optionalValue</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>14</td>
    <td rowspan="7">Home Icon / Value below Home Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>15</td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>16</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>17</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>18</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>19</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>20</td>
    <td colspan="2">speed</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>21</td>
    <td rowspan="7">Value above Home Icon</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>22</td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>23</td>
    <td>icon</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>24</td>
    <td>iconColor</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>25</td>
    <td>displayName</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>26</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>27</td>
    <td colspan="2">speed</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>28</td>
    <td rowspan="7">1st Item Upper Left</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>29</td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>30</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>31</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>32</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>33</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>34</td>
    <td colspan="2">speed</td>
    <td>numbers (between -120 and 120)</td>
  </tr>
  <tr>
    <td>35</td>
    <td rowspan="7">2nd Item Middle Left</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>36</td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>37</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>38</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>39</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>40</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>41</td>
    <td colspan="2">speed</td>
    <td>numbers (between -120 and 120)</td>
  </tr>
  <tr>
    <td>42</td>
    <td rowspan="7">3rd Item Bottom Left</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>43</td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>44</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>45</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>46</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>47</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>48</td>
    <td colspan="2">speed</td>
    <td>numbers (between -120 and 120)</td>
  </tr>
  <tr>
    <td>49</td>
    <td rowspan="7">4th Item Upper Right</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>50</td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>51</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>52</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>53</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>54</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>55</td>
    <td colspan="2">speed</td>
    <td>numbers (between -120 and 120)</td>
  </tr>
  <tr>
    <td>56</td>
    <td rowspan="7">5th Item Middle Right</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>57</td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>58</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>59</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>60</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>61</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>62</td>
    <td colspan="2">speed</td>
    <td>numbers (between -120 and 120)</td>
  </tr>
  <tr>
    <td>63</td>
    <td rowspan="7">6th Item Bottom Right</td>
    <td rowspan="6">Entity Definition</td>
    <td>type</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>64</td>
    <td>intNameEntity</td>
    <td>ignored</td>
  </tr>
  <tr>
    <td>65</td>
    <td>icon</td>
    <td></td>
  </tr>
  <tr>
    <td>66</td>
    <td>iconColor</td>
    <td></td>
  </tr>
  <tr>
    <td>67</td>
    <td>displayName</td>
    <td></td>
  </tr>
  <tr>
    <td>68</td>
    <td>optionalValue</td>
    <td></td>
  </tr>
  <tr>
    <td>69</td>
    <td colspan="2">speed</td>
    <td>numbers (between -120 and 120)</td>
  </tr>
  <tr>
    <td>70</td>
    <td colspan="2">valueTiles (optional)</td>
    <td>bit mask of the tiles that show icon and value only, decimal: bit N = item N (1st item 1, 2nd 2, 3rd 4, 4th 8, 5th 16, 6th 32). Missing or empty = 0, every item as before. Read by the TFT built with HMI/tools/power_value_tiles.py (TFT 6.4.0): such an item hides its flow line, dot and name and shows the value on the line of the icon; the adapter appends the field only when a bit is set and only for a TFT that reads it</td>
  </tr>
</tbody>
</table>

### cardChart Page
`entityUpd~heading~navigation~color~yAxisLabel~yAxisTick:[yAxisTick]*[~value[:xAxisLabel]?]*`  

`entityUpd~Chart Demo~~button~navigate.prev~<~65535~~~button~navigate.next~>~65535~~~~6666~Gas [kWh]~20:40:60:80:100~10~7^2:00~7~6^4:00~6~7^6:00~0~7^8:00~5~1^10:00~1~10^12:00~5~6^14:00~8`


### cardPChart Page

Pie chart, part of the HMI since 6.0.5.

`entityUpd~heading~navigation~color~legendMode~~[name~number~valueText~color]*`

`entityUpd~Power~button~bSubPrev~~2047~~~button~bSubNext~~2047~~~~3~~House~361111~5.2 kWh~62157~Heating~215278~3.1 kWh~1838`

| Field | Description |
|---|---|
| color | not read for this card, stays empty |
| legendMode | 0 = name, 1 = name and value, 2 = name and percent, 3 = name, value and percent; empty = 3 |
| name | text of the legend |
| number | size of the slice, the sum of all numbers has to be below 2000000 |
| valueText | text of the value in the legend |
| color | RGB565 as decimal number |

The legend has 5 rows on eu and us-l, further entries are ignored. On us-p the pie is above the legend and the page has room for 6 entries, the adapter sends 5.

The pie chart of `HMI/nspanel-v6.0.7.screensaver5.HMI` and the us-l and us-p files draws the largest slice with lines as well, so all slices end on the same rim.

### cardDevice1, cardDevice2, cardDevice3 (device pages)

Pages for one device (robot vacuum, washing machine, car …), part of the HMI from 6.3.0 on (protocol as in the test
build `device13`). cardDevice1 "control", cardDevice2 "progress", cardDevice3 "values". Details and geometry:
[doc/ideas/device-details/device-page-hmi.md](../doc/ideas/device-details/device-page-hmi.md).

The 6.3.0 files are built from the 6.2.0 projects (eu: `nspanel-v6.2.0.entities5.HMI`) with the tools in `HMI/tools` (order and commands in the build
sections of that document): `swipe_release_fix.py`, `grid_cell_id_fix.py` (us-p cardGrid3), `grid_long_press_feedback.py`,
`entities_left_tap.py` (us-l/us-p), `schedule_shutter2_fix.py` (us-p cardSchedule: a tap on a `shutter2` row opens
popupShutter2 like on eu and us-l), `popup_notify3_font.py`, `card_device.py` (device pages, `tRelease` 6.3.0).

The 6.4.0 files are the published 6.3.0 files after `power_value_tiles.py` (cardPower value tiles),
`screensaver_standby_event.py` (standby message of the screensavers) and `notify3_icon_blink.py` (blinking icon of
popupNotify and popupNotify3, `tRelease` 6.4.0).

The 6.4.1 files are the 6.4.0 files after `device_info_b_wide_name.py` (`tRelease` 6.4.1): on cardDevice1 in stage 1
(status grid with 1–3 columns, set B of the info rows) the name is wider and the value narrower - eu name x 285 w 87,
value x 374 w 66 (new objects `tValueB1/2`, the value of set A `tValue1/2` keeps its box), us-l the same 15 px to the
right; us-p has no set B. No protocol change.
The icon fonts 1, 3 and 4 of the 6.4.1 files have 12 own icons more (U+FD4A–U+FD55: robot vacuum brushes and
sensor, `hallway`, `tank-0` … `tank-100`; `HMI/tools/build_hmi.py` with `script/icons.json`, existing glyphs unchanged),
see `doc/Pictures/icons-6.4.1/README.md`.
On cardQR the text of the code (`vaQR`) takes 151 instead of 80 bytes and `strCommand` 511 instead of 400
(`qr_text_buffer.py`): WiFi codes with an SSID and password of full length. No protocol change.

`entityUpd~heading~navigation~main~[slot]*~info`

`devIcons~[type~internalName~icon~iconColor]*` (cardDevice1: 16 cells, cardDevice3: 8 cells)

`devStatus~text`

`entityUpd~Robbi~button~bSubPrev~~2047~~~button~bSubNext~~2047~~~1~12?0~A~17299~Robbi~Cleaning~1~12?1~B~17299~Battery~80%~1~12?2~C~17299~Area~34m²~1~12?3~D~17299~Start~1~1~12?4~E~17299~Pause~0~1~12?5~F~17299~Dock~1~1~12?6~G~17299~Locate~1~1~12?7~H~17299~~1`

`devIcons~1~12?9~I~2047~1~12?10~J~33808~~~~~~~~~…`

Every element (main, slots, info) has the 6 fields of a cardGrid cell `type~internalName~icon~iconColor~displayName~optionalValue`.

| Field | Description |
|---|---|
| type | **a number** (only on the device pages): 0 or empty = hidden, 1 = only sends (`text`, `button`, `switch` …), 2 shutter, 3 shutter2, 4 input_sel, 5 timer (popup on touch), 6 light, 7 light2, 8 fan, 9 number (popup after 500 ms). Read with `covx`: leading digits count, a text without leading digit is 0. The navigation fields keep type names (`button`) |
| internalName | at most 7 characters (`<page>?<n>`) |
| slots | cardDevice1: 6 (info, info, button × 4), cardDevice2: 6 (value, progress, info × 3, button), cardDevice3: 8 (info × 6, switch × 2) |
| optionalValue of main | text of the status line (at most 63 bytes) |
| optionalValue of info | **stage of the status icon grid**: cardDevice1 0 = none, 1 = up to 3 columns (info lines with short name), 2 = up to 5 columns (info lines without name), 3 = up to 8 columns (no info lines); cardDevice3 0 = none, 1 = up to 4 icons instead of tile 1, 2 = up to 8 icons instead of tiles 1 and 2; empty = 0 |

`devIcons` fills the cells of the grid column by column (top, bottom, next column; cardDevice3 has one row), 4 fields
per cell, an empty cell is `~~~`. The page shows the columns up to the last filled cell, at most those of the stage; a
half filled last column keeps its empty framed cell. It is sent right after `entityUpd` (which carries the stage), alone
when only a status icon changed. cardDevice2 and all other pages only acknowledge it.

`devStatus` replaces only the text of the status line (the adapter shows a long status text in up to 3 parts, one after
the other).

Events: `event,buttonPress2,internalName,button` (tap), `event,buttonPress3,internalName,button` (long press, on
release), `event,buttonPress2,internalName,OnOff,0|1` (switch of a switch slot); popups as on cardGrid.

### popupLight Page

`entityUpdateDetail~entityName~*ignored*~*iconColor*~*buttonState*~*sliderBrightnessPos*~*sliderColorTempPos*~*colorMode*~*color_translation*~*color_temp_translation*~*brightness_translation*`

`entityUpdateDetail~1~17299~1~100~78~enable`

`entityUpdateDetail~1~17299~1~100~disable`

### popupShutter Page

`entityUpdateDetail~entityName~*sliderPos*~2ndrow~textPosition~icon1~iconUp~iconStop~iconDown~iconUpStatus~iconStopStatus~iconDownStatus~textTilt~iconTiltLeft~iconTiltStop~iconTiltRight~iconTiltLeftStatus~iconTiltStopStatus~iconTiltLeftStatus~tiltPos`

`entityUpdateDetail~1~77`

### popupNotify Page

`entityUpdateDetail~*internalName*~*tHeading*~*tHeadingColor*~*b1*~*tB1Color*~*b2*~*tB2Color*~*b3*~*tB3Color*~*tText*~*tTextColor*~*sleepTimeout*~*font*~*alt_icon*~*altIconColor*~*iconBlinkColor*`

`exitPopup`

From 6.4.0: optional field 16 behind the icon colour (field 15) = second icon colour, decimal 565 like field 15. Not
empty: the icon (`tIcon`) alternates every 1000 ms between field 15 and field 16 (timer `tmIconBlink`,
`HMI/tools/notify3_icon_blink.py`). Empty or missing: no blinking, the icon in the colour of field 15 as before. Every
`entityUpdateDetail` stops the blinking first; the timeout (field 12) is not affected. An older TFT ignores the field.

### popupNotify3 Page

`entityUpdateDetail~*internalName*~*icon*~*iconColor*~*text*~*textColor*~*font*~*btnLeftIcon*~*btnLeftColor*~*btnRightIcon*~*btnRightColor*~*timeout*~*iconBlinkColor*`

Details in `HMI/tools/popup_notify3.py`. From 6.4.0: optional field 12 = second icon colour, decimal 565 like field 3.
Not empty: the large icon alternates every 1000 ms between field 3 and field 12 (timer `tmIconBlink`,
`HMI/tools/notify3_icon_blink.py`). Empty or missing: no blinking, the icon in the colour of field 3 as before. Every
`entityUpdateDetail` stops the blinking first; the timeout (field 11) is not affected. An older TFT ignores the field.

`exitPopup`

### popupThermo Page

`entityUpdateDetail~{entity_id}~{icon_id}~{icon_color}~{heading}~{mode}~mode1~mode1?mode2?mode3~{heading}~{mode}~mode1~mode1?mode2?mode3~{heading}~{mode}~mode1~mode1?mode2?mode3~`

### popupInSel Page (input_select detail page)

`entityUpdateDetail2~*entity_id*~~*icon_color*~*input_sel*~*state*~*options*`

options are ? seperated

### popupTimer

editable is 0 or 1

action fields are in the answer on the button press

in case action is empty the button will be hidden

`entityUpdateDetail~{entity_id}~~{icon_color}~{entity_id}~{min_remaining}~{sec_remaining}~{editable}~{action1}~{action2}~{action3}~{label1}~{label2}~{label3}`

Actions of the adapter: `begin`, `pause`, `clear`, `finish`; the button press arrives as `event,buttonPress2,{entity_id},timer-{action}`. Closing the editing sends `event,buttonPress2,{entity_id},timer-start,00:MM:SS`, the fields hold up to 59 and the adapter sends at most 99:59. For an alarm clock the two fields are hour and minute.





## Messages from Nextion Display

`event,buttonPress2,pageName,bNext`

`event,buttonPress2,pageName,bPrev`

`event,buttonPress2,pageName,bExit,number_of_taps`

`event,buttonPress2,pageName,sleepReached`


### startup page

`event,startup,version,model`

### screensaver page

`event,buttonPress2,screensaver,exit` - Touch Event on Screensaver

`event,screensaverOpen` - Screensaver has opened

`event,standby,<page>,1,<brightness>` - the screensaver reached its standby brightness. From 6.4.0 (`HMI/tools/screensaver_standby_event.py`, pages screensaver, screensaver2, screensaver3 and screensaver5): sent by `tmSleep` when the woken screensaver dims again, at the end of the `load` of the page (a screensaver starts dimmed) and by the `dimmode` command while the screensaver is shown. `<page>` is the real page name, `<brightness>` the standby brightness just applied (0 = display off). There is no wake message - the waking touch sends `event,buttonPress2,screensaver,bExit,<taps>`. The adapter mirrors it in `panels.<panel>.info.standby`

`event,buttonPress2,<id>,button` - Touch on an indicator of screensaver2 or screensaver5. From 6.0.8 on `screensaver5` and `screensaver2` of the files `*-v6.0.8.screensaver5.HMI` send it exactly once, when the indicator is pressed. Up to 6.0.7 `tc0` repeated the text when the finger was lifted


### cardEntities Page

`event,*eventName*,*entityName*,*actionName*,*optionalValue*`

`event,buttonPress2,internalNameEntity,up`

`event,buttonPress2,internalNameEntity,down`

`event,buttonPress2,internalNameEntity,stop`

`event,buttonPress2,internalNameEntity,OnOff,1`

`event,buttonPress2,internalNameEntity,button`

### popupLight Page

`event,pageOpenDetail,popupLight,internalNameEntity`

`event,buttonPress2,internalNameEntity,OnOff,1`

`event,buttonPress2,internalNameEntity,brightnessSlider,50`

`event,buttonPress2,internalNameEntity,colorTempSlider,50`

`event,buttonPress2,internalNameEntity,colorWheel,x|y|wh`

### popupShutter Page

`event,pageOpenDetail,popupShutter,internalNameEntity`

`event,buttonPress2,internalNameEntity,positionSlider,50`

### popupNotify Page

`event,buttonPress2,*internalName*,notifyAction,yes`

`event,buttonPress2,*internalName*,notifyAction,no`

### cardThermo Page

`event,buttonPress2,*entityName*,tempUpd,*temperature*`

`event,buttonPress2,*entityName*,hvac_action,*hvac_action*`

### cardMedia Page

`event,buttonPress2,internalNameEntity,media-back`

`event,buttonPress2,internalNameEntity,media-pause`

`event,buttonPress2,internalNameEntity,media-next`

`event,buttonPress2,internalNameEntity,volumeSlider,75`

### cardAlarm Page

`event,buttonPress2,internalNameEntity,actionName,code`


# Custom Protocol

```
55 BB [payload length] [payload length] [payload] [crc] [crc]
```

Payload length contains the number of bytes of the payload.

CRC is "CRC-16 (MODBUS) Big Endian" calculated over the whole message

This protocol does not try to implement broken JSON Commands with a specified type (lol).
Instead the commands are plain text commands with parameters.

## Example for valid Message

This message has to be generated for the Message "1337" (1337 is not a valid command~ this is just an example)

```
55 BB  04 00  31 33 33 37  5F 5B
```
