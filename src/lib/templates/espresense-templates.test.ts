/**
 * The templates `text.espresense.*` on the real parts: admin item, template merge, search of the states below the
 * device, StatesControler, Dataitem and PageItem. Only the adapter and the panel are replaced.
 */
import { expect } from 'chai';
import fs from 'node:fs';
import path from 'node:path';
import { Page } from '../classes/Page';
import { screensaverItemToScript } from '../configuration/admin-screensaver-item';
import { Color, type RGB } from '../const/Color';
import { Icons } from '../const/icon_mapping';
import { StatesControler } from '../controller/states-controller';
import { PageItem } from '../pages/pageItem';

const german = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../../admin/i18n/de/translations.json'), 'utf8'),
) as Record<string, string>;

const FOREGROUND: RGB = { r: 10, g: 120, b: 230 };
const DEVICE = 'espresense.0.devices.phone_iphone-tim';
const LIVING_ROOM = 'enum.rooms.Haus.second_floor.living_room';

type TemplateName = 'text.espresense.room' | 'text.espresense.device';
type Place = 'indicator' | 'bottom' | 'left' | undefined;
interface DeviceStates {
    presense: boolean | null;
    roomId: string | null;
    roomName: string | null;
}

const HOME: DeviceStates = { presense: true, roomId: LIVING_ROOM, roomName: 'Wohnzimmer' };
const OWN_ROOM: DeviceStates = { presense: true, roomId: '', roomName: 'Ankleidezimmer' };
const AWAY: DeviceStates = { presense: false, roomId: 'not_home', roomName: '' };

function resetObjectCache(): void {
    StatesControler.TempObjectDB = { data: undefined, keys: [], enums: undefined };
    StatesControler.tempObjectDBTimeout = undefined;
}

/** the objects of a device; the receivers below it have a state `presense` of their own */
function deviceObjects(): Record<string, ioBroker.Object> {
    const objects: Record<string, ioBroker.Object> = {
        [DEVICE]: { _id: DEVICE, type: 'device', common: { name: 'Iphone Tim' }, native: {} },
    };
    const add = (id: string, type: ioBroker.CommonType, role: string): void => {
        objects[id] = {
            _id: id,
            type: 'state',
            common: { name: id, type, role, read: true, write: false },
            native: {},
        };
    };
    add(`${DEVICE}.NSPanel_Flur.presense`, 'boolean', 'indicator.reachable');
    add(`${DEVICE}.presense`, 'boolean', 'indicator.reachable');
    add(`${DEVICE}.room`, 'string', 'text');
    add(`${DEVICE}.roomId`, 'string', 'text');
    add(`${DEVICE}.roomName`, 'string', 'text');
    return objects;
}

/**
 * Builds the page item of a template like Page.init does and returns its payload.
 *
 * @param template name of the template
 * @param values states of the device
 * @param place place of the screensaver, undefined = item of a card
 * @param card card of the page
 * @param extra what a config adds to the page item
 * @param readOptions options of the template as the admin item stores them
 * @returns icon, color, name and value of the payload
 */
