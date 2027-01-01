'use strict';

/**
 * Pages of scenario 12: the light and the timer popup of an item as a page (`popupPage`), on an NSPanel and on a web panel
 * of their own - the panels of the other scenarios keep their pages. The entries have no `navigation` in their assignment,
 * like the admin stores them.
 */

const POPUP = {
    name: 'E2E Popup',
    topic: 'e2e/popup',
    mac: 'A0:B7:A5:E2:E0:0C',
    id: 'A0_B7_A5_E2_E0_0C',
    model: 'eu',
};

const POPUP_WEB = {
    name: 'E2E Popup Web',
    topic: 'e2e/popupweb',
    id: 'web_e2e0000000c1',
    model: 'eu',
};

const HEADLINES = { main: 'Popup Main', second: 'Popup Second' };
/** names of the pages in the navigation of the panel */
const PAGES = { lamp: 'popup_lamp', timer: 'popup_timer', plug: 'popup_plug' };
/** title of the lamp (the one of the page) and name of the timer (the one of the item) */
const TITLES = { lamp: 'Reading lamp', timer: 'Egg timer', plug: 'Plug' };

/**
 * @param {Record<string, string>} IDS state ids of fixtures/config.js
 * @param {(id: string, name: string) => object} item admin page item
 * @returns {{ pages: object[], screensaver: object }} additions to the admin configuration
 */
function popupConfig(IDS, item) {
    const assign = navigation =>
        [POPUP, POPUP_WEB].map(p => (navigation ? { topic: p.topic, navigation } : { topic: p.topic }));
    const jump = (name, targetPage) => ({ ...item('', name), isNavigation: true, targetPage });
    const popupPage = (uniqueName, headline, pageItem) => ({
        card: 'popupPage',
        uniqueName,
        headline,
        pageItems: [pageItem],
        navigationAssignment: assign(),
    });
    return {
        pages: [
            {
                card: 'cardGrid',
                uniqueName: 'popup_main',
                headline: HEADLINES.main,
                isMainPage: true,
                pageItems: [item(IDS.socket, 'Socket'), jump('To plug', PAGES.plug)],
                navigationAssignment: assign({ next: 'popup_second' }),
            },
            {
                card: 'cardGrid',
                uniqueName: 'popup_second',
                headline: HEADLINES.second,
                pageItems: [jump('To lamp', PAGES.lamp), jump('To timer', PAGES.timer)],
                navigationAssignment: assign({ prev: 'main' }),
            },
            popupPage(PAGES.lamp, TITLES.lamp, item(IDS.light, 'Lamp')),
            popupPage(PAGES.timer, '', item(IDS.timer, TITLES.timer)),
            popupPage(PAGES.plug, '', item(IDS.socket2, TITLES.plug)),
        ],
        screensaver: {
            name: 'popup',
            mode: 'standard',
            panels: [POPUP.topic, POPUP_WEB.topic],
            favorit: { state: IDS.temperature, unit: '°C', decimals: 1 },
            left: [],
            bottom: [],
            alternate: [],
            indicator: [],
            weatherEntity: '',
            rotationTime: 0,
            notify: [],
        },
    };
}

module.exports = { POPUP, POPUP_WEB, HEADLINES, PAGES, TITLES, popupConfig };
