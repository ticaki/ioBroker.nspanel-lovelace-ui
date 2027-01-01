# Light and timer as a page

The popup of a light or a timer can be used as a **page of its own**. This suits, for example, a panel at the bed that sets the reading lamp without a detour over a menu page. It works with every panel model and with the [web panel](WebPanel).

## Creating it

1. Open the instance settings → tab **Page configuration**.
2. Choose the page type **Light / timer as a page**, enter a name in the field **New Page**, press **+**.
3. Choose the **light or timer**. Possible are lamps of any kind, sockets and switches (on and off only), timers and Alexa timers.
4. Assign the page to the panels on the right.

The **headline** becomes the title. Leave it empty to use the name of the light or timer.

## Getting there and back

- The page has **no navigation arrows** and is not part of the page sequence. You reach it as the **target** of a page item, an indicator of the screensaver or a hardware button.
- **X leads to the previous page.** Without one, for example after the screensaver, X leads to the main page.
- **As the start page:** set the state `cmd.mainNavigationPoint` of the panel to this page. X then leads on to the usual main page.

## Screensaver

After the configured time without a touch the screensaver appears, as on every page. **A running timer holds the page.** The time only counts once the timer is over or paused.

## In the configuration script

```ts
const readingLamp: ScriptConfig.PagePopupItem = {
    type: 'popupPage',
    uniqueName: 'readinglamp',
    heading: 'Reading lamp',
    items: [{ id: 'alias.0.Bedroom.ReadingLamp' }],
};
```

The page belongs into `subPages` and has exactly one item. There is no `prev`, `next`, `home` or `parent` here.

## If it does not work

| Observation | Cause |
|---|---|
| The page is missing on the panel. | No light or timer has been chosen yet, or the chosen device is neither. The reason is in the log as a warning. |
| X leads to the main page instead of back. | The page was opened from the screensaver or is the start page. |