async function show(
    template: TemplateName,
    values: DeviceStates,
    place: Place,
    card = 'screensaver2',
    extra: Record<string, unknown> = {},
    readOptions?: Record<string, string>,
): Promise<string[]> {
    resetObjectCache();
    const objects = deviceObjects();
    const states: Record<string, unknown> = {
        [`${DEVICE}.NSPanel_Flur.presense`]: !values.presense,
        [`${DEVICE}.presense`]: values.presense,
        [`${DEVICE}.room`]: 'NSPanel_Kueche',
        [`${DEVICE}.roomId`]: values.roomId,
        [`${DEVICE}.roomName`]: values.roomName,
    };
    const logged: string[] = [];
    const noop = (): void => undefined;
    const adapter: any = {
        namespace: 'nspanel-lovelace-ui.0',
        language: 'de',
        unload: false,
        log: {
            silly: noop,
            debug: noop,
            info: noop,
            warn: (s: string): void => void logged.push(s),
            error: (s: string): void => void logged.push(s),
        },
        library: {
            getTranslation: (s: string): string => german[s] ?? s,
            getLocalLanguage: (): string => 'de',
        },
        config: {},
        setInterval: (): undefined => undefined,
        clearInterval: noop,
        setTimeout: (): undefined => undefined,
        clearTimeout: noop,
        delay: async (): Promise<void> => undefined,
        subscribeForeignStatesAsync: async (): Promise<void> => undefined,
        getForeignObjectAsync: async (id: string): Promise<ioBroker.Object | null> => objects[id] ?? null,
        // like the adapter: the search only knows the states
        getForeignObjectsAsync: async (): Promise<Record<string, ioBroker.Object>> =>
            structuredClone(Object.fromEntries(Object.entries(objects).filter(([, o]) => o.type === 'state'))),
        getEnumsAsync: async (): Promise<Record<string, Record<string, never>>> => ({
            'enum.rooms': {},
            'enum.functions': {},
        }),
        getForeignStateAsync: async (id: string): Promise<unknown> =>
            id in states ? { val: states[id], ack: true, ts: 1, lc: 1, from: '' } : null,
    };
    const statesControler = new StatesControler(adapter);
    adapter.controller = { statesControler };
    // a place of the screensaver gets the element the admin item becomes
    const options: any = place
        ? { ...screensaverItemToScript({ state: DEVICE, template, readOptions }, place), type: undefined }
        : { template, dpInit: DEVICE, readOptions };
    const merged: any = await Page.prototype.getItemFromTemplate.call(
        { log: adapter.log, dpInit: '', getItemFromTemplate: Page.prototype.getItemFromTemplate },
        { ...options, ...extra },
    );
    merged.data = await statesControler.getDataItemsFromAuto(merged.dpInit, merged.data);
    const item = Object.create(PageItem.prototype) as PageItem;
    Object.assign(item, {
        id: '0?4',
        name: template,
        log: adapter.log,
        adapter,
        library: adapter.library,
        config: merged,
        basePanel: { name: 'panel' },
        clockSourceListeners: new Set(),
        parent: { card, isScreensaver: card.startsWith('screensaver'), basePanel: { isOnline: true } },
        timeouts: {},
    });
    const data = await statesControler.createDataItems(merged.data, item, {}, 'data', merged.readOptions);
    Object.assign(item, { dataItems: { ...merged, data } });
    const fields = (await item.getPageItemPayload()).split('~');
    resetObjectCache();
    expect(logged, 'log').to.deep.equal([]);
    return fields.slice(2);
}

