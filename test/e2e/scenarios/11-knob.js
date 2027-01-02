'use strict';

const http = require('node:http');
const jpeg = require('jpeg-js');
const { expect } = require('chai');
const { buttonPress, color565, icon, isMenuUpdate, parseMenuUpdate } = require('../lib/protocol');
const { press, toMainPage, protocolCheck } = require('../lib/steps');
const { step } = require('../lib/snapshot');
const { sleep } = require('../lib/context');
const {
    KNOB_ALARM_FIELD_COUNT,
    KNOB_ALARM_FIELDS,
    KNOB_LIST_FIELD_COUNT,
    KNOB_LIST_KIND_FIELD,
    KNOB_LIST_POSITION_FIELD,
    KNOB_SELECT_ACTIVE_FIELD,
    KNOB_SELECT_FIELD_COUNT,
    KNOB_SELECT_FIELDS,
    KNOB_PAGE_FLAGS,
    parseKnobBarChart,
    parseKnobLineChart,
    parseKnobListPart,
    parseKnobPageListPart,
    parseKnobPieChart,
    parseKnobSelectPart,
} = require('../../../build/lib/types/knob');

/** largest message of a knob in bytes */
const MAX_BYTES = 1017;

/**
 * @param {string} payload a message
 * @returns {string} `pageType~<page>` without what follows: a knob gets the entry of the page in its page list behind
 *   the card (`pageType~cardGrid~<generation>?<position>`)
 */
const pageTypeOf = payload => payload.split('~').slice(0, 2).join('~');
/**
 * @param {string} card name of a card
 * @returns {(payload: string) => boolean} true for the `pageType` of this card
 */
const isPageType = card => payload => pageTypeOf(payload) === `pageType~${card}`;

/** snapshot and settling of the steps of this scenario */
const DEVICE = { panels: ['knob'] };
const BOTH = { panels: ['knob', 'knobWeb'] };

/**
 * Scenario 11: panel model `knob` (NSKnob, src/lib/types/knob.ts) - the device over MQTT and its browser twin. What
 * differs from an NSPanel: `knobCfg` at the start, the crc in front of every message without a Berry driver, 20 items
 * per page with the mask of the second functions, two colors per icon, `pageType` for every page, the screensaver with
 * favorit and picture, `rotate`, no input lock after a page change, a list page and the selection popup whole and in
 * several messages, the three chart pages in the form of the knob, the alarm page with its three fields more, the QR page as it is - and never a command for a Nextion display, a Berry driver or the normal Tasmota image.
 *
 * @param {import('../lib/context').E2EContext} ctx shared context
 */
