'use strict';

const { expect } = require('chai');
const { buttonPress, isMenuUpdate, parseMenuUpdate } = require('../lib/protocol');
const { press, toMainPage, protocolCheck } = require('../lib/steps');
const { step } = require('../lib/snapshot');

/** the panels of this scenario in the context: NSPanel and web panel */
const PANELS = ['popup', 'popupWeb'];
const BOTH = { panels: PANELS };

/**
 * Scenario 12: the light and the timer popup of an item as a page (page type `popupPage`).
 *
 * - The adapter opens the popup itself (`pageType~popupLight2~<title>~<id>~<icon>`), the panel asks for the content.
 * - X leads to the page shown before, whose arrows lead on from there; without one to the start page.
 * - The timeout of the HMI is off (`timeout~0`), the adapter counts itself and shows the screensaver. A running timer holds
 *   the page.
 * - The page can be the start page, a popup or a notification on top of it brings it back.
 *
 * @param {import('../lib/context').E2EContext} ctx shared context
 */
module.exports = ctx => {
    describe('12 Popup page', () => {
        const { IDS } = ctx.config;
        const { POPUP, POPUP_WEB, HEADLINES, PAGES, TITLES } = ctx.config.popupPage;
        const main = isMenuUpdate(HEADLINES.main);
        const second = isMenuUpdate(HEADLINES.second);
        const ids = { popup: POPUP.id, popupWeb: POPUP_WEB.id };
        const notify = message =>
            new Promise(resolve => ctx.harness.sendTo(ctx.namespace, 'setPopupNotification', message, resolve));
        const types = (panel, mark) =>
            panel
                .payloads(mark)
                .filter(p => p.startsWith('pageType~'))
                .map(p => p.split('~')[1]);

        /**
         * Waits for the popup of a page and answers like the HMI: it asks for the content.
         *
         * @param {any} panel virtual panel
         * @param {number} since mark before the page was opened
         * @param {string} title title of the popup
         * @returns {Promise<{ id: string, popup: string, detail: string[] }>} id of the item, page of the HMI, content
         */
        const opened = async (panel, since, title) => {
            const isPopup = p => /^pageType~popup(Light2?|Timer)~/.test(p) && p.split('~')[2] === title;
            const [, popup, , id, , ...rest] = (await panel.waitFor(isPopup, { since, what: title })).split('~');
            expect(rest).to.deep.equal([]);
            const mark = panel.mark();
            await panel.send(`event,pageOpenDetail,${popup === 'popupLight2' ? 'popupLight' : popup},${id}`);
            const detail = await panel.waitFor(`entityUpdateDetail~${id}~`, { since: mark });
            return { id, popup, detail: detail.split('~') };
        };

        /**
         * Goes to a page through an item of the second grid.
         *
         * @param {any} panel virtual panel
         * @param {string} name name of the item
         * @param {string} title title of the popup
         */
        const openFromSecond = async (panel, name, title) => {
            await toMainPage(panel, HEADLINES.main);
            let mark = await press(panel, buttonPress('bSubNext', 'button'));
            const grid = await panel.waitFor(second, { since: mark, what: HEADLINES.second });
            const item = parseMenuUpdate(grid).items.find(i => i.name === name);
            mark = await press(panel, buttonPress(item.id, 'button'));
            return opened(panel, mark, title);
        };

        /**
         * Sets the timeout of the screensaver and waits until the adapter took it over.
         *
         * @param {number} seconds the timeout
         */
        const setTimeoutState = async seconds => {
            for (const id of Object.values(ids)) {
                await ctx.setState(ctx.panelState(id, 'cmd.screenSaver.timeout'), seconds);
            }
            await new Promise(resolve => setTimeout(resolve, 300));
        };

        before(async function () {
            this.timeout(60_000);
            await ctx.resetStates();
            await ctx.popup.connect();
            await ctx.popupWeb.connect();
            for (const name of PANELS) {
                await ctx[name].waitFor(main, { timeout: 30_000, what: `start page of ${name}` });
            }
        });

        step(
            'the lamp: title of the page, content, a slider of the popup, X back to the page before with its arrows',
            async () => {
                for (const name of PANELS) {
                    const panel = ctx[name];
                    const { id, popup, detail } = await openFromSecond(panel, 'To lamp', TITLES.lamp);
                    expect(popup).to.match(/^popupLight2?$/);
                    expect([detail[4], detail[5]]).to.deep.equal(['0', '40']);
                    // the HMI must not press X itself
                    expect(panel.findLast(p => p.startsWith('timeout~'))).to.equal('timeout~0');
                    let mark = await press(panel, buttonPress(id, 'brightnessSlider', 70));
                    await ctx.waitForValue(IDS.lightDimmer, 70);
                    await panel.waitFor(p => p.startsWith(`entityUpdateDetail~${id}~`) && p.split('~')[5] === '70', {
                        since: mark,
                        what: 'brightness 70',
                    });
                    await ctx.setState(IDS.lightDimmer, 40, true);
                    mark = await press(panel, buttonPress('popupLight', 'bExit'));
                    const grid = await panel.waitFor(second, { since: mark, what: HEADLINES.second });
                    expect(types(panel, mark)).to.deep.equal(['cardGrid']);
                    // the position of the navigation is the grid again
                    expect(grid.split('~')[3]).to.equal('bSubPrev');
                    mark = await press(panel, buttonPress('bSubPrev', 'button'));
                    await panel.waitFor(main, { since: mark, what: HEADLINES.main });
                }
            },
            BOTH,
        );

        step(
            'a switch is shown with the light popup, on and off only',
            async () => {
                for (const name of PANELS) {
                    const panel = ctx[name];
                    const grid = await toMainPage(panel, HEADLINES.main);
                    const item = parseMenuUpdate(grid).items.find(i => i.name === 'To plug');
                    let mark = await press(panel, buttonPress(item.id, 'button'));
                    const { id, detail } = await opened(panel, mark, TITLES.plug);
                    expect(detail.slice(4, 8)).to.deep.equal(['0', 'disable', 'disable', 'disable']);
                    await press(panel, buttonPress(id, 'OnOff', 1));
                    await ctx.waitForValue(IDS.socket2Set, true);
                    await ctx.setState(IDS.socket2Set, false, true);
                    mark = await press(panel, buttonPress('popupLight', 'bExit'));
                    await panel.waitFor(main, { since: mark, what: HEADLINES.main });
                }
            },
            BOTH,
        );

        it('a popup or a notification on top: the page comes back, its way back stays', async function () {
            this.timeout(60_000);
            const panel = ctx.popup;
            await openFromSecond(panel, 'To lamp', TITLES.lamp);
            let mark = await press(panel, buttonPress('popupInSel', 'bExit'));
            await opened(panel, mark, TITLES.lamp);
            await panel.settle(600);
            mark = panel.mark();
            await notify({ panel: POPUP.topic, id: 'e2e-popup', headline: 'Head', text: 'Text', buttonRight: 'OK' });
            await panel.waitFor(p => p === 'pageType~popupNotify', { since: mark });
            const note = (await panel.waitFor('entityUpdateDetail~', { since: mark })).split('~');
            mark = await press(panel, buttonPress(note[1], 'notifyAction', 'button3'));
            await opened(panel, mark, TITLES.lamp);
            mark = await press(panel, buttonPress('popupLight', 'bExit'));
            await panel.waitFor(second, { since: mark, what: HEADLINES.second });
        });

        it('reached from the screensaver there is no page before: X leads to the start page', async () => {
            for (const name of PANELS) {
                const panel = ctx[name];
                await toMainPage(panel, HEADLINES.main);
                let mark = await press(panel, 'event,sleepReached,cardGrid');
                await panel.waitFor('pageType~screensaver', { since: mark });
                await panel.settle(600);
                mark = panel.mark();
                await ctx.setState(ctx.panelState(ids[name], 'cmd.goToNavigationPoint'), PAGES.lamp);
                await opened(panel, mark, TITLES.lamp);
                mark = await press(panel, buttonPress('popupLight', 'bExit'));
                await panel.waitFor(main, { since: mark, what: HEADLINES.main });
            }
        });

        it('the adapter counts the timeout: a touch starts it again, then the screensaver', async function () {
            this.timeout(60_000);
            await setTimeoutState(3);
            try {
                for (const name of PANELS) {
                    const panel = ctx[name];
                    const { id } = await openFromSecond(panel, 'To lamp', TITLES.lamp);
                    const mark = panel.mark();
                    await new Promise(resolve => setTimeout(resolve, 2000));
                    await panel.send(buttonPress(id, 'OnOff', 0));
                    const touched = Date.now();
                    await panel.waitFor('pageType~screensaver', { since: mark, timeout: 8000 });
                    expect(Date.now() - touched).to.be.within(2500, 5000);
                    expect(panel.payloads(mark).filter(p => p.startsWith('timeout~'))).to.not.include('timeout~3');
                }
            } finally {
                await setTimeoutState(15);
            }
        });

        it('a running timer holds the page, the time counts when it is over', async function () {
            this.timeout(90_000);
            await setTimeoutState(3);
            try {
                const panel = ctx.popup;
                const { id, popup, detail } = await openFromSecond(panel, 'To timer', TITLES.timer);
                expect(popup).to.equal('popupTimer');
                expect(detail[7]).to.equal('1');
                await panel.send(buttonPress(id, 'timer-start', '00:0:6'));
                await panel.settle(300);
                const mark = panel.mark();
                await panel.send(buttonPress(id, 'timer-begin', ''));
                const begin = Date.now();
                await panel.waitFor(
                    p => p.startsWith(`entityUpdateDetail~${id}~`) && p.split('~')[9] === 'finish' && !p.split('~')[8],
                    { since: mark, timeout: 15_000, what: 'timer is over' },
                );
                expect(Date.now() - begin).to.be.within(5000, 9000);
                expect(types(panel, mark)).to.deep.equal([]);
                await panel.waitFor('pageType~screensaver', { since: mark, timeout: 8000 });
                // the timer itself lives on: finish it for the next run
                expect(Date.now() - begin).to.be.greaterThan(8000);
            } finally {
                await setTimeoutState(15);
            }
        });

        it('as the start page: shown after a start, after 2 s the screensaver, X leads to main', async function () {
            this.timeout(60_000);
            const panel = ctx.popup;
            const start = ctx.panelState(POPUP.id, 'cmd.mainNavigationPoint');
            await ctx.setState(start, PAGES.lamp);
            await panel.settle(600);
            try {
                let mark = panel.mark();
                await panel.sendStartup();
                await opened(panel, mark, TITLES.lamp);
                expect(panel.payloads(mark)).to.not.include('timeout~2');
                await panel.waitFor('pageType~screensaver', { since: mark, timeout: 6000 });
                // the way out of the screensaver leads to the start page
                mark = await press(panel, buttonPress('screensaver', 'bExit', 2));
                await opened(panel, mark, TITLES.lamp);
                mark = await press(panel, buttonPress('popupLight', 'bExit'));
                await panel.waitFor(main, { since: mark, what: HEADLINES.main });
            } finally {
                await ctx.setState(start, 'main');
            }
        });

        it('has no arrows and is told to the navigation view as popupPage', async () => {
            const answer = await new Promise(resolve =>
                ctx.harness.sendTo(ctx.namespace, 'getPanelNavigation', { panel: POPUP.topic }, resolve),
            );
            const nodes = JSON.stringify(answer);
            expect(nodes).to.contain('"card":"popupPage"');
            const find = value =>
                Array.isArray(value)
                    ? value.map(find).find(v => v)
                    : value && typeof value === 'object'
                      ? value.label === PAGES.lamp
                          ? value
                          : Object.values(value)
                                .map(find)
                                .find(v => v)
                      : undefined;
            const node = find(answer);
            expect(node?.pageInfo).to.include({ card: 'popupPage' });
            for (const side of ['next', 'prev', 'home', 'parent']) {
                expect(node?.[side], side).to.not.be.ok;
            }
        });

        protocolCheck(ctx, PANELS);
    });
};