describe('lib/templates - text.espresense.*', () => {
    const foregroundBefore = Color.foreground;
    before(() => {
        // the theme of the adapter replaces the placeholder at the start
        Color.foreground = FOREGROUND;
    });
    after(() => {
        Color.foreground = foregroundBefore;
        resetObjectCache();
    });

    const on = String(Color.rgb_dec565(FOREGROUND));
    const off = String(Color.rgb_dec565(Color.Gray));
    const icon = (name: string): string => Icons.GetIcon(name);

    // template, states, icon, color, first text, additional text (bottom: always the device first)
    const cases: [string, TemplateName, DeviceStates, string, string, string, string][] = [
        ['standard room', 'text.espresense.room', HOME, 'youtube-tv', on, 'Iphone Tim', 'Wohnzimmer'],
        ['own room name', 'text.espresense.room', OWN_ROOM, 'tshirt-v-outline', on, 'Iphone Tim', 'Ankleidezimmer'],
        ['away', 'text.espresense.room', AWAY, 'home-off-outline', off, 'Iphone Tim', 'abwesend'],
        ['standard room', 'text.espresense.device', HOME, 'cellphone', on, 'Wohnzimmer', 'Iphone Tim'],
        ['own room name', 'text.espresense.device', OWN_ROOM, 'cellphone', on, 'Ankleidezimmer', 'Iphone Tim'],
        ['away', 'text.espresense.device', AWAY, 'home-off-outline', off, 'abwesend', 'Iphone Tim'],
    ];
    for (const [title, template, values, name, color, first, second] of cases) {
        describe(`${template}, ${title}`, () => {
            it('indicator: icon only', async () => {
                expect(await show(template, values, 'indicator')).to.deep.equal([icon(name), color, '', '']);
                expect(await show(template, values, 'indicator', 'screensaver5')).to.deep.equal([
                    icon(name),
                    color,
                    '',
                    '',
                ]);
            });
            it('left: icon and first text', async () => {
                expect(await show(template, values, 'left')).to.deep.equal([icon(name), color, '', first]);
            });
            for (const card of ['screensaver', 'screensaver2', 'screensaver3', 'screensaver5']) {
                it(`bottom of ${card}: icon, first text, additional text`, async () => {
                    const texts = template === 'text.espresense.device' ? [second, first] : [first, second];
                    expect(await show(template, values, 'bottom', card)).to.deep.equal([icon(name), color, ...texts]);
                });
            }
            for (const card of ['cardGrid', 'cardGrid2', 'cardEntities']) {
                it(`${card}: name = first text, value = additional text`, async () => {
                    expect(await show(template, values, undefined, card)).to.deep.equal([
                        icon(name),
                        color,
                        first,
                        second,
                    ]);
                });
            }
        });
    }

    describe('option removeText', () => {
        const removeText = (text: string): Record<string, string> => ({ removeText: text });

        for (const place of ['bottom', undefined] as const) {
            const card = place ? 'screensaver2' : 'cardGrid';
            it(`${card}: shortens the room name, the icon stays`, async () => {
                expect(await show('text.espresense.room', HOME, place, card, {}, removeText('zimmer'))).to.deep.equal([
                    icon('youtube-tv'),
                    on,
                    'Iphone Tim',
                    'Wohn',
                ]);
                expect(await show('text.espresense.device', HOME, place, card, {}, removeText('zimmer'))).to.deep.equal(
                    [icon('cellphone'), on, ...(place ? ['Iphone Tim', 'Wohn'] : ['Wohn', 'Iphone Tim'])],
                );
            });
        }

        it('the icon by the name follows the full name', async () => {
            expect(
                await show('text.espresense.room', OWN_ROOM, 'bottom', 'screensaver2', {}, removeText('ankleide')),
            ).to.deep.equal([icon('tshirt-v-outline'), on, 'Iphone Tim', 'zimmer']);
        });

        it('leaves away and the name of the device alone', async () => {
            expect(
                await show('text.espresense.room', AWAY, 'bottom', 'screensaver2', {}, removeText('abwesend')),
            ).to.deep.equal([icon('home-off-outline'), off, 'Iphone Tim', 'abwesend']);
            expect(
                await show('text.espresense.device', AWAY, 'bottom', 'screensaver2', {}, removeText('wesen')),
            ).to.deep.equal([icon('home-off-outline'), off, 'Iphone Tim', 'abwesend']);
            expect(
                await show('text.espresense.device', HOME, 'bottom', 'screensaver2', {}, removeText('tim')),
            ).to.deep.equal([icon('cellphone'), on, 'Iphone Tim', 'Wohnzimmer']);
        });
    });

    it('counts as away with presense false or room id not_home', async () => {
        const away = [icon('home-off-outline'), off, 'Iphone Tim', 'abwesend'];
        expect(await show('text.espresense.room', { ...HOME, presense: false }, 'bottom')).to.deep.equal(away);
        expect(await show('text.espresense.room', { ...HOME, roomId: 'not_home' }, 'bottom')).to.deep.equal(away);
        expect(
            await show('text.espresense.room', { presense: null, roomId: null, roomName: null }, 'bottom'),
        ).to.deep.equal(away);
    });

    it('indicator with text below the icon (tiles): the first text', async () => {
        const extra = { screensaverShowText: true };
        for (const [values, text] of [
            [HOME, 'Wohnzimmer'],
            [{ ...HOME, presense: false }, 'abwesend'],
        ] as const) {
            const fields = await show('text.espresense.device', values, 'indicator', 'screensaver5', extra);
            expect(fields.slice(2)).to.deep.equal(['', text]);
        }
        expect((await show('text.espresense.room', HOME, 'indicator', 'screensaver5', extra))[3]).to.equal(
            'Iphone Tim',
        );
    });

    it('an indicator with an action (button) looks the same', async () => {
        expect(await show('text.espresense.room', HOME, 'indicator', 'screensaver2', { type: 'button' })).to.deep.equal(
            [icon('youtube-tv'), on, '', ''],
        );
    });

    it('the own icon and name of a config win', async () => {
        const fields = await show('text.espresense.room', HOME, undefined, 'cardEntities', {
            icon: { true: { type: 'const', constVal: 'home' } },
            data: { text: { true: { type: 'const', constVal: 'Tim' } } },
        });
        expect(fields).to.deep.equal([icon('home'), on, 'Tim', 'Wohnzimmer']);
    });

    it('the own name of a config is on top at the bottom, the room stays below', async () => {
        const extra = { data: { text: { true: { type: 'const', constVal: 'Tim' } } } };
        for (const template of ['text.espresense.room', 'text.espresense.device'] as const) {
            expect((await show(template, HOME, 'bottom', 'screensaver2', extra)).slice(2)).to.deep.equal([
                'Tim',
                'Wohnzimmer',
            ]);
            expect((await show(template, AWAY, 'bottom', 'screensaver2', extra)).slice(2)).to.deep.equal([
                'Tim',
                'abwesend',
            ]);
        }
    });

    it('an own text in place of the room counts for its case only', async () => {
        const extra = { data: { text: { true: { type: 'const', constVal: 'hier' } } } };
        expect((await show('text.espresense.device', HOME, 'left', 'screensaver2', extra))[3]).to.equal('hier');
        expect((await show('text.espresense.device', AWAY, 'left', 'screensaver2', extra))[3]).to.equal('abwesend');
    });

    it('shows a room name that is a translation key as it is', async () => {
        const key = Object.keys(german).find(k => german[k] !== k && /^[a-z]+$/i.test(k)) ?? '';
        const fields = await show('text.espresense.device', { ...HOME, roomName: key }, 'bottom');
        expect(fields[3]).to.equal(key);
    });
});