module.exports = ctx => {
    describe('11 Knob', () => {
        const { IDS } = ctx.config;
        const { KNOB, KNOB_WEB, HEADLINES, LAMP, HOST, MANY, manyName, COLORS } = ctx.config.knob;
        const mask = p => Number(p.split('~')[134]);
        const sendTo = (command, message) =>
            new Promise(resolve => ctx.harness.sendTo(ctx.namespace, command, message, resolve));
        /**
         * Presses a navigation arrow of the device and waits for the page.
         *
         * @param {string} id `bSubNext` or `bSubPrev`
         * @param {string} headline headline of the page
         */
        const turn = async (id, headline) => {
            const mark = await press(ctx.knob, buttonPress(id, 'button'));
            const page = await ctx.knob.waitFor(p => p.split('~')[1] === headline, { since: mark, what: headline });
            return { page, sent: ctx.knob.payloads(mark) };
        };

        before(async function () {
            this.timeout(60_000);
            await ctx.resetStates();
            const isMain = isMenuUpdate(HEADLINES.main);
            await ctx.knob.connect();
            await ctx.knob.waitFor(isMain, { timeout: 30_000, what: 'start page of the knob' });
            await ctx.knobWeb.connect();
            await ctx.knobWeb.waitFor(isMain, { timeout: 30_000, what: 'start page of the browser twin' });
        });

        describe('start', () => {
            step(
                'sends the settings before the first page',
                async () => {
                    const order = panel => {
                        // a message may be sent again: when the startup page was offered more than once before the panel
                        // connected, the adapter takes the next `Done` for a late one (PanelSend.staleDone)
                        const sent = panel
                            .payloads()
                            .filter((p, i, all) => p !== all[i - 1])
                            .map(p => p.split('~', 2));
                        // not the dimmode every panel gets at the full hour
                        const start = sent.findLastIndex(
                            (f, i) => f[0] === 'dimmode' && sent[i + 1]?.[0] === 'knobCfg',
                        );
                        return sent.slice(start, start + 5).map(f => (f[0] === 'pageType' ? f.join('~') : f[0]));
                    };
                    // the page list of the start level goes out in front of the first page
                    const expected = ['dimmode', 'knobCfg', 'pageList', 'pageType~cardGrid', 'entityUpd'];
                    expect(order(ctx.knob)).to.deep.equal(expected);
                    expect(order(ctx.knobWeb)).to.deep.equal(expected);
                    const device = ctx.knob.findLast(p => p.startsWith('knobCfg~')).split('~');
                    expect(device.slice(1, 3)).to.deep.equal(['1', '45']);
                    expect(device[3]).to.match(new RegExp(`^http://${HOST}:${ctx.ports.knob}/[0-9a-f]{16}/$`));
                    const web = ctx.knobWeb.findLast(p => p.startsWith('knobCfg~')).split('~');
                    expect(web.slice(1, 4)).to.deep.equal(['0', '30', '/knobimg/']);
                    // screensaver by hand only: the page keeps the normal timeout, no jump right after the start
                    expect([device[5], web[5]]).to.deep.equal(['1', '0']);
                    // always all fields: both show the ring and enter a code like a safe
                    expect([device.length, web.length]).to.deep.equal([9, 9]);
                    expect([device[7], web[7]]).to.deep.equal(['0', '0']);
                    expect([device[8], web[8]]).to.deep.equal(['2', '2']);
                    await ctx.knobWeb.waitFor(p => p === 'timeout~2', { what: 'short timeout after the start' });
                    await ctx.knob.settle(600);
                    expect(ctx.knob.payloads()).to.include('timeout~15').and.to.not.include('timeout~2');
                },
                { ...BOTH, fromStart: true },
            );

            it('reports the version of the knob and of Tasmota apart', async () => {
                await ctx.waitForValue(ctx.panelState(KNOB.id, 'info.nspanel.displayVersion'), '0.0.9');
                await ctx.waitForValue(ctx.panelState(KNOB.id, 'info.tasmota.firmwareversion'), '16.1.0.1(nsknob)');
            });

            it('asks for no Berry driver and leaves Rule3 alone', () => {
                const commands = ctx.knob.tasmotaCommands.map(c => c.topic.toLowerCase());
                expect(commands).to.include('status0');
                expect(commands).to.not.include('getdriverversion');
                expect(commands).to.not.include('rule3');
                expect(commands).to.not.include('module');
            });

            it('the browser twin has no hardware buttons and the version of the knob', () => {
                expect(ctx.knobWeb.hello.model).to.equal('knob');
                expect(ctx.knobWeb.hello.buttons).to.equal(false);
                // also as long as the published version.json does not know the knob
                expect(ctx.knobWeb.hello.tftVersion).to.match(/^0\.0\.\d+$/);
            });
        });

        describe('grid', () => {
            before(async function () {
                this.timeout(30_000);
                await toMainPage(ctx.knob, HEADLINES.main);
            });

            step(
                'items: two colors, no value of a blind, mask of the second functions',
                async () => {
                    const { page } = await turn('bSubNext', HEADLINES.many);
                    expect(page).to.be.a('string');
                    await turn('bSubPrev', HEADLINES.main);
                    const last = ctx.knob.findLast(isMenuUpdate(HEADLINES.main));
                    const { items } = parseMenuUpdate(last);
                    expect(items[0]).to.include({ type: 'light2', name: 'Lamp' });
                    expect(items[1]).to.include({
                        type: 'switch',
                        color: `${color565(COLORS.off)}:${color565(COLORS.off2)}`,
                    });
                    expect(items[2]).to.include({ type: 'shutter2', value: '' });
                    // lamp and the button with a long press
                    expect(mask(last)).to.equal(0b1001);
                },
                DEVICE,
            );

            step(
                'a switched state brings the other two colors',
                async () => {
                    const mark = ctx.knob.mark();
                    await ctx.setState(IDS.socketSet, true, true);
                    await ctx.knob.waitFor(
                        p =>
                            isMenuUpdate(HEADLINES.main)(p) &&
                            parseMenuUpdate(p).items[1].color === `${color565(COLORS.on)}:${color565(COLORS.on2)}`,
                        { since: mark, what: 'both colors of on' },
                    );
                    await ctx.setState(IDS.socketSet, false, true);
                    await ctx.knob.waitFor(
                        p =>
                            isMenuUpdate(HEADLINES.main)(p) &&
                            parseMenuUpdate(p).items[1].color === `${color565(COLORS.off)}:${color565(COLORS.off2)}`,
                        { since: ctx.knob.mark() - 1, what: 'both colors of off' },
                    );
                },
                DEVICE,
            );

            step(
                'another page of the same card starts with pageType, 20 items in one message',
                async () => {
                    const { page, sent } = await turn('bSubNext', HEADLINES.many);
                    expect(pageTypeOf(sent[0])).to.equal('pageType~cardGrid');
                    const { items } = parseMenuUpdate(page);
                    expect(items).to.have.length(20);
                    for (const [i, item] of items.entries()) {
                        expect(item.name, `name ${i}`).to.match(/^Verb.*\.\.\.$/);
                        expect(item.color, `color ${i}`).to.contain(':');
                    }
                    expect(mask(page)).to.equal(0);
                },
                DEVICE,
            );

            step(
                'the rest of the items is the next page',
                async () => {
                    const { page, sent } = await turn('bSubNext', HEADLINES.many);
                    expect(pageTypeOf(sent[0])).to.equal('pageType~cardGrid');
                    const names = parseMenuUpdate(page)
                        .items.map(i => i.name)
                        .filter(n => n);
                    expect(names).to.deep.equal(Array.from({ length: MANY - 20 }, (_, i) => manyName(20 + i)));
                },
                DEVICE,
            );

            step(
                'thermostat: the entries keep their order, one press of the knob sets the temperature',
                async () => {
                    const { page } = await turn('bSubNext', HEADLINES.thermo);
                    const fields = page.split('~');
                    expect([fields[67], fields[73], fields[79]]).to.deep.equal(['A', 'B', 'C']);
                    await press(ctx.knob, buttonPress(fields[14], 'tempUpd', 225));
                    await ctx.waitForValue(IDS.knobTarget, 22.5);
                    // the end state of the step: the start value again (the page is updated every 2 s at most)
                    const mark = ctx.knob.mark();
                    await ctx.setState(IDS.knobTarget, 21, true);
                    await ctx.knob.waitFor(p => p.startsWith('entityUpd~') && p.split('~')[15] === '210', {
                        since: mark,
                        what: 'target temperature 21.0',
                    });
                },
                DEVICE,
            );

            it('a new value of a state headline: drawn with the page, the page list waits for its next reading', async function () {
                this.timeout(30_000);
                // early in the run: the headlines are read every 10 minutes from the start of the adapter on
                const isList = p => p.startsWith('pageList~');
                const value = 'Knob 2 W';
                let mark = ctx.knob.mark();
                await ctx.setState(
                    ctx.panelState(KNOB.id, 'cmd.goToNavigationPoint'),
                    ctx.config.knob.HEADLINE_PAGE,
                );
                await ctx.knob.waitFor(isMenuUpdate(HEADLINES.fromState), { since: mark, what: 'page with its headline' });
                const list = ctx.knob.payloads(mark).filter(isList);
                expect(list).to.have.length(1);
                expect(parseKnobPageListPart(list[0].split('~').slice(1)).entries[0].headline).to.equal(
                    HEADLINES.fromState,
                );
                await ctx.knob.settle(1100);
                mark = ctx.knob.mark();
                await ctx.setState(IDS.knobHeadline, value, true);
                // a page reads its headline when it is drawn, here for the new state of its item
                await ctx.setState(IDS.knobListSet, true, true);
                await ctx.knob.waitFor(isMenuUpdate(value), { since: mark, what: 'page with the new headline' });
                await ctx.knob.settle(1100);
                const sent = ctx.knob.payloads(mark);
                expect(sent.filter(p => isList(p) || p.startsWith('pageType~'))).to.deep.equal([]);
                await ctx.setState(IDS.knobHeadline, HEADLINES.fromState, true);
                mark = ctx.knob.mark();
                await ctx.setState(IDS.knobListSet, false, true);
                await ctx.knob.waitFor(isMenuUpdate(HEADLINES.fromState), { since: mark, what: 'the first headline' });
            });
        });

        describe('events', () => {
            before(async function () {
                this.timeout(30_000);
                await toMainPage(ctx.knob, HEADLINES.main);
            });

            it('takes a click right after the page', async () => {
                await turn('bSubNext', HEADLINES.many);
                await ctx.knob.settle(600);
                const mark = ctx.knob.mark();
                await ctx.knob.send(buttonPress('bSubPrev', 'button'));
                const page = await ctx.knob.waitFor(isMenuUpdate(HEADLINES.main), { since: mark });
                // no settle: the NSPanel ignores this press for 200 ms after the pageType
                await ctx.knob.send(buttonPress(parseMenuUpdate(page).items[1].id, 'button'));
                await ctx.waitForValue(IDS.socketSet, true, 3000);
                await ctx.setState(IDS.socketSet, false, true);
            });

            it('a double click runs the long press of the item', async () => {
                const { items } = parseMenuUpdate(ctx.knob.findLast(isMenuUpdate(HEADLINES.main)));
                await ctx.knob.send(`event,buttonPress3,${items[3].id},button`);
                await ctx.waitForValue(IDS.knobLong, true);
                expect((await ctx.getState(IDS.knobButton)).val).to.equal(false);
                await ctx.setState(IDS.knobLong, false, true);
            });

            step(
                'light popup and back to the same page',
                async () => {
                    const { items } = parseMenuUpdate(ctx.knob.findLast(isMenuUpdate(HEADLINES.main)));
                    const mark = await press(ctx.knob, `event,pageOpenDetail,popupLight,${items[0].id}`);
                    await ctx.knob.waitFor(`entityUpdateDetail~${items[0].id}~`, { since: mark });
                    const closed = await press(ctx.knob, buttonPress('popupLight', 'bExit'));
                    await ctx.knob.waitFor(isMenuUpdate(HEADLINES.main), { since: closed });
                    // one page change, one pageType
                    const types = ctx.knob.payloads(closed).filter(p => p.startsWith('pageType~'));
                    expect(types.map(pageTypeOf)).to.deep.equal(['pageType~cardGrid']);
                },
                DEVICE,
            );

            step(
                'a notification: popupNotify with the whole text',
                async () => {
                    const text = 'Die Waschmaschine ist fertig. '.repeat(50).trim();
                    const mark = ctx.knob.mark();
                    await sendTo('setPopupNotification', {
                        panel: KNOB.topic,
                        headline: 'Knob',
                        text,
                        icon: 'home',
                        buttonLeft: 'No',
                        buttonRight: 'Yes',
                    });
                    await ctx.knob.waitFor(p => p === 'pageType~popupNotify', { since: mark });
                    const detail = await ctx.knob.waitFor('entityUpdateDetail~', { since: mark });
                    const fields = detail.split('~');
                    expect(fields.slice(2, 10)).to.include.members(['Knob', 'No', 'Yes']);
                    expect(fields[10].length).to.be.within(850, 1000);
                    expect(fields[10]).to.match(/\.\.\.$/);
                    expect(fields[14]).to.equal(icon('home'));
                    const answered = await press(ctx.knob, buttonPress(fields[1], 'notifyAction', 'button3'));
                    await ctx.knob.waitFor(isMenuUpdate(HEADLINES.main), { since: answered });
                },
                DEVICE,
            );
        });

        describe('notification with a large icon', () => {
            step(
                'is popupNotify3 with every icon and the whole text',
                async () => {
                    const text = 'Leck im Keller, bitte sofort nachsehen und den Haupthahn schliessen. '.repeat(5).trim();
                    const mark = ctx.knob.mark();
                    await sendTo('setPopupNotification', {
                        panel: KNOB.topic,
                        headline: 'Knob',
                        text,
                        icon: 'ab-testing',
                        largeIcon: true,
                        buttonLeft: 'No',
                        buttonRight: 'Yes',
                    });
                    await ctx.knob.waitFor(p => p === 'pageType~popupNotify3', { since: mark });
                    const fields = (await ctx.knob.waitFor('entityUpdateDetail~', { since: mark })).split('~');
                    expect(fields[2]).to.equal(icon('ab-testing'));
                    expect(fields[4]).to.equal(text);
                    expect([fields[7], fields[9]]).to.deep.equal([icon('close-thick'), icon('check-bold')]);
                    const answered = await press(ctx.knob, buttonPress(fields[1], 'notifyAction', 'button3'));
                    await ctx.knob.waitFor(isMenuUpdate(HEADLINES.main), { since: answered });
                },
                DEVICE,
            );
        });

        describe('signal', () => {
            step(
                'is popupNotify4 with blink, two colors and the icon, a press answers with button3',
                async () => {
                    const mark = ctx.knob.mark();
                    await sendTo('setPopupNotification', {
                        panel: KNOB.topic,
                        id: 'e2e-signal',
                        signal: true,
                        blink: true,
                        color1: '#ff0000',
                        color2: '#ffff00',
                        icon: 'bell-ring',
                    });
                    await ctx.knob.waitFor(p => p === 'pageType~popupNotify4', { since: mark });
                    const fields = (await ctx.knob.waitFor('entityUpdateDetail~', { since: mark })).split('~');
                    expect(fields.slice(2)).to.deep.equal([
                        '1',
                        color565('#ff0000'),
                        color565('#ffff00'),
                        icon('bell-ring'),
                    ]);
                    const answered = await press(ctx.knob, buttonPress(fields[1], 'notifyAction', 'button3'));
                    await ctx.knob.waitFor(isMenuUpdate(HEADLINES.main), { since: answered });
                },
                DEVICE,
            );
        });

        describe('popups', () => {
            /** @type {Record<string, { type: string, id: string }>} items of the page by name */
            let items;
            before(async function () {
                this.timeout(30_000);
                await toMainPage(ctx.knob, HEADLINES.main);
                for (const headline of [HEADLINES.many, HEADLINES.many, HEADLINES.thermo]) {
                    await turn('bSubNext', headline);
                }
                const { page } = await turn('bSubNext', HEADLINES.popups);
                items = Object.fromEntries(parseMenuUpdate(page).items.map(i => [i.name, i]));
            });

            step(
                'two targets on the left: both icons and colors, a double click takes the second one',
                async () => {
                    const page = ctx.knob.findLast(isMenuUpdate(HEADLINES.popups)).split('~');
                    expect(page.slice(2, 5)).to.deep.equal([
                        'button',
                        'bUp',
                        `${icon('arrow-left-bold')}:${icon('arrow-up-bold')}`,
                    ]);
                    expect(page[5]).to.match(/^\d+:\d+$/);
                    expect(page.slice(6, 8)).to.deep.equal(['', '']);
                    await turn('bUp', HEADLINES.thermo);
                    await turn('bSubNext', HEADLINES.popups);
                    const mark = await press(ctx.knob, 'event,buttonPress3,bUp,button');
                    await ctx.knob.waitFor(isMenuUpdate(HEADLINES.main), { since: mark, what: HEADLINES.main });
                    for (const headline of [HEADLINES.many, HEADLINES.many, HEADLINES.thermo, HEADLINES.popups]) {
                        await turn('bSubNext', headline);
                    }
                },
                DEVICE,
            );

            it('a second function for fan and sliders, none for the selection', () => {
                const page = ctx.knob.findLast(isMenuUpdate(HEADLINES.popups));
                const names = parseMenuUpdate(page).items.map(i => i.name);
                const marked = names.filter((_, k) => (mask(page) >> k) & 1);
                expect(marked).to.deep.equal(['Fan', 'Slider', 'Volume']);
            });

            for (const [name, type, popup, count] of [
                ['Blind', 'shutter2', 'popupShutter2', 22],
                ['Timer', 'timer', 'popupTimer', 13],
                ['Fan', 'fan', 'popupFan', 9],
                ['Slider', 'number', 'popupSlider', 28],
                ['Volume', 'number', 'popupSlider', 28],
                ['Gate', 'shutter', 'popupShutter', 19],
                ['Lock', 'shutter', 'popupShutter', 19],
            ]) {
                step(
                    `${name}: the knob opens ${popup} itself and gets the content, back to the same page`,
                    async () => {
                        const { type: sent, id } = items[name];
                        expect(sent).to.equal(type);
                        let mark = await press(ctx.knob, `event,pageOpenDetail,${popup},${id}`);
                        const detail = (await ctx.knob.waitFor(`entityUpdateDetail~${id}~`, { since: mark })).split('~');
                        expect(detail.length - 1).to.equal(count);
                        expect(ctx.knob.payloads(mark).filter(p => p.startsWith('pageType~'))).to.deep.equal([]);
                        mark = await press(ctx.knob, buttonPress(popup, 'bExit'));
                        await ctx.knob.waitFor(isMenuUpdate(HEADLINES.popups), { since: mark });
                    },
                    DEVICE,
                );
            }

            it('the events of the popups reach the states', async () => {
                for (const [name, popup, action, value, id, expected] of [
                    ['Fan', 'popupFan', 'number-set', 3, `${IDS.fan}.SPEED`, 3],
                    ['Fan', 'popupFan', 'mode-preset_modes', 0, `${IDS.fan}.MODE`, 0],
                    ['Slider', 'popupSlider', 'positionSlider1', 5, `${IDS.slider}.SET`, 5],
                    ['Slider', 'popupSlider', 'positionSlider2', 30, `${IDS.slider}.SET2`, 30],
                    ['Volume', 'popupSlider', 'positionSlider1', 50, `${IDS.volume}.SET`, 50],
                    ['Gate', 'popupShutter', 'up', '', `${IDS.gate}.SET`, true],
                    ['Lock', 'popupShutter', 'down', '', `${IDS.lock}.SET`, false],
                ]) {
                    const before = (await ctx.getState(id)).ts;
                    const mark = await press(ctx.knob, `event,pageOpenDetail,${popup},${items[name].id}`);
                    await ctx.knob.waitFor(`entityUpdateDetail~${items[name].id}~`, { since: mark });
                    await ctx.knob.send(buttonPress(items[name].id, action, value));
                    await ctx.waitForState(
                        id,
                        (val, st) => !!st && st.ts > before && val === expected,
                    );
                    const closed = await press(ctx.knob, buttonPress(popup, 'bExit'));
                    await ctx.knob.waitFor(isMenuUpdate(HEADLINES.popups), { since: closed });
                }
            });

            step(
                'the lamp as a page: opened by the adapter with its own page number, back with the exit of the popup',
                async () => {
                    let mark = await press(ctx.knob, buttonPress(items['To lamp'].id, 'button'));
                    const type = (await ctx.knob.waitFor('pageType~popupLight', { since: mark })).split('~');
                    // no field more than on an NSPanel
                    expect(type).to.have.length(5);
                    expect(type[2]).to.equal(LAMP.title);
                    const pageOf = id => id.split('?')[0];
                    expect(pageOf(type[3])).to.not.equal(pageOf(items['To lamp'].id));
                    // the knob gets the real timeout and tells its end itself
                    await ctx.knob.waitFor('timeout~15', { since: mark });
                    await press(ctx.knob, `event,pageOpenDetail,popupLight,${type[3]}`);
                    await ctx.knob.waitFor(`entityUpdateDetail~${type[3]}~`, { since: mark });
                    mark = await press(ctx.knob, buttonPress('popupLight', 'bExit'));
                    await ctx.knob.waitFor(isMenuUpdate(HEADLINES.popups), { since: mark });
                    mark = await press(ctx.knob, buttonPress(items['To lamp'].id, 'button'));
                    await ctx.knob.waitFor('pageType~popupLight', { since: mark });
                    mark = await press(ctx.knob, 'event,sleepReached,popupLight2');
                    const saver = await ctx.knob.waitFor('weatherUpdate~', { since: mark });
                    // the number of the screensaver is another one: so the knob tells a popup from a page
                    expect(pageOf(saver.split('~')[38])).to.not.equal(pageOf(type[3]));
                },
                DEVICE,
            );
        });

        describe('screensaver', () => {
            it('a dimmed page sets info.standby and stays', async () => {
                const id = ctx.panelState(KNOB.id, 'info.standby');
                const mark = ctx.knob.mark();
                await ctx.knob.send('event,standby,cardGrid,1,0');
                await ctx.waitForValue(id, true);
                await ctx.knob.send('event,standby,cardGrid,0,80');
                await ctx.waitForValue(id, false);
                expect(ctx.knob.payloads(mark).filter(p => p.startsWith('pageType~'))).to.deep.equal([]);
            });

            step(
                'is always tiles: favorit in front, names and values, mask and picture at the end',
                async () => {
                    const marks = {};
                    for (const name of ['knob', 'knobWeb']) {
                        marks[name] = await press(ctx[name], 'event,sleepReached,cardGrid');
                    }
                    for (const name of ['knob', 'knobWeb']) {
                        const since = marks[name];
                        await ctx[name].waitFor('pageType~screensaver5~', { since });
                        // a picture from a state is looked up first, until then the field is empty
                        const hasPicture = p => p.startsWith('weatherUpdate~') && p.split('~')[80] !== '';
                        const f = (await ctx[name].waitFor(hasPicture, { since, what: 'picture' })).split('~');
                        expect(f.slice(3, 7)).to.include.members([icon('weather-sunny'), '21,5°C']);
                        expect([f[11], f[12]]).to.deep.equal(['Hum', '48%']);
                        expect(f[39]).to.equal(icon('power-off'));
                        expect(f[40]).to.equal(`${color565(COLORS.off)}:${color565(COLORS.off2)}`);
                        // a state without texts for on and off brings its name only
                        expect([f[41], f[42]]).to.deep.equal(['Socket', '']);
                        expect([f[47], f[48]]).to.deep.equal(['Power', '1234W']);
                        expect(f[79]).to.equal('2');
                        expect(f[80]).to.match(/^w-sonnig-[0-9a-f]{8}$/);
                        // the main icon: never with an id, two colors
                        const colors = `${color565(COLORS.on)}:${color565(COLORS.on2)}`;
                        expect(f.slice(81)).to.deep.equal([
                            '',
                            '',
                            icon('home-thermometer'),
                            colors,
                            'Main icon',
                            '21,5°C',
                        ]);
                    }
                },
                BOTH,
            );

            it('the picture can be loaded, from the own port and from the web panel server', async () => {
                const id = ctx.knob.findLast(p => p.startsWith('weatherUpdate~')).split('~')[80];
                const base = ctx.knob
                    .findLast(p => p.startsWith('knobCfg~'))
                    .split('~')[3]
                    .replace(HOST, '127.0.0.1');
                const web = `http://127.0.0.1:${ctx.ports.web}/knobimg/`;
                for (const url of [`${base}${id}.rgb`, `${web}${id}.rgb`]) {
                    const answer = await fetch(url);
                    expect(answer.status, url).to.equal(200);
                    const data = Buffer.from(await answer.arrayBuffer());
                    expect(data.length, url).to.equal(58_624);
                    expect(data.toString('latin1', 0, 4), url).to.equal('KIMG');
                }
                for (const url of [`${web}w-sonnig-00000000.rgb`, `${new URL(base).origin}/${id}.rgb`]) {
                    expect((await fetch(url)).status, url).to.equal(404);
                }
            });

            it('a click on an indicator runs its action, the screensaver stays', async () => {
                const f = ctx.knob.findLast(p => p.startsWith('weatherUpdate~')).split('~');
                expect([f[53], f[54]]).to.deep.equal(['Switch', 'off']);
                const mark = await press(ctx.knob, buttonPress(f[50], 'button', 2));
                await ctx.waitForValue(IDS.socket2Set, true);
                await ctx.knob.waitFor(p => p.startsWith('weatherUpdate~') && p.split('~')[54] === 'on', {
                    since: mark,
                    what: 'indicator switched on',
                });
                expect(ctx.knob.payloads(mark).filter(p => p.startsWith('pageType~'))).to.deep.equal([]);
                await ctx.setState(IDS.socket2Set, false, true);
            });

            it('a click where nothing can be pressed leaves it: the favorit and an indicator without action', async () => {
                const f = ctx.knob.findLast(p => p.startsWith('weatherUpdate~')).split('~');
                expect(f[2], 'id of the favorit').to.equal('');
                for (const event of [buttonPress('screensaver', 'bExit', 2), buttonPress(f[38], 'button', 2)]) {
                    const mark = await press(ctx.knob, event);
                    await ctx.knob.waitFor(isMenuUpdate(HEADLINES.main), { since: mark, what: `page after ${event}` });
                    const back = await press(ctx.knob, 'event,sleepReached,cardGrid');
                    await ctx.knob.waitFor('weatherUpdate~', { since: back });
                }
            });

            it('the press that wakes: standby brightness 0 always, from 1 on with the double click option', async function () {
                this.timeout(60_000);
                const cmd = sub => ctx.panelState(KNOB.id, `cmd.${sub}`);
                const old = {};
                for (const id of [cmd('dim.standby'), cmd('dim.nightStandby'), cmd('screenSaver.doubleClick')]) {
                    old[id] = (await ctx.getState(id)).val;
                }
                const f = ctx.knob.findLast(p => p.startsWith('weatherUpdate~')).split('~');
                const key = f[50];
                const tap = ctx.panelState(KNOB.id, 'buttons.indicator-3');
                const pages = mark => ctx.knob.payloads(mark).filter(p => p.startsWith('pageType~'));
                try {
                    for (const [standby, doubleClick, wakes] of [
                        [0, true, true],
                        [0, false, true],
                        [1, true, true],
                        [1, false, false],
                    ]) {
                        const what = `standby ${standby}, double click ${doubleClick}`;
                        for (const [id, val] of [
                            // the schedule takes the value of the night depending on the time of the run
                            [cmd('dim.standby'), standby],
                            [cmd('dim.nightStandby'), standby],
                            [cmd('screenSaver.doubleClick'), doubleClick],
                        ]) {
                            await ctx.setState(id, val);
                        }
                        await ctx.knob.settle(600);
                        // an indicator with an action
                        const before = (await ctx.getState(tap))?.ts ?? 0;
                        let mark = await press(ctx.knob, buttonPress(key, 'button', 1));
                        if (wakes) {
                            await ctx.knob.settle(600);
                            expect((await ctx.getState(IDS.socket2Set)).val, what).to.equal(false);
                            expect((await ctx.getState(tap))?.ts ?? 0, what).to.equal(before);
                            await press(ctx.knob, buttonPress(key, 'button', 2));
                        }
                        await ctx.waitForValue(IDS.socket2Set, true);
                        expect(pages(mark), what).to.deep.equal([]);
                        await ctx.setState(IDS.socket2Set, false, true);
                        // the favorit
                        await ctx.knob.settle(600);
                        mark = await press(ctx.knob, buttonPress('screensaver', 'bExit', 1));
                        if (wakes) {
                            await ctx.knob.settle(600);
                            expect(pages(mark), what).to.deep.equal([]);
                            mark = await press(ctx.knob, buttonPress('screensaver', 'bExit', 2));
                        }
                        await ctx.knob.waitFor(isMenuUpdate(HEADLINES.main), { since: mark, what: `page, ${what}` });
                        const back = await press(ctx.knob, 'event,sleepReached,cardGrid');
                        await ctx.knob.waitFor('weatherUpdate~', { since: back });
                    }
                } finally {
                    for (const [id, val] of Object.entries(old)) {
                        await ctx.setState(id, val);
                    }
                }
            });

            it('every rotate event writes the state, also with the same value', async () => {
                const id = ctx.panelState(KNOB.id, 'buttons.rotate');
                await ctx.knob.send('event,rotate,-3');
                const first = await ctx.waitForValue(id, -3);
                expect(first.ack).to.equal(true);
                await new Promise(resolve => setTimeout(resolve, 50));
                await ctx.knob.send('event,rotate,-3');
                await ctx.waitForState(id, (val, st) => val === -3 && !!st && st.ts > first.ts);
                await ctx.knobWeb.send('event,rotate,2');
                await ctx.waitForValue(ctx.panelState(KNOB_WEB.id, 'buttons.rotate'), 2);
                expect(await ctx.getState(ctx.panelState(ctx.config.NSPANEL.id, 'buttons.rotate'))).to.not.be.ok;
            });

            it('the acceleration is a state: a written value goes out as knobCfg at once, with all fields', async function () {
                this.timeout(30_000);
                const isCfg = p => p.startsWith('knobCfg~');
                const id = ctx.panelState(KNOB.id, 'cmd.knobAcceleration');
                const start = await ctx.waitForValue(id, 0);
                expect(start.ack).to.equal(true);
                const before = ctx.knob.findLast(isCfg).split('~');
                expect(before).to.have.length(9);
                expect(before.slice(6)).to.deep.equal(['0', '0', '2']);
                await ctx.knob.settle(600);
                const mark = ctx.knob.mark();
                const webMark = ctx.knobWeb.mark();
                // a slider that is dragged, the last value beyond the limit
                for (const value of [10, 20, 250]) {
                    await ctx.setState(id, value);
                }
                const cfg = await ctx.knob.waitFor(p => isCfg(p) && p.split('~')[6] === '100', {
                    since: mark,
                    what: 'knobCfg with the acceleration',
                });
                expect(cfg.split('~')).to.deep.equal([...before.slice(0, 6), '100', '0', '2']);
                const confirmed = await ctx.waitForState(id, (val, st) => val === 100 && !!st && st.ack);
                expect(confirmed.val).to.equal(100);
                await ctx.knob.settle(600);
                const sent = ctx.knob.payloads(mark);
                // no flood, and the knob builds nothing new
                expect(sent.filter(isCfg).length).to.be.within(1, 2);
                expect(sent.filter(p => p.startsWith('pageType~') || p.startsWith('entityUpd'))).to.deep.equal([]);
                // the twin is another panel with a state of its own
                expect(ctx.knobWeb.payloads(webMark).filter(isCfg)).to.deep.equal([]);
                await ctx.waitForValue(ctx.panelState(KNOB_WEB.id, 'cmd.knobAcceleration'), 0);
                expect(await ctx.getState(ctx.panelState(ctx.config.NSPANEL.id, 'cmd.knobAcceleration'))).to.not.be.ok;
                // back to the default for what follows
                const back = ctx.knob.mark();
                await ctx.setState(id, 0);
                await ctx.knob.waitFor(p => isCfg(p) && p.split('~')[6] === '0', {
                    since: back,
                    what: 'knobCfg without',
                });
                await ctx.knob.settle(600);
            });
        });

        describe('analog clock', () => {
            const CLOCKS = { panels: ['knobClock', 'knobClockWeb'] };
            const { KNOB_CLOCK, KNOB_CLOCK_WEB } = ctx.config.knob;
            const isWeather = p => p.startsWith('weatherUpdate~');
            /**
             * Waits for a `weatherUpdate` whose main icon has this value.
             *
             * @param {string} name name of the panel in the context
             * @param {number} since mark of the panel
             * @param {string} value field 89
             * @returns {Promise<string[]>} the fields of the message
             */
            const weatherWith = async (name, since, value) =>
                (
                    await ctx[name].waitFor(p => isWeather(p) && p.split('~')[89] === value, {
                        since,
                        what: `weatherUpdate with the value ${value}`,
                    })
                ).split('~');

            before(async function () {
                this.timeout(60_000);
                await ctx.setState(IDS.knobDim, 35, true);
                await ctx.setState(IDS.knobSwitch, false, true);
                const isMain = isMenuUpdate(HEADLINES.clock);
                await ctx.knobClock.connect();
                await ctx.knobClock.waitFor(isMain, { timeout: 30_000, what: 'start page of the knob with the clock' });
                await ctx.knobClockWeb.connect();
                await ctx.knobClockWeb.waitFor(isMain, { timeout: 30_000, what: 'start page of its browser twin' });
            });

            after(async () => {
                await ctx.setState(IDS.knobDim, 35, true);
                await ctx.setState(IDS.knobSwitch, false, true);
            });

            step(
                'knobCfg tells the kind of the screensaver in field 7, before the first page',
                () => {
                    for (const name of CLOCKS.panels) {
                        const sent = ctx[name].payloads();
                        const cfg = sent.findLast(p => p.startsWith('knobCfg~'));
                        expect(cfg.split('~'), name).to.have.length(9);
                        expect(cfg.split('~')[7], name).to.equal('1');
                        expect(sent.indexOf(cfg), name).to.be.below(sent.findIndex(p => p.startsWith('pageType~card')));
                    }
                },
                { ...CLOCKS, fromStart: true },
            );

            step(
                'weatherUpdate has 96 fields: nothing at the rim, the large picture, value of the main icon, date window',
                async () => {
                    const marks = {};
                    for (const name of CLOCKS.panels) {
                        marks[name] = await press(ctx[name], 'event,sleepReached,cardGrid');
                    }
                    const fields = {};
                    for (const name of CLOCKS.panels) {
                        const since = marks[name];
                        await ctx[name].waitFor('pageType~screensaver5~', { since });
                        // the one with a picture from a state first looks it up, until then the field is empty
                        const hasPicture = p => isWeather(p) && p.split('~')[80] !== '';
                        const f = (await ctx[name].waitFor(hasPicture, { since, what: 'picture' })).split('~');
                        fields[name] = f;
                        expect(f.length - 1, name).to.equal(96);
                        expect(f.slice(3, 7), name).to.include.members([icon('weather-sunny'), '21,5°C']);
                        // bottom and indicators are configured and stay empty
                        expect(f.slice(7, 79).join(''), name).to.equal('');
                        expect(f[79], name).to.equal('0');
                        expect(f[80], name).to.match(/^w197-sonnig-[0-9a-f]{8}$/);
                        expect(f[87], name).to.equal('');
                        expect(f[96], name).to.match(/^\p{Lu}\p{L} ([1-9]|[12]\d|3[01])$/u);
                        // the hands need the time of day, it follows the values
                        await ctx[name].waitFor(p => /^time~\d{1,2}:\d{2}/.test(p), { since, what: 'time of day' });
                    }
                    // a number the adapter sets: range, step and unit of the datapoint
                    expect(fields.knobClock.slice(81, 87)).to.deep.equal([
                        '',
                        '',
                        icon('floor-lamp'),
                        String(color565(COLORS.on)),
                        'Dimmer',
                        '35%',
                    ]);
                    expect(fields.knobClock.slice(88, 96)).to.deep.equal(['number', '35', '0', '100', '5', '%', '', '']);
                    // a switch: both colors and both texts
                    expect(fields.knobClockWeb.slice(83, 87)).to.deep.equal([
                        icon('floor-lamp'),
                        String(color565(COLORS.off)),
                        'Switch',
                        'off',
                    ]);
                    expect(fields.knobClockWeb.slice(88, 96)).to.deep.equal([
                        'boolean',
                        '0',
                        '',
                        '',
                        '1',
                        '',
                        `${color565(COLORS.on)}:${color565(COLORS.off)}`,
                        'on?off',
                    ]);
                },
                CLOCKS,
            );

            it('the large picture can be loaded, from the own port and from the web panel server', async () => {
                const id = ctx.knobClock.findLast(isWeather).split('~')[80];
                const base = ctx.knobClock
                    .findLast(p => p.startsWith('knobCfg~'))
                    .split('~')[3]
                    .replace(HOST, '127.0.0.1');
                for (const url of [`${base}${id}.rgb`, `http://127.0.0.1:${ctx.ports.web}/knobimg/${id}.rgb`]) {
                    const answer = await fetch(url);
                    expect(answer.status, url).to.equal(200);
                    const data = Buffer.from(await answer.arrayBuffer());
                    expect(data.length, url).to.equal(116_443);
                    expect(data.toString('latin1', 0, 4), url).to.equal('KIMG');
                    expect([data.readUInt16LE(6), data.readUInt16LE(8)], url).to.deep.equal([197, 197]);
                }
            });

            step(
                'a number: rotate with a value sets the datapoint, a new weatherUpdate follows',
                async () => {
                    const rotate = ctx.panelState(KNOB_CLOCK.id, 'buttons.rotate');
                    let mark = ctx.knobClock.mark();
                    await ctx.knobClock.send('event,rotate,1,40');
                    const written = await ctx.waitForValue(IDS.knobDim, 40);
                    expect(written.ack).to.equal(false);
                    await ctx.waitForValue(rotate, 1);
                    // the device confirms
                    await ctx.setState(IDS.knobDim, 40, true);
                    const f = await weatherWith('knobClock', mark, '40');
                    expect(f.length - 1).to.equal(96);
                    expect(f[86]).to.equal('40%');
                    expect(f.slice(88, 94)).to.deep.equal(['number', '40', '0', '100', '5', '%']);
                    // beyond the range: limited; off the grid: the next step
                    mark = ctx.knobClock.mark();
                    await ctx.knobClock.send('event,rotate,5,250');
                    await ctx.waitForValue(IDS.knobDim, 100);
                    await ctx.setState(IDS.knobDim, 100, true);
                    await weatherWith('knobClock', mark, '100');
                    mark = ctx.knobClock.mark();
                    await ctx.knobClock.send('event,rotate,-3,62');
                    await ctx.waitForValue(IDS.knobDim, 60);
                    await ctx.setState(IDS.knobDim, 60, true);
                    await weatherWith('knobClock', mark, '60');
                    // without a value and with one that is none: the steps are written, the datapoint stays
                    await ctx.knobClock.send('event,rotate,-2');
                    await ctx.waitForValue(rotate, -2);
                    await ctx.knobClock.send('event,rotate,4,x');
                    await ctx.waitForValue(rotate, 4);
                    await ctx.knobClock.settle(600);
                    expect((await ctx.getState(IDS.knobDim)).val).to.equal(60);
                },
                CLOCKS,
            );

            step(
                'a switch: rotate with 1 and 0 sets the datapoint, a new weatherUpdate follows',
                async () => {
                    let mark = ctx.knobClockWeb.mark();
                    await ctx.knobClockWeb.send('event,rotate,1,1');
                    const written = await ctx.waitForValue(IDS.knobSwitch, true);
                    expect(written.ack).to.equal(false);
                    await ctx.waitForValue(ctx.panelState(KNOB_CLOCK_WEB.id, 'buttons.rotate'), 1);
                    await ctx.setState(IDS.knobSwitch, true, true);
                    const on = await weatherWith('knobClockWeb', mark, '1');
                    expect([on[84], on[86]]).to.deep.equal([String(color565(COLORS.on)), 'on']);
                    // colors and texts of both states stay
                    expect(on.slice(94, 96)).to.deep.equal([`${color565(COLORS.on)}:${color565(COLORS.off)}`, 'on?off']);
                    // anything but 1 and 0 is no value of a switch
                    await ctx.knobClockWeb.send('event,rotate,2,7');
                    await ctx.waitForValue(ctx.panelState(KNOB_CLOCK_WEB.id, 'buttons.rotate'), 2);
                    await ctx.knobClockWeb.settle(600);
                    expect((await ctx.getState(IDS.knobSwitch)).val).to.equal(true);
                    mark = ctx.knobClockWeb.mark();
                    await ctx.knobClockWeb.send('event,rotate,-2,0');
                    await ctx.waitForValue(IDS.knobSwitch, false);
                    await ctx.setState(IDS.knobSwitch, false, true);
                    const off = await weatherWith('knobClockWeb', mark, '0');
                    expect([off[84], off[86]]).to.deep.equal([String(color565(COLORS.off)), 'off']);
                },
                CLOCKS,
            );

            it('a picture in a state: every write shows it on both screensavers, the last good one stays', async function () {
                this.timeout(60_000);
                const isPicture = p => isWeather(p) && /^u197-[0-9a-f]{8}$/.test(p.split('~')[80]);
                const isSmall = p => isWeather(p) && /^u-[0-9a-f]{8}$/.test(p.split('~')[80]);
                // the ring of the first knob has the same state as source
                const shown = await press(ctx.knob, 'event,sleepReached,cardGrid');
                await ctx.knob.waitFor('weatherUpdate~', { since: shown });
                const small = [];
                const photo = color => {
                    const data = Buffer.alloc(300 * 500 * 4);
                    for (let i = 0; i < data.length; i += 4) {
                        data.set([...color, 255], i);
                    }
                    return jpeg.encode({ width: 300, height: 500, data }, 80).data.toString('base64');
                };
                const ids = [];
                for (const value of [photo([200, 30, 30]), `data:image/jpeg;base64,${photo([30, 30, 200])}`]) {
                    const mark = ctx.knobClock.mark();
                    const ring = ctx.knob.mark();
                    await ctx.setState(IDS.knobPicture, value, true);
                    // at most one picture in 5 s
                    const payload = await ctx.knobClock.waitFor(isPicture, {
                        since: mark,
                        timeout: 15_000,
                        what: 'weatherUpdate with the picture of the state',
                    });
                    ids.push(payload.split('~')[80]);
                    const onRing = await ctx.knob.waitFor(isSmall, {
                        since: ring,
                        timeout: 15_000,
                        what: 'ring screensaver with the picture of the state',
                    });
                    small.push(onRing.split('~')[80]);
                }
                expect(ids[0]).to.not.equal(ids[1]);
                expect(small[0]).to.not.equal(small[1]);
                const base = ctx.knobClock
                    .findLast(p => p.startsWith('knobCfg~'))
                    .split('~')[3]
                    .replace(HOST, '127.0.0.1');
                const data = Buffer.from(await (await fetch(`${base}${ids[1]}.rgb`)).arrayBuffer());
                expect(data.length).to.equal(116_443);
                expect(data[16 + 2]).to.be.above(150);
                // no picture: nothing is sent
                const mark = ctx.knobClock.mark();
                await ctx.setState(IDS.knobPicture, 'nothing', true);
                await ctx.knobClock.settle(6000);
                expect(ctx.knobClock.payloads(mark).filter(isWeather)).to.deep.equal([]);
            });

            it('a value sets nothing once the screensaver is left, and never on the ring', async () => {
                const mark = await press(ctx.knobClock, buttonPress('screensaver', 'bExit', 2));
                await ctx.knobClock.waitFor('pageType~cardGrid', { since: mark });
                await ctx.knobClock.send('event,rotate,1,20');
                await ctx.waitForValue(ctx.panelState(KNOB_CLOCK.id, 'buttons.rotate'), 1);
                // the ring of the first knob: the value of an event is ignored
                await ctx.knob.send('event,rotate,3,20');
                await ctx.waitForValue(ctx.panelState(KNOB.id, 'buttons.rotate'), 3);
                await ctx.knobClock.settle(600);
                expect((await ctx.getState(IDS.knobDim)).val).to.equal(60);
            });
        });

        describe('firmware', () => {
            it('never gets a TFT, a Berry driver or the normal Tasmota image', async function () {
                this.timeout(60_000);
                const before = ctx.knob.tasmotaCommands.length;
                const message = { topic: KNOB.topic, tasmotaIP: '127.0.0.1', model: 'eu', useBetaTFT: false };
                // the published version.json has no address of an image
                for (const command of ['updateTasmota', 'tftInstallSendToMQTT', 'tftInstallSendTo']) {
                    const answer = await sendTo(command, { ...message, tasmotaIP: '' });
                    expect(answer, command).to.have.property('error').that.matches(/^sendToKnobNoImage$/);
                }
                const berry = await sendTo('berryInstallSendTo', message);
                expect(berry).to.deep.equal({ error: 'sendToKnobNoBerry' });
                await ctx.knob.settle(600);
                const sent = ctx.knob.tasmotaCommands.map(c => `${c.topic} ${c.payload}`);
                expect(sent.slice(before)).to.deep.equal([]);
                expect(sent.join('\n')).to.not.match(/ota\.tasmota\.com|FlashNextion|autoexec|OtaUrl/i);
            });

            it('refuses the setup of a device without the image of the knob', async function () {
                this.timeout(60_000);
                // nothing answers on this address
                const message = { tasmotaIP: '127.0.0.1:1', model: 'knob' };
                expect(await sendTo('knobInitCheck', message)).to.deep.equal({ error: 'sendToTasmotaNotReachable' });
                expect(await sendTo('knobInitCheck', { model: 'knob' })).to.deep.equal({ error: 'sendToDeviceNotFound' });
            });

            it('reaches a freshly flashed Tasmota: its HTTP API answers only with a Referer (SetOption128 0)', async () => {
                const requests = [];
                const server = http.createServer((req, res) => {
                    requests.push(`${req.method} ${req.url}`);
                    // HttpCheckPriviledgedAccess of Tasmota: no answer at all
                    if (req.headers.referer !== 'http://127.0.0.1/') {
                        req.socket.destroy();
                        return;
                    }
                    res.end(JSON.stringify({ StatusFWR: { Version: '16.1.0.1(nsknob)' } }));
                });
                await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
                try {
                    const message = { tasmotaIP: `127.0.0.1:${server.address().port}`, model: 'knob' };
                    expect(await sendTo('knobInitCheck', message)).to.deep.equal({});
                    expect(requests).to.have.length(1);
                    expect(decodeURIComponent(requests[0])).to.match(/cmnd=Status 2$/);
                } finally {
                    await new Promise(resolve => server.close(resolve));
                }
            });

            it('the maintenance table shows both versions with their parts and no Berry driver', async function () {
                this.timeout(60_000);
                const answer = await sendTo('refreshMaintainTable', {});
                const row = answer.native._maintainPanels.find(r => r._topic === KNOB.topic);
                expect(row).to.include({ _nsPanelModel: 'knob', _noBerry: true, _isEmulator: false });
                expect(row._tasmotaVersion).to.match(/^v16\.1\.0\.1/);
                expect(row._tftVersion).to.match(/^v0\.0\.9/);
            });
        });

        describe('media page', () => {
            const { MEDIA, mediaState } = ctx.config.knob;
            const PANELS = { knob: KNOB, knobWeb: KNOB_WEB };
            const isMedia = p => p.startsWith('entityUpd~') && p.split('~')[14] === 'media';
            /** @type {import('node:http').Server} */
            let server;
            const requests = [];
            /** a PNG of 64 x 32: the left half red, the right half blue - the square in its middle has both */
            const cover = () => {
                const { crc32, deflateSync } = require('node:zlib');
                const [width, height] = [64, 32];
                const rows = Buffer.alloc((width * 3 + 1) * height);
                for (let y = 0; y < height; y++) {
                    for (let x = 0; x < width; x++) {
                        rows.set(x < width / 2 ? [200, 30, 30] : [30, 30, 200], y * (width * 3 + 1) + 1 + x * 3);
                    }
                }
                const chunk = (name, data) => {
                    const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
                    const out = Buffer.alloc(body.length + 8);
                    out.writeUInt32BE(data.length, 0);
                    body.copy(out, 4);
                    out.writeUInt32BE(crc32(body), body.length + 4);
                    return out;
                };
                const header = Buffer.alloc(13);
                header.writeUInt32BE(width, 0);
                header.writeUInt32BE(height, 4);
                header.set([8, 2, 0, 0, 0], 8);
                return Buffer.concat([
                    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
                    chunk('IHDR', header),
                    chunk('IDAT', deflateSync(rows)),
                    chunk('IEND', Buffer.alloc(0)),
                ]);
            };
            /** first field of the five places of the toolbar */
            const PLACES = [29, 35, 41, 47, 53];
            const { PRESETS } = ctx.config.knob;
            /** the preset that is active when the popup opens: it lies in the second message */
            const ACTIVE = 25;
            const isSelect = id => p => p.startsWith(`entityUpdateDetail2~${id}~`);
            /** id of the place with the volume presets */
            const presetsId = name => {
                const f = ctx[name].findLast(isMedia).split('~');
                return f[PLACES.find(at => f[at + 4] === 'volumePresets') + 1];
            };
            /**
             * Sets the volume like the player reports it and waits for the page of both panels.
             *
             * @param {number} volume the volume
             */
            const reportVolume = async volume => {
                const marks = Object.fromEntries(Object.keys(PANELS).map(name => [name, ctx[name].mark()]));
                await ctx.setState(mediaState('volume'), volume, true);
                for (const name of Object.keys(PANELS)) {
                    await media(name, marks[name], f => f[19] === String(volume), `${name}: volume ${volume}`);
                }
            };
            /**
             * Waits until the messages of the selection popup since a mark bring every entry.
             *
             * @param {string} name name of the panel in the context
             * @param {number} since mark of the panel
             * @param {string} id id of the place
             * @param {number} active the active entry all of them must tell
             * @returns {Promise<string[][]>} the messages in the order they came, split at `~`
             */
            const selection = async (name, since, id, active) => {
                const seen = new Set();
                await ctx[name].waitFor(
                    p => {
                        const part = isSelect(id)(p) ? parseKnobSelectPart(p.split('~')) : undefined;
                        if (!part || part.active !== active) {
                            return false;
                        }
                        part.entries.forEach(e => seen.add(e.index));
                        return seen.size === part.total;
                    },
                    { since, what: `${name}: all parts of the selection with the active entry ${active}` },
                );
                return ctx[name]
                    .payloads(since)
                    .filter(isSelect(id))
                    .map(p => p.split('~'))
                    .filter(f => f[KNOB_SELECT_ACTIVE_FIELD] === String(active));
            };
            /** waits for a message of the media page */
            const media = (name, since, test, what) =>
                ctx[name].waitFor(p => isMedia(p) && test(p.split('~')), { since, timeout: 15_000, what });

            before(async function () {
                this.timeout(30_000);
                const png = cover();
                server = http.createServer((req, res) => {
                    requests.push(req.url);
                    if (req.url === '/cover.png') {
                        res.writeHead(200, { 'Content-Type': 'image/png' }).end(png);
                    } else if (req.url === '/broken.png') {
                        res.writeHead(200, { 'Content-Type': 'image/png' }).end(png.subarray(0, 60));
                    } else {
                        res.writeHead(404).end();
                    }
                });
                await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
                for (const [name, val] of Object.entries(ctx.config.knob.MEDIA_STATES)) {
                    await ctx.setState(mediaState(name), val, true);
                }
                await ctx.setState(
                    mediaState('albumImageUrl'),
                    `http://127.0.0.1:${server.address().port}/cover.png`,
                    true,
                );
                await toMainPage(ctx.knob, HEADLINES.main);
                await toMainPage(ctx.knobWeb, HEADLINES.main);
            });

            after(async function () {
                this.timeout(30_000);
                await new Promise(resolve => server.close(resolve));
                for (const [name, val] of Object.entries(ctx.config.knob.MEDIA_STATES)) {
                    await ctx.setState(mediaState(name), val, true);
                }
                await toMainPage(ctx.knob, HEADLINES.main);
                await toMainPage(ctx.knobWeb, HEADLINES.main);
            });

            step(
                'paused: 62 fields - texts whole, no logo, places with a selection list, cover, state and times',
                async function () {
                    this.timeout(60_000);
                    for (const [name, panel] of Object.entries(PANELS)) {
                        const mark = ctx[name].mark();
                        await ctx.setState(ctx.panelState(panel.id, 'cmd.goToNavigationPoint'), MEDIA.page);
                        const f = (await media(name, mark, q => q[59] !== '', `${name}: media page with a cover`)).split(
                            '~',
                        );
                        const sent = ctx[name].payloads(mark);
                        expect(sent.findIndex(isPageType('cardMedia')), name).to.be.within(0, sent.findIndex(isMedia));
                        expect(f.length - 1, name).to.equal(62);
                        // the name of the player, never the title; title and artist as they are, no times behind them
                        expect([f[1], f[15], f[17]], name).to.deep.equal([MEDIA.name, MEDIA.title, MEDIA.artist]);
                        expect(f[19], name).to.equal(String(MEDIA.volume));
                        expect(f[20], name).to.equal(icon('play'));
                        expect(f.slice(23, 29), name).to.deep.equal(['', '', '', '', '', '']);
                        const types = PLACES.map(at => f[at]);
                        const names = PLACES.map(at => f[at + 4]);
                        // the volume presets are one of the places with a selection list
                        expect(types[names.indexOf('volumePresets')], name).to.equal('input_sel');
                        expect(
                            types.filter(type => type !== ''),
                            name,
                        ).to.have.length.within(1, 5);
                        // the places move up: no gap in front of a place
                        expect(types.join(',').replace(/,+$/, ''), name).to.not.match(/,,/);
                        expect(f[59], name).to.match(/^c112-[0-9a-f]{8}$/);
                        expect(f.slice(60), name).to.deep.equal(['0', '245', '61']);
                    }
                    // one picture for both panels, loaded once
                    expect(requests).to.deep.equal(['/cover.png']);
                },
                BOTH,
            );

            it('the cover can be loaded, from the own port and from the web panel server: 112 x 112', async () => {
                const id = ctx.knob.findLast(isMedia).split('~')[59];
                expect(ctx.knobWeb.findLast(isMedia).split('~')[59]).to.equal(id);
                const base = ctx.knob
                    .findLast(p => p.startsWith('knobCfg~'))
                    .split('~')[3]
                    .replace(HOST, '127.0.0.1');
                const web = `http://127.0.0.1:${ctx.ports.web}/knobimg/`;
                for (const url of [`${base}${id}.rgb`, `${web}${id}.rgb`]) {
                    const answer = await fetch(url);
                    expect(answer.status, url).to.equal(200);
                    const data = Buffer.from(await answer.arrayBuffer());
                    expect(data.length, url).to.equal(37_648);
                    expect(data.toString('latin1', 0, 4), url).to.equal('KIMG');
                    expect([data.readUInt16LE(6), data.readUInt16LE(8)], url).to.deep.equal([112, 112]);
                    // cut to the square in the middle: red on the left, blue on the right
                    const point = (x, y) => [...data.subarray(16 + (y * 112 + x) * 3, 19 + (y * 112 + x) * 3)];
                    expect(point(10, 56), url).to.deep.equal([200, 30, 30]);
                    expect(point(100, 56), url).to.deep.equal([30, 30, 200]);
                }
                for (const url of [`${web}c112-00000000.rgb`, `${base}c112-00000000.rgb`]) {
                    expect((await fetch(url)).status, url).to.equal(404);
                }
            });

            step(
                'a place with a selection list opens popupInSel: 8 fields, every entry once, the part with the active entry first',
                async function () {
                    this.timeout(60_000);
                    await reportVolume(PRESETS[ACTIVE].value);
                    for (const name of Object.keys(PANELS)) {
                        const id = presetsId(name);
                        const mark = await press(ctx[name], `event,pageOpenDetail,popupInSel,${id}`);
                        const sent = await selection(name, mark, id, ACTIVE);
                        // more entries than one message holds
                        expect(sent.length, name).to.be.at.least(2);
                        for (const f of sent) {
                            expect(f.length - 1, name).to.equal(KNOB_SELECT_FIELD_COUNT);
                            expect(Buffer.byteLength(f.join('~'), 'utf8'), name).to.be.at.most(MAX_BYTES);
                            // an NSPanel gets every entry broken into two lines
                            expect(f[KNOB_SELECT_FIELDS.entries], name).to.not.match(/[\r\n]/);
                            expect(f[KNOB_SELECT_FIELDS.current], name).to.equal(PRESETS[ACTIVE].name);
                        }
                        const parts = sent.map(f => parseKnobSelectPart(f));
                        expect(
                            parts.map(part => [part.valid, part.total, part.dropped]),
                            name,
                        ).to.deep.equal(parts.map(() => [true, PRESETS.length, 0]));
                        // the popup opens at the active entry: its part first, the others ascending
                        const [first, ...rest] = parts;
                        expect(first.first, name).to.be.above(0);
                        expect(first.entries.map(e => e.index), name).to.include(ACTIVE);
                        expect(
                            rest.map(part => part.first),
                            name,
                        ).to.deep.equal(rest.map(part => part.first).sort((a, b) => a - b));
                        const entries = parts.flatMap(part => part.entries).sort((a, b) => a.index - b.index);
                        expect(entries, name).to.deep.equal(PRESETS.map((preset, index) => ({ index, text: preset.name })));
                        // the popup lies over the page, the knob opened it itself
                        expect(ctx[name].payloads(mark).filter(p => p.startsWith('pageType~')), name).to.deep.equal([]);
                    }
                },
                BOTH,
            );

            it('a click in the selection sends the number in the whole list and closes: the preset is set', async function () {
                this.timeout(60_000);
                // the knob takes an entry of the first message, the twin then one of the second
                for (const [name, chosen] of [
                    ['knob', 3],
                    ['knobWeb', 27],
                ]) {
                    const panel = ctx[name];
                    const { value } = PRESETS[chosen];
                    const id = presetsId(name);
                    await panel.settle(600);
                    const before = (await ctx.getState(mediaState('volume'))).ts;
                    const mark = panel.mark();
                    await panel.send(buttonPress(id, 'mode-insel', chosen));
                    await panel.send(buttonPress('popupInSel', 'bExit'));
                    const written = await ctx.waitForState(
                        mediaState('volume'),
                        (val, st) => !!st && st.ts > before && val === value,
                    );
                    expect(written.ack, name).to.equal(false);
                    await panel.waitFor('pageType~cardMedia', { since: mark, what: `${name}: the page after the popup` });
                    // the player reports it, the page shows it
                    await ctx.setState(mediaState('volume'), value, true);
                    await media(name, mark, f => f[19] === String(value), `${name}: volume ${value} after the popup`);
                }
                // the start value for what follows
                await reportVolume(MEDIA.volume);
            });

            it('the volume of the knob reaches the player, its answer comes back', async () => {
                for (const [name, volume] of [
                    ['knob', 40],
                    ['knobWeb', 55],
                ]) {
                    const mark = await press(ctx[name], buttonPress('media', 'volumeSlider', volume));
                    const written = await ctx.waitForValue(mediaState('volume'), volume);
                    expect(written.ack, name).to.equal(false);
                    await ctx.setState(mediaState('volume'), volume, true);
                    await media(name, mark, f => f[19] === String(volume), `${name}: volume ${volume}`);
                }
            });

            it('pause and play: the event presses the button of the player, state 1 and 0 follow the player', async function () {
                this.timeout(60_000);
                const marks = () => Object.fromEntries(Object.keys(PANELS).map(name => [name, ctx[name].mark()]));
                await ctx.knob.settle(600);
                let since = marks();
                await ctx.knob.send(buttonPress('media', 'media-pause'));
                await ctx.waitForValue(mediaState('play'), true);
                await ctx.setState(mediaState('isPlaying'), true, true);
                for (const name of Object.keys(PANELS)) {
                    const f = (await media(name, since[name], q => q[60] === '1', `${name}: playing`)).split('~');
                    expect(f[20], name).to.equal(icon('pause'));
                    expect(f.length - 1, name).to.equal(62);
                }
                await ctx.knobWeb.settle(600);
                since = marks();
                await ctx.knobWeb.send(buttonPress('media', 'media-pause'));
                await ctx.waitForValue(mediaState('pause'), true);
                await ctx.setState(mediaState('isPlaying'), false, true);
                for (const name of Object.keys(PANELS)) {
                    await media(name, since[name], q => q[60] === '0', `${name}: paused`);
                }
            });

            it('the position is sent only when it jumps, there is no tick of 5 s', async function () {
                this.timeout(60_000);
                await ctx.setState(mediaState('progressMs'), 61_000, true);
                const started = ctx.knob.mark();
                await ctx.setState(mediaState('isPlaying'), true, true);
                await media('knob', started, f => f[60] === '1', 'playing');
                await ctx.knob.settle(600);
                const mark = ctx.knob.mark();
                const begin = Date.now();
                // the player reports where the knob counts it: nothing
                await sleep(3000);
                await ctx.setState(mediaState('progressMs'), 61_000 + Date.now() - begin, true);
                await sleep(4000);
                expect(ctx.knob.payloads(mark).filter(isMedia)).to.deep.equal([]);
                // sought
                await ctx.setState(mediaState('progressMs'), 200_000, true);
                const f = (await media('knob', mark, q => Number(q[62]) >= 200, 'position after the jump')).split('~');
                expect(Number(f[62])).to.be.within(200, 203);
                await ctx.setState(mediaState('isPlaying'), false, true);
                await media('knob', mark, q => q[60] === '0', 'paused again');
            });

            it('a cover that is no picture: the page comes without one, the adapter lives on', async function () {
                this.timeout(60_000);
                const mark = ctx.knob.mark();
                await ctx.setState(
                    mediaState('albumImageUrl'),
                    `http://127.0.0.1:${server.address().port}/broken.png`,
                    true,
                );
                await ctx.setState(mediaState('trackName'), 'Next', true);
                const f = (await media('knob', mark, q => q[15] === 'Next', 'next title')).split('~');
                expect(f[59]).to.equal('');
                await ctx.knob.settle(1500);
                expect(ctx.knob.findLast(isMedia).split('~')[59]).to.equal('');
                expect(requests.filter(url => url === '/broken.png')).to.have.length(1);
            });
        });

        describe('lists', () => {
            const { LIST } = ctx.config.knob;
            const PANELS = { knob: KNOB, knobWeb: KNOB_WEB };
            const names = Object.keys(PANELS);
            const all = Array.from({ length: LIST.count }, (_, i) => i);
            /**
             * Waits until the parts of a list page since a mark bring every entry, and until nothing follows.
             *
             * @param {string} name name of the panel in the context
             * @param {number} since mark of the panel
             * @param {string} headline headline of the page
             * @param {(entry: { value: string }, index: number) => boolean} [test] what every entry must fulfil
             * @returns {Promise<string[]>} everything the panel got since the mark
             */
            const list = async (name, since, headline, test = () => true) => {
                const seen = new Set();
                await ctx[name].waitFor(
                    p => {
                        if (!isMenuUpdate(headline)(p)) {
                            return false;
                        }
                        const part = parseKnobListPart(p.split('~'));
                        part.entries.filter(e => test(e.entry, e.index)).forEach(e => seen.add(e.index));
                        return part.valid && seen.size === part.total;
                    },
                    { since, what: `${name}: all parts of ${headline}` },
                );
                await ctx[name].settle(600);
                return ctx[name].payloads(since);
            };
            /**
             * Waits for the part of the list page that brings one entry with a value.
             *
             * @param {string} name name of the panel in the context
             * @param {number} since mark of the panel
             * @param {number} index number of the entry in the whole list
             * @param {string} value its value
             * @returns {Promise<string>} the message
             */
            const entryWith = (name, since, index, value) =>
                ctx[name].waitFor(
                    p =>
                        isMenuUpdate(HEADLINES.list)(p) &&
                        parseKnobListPart(p.split('~')).entries.some(e => e.index === index && e.entry.value === value),
                    { since, what: `${name}: the part with the entry ${index} and the value ${value}` },
                );
            /**
             * A page that was just shown: `pageType`, then the whole list in parts.
             *
             * @param {string} name name of the panel in the context
             * @param {string[]} sent everything the panel got since the page was asked for
             * @param {string} headline headline of the page
             * @param {'0' | '1'} kind field 136
             * @returns {ReturnType<typeof parseKnobListPart>[]} the parts
             */
            const expectWholeList = (name, sent, headline, kind) => {
                expect(sent.filter(p => p.startsWith('pageType~')).map(pageTypeOf), name).to.deep.equal([
                    'pageType~cardEntities',
                ]);
                const messages = sent.filter(p => p.startsWith('entityUpd~'));
                expect(sent.findIndex(isPageType('cardEntities')), name).to.be.below(sent.indexOf(messages[0]));
                // more entries than one message has places
                expect(messages.length, name).to.be.at.least(2);
                const parts = messages.map(p => {
                    const f = p.split('~');
                    expect(f.length - 1, name).to.equal(KNOB_LIST_FIELD_COUNT);
                    expect(Buffer.byteLength(p, 'utf8'), name).to.be.at.most(MAX_BYTES);
                    expect(f[1], name).to.equal(headline);
                    expect(f[KNOB_LIST_POSITION_FIELD], name).to.match(new RegExp(`^\\d+\\?${LIST.count}$`));
                    expect(f[KNOB_LIST_KIND_FIELD], name).to.equal(kind);
                    return parseKnobListPart(f);
                });
                for (const part of parts) {
                    expect([part.valid, part.total, part.dropped], name).to.deep.equal([true, LIST.count, 0]);
                    expect(part.entries.length, name).to.be.within(1, 20);
                    expect(part.kind, name).to.equal(kind === '1' ? 'ellipse' : 'roller');
                }
                // ascending from 0 and without a gap: every entry exactly once
                const entries = parts.flatMap(part => part.entries);
                expect(
                    entries.map(e => e.index),
                    name,
                ).to.deep.equal(all);
                expect(
                    entries.map(e => e.entry.name),
                    name,
                ).to.deep.equal(all.map(LIST.name));
                expect(new Set(entries.map(e => e.entry.id)).size, name).to.equal(LIST.count);
                for (const { entry } of entries) {
                    expect([entry.type, entry.value], name).to.deep.equal(['switch', '0']);
                }
                return parts;
            };
            /** @returns {{ index: number, entry: { id: string, value: string } }[]} the list as the knob has it now */
            const shown = (name, headline) => {
                /** @type {{ index: number, entry: { id: string, value: string } }[]} */
                const store = [];
                for (const p of ctx[name].payloads().filter(isMenuUpdate(headline))) {
                    for (const e of parseKnobListPart(p.split('~')).entries) {
                        store[e.index] = e;
                    }
                }
                return store;
            };

            before(async function () {
                this.timeout(30_000);
                await ctx.setState(IDS.knobListSet, false, true);
                await ctx.setState(IDS.knobListOwnSet, false, true);
            });

            after(async function () {
                this.timeout(30_000);
                await ctx.setState(IDS.knobListSet, false, true);
                await ctx.setState(IDS.knobListOwnSet, false, true);
                await toMainPage(ctx.knob, HEADLINES.main);
                await toMainPage(ctx.knobWeb, HEADLINES.main);
            });

            step(
                '30 entries: pageType, then all parts ascending with 136 fields - every entry once, the roller',
                async () => {
                    for (const name of names) {
                        await ctx[name].settle(600);
                        const mark = ctx[name].mark();
                        await ctx.setState(ctx.panelState(PANELS[name].id, 'cmd.goToNavigationPoint'), LIST.page);
                        const sent = await list(name, mark, HEADLINES.list);
                        const parts = expectWholeList(name, sent, HEADLINES.list, '0');
                        // the entry with a socket of its own lies in the second part
                        expect(parts[0].entries.length, name).to.be.at.most(LIST.own);
                        // the navigation of every part shows the neighbour page
                        for (const p of sent.filter(isMenuUpdate(HEADLINES.list))) {
                            expect(p.split('~')[9], name).to.equal('bSubNext');
                        }
                    }
                },
                BOTH,
            );

            step(
                'one value changes: exactly one part, the one with this entry',
                async () => {
                    const marks = Object.fromEntries(names.map(name => [name, ctx[name].mark()]));
                    await ctx.setState(IDS.knobListOwnSet, true, true);
                    for (const name of names) {
                        await entryWith(name, marks[name], LIST.own, '1');
                    }
                    // longer than the pause between two updates of the page (1 s): nothing else follows
                    await Promise.all(names.map(name => ctx[name].settle(1100)));
                    for (const name of names) {
                        const sent = ctx[name].payloads(marks[name]);
                        expect(sent.filter(p => p.startsWith('pageType~')), name).to.deep.equal([]);
                        const messages = sent.filter(p => p.startsWith('entityUpd~'));
                        expect(messages, name).to.have.length(1);
                        expect(messages[0].split('~').length - 1, name).to.equal(KNOB_LIST_FIELD_COUNT);
                        const part = parseKnobListPart(messages[0].split('~'));
                        expect(part.first, name).to.be.above(0);
                        expect(part.total, name).to.equal(LIST.count);
                        // only this entry differs from what the panel had
                        expect(
                            part.entries.filter(e => e.entry.value === '1').map(e => e.index),
                            name,
                        ).to.deep.equal([LIST.own]);
                    }
                },
                BOTH,
            );

            step(
                'a click on an entry of the second part switches this entry',
                async () => {
                    // the knob: the entry with the socket of its own, switched on by the step before
                    const own = shown('knob', HEADLINES.list)[LIST.own].entry;
                    expect(own.value).to.equal('1');
                    const marks = Object.fromEntries(names.map(name => [name, ctx[name].mark()]));
                    await ctx.knob.send(buttonPress(own.id, 'button'));
                    const off = await ctx.waitForValue(IDS.knobListOwnSet, false);
                    expect(off.ack).to.equal(false);
                    expect((await ctx.getState(IDS.knobListSet)).val).to.equal(false);
                    await ctx.setState(IDS.knobListOwnSet, false, true);
                    for (const name of names) {
                        await entryWith(name, marks[name], LIST.own, '0');
                    }
                    // the twin: its neighbour, one of the entries that share a socket
                    const other = shown('knobWeb', HEADLINES.list)[LIST.own + 1].entry;
                    expect(other.id).to.not.equal(own.id);
                    for (const name of names) {
                        marks[name] = ctx[name].mark();
                    }
                    await ctx.knobWeb.send(buttonPress(other.id, 'button'));
                    const on = await ctx.waitForValue(IDS.knobListSet, true);
                    expect(on.ack).to.equal(false);
                    expect((await ctx.getState(IDS.knobListOwnSet)).val).to.equal(false);
                    // the sockets report: every part changed and comes again, without pageType
                    await ctx.setState(IDS.knobListSet, true, true);
                    for (const name of names) {
                        const sent = await list(
                            name,
                            marks[name],
                            HEADLINES.list,
                            (entry, index) => entry.value === (index === LIST.own ? '0' : '1'),
                        );
                        expect(sent.filter(p => p.startsWith('pageType~')), name).to.deep.equal([]);
                        marks[name] = ctx[name].mark();
                    }
                    await ctx.setState(IDS.knobListSet, false, true);
                    for (const name of names) {
                        await list(name, marks[name], HEADLINES.list, entry => entry.value === '0');
                    }
                },
                BOTH,
            );

            step(
                'the neighbour page with knobListEllipse: the same list with 1 in field 136',
                async () => {
                    for (const name of names) {
                        const mark = await press(ctx[name], buttonPress('bSubNext', 'button'));
                        const sent = await list(name, mark, HEADLINES.ellipse);
                        expectWholeList(name, sent, HEADLINES.ellipse, '1');
                        for (const p of sent.filter(isMenuUpdate(HEADLINES.ellipse))) {
                            expect(p.split('~')[3], name).to.equal('bSubPrev');
                        }
                    }
                },
                BOTH,
            );
        });

        describe('charts', () => {
            const { CHARTS } = ctx.config.knob;
            const PANELS = { knob: KNOB, knobWeb: KNOB_WEB };
            const names = Object.keys(PANELS);
            /**
             * Jumps to a chart page and waits for its content.
             *
             * @param {string} name name of the panel in the context
             * @param {string} page unique name of the page
             * @param {string} card its card
             * @param {string} headline its headline
             * @returns {Promise<string[]>} the fields of its entityUpd
             */
            const open = async (name, page, card, headline) => {
                await ctx[name].settle(600);
                const mark = ctx[name].mark();
                await ctx.setState(ctx.panelState(PANELS[name].id, 'cmd.goToNavigationPoint'), page);
                const payload = await ctx[name].waitFor(isMenuUpdate(headline), {
                    since: mark,
                    what: `${name}: ${headline}`,
                });
                await ctx[name].settle(600);
                const sent = ctx[name].payloads(mark);
                // a pageType in front of the page, and the chart is one message
                expect(sent.findIndex(isPageType(card)), name).to.be.within(0, sent.indexOf(payload) - 1);
                expect(sent.filter(isMenuUpdate(headline)), name).to.have.length(1);
                expect(Buffer.byteLength(payload, 'utf8'), name).to.be.at.most(MAX_BYTES);
                return payload.split('~');
            };

            before(async function () {
                this.timeout(60_000);
                await toMainPage(ctx.knob, HEADLINES.main);
                await toMainPage(ctx.knobWeb, HEADLINES.main);
            });

            step(
                'bars: every bar with its labels, behind them the empty field, ring 0 and the direction outwards',
                async () => {
                    for (const name of names) {
                        const f = await open(name, CHARTS.bars, 'cardChart', HEADLINES.bars);
                        expect(f.slice(15, 17), name).to.deep.equal([CHARTS.unit, CHARTS.ticks.join(':')]);
                        expect(f.slice(17, 24).join('~'), name).to.equal(CHARTS.barValues);
                        // the page has knobBarsOutward, a script data point is an open row
                        expect(f.slice(24), name).to.deep.equal(['', '0', '1']);
                        const chart = parseKnobBarChart(f);
                        expect(chart.bars, name).to.have.length(7);
                        expect(chart.bars[0], name).to.deep.equal({ value: 84, rim: 'Mo', center: 'Montag' });
                        expect([chart.ring, chart.outward, chart.dropped], name).to.deep.equal([false, true, 0]);
                    }
                },
                BOTH,
            );

            step(
                'line: x ticks and points, behind them the empty field, ring 0 and no time',
                async () => {
                    for (const name of names) {
                        const f = await open(name, CHARTS.line, 'cardLChart', HEADLINES.line);
                        expect(f.slice(15, 17), name).to.deep.equal([CHARTS.unit, CHARTS.ticks.join(':')]);
                        expect(f.slice(17, 25).join('~'), name).to.equal(CHARTS.lineValues);
                        expect(f.slice(25), name).to.deep.equal(['', '0', '']);
                        const chart = parseKnobLineChart(f);
                        expect(chart.points, name).to.have.length(7);
                        expect(chart.marks.map(mark => mark.rim).join(' '), name).to.equal('Mo Di Mi Do Fr Sa So');
                        expect([chart.ring, chart.time, chart.dropped], name).to.deep.equal([false, undefined, 0]);
                    }
                },
                BOTH,
            );

            step(
                'pie: the sum in field 16, value texts with a comma',
                async () => {
                    for (const name of names) {
                        const f = await open(name, CHARTS.pie, 'cardPChart', HEADLINES.pie);
                        expect(f.slice(14, 17), name).to.deep.equal(['', '3', CHARTS.sum]);
                        const chart = parseKnobPieChart(f);
                        expect(chart.slices.map(slice => slice.name), name).to.deep.equal(
                            CHARTS.slices.map(slice => slice.name),
                        );
                        expect(chart.slices.map(slice => slice.text), name).to.deep.equal([
                            '4,20 kWh',
                            '3,10 kWh',
                            '2,60 kWh',
                        ]);
                        expect(f.length - 1, name).to.equal(16 + 4 * CHARTS.slices.length);
                    }
                },
                BOTH,
            );
        });

        describe('alarm and unlock page', () => {
            const { ALARM } = ctx.config.knob;
            const PANELS = { knob: KNOB, knobWeb: KNOB_WEB };
            const names = Object.keys(PANELS);
            /** the three fields only a knob gets: seconds of the lockout, code needed, result */
            const extra = f => [
                f[KNOB_ALARM_FIELDS.lockSeconds],
                f[KNOB_ALARM_FIELDS.codeRequired],
                f[KNOB_ALARM_FIELDS.result],
            ];
            const open = async (name, page, headline) => {
                await ctx[name].settle(600);
                const mark = ctx[name].mark();
                await ctx.setState(ctx.panelState(PANELS[name].id, 'cmd.goToNavigationPoint'), page);
                const payload = await ctx[name].waitFor(isMenuUpdate(headline), {
                    since: mark,
                    what: `${name}: ${headline}`,
                });
                const sent = ctx[name].payloads(mark);
                expect(sent.findIndex(isPageType('cardAlarm')), name).to.be.within(0, sent.indexOf(payload) - 1);
                const f = payload.split('~');
                expect(f.length - 1, name).to.equal(KNOB_ALARM_FIELD_COUNT);
                expect(f.slice(27, 30), name).to.deep.equal(['', '', '']);
                return f;
            };
            /** sends a code with an action and waits for the next content of the page */
            const enter = async (name, headline, id, action, code) => {
                const mark = await press(ctx[name], buttonPress(id, action, code));
                const answer = await ctx[name].waitFor(isMenuUpdate(headline), {
                    since: mark,
                    what: `${name}: answer to ${action}`,
                });
                return { f: answer.split('~'), mark: ctx[name].mark() };
            };

            before(async function () {
                this.timeout(60_000);
                await toMainPage(ctx.knob, HEADLINES.main);
                await toMainPage(ctx.knobWeb, HEADLINES.main);
            });

            step(
                'door: one action, a code is needed, no lockout and no result',
                async () => {
                    for (const name of names) {
                        const f = await open(name, ALARM.door, HEADLINES.door);
                        expect(f.slice(16, 23), name).to.deep.equal(['U1', '', '', '', '', '', '']);
                        expect(f.slice(25, 27), name).to.deep.equal(['enable', 'enable']);
                        expect(extra(f), name).to.deep.equal(['', '1', '']);
                    }
                },
                BOTH,
            );

            it('door: a wrong code locks for 2 s, the right one is ok also without a target', async function () {
                this.timeout(60_000);
                for (const name of names) {
                    const id = (await open(name, ALARM.door, HEADLINES.door))[14];
                    const wrong = await enter(name, HEADLINES.door, id, 'U1', '0000');
                    expect(extra(wrong.f), name).to.deep.equal(['2', '1', 'fail']);
                    expect(wrong.f[25], name).to.equal('disable');
                    const free = (
                        await ctx[name].waitFor(p => isMenuUpdate(HEADLINES.door)(p) && p.split('~')[25] === 'enable', {
                            since: wrong.mark,
                            what: `${name}: end of the lockout`,
                        })
                    ).split('~');
                    expect(extra(free), name).to.deep.equal(['', '1', '']);
                    const right = await enter(name, HEADLINES.door, id, 'U1', String(ALARM.pin));
                    expect(extra(right.f), name).to.deep.equal(['', '1', 'ok']);
                }
            });

            it('browser twin: no code, then the right one during the lockout, which goes on while the page is left', async function () {
                this.timeout(90_000);
                const name = 'knobWeb';
                const id = (await open(name, ALARM.door, HEADLINES.door))[14];
                // "code missing" was confirmed on the wheel: the field behind the action is empty
                const empty = await enter(name, HEADLINES.door, id, 'U1', '');
                expect(extra(empty.f)).to.deep.equal(['2', '1', 'fail']);
                // during the lockout no code is checked, every attempt doubles it
                for (const seconds of ['4', '8']) {
                    const again = await enter(name, HEADLINES.door, id, 'U1', String(ALARM.pin));
                    expect(extra(again.f)).to.deep.equal([seconds, '1', 'fail']);
                    expect(again.f[17]).to.equal(` ${seconds} s`);
                }
                // opened again: field 30 is what is left, the text still names the whole time, the result came once
                await toMainPage(ctx[name], HEADLINES.main);
                const back = await open(name, ALARM.door, HEADLINES.door);
                expect(Number(back[KNOB_ALARM_FIELDS.lockSeconds])).to.be.within(1, 8);
                expect(back[17]).to.equal(' 8 s');
                expect(back[KNOB_ALARM_FIELDS.result]).to.equal('');
                const mark = ctx[name].mark();
                await ctx[name].waitFor(p => isMenuUpdate(HEADLINES.door)(p) && p.split('~')[25] === 'enable', {
                    since: mark,
                    timeout: 15_000,
                    what: `${name}: end of the lockout`,
                });
                // the right code opens and resets the counter
                const right = await enter(name, HEADLINES.door, id, 'U1', String(ALARM.pin));
                expect(extra(right.f)).to.deep.equal(['', '1', 'ok']);
            });

            it('alarm system without a code: arm and disarm', async function () {
                this.timeout(60_000);
                for (const name of names) {
                    const f = await open(name, ALARM.alarm, HEADLINES.alarm);
                    expect(extra(f), name).to.deep.equal(['', '0', '']);
                    // a new page starts armed or disarmed, one input each leads to the other state and back
                    const first = f[16] === 'A1' ? 'A1' : 'D1';
                    const second = first === 'A1' ? 'D1' : 'A1';
                    const label = { A1: ALARM.arm, D1: ALARM.disarm };
                    expect(f.slice(15, 17), name).to.deep.equal([label[first], first]);
                    const other = await enter(name, HEADLINES.alarm, f[14], first, '');
                    expect(other.f.slice(15, 17), name).to.deep.equal([label[second], second]);
                    expect(extra(other.f), name).to.deep.equal(['', '0', 'ok']);
                    const back = await enter(name, HEADLINES.alarm, f[14], second, '');
                    expect(back.f.slice(15, 17), name).to.deep.equal([label[first], first]);
                    expect(extra(back.f), name).to.deep.equal(['', '0', 'ok']);
                }
            });
        });

        describe('QR page', () => {
            const { QR } = ctx.config.knob;
            const PANELS = { knob: KNOB, knobWeb: KNOB_WEB };
            const open = async (name, page, headline) => {
                await ctx[name].settle(600);
                const mark = ctx[name].mark();
                await ctx.setState(ctx.panelState(PANELS[name].id, 'cmd.goToNavigationPoint'), page);
                const payload = await ctx[name].waitFor(isMenuUpdate(headline), {
                    since: mark,
                    what: `${name}: ${headline}`,
                });
                const sent = ctx[name].payloads(mark);
                expect(sent.findIndex(isPageType('cardQR')), name).to.be.within(0, sent.indexOf(payload) - 1);
                return payload.split('~');
            };

            before(async function () {
                this.timeout(60_000);
                await toMainPage(ctx.knob, HEADLINES.main);
                await toMainPage(ctx.knobWeb, HEADLINES.main);
                await ctx.setState(IDS.knobSwitch, false, true);
            });

            step(
                'the 26 fields of the NSPanel: code, network and password',
                async () => {
                    for (const name of Object.keys(PANELS)) {
                        const f = await open(name, QR.wifi, HEADLINES.qr);
                        expect(f.length - 1, name).to.equal(26);
                        expect(f[14], name).to.include(`S:${QR.ssid};`).and.include(`P:${QR.password};`);
                        expect([f[15], f[20]], name).to.deep.equal(['text', QR.ssid]);
                        expect([f[21], f[26]], name).to.deep.equal(['text', QR.password]);
                    }
                },
                BOTH,
            );

            it('a switch instead of the password, set with OnOff', async function () {
                this.timeout(60_000);
                for (const name of Object.keys(PANELS)) {
                    const f = await open(name, QR.guest, HEADLINES.qrSwitch);
                    expect([f[21], f[26]], name).to.deep.equal(['switch', '0']);
                    expect(f.slice(15).join('~'), name).to.not.include(QR.password);
                    for (const value of ['1', '0']) {
                        const mark = await press(ctx[name], buttonPress(f[22], 'OnOff', value));
                        await ctx.waitForValue(IDS.knobSwitch, value === '1');
                        // the device confirms it
                        await ctx.setState(IDS.knobSwitch, value === '1', true);
                        await ctx[name].waitFor(
                            p => isMenuUpdate(HEADLINES.qrSwitch)(p) && p.split('~')[26] === value,
                            { since: mark, what: `${name}: switch ${value}` },
                        );
                    }
                }
            });
        });

        describe('page list', () => {
            const PANELS = { knob: KNOB, knobWeb: KNOB_WEB };
            const { LIST } = ctx.config.knob;
            const isList = p => p.startsWith('pageList~');
            /**
             * @param {string[]} sent messages
             * @returns {{ generation: number, position: number, level: number, entries: object[] }} the page list among
             *   them, its parts put together
             */
            const readList = sent => {
                const parts = sent.filter(isList).map(p => parseKnobPageListPart(p.split('~').slice(1)));
                const last = parts[parts.length - 1];
                const own = parts.filter(part => part.generation === last.generation);
                const from = own.map(part => part.first).lastIndexOf(0);
                const { generation, position, level } = last;
                return { generation, position, level, entries: own.slice(from).flatMap(part => part.entries) };
            };
            /**
             * Jumps to a navigation node and waits for its page.
             *
             * @param {string} name name of the panel in the context
             * @param {string} node name of the node
             * @param {string} headline headline of its page
             * @returns {Promise<string[]>} what the panel got for it
             */
            const jump = async (name, node, headline) => {
                await ctx[name].settle(600);
                const mark = ctx[name].mark();
                await ctx.setState(ctx.panelState(PANELS[name].id, 'cmd.goToNavigationPoint'), node);
                await ctx[name].waitFor(isMenuUpdate(headline), { since: mark, what: `${name}: ${headline}` });
                await ctx[name].settle(600);
                return ctx[name].payloads(mark);
            };
            /** the list both panels got for the start level, by the name of the panel */
            const lists = {};

            it('another level: the list goes out in front of the pageType, which names generation and entry', async function () {
                this.timeout(60_000);
                for (const name of Object.keys(PANELS)) {
                    // from a page of another level, whatever ran before
                    await jump(name, LIST.page, HEADLINES.list);
                    const sent = await jump(name, 'main', HEADLINES.main);
                    const list = readList(sent);
                    lists[name] = list;
                    const type = sent.findIndex(isPageType('cardGrid'));
                    expect(sent.findLastIndex(isList), name).to.be.within(0, type - 1);
                    expect(sent[type], name).to.equal(`pageType~cardGrid~${list.generation}?${list.position}`);
                    expect(list.level, name).to.be.at.least(3);
                    expect(list.entries.slice(0, 2).map(e => [e.headline, e.type]), name).to.deep.equal([
                        [HEADLINES.main, 'cardGrid'],
                        [HEADLINES.many, 'cardGrid'],
                    ]);
                    expect(list.position, name).to.equal(0);
                    // the start page leads on to the second entry
                    expect(list.entries[0].right.first.entry, name).to.equal(1);
                    // more items than the grid shows: the page pages through them itself
                    expect(list.entries[1].flags & KNOB_PAGE_FLAGS.pagesItself, name).to.equal(
                        KNOB_PAGE_FLAGS.pagesItself,
                    );
                    for (const p of sent.filter(isList)) {
                        expect(Buffer.byteLength(p, 'utf8'), name).to.be.at.most(MAX_BYTES);
                    }
                }
            });

            it('pageGo jumps to the entry: one pageType with the entry, no list and no page between', async function () {
                this.timeout(60_000);
                for (const name of Object.keys(PANELS)) {
                    const { generation, entries } = lists[name];
                    const at = entries.findIndex(e => e.type === 'cardThermo2');
                    expect(at, name).to.be.at.least(2);
                    lists[name].thermo = at;
                    const mark = await press(ctx[name], `event,pageGo,${generation},${at}`);
                    await ctx[name].waitFor(isMenuUpdate(HEADLINES.thermo), { since: mark, what: `${name}: the page` });
                    await ctx[name].settle(600);
                    const sent = ctx[name].payloads(mark);
                    expect(sent.filter(p => p.startsWith('pageType~')), name).to.deep.equal([
                        `pageType~cardThermo2~${generation}?${at}`,
                    ]);
                    expect(sent.filter(isList), name).to.deep.equal([]);
                    expect(sent.filter(isMenuUpdate(HEADLINES.many)), name).to.deep.equal([]);
                }
            });

            it('pageGo with another generation: the navigation stays, the list comes again', async function () {
                this.timeout(60_000);
                for (const name of Object.keys(PANELS)) {
                    const { generation, entries } = lists[name];
                    const mark = await press(ctx[name], `event,pageGo,${generation + 7},0`);
                    await ctx[name].waitFor(isList, { since: mark, what: `${name}: the list` });
                    await ctx[name].settle(600);
                    const sent = ctx[name].payloads(mark);
                    expect(sent.filter(p => p.startsWith('pageType~')), name).to.deep.equal([]);
                    const list = readList(sent);
                    expect(list.generation, name).to.equal(generation);
                    // the entry the navigation stands on
                    expect(list.position, name).to.equal(lists[name].thermo);
                    expect(list.entries.length, name).to.equal(entries.length);
                }
            });

            it('event pageList: the list once more and nothing else', async function () {
                this.timeout(60_000);
                for (const name of Object.keys(PANELS)) {
                    const mark = await press(ctx[name], 'event,pageList,0');
                    await ctx[name].waitFor(isList, { since: mark, what: `${name}: the list` });
                    await ctx[name].settle(600);
                    const sent = ctx[name].payloads(mark);
                    expect(sent.filter(p => p.startsWith('pageType~')), name).to.deep.equal([]);
                    expect(readList(sent).generation, name).to.equal(lists[name].generation);
                }
            });
        });

        describe('the other panels', () => {
            it('no NSPanel and no web panel ever got a page list or an entry in pageType', () => {
                for (const name of ['nspanel', 'web']) {
                    const sent = ctx[name].payloads();
                    expect(sent.filter(p => p.startsWith('pageList~')), name).to.deep.equal([]);
                    expect(sent.filter(p => /^pageType~card\w*~/.test(p)), name).to.deep.equal([]);
                }
            });

            it('no list of an NSPanel or of the web panel has the position (field 135), no selection an active entry (field 7)', async function () {
                this.timeout(60_000);
                const { main, entities } = ctx.config.HEADLINES;
                for (const name of ['nspanel', 'web']) {
                    const panel = ctx[name];
                    // their list page, whatever ran before
                    await toMainPage(panel, main);
                    let mark = await press(panel, buttonPress('bSubNext', 'button'));
                    const page = await panel.waitFor(isMenuUpdate(entities), { since: mark, what: `${name}: ${entities}` });
                    // headline, navigation and the four places of the card: nothing behind them
                    expect(page.split('~').length - 1, name).to.equal(1 + 12 + 4 * 6);
                    mark = await press(panel, buttonPress('bSubPrev', 'button'));
                    await panel.waitFor(isMenuUpdate(main), { since: mark, what: `${name}: ${main}` });
                    // and everything they ever got in this run
                    const sent = panel.payloads().map(p => p.split('~'));
                    for (const f of sent.filter(q => q[0] === 'entityUpd')) {
                        expect(f.length - 1, `${name}: ${f.slice(0, 2).join('~')}`).to.be.below(KNOB_LIST_POSITION_FIELD);
                    }
                    for (const f of sent.filter(q => q[0] === 'entityUpdateDetail2')) {
                        expect(f.length - 1, `${name}: ${f.join('~')}`).to.be.below(KNOB_SELECT_ACTIVE_FIELD);
                    }
                }
            });
        });

        describe('protocol', () => {
            it('every message had the right crc in front', () => {
                expect(ctx.knob.crcErrors).to.deep.equal([]);
            });
            it('every message of the knob with the clock as well', () => {
                expect(ctx.knobClock.crcErrors).to.deep.equal([]);
            });
            protocolCheck(ctx, ['knob', 'knobWeb', 'knobClock', 'knobClockWeb', 'nspanel', 'web']);
        });
    });
};
