import { expect } from 'chai';
import {
    ALL_PANELS_SPECIAL_ID,
    type AdminPageItemConfig,
    type PageItemTemplateInfo,
    type ScreensaverArea,
    type ScreensaverItemConfig,
} from '../../src/lib/types/adminShareConfig';
import {
    DEVICE_PAGE_EXTRA_SLOTS,
    DEVICE_PAGE_LAYOUTS,
    devicePageConfigOf,
    type DeviceDetailsConfig,
    type DevicePageSlotRef,
} from '../../src/lib/types/deviceDetails';
import {
    ITEM_TRANSFER_FORMAT,
    ITEM_TRANSFER_VERSION,
    assignedPanelName,
    isEmptyScreensaverItem,
    isFreePageItem,
    missingScreensaverFields,
    itemTransferErrorText,
    itemTransferFileName,
    pageItemFile,
    parsePageItemFile,
    parseScreensaverItemFile,
    screensaverItemFile,
} from './itemTransfer';
import { withKnobSecondColor } from './knobAdmin';

const channel = (valueStateId: string): AdminPageItemConfig['channelId'] => ({
    valueStateId,
    unit: '',
    prefix: '',
    suffix: '',
    dateFormat: '',
});

describe('itemTransfer', () => {
    const pageItem: AdminPageItemConfig = {
        channelId: channel('alias.0.lamp'),
        role: 'dimmer',
        name: 'Lamp',
        isNavigation: false,
        trueIcon: 'lamp',
        trueColor: '#ff0000',
        textSize: 3,
        scale: { val_min: 0, val_max: 100 },
        modeList: ['a', 'b'],
        valueEntry: { ...channel('a.0.b'), dateFormat: { local: 'de', format: { dateStyle: 'short' } } },
        minValueBrightness: 5,
        device: { deviceId: 'shelly.0.x', shortPress: 'popup', entries: [{ key: 'power', id: 'shelly.0.x.p' }] },
    };
    const ssItem: ScreensaverItemConfig = {
        state: 'a.0.b',
        iconOn: 'home',
        iconSelect: [{ value: 1, icon: 'x' }],
        colorScale: { val_min: 0, val_max: 1 },
        action: { kind: 'cycle', state: 'a.0.c', values: ['1', '2'] },
        longPress: { kind: 'trigger' },
        readOptions: { a: 1, b: 'x' },
        dateFormat: { dateStyle: 'short' },
        pinned: true,
        fillIfBelowMin: false,
        raw: { format: 'script', config: { id: 'x' } },
    };
    const pageText = (item: unknown): string =>
        JSON.stringify({ format: ITEM_TRANSFER_FORMAT, version: 1, kind: 'pageItem', item });
    const ssText = (item: unknown, area: unknown = 'left'): string =>
        JSON.stringify({ format: ITEM_TRANSFER_FORMAT, version: 1, kind: 'screensaverItem', area, item });
    const pageError = (text: string): unknown => {
        const r = parsePageItemFile(text);
        return r.ok ? undefined : r.error;
    };
    const ssError = (text: string): unknown => {
        const r = parseScreensaverItemFile(text, 'left', undefined);
        return r.ok ? undefined : r.error;
    };

    it('round trip of both kinds', () => {
        expect(parsePageItemFile(JSON.stringify(pageItemFile(pageItem)))).to.deep.equal({ ok: true, item: pageItem });
        expect(
            parseScreensaverItemFile(JSON.stringify(screensaverItemFile(ssItem, 'indicator')), 'indicator', undefined),
        ).to.deep.equal({ ok: true, item: { item: ssItem, from: 'indicator' } });
    });

    it('second colors of a knob', () => {
        const page = withKnobSecondColor(pageItem, 'trueColor', '#00ff00');
        expect(parsePageItemFile(JSON.stringify(pageItemFile(page)))).to.deep.equal({ ok: true, item: page });
        const item = withKnobSecondColor(ssItem, 'colorOff', '#00ff00');
        expect(
            parseScreensaverItemFile(JSON.stringify(screensaverItemFile(item, 'indicator')), 'bottom', undefined),
        ).to.have.nested.property('item.item.colorOff2', '#00ff00');
        expect(pageError(pageText({ ...pageItem, trueColor2: 5 }))).to.deep.equal({
            key: 'importErrorStructure',
            detail: 'item.trueColor2',
        });
    });

    it('raw page item', () => {
        const raw: AdminPageItemConfig = {
            channelId: channel(''),
            useNative: true,
            nativeFormat: 'native',
            native: { type: 'text', data: {} },
        };
        expect(parsePageItemFile(JSON.stringify(pageItemFile(raw)))).to.deep.equal({ ok: true, item: raw });
        const unfinished = { ...raw, device: { deviceId: '', entries: [] } };
        expect(parsePageItemFile(pageText(unfinished))).to.deep.equal({ ok: true, item: raw });
        expect(pageError(pageText({ ...raw, native: undefined }))).to.deep.equal({
            key: 'importErrorStructure',
            detail: 'item.native',
        });
    });

    it('the fields of the place are neither exported nor imported, unknown fields and null neither', () => {
        expect(pageItemFile({ ...pageItem, itemId: 'x', filter: 2 }).item).to.deep.equal(pageItem);
        expect(
            parsePageItemFile(pageText({ ...pageItem, itemId: 'x', filter: 2, foo: 1, longPress: null })),
        ).to.deep.equal({ ok: true, item: pageItem });
        expect(parseScreensaverItemFile(ssText({ ...ssItem, foo: 1 }), 'left', undefined)).to.deep.equal({
            ok: true,
            item: { item: ssItem, from: 'left' },
        });
        // an own key __proto__ of the file changes nothing
        const proto = parseScreensaverItemFile(
            ssText(ssItem).replace('"item":{', '"item":{"__proto__":{"x":1},'),
            'left',
            undefined,
        );
        expect(proto).to.deep.equal({ ok: true, item: { item: ssItem, from: 'left' } });
    });

    it('a weather item: bottom only, skipped when its key is in the list already, nothing else is taken', () => {
        const text = ssText({ state: 'x.0.y', weather: 'windSpeed', iconOn: 'home' }, 'bottom');
        expect(parseScreensaverItemFile(text, 'bottom', undefined)).to.deep.equal({
            ok: true,
            item: { item: { state: '', weather: 'windSpeed' }, from: 'bottom' },
        });
        for (const area of ['favorit', 'alternate', 'left', 'indicator'] as const) {
            const r = parseScreensaverItemFile(text, area, undefined);
            expect(r.ok ? undefined : r.error, area).to.deep.equal({ key: 'itemTransfer_errorWeatherArea' });
        }
        const twice = parseScreensaverItemFile(text, 'bottom', undefined, ['sunriseSet', 'windSpeed']);
        expect(twice.ok ? undefined : twice.error).to.deep.equal({ key: 'itemTransfer_errorWeatherInList' });
        // an unknown key is no weather item
        expect(
            parseScreensaverItemFile(ssText({ state: '', weather: 'rain' }, 'bottom'), 'bottom', undefined).ok,
        ).to.equal(false);
    });

    it('refuses the other kind', () => {
        expect(pageError(ssText(ssItem))).to.deep.equal({ key: 'itemTransfer_errorIsScreensaverItem' });
        expect(ssError(pageText(pageItem))).to.deep.equal({ key: 'itemTransfer_errorIsPageItem' });
    });

    describe('import into another area', () => {
        const all: ScreensaverItemConfig = {
            state: 'a.0.b',
            iconOn: 'home',
            headline: 'H',
            unit: 'W',
            factor: 2,
            decimals: 1,
            dateFormat: { dateStyle: 'short' },
            textOn: 'on',
            textOff: 'off',
            action: { kind: 'navigate', page: 'x' },
            longPress: { kind: 'trigger' },
            pinned: true,
            iconTextSize: 3,
            enabled: 'a.0.c',
        };
        const keysFor = (item: ScreensaverItemConfig, from: string, area: ScreensaverArea): string[] => {
            const r = parseScreensaverItemFile(ssText(item, from), area, undefined);
            return r.ok ? Object.keys(r.item.item).sort() : [r.error.key];
        };
        const value = ['dateFormat', 'decimals', 'factor', 'textOff', 'textOn', 'unit'];
        const base = ['enabled', 'iconOn', 'state'];
        const indicator = ['action', 'iconTextSize', 'longPress', 'pinned'];
        it('keeps only the fields the area has', () => {
            for (const area of ['left', 'favorit', 'alternate'] as const) {
                expect(keysFor(all, 'indicator', area)).to.deep.equal([...base, ...value].sort());
            }
            // bottom keeps the pin like the indicator
            expect(keysFor(all, 'left', 'bottom')).to.deep.equal([...base, ...value, 'headline', 'pinned'].sort());
            expect(keysFor(all, 'bottom', 'indicator')).to.deep.equal([...base, ...indicator].sort());
        });
        it('an indicator with text below the icon keeps the value fields, other areas drop showText', () => {
            const text = { ...all, showText: true };
            // the headline stays as the own text below the icon
            expect(keysFor(text, 'bottom', 'indicator')).to.deep.equal(
                [...base, ...value, ...indicator, 'headline', 'showText'].sort(),
            );
            expect(keysFor(text, 'indicator', 'indicator')).to.deep.equal(
                [...base, ...value, ...indicator, 'headline', 'showText'].sort(),
            );
            expect(keysFor(text, 'indicator', 'left')).to.deep.equal([...base, ...value].sort());
        });
        it('template and raw items as well', () => {
            const template = { ...all, template: 'text.clock' };
            expect(keysFor(template, 'indicator', 'left')).to.deep.equal([...base, ...value, 'template'].sort());
            const raw: ScreensaverItemConfig = { ...all, raw: { format: 'script', config: {} } };
            expect(keysFor(raw, 'indicator', 'left')).to.deep.equal([...base, ...value, 'raw'].sort());
            expect(keysFor(raw, 'left', 'indicator')).to.deep.equal([...base, ...indicator, 'raw'].sort());
        });
        it('refuses a known template that is not made for the area', () => {
            const info: PageItemTemplateInfo = {
                name: 'text.x',
                type: 'text',
                role: '',
                adapter: '',
                need: 'none',
                looksFor: [],
                areas: ['favorit'],
                options: [],
            };
            const text = ssText({ state: '', template: 'text.x' }, 'favorit');
            const check = (area: ScreensaverArea, templates: PageItemTemplateInfo[] | undefined): unknown => {
                const r = parseScreensaverItemFile(text, area, templates);
                return r.ok || r.error;
            };
            expect(check('left', [info])).to.deep.equal({
                key: 'itemTransfer_errorTemplateArea',
                template: 'text.x',
                area: 'left',
            });
            expect(check('favorit', [info])).to.equal(true);
            expect(check('left', undefined)).to.equal(true);
            expect(check('left', [])).to.equal(true);
            const raw = ssText({ state: '', template: 'text.x', raw: { format: 'script', config: {} } }, 'favorit');
            expect(parseScreensaverItemFile(raw, 'left', [info]).ok).to.equal(true);
        });
    });

    it('missing fields: only what the source area does not have and the state can use', () => {
        const item: ScreensaverItemConfig = { state: 'a.0.b', iconOn: 'home' };
        const number = ['unit', 'factor', 'decimals'];
        expect(missingScreensaverFields(item, 'indicator', 'bottom', 'number')).to.deep.equal(['headline', ...number]);
        expect(missingScreensaverFields(item, 'indicator', 'left', 'number')).to.deep.equal(number);
        expect(missingScreensaverFields(item, 'indicator', 'left', 'date')).to.deep.equal(['dateFormat']);
        expect(missingScreensaverFields(item, 'indicator', 'left', 'boolean')).to.deep.equal(['textOn', 'textOff']);
        expect(missingScreensaverFields(item, 'indicator', 'bottom', 'other')).to.deep.equal(['headline']);
        expect(missingScreensaverFields(item, 'indicator', 'bottom', 'unknown')).to.deep.equal([]);
        expect(missingScreensaverFields(item, 'left', 'bottom', 'number')).to.deep.equal(['headline']);
        expect(missingScreensaverFields(item, 'bottom', 'indicator', 'number')).to.deep.equal(['action', 'longPress']);
        expect(missingScreensaverFields(item, 'bottom', 'bottom', 'number')).to.deep.equal([]);
        expect(missingScreensaverFields(item, 'left', 'favorit', 'number')).to.deep.equal([]);
        const filled = { ...item, headline: 'H', unit: 'W' };
        expect(missingScreensaverFields(filled, 'indicator', 'bottom', 'number')).to.deep.equal(['factor', 'decimals']);
        const raw: ScreensaverItemConfig = { ...item, raw: { format: 'script', config: {} } };
        expect(missingScreensaverFields(raw, 'indicator', 'bottom', 'number')).to.deep.equal([]);
        expect(missingScreensaverFields({ ...item, template: 't' }, 'indicator', 'bottom', 'number')).to.deep.equal([]);
    });

    it('free places', () => {
        expect(isEmptyScreensaverItem({ state: '' })).to.equal(true);
        expect(isEmptyScreensaverItem({ state: '', enabled: undefined })).to.equal(true);
        expect(isEmptyScreensaverItem({ state: 'a' })).to.equal(false);
        expect(isEmptyScreensaverItem({ state: '', iconOn: 'home' })).to.equal(false);
        expect(isFreePageItem(undefined)).to.equal(true);
        expect(isFreePageItem({ filter: 1 })).to.equal(true);
        expect(isFreePageItem({ filter: 1, name: 'x' })).to.equal(false);
        expect(isFreePageItem(pageItem)).to.equal(false);
    });

    it('the device page survives the round trip unchanged in every layout', () => {
        for (const layout of [1, 2, 3] as const) {
            const slots = [...DEVICE_PAGE_LAYOUTS[layout], ...DEVICE_PAGE_EXTRA_SLOTS[layout]].map(
                (kind, i): DevicePageSlotRef => ({
                    key: `k${i}`,
                    id: `shelly.0.x.s${i}`,
                    subName: `sub${i}`,
                    trueIcon: 'fire',
                    falseIcon: 'home',
                    trueColor: '#ff0000',
                    falseColor: '#00ff00',
                    scale: { val_min: 0, val_max: 10 + i },
                    ...(kind === 'status' ? {} : { textSize: 3 }),
                    ...(kind === 'button' ? { longPress: 'a.0.lp', isNavigation: true, targetPage: 'main' } : {}),
                }),
            );
            slots[0] = { key: '', id: 'alias.0.dim', custom: 'channel', useValue: true, modeList: ['a'], minValue: 1 };
            const device: DeviceDetailsConfig = {
                deviceId: 'shelly.0.x',
                shortPress: 'devicePage',
                longPress: 'details',
                entries: [
                    { key: 'power', id: 'shelly.0.x.p', subName: 'P' },
                    { key: '', id: 'shelly.0.x.q' },
                ],
                devicePage: {
                    layout,
                    slots,
                    showInfo: false,
                    webExtras: true,
                    statusStage: 2,
                    statusSlots: [
                        { key: 'b', id: 'shelly.0.x.b', trueIcon: 'fire' },
                        null,
                        { key: '', id: 'a.0.c', custom: 'state' },
                    ],
                    icon: 'lamp',
                    status: { key: '', id: 'a.0.status', custom: true },
                },
            };
            // the configuration is in the form the admin saves
            expect(devicePageConfigOf(device.devicePage)).to.deep.equal(device.devicePage);
            const item: AdminPageItemConfig = { ...pageItem, device };
            expect(parsePageItemFile(JSON.stringify(pageItemFile(item)))).to.deep.equal({ ok: true, item });
        }
    });

    it('refuses foreign and broken files', () => {
        for (const error of [pageError, ssError]) {
            expect(error('{')).to.have.property('key', 'importErrorJson');
            for (const text of ['', ' ']) {
                expect(error(text)).to.have.property('key', 'importErrorJson');
            }
            for (const text of ['null', '[]', '1', '{}', '{"format":"nspanel-lovelace-ui.panelConfig"}']) {
                expect(error(text)).to.deep.equal({ key: 'itemTransfer_errorFormat' });
            }
            const file = { format: ITEM_TRANSFER_FORMAT, version: 1, kind: 'x', item: {} };
            const structure = (detail: string): unknown => ({ key: 'importErrorStructure', detail });
            expect(error(JSON.stringify(file))).to.deep.equal(structure('kind'));
            for (const version of [0, 1.5, '1', null]) {
                expect(error(JSON.stringify({ ...file, version }))).to.deep.equal(structure('version'));
            }
            expect(error(JSON.stringify({ ...file, version: ITEM_TRANSFER_VERSION + 1 }))).to.deep.equal({
                key: 'importErrorVersion',
                detail: String(ITEM_TRANSFER_VERSION + 1),
            });
        }
        for (const item of [null, [], 'x', undefined]) {
            expect(pageError(pageText(item))).to.deep.equal({ key: 'importErrorStructure', detail: 'item' });
        }
        for (const area of ['x', null, 1, ['left']]) {
            expect(ssError(ssText(ssItem, area))).to.deep.equal({ key: 'importErrorStructure', detail: 'area' });
        }
    });

    it('refuses a page item of the wrong form', () => {
        const wrong: Record<string, unknown[]> = {
            channelId: [null, 5, 'a.0.b', {}, { valueStateId: 1 }, { valueStateId: 'a', dateFormat: 'x' }],
            valueEntry: ['x', [], { valueStateId: 'a', prefix: {} }],
            name: [1, {}],
            trueColor: [{}],
            scale: [5, 'x', [], {}, { valIcon_min: 'a', valIcon_max: 1 }, { val_min: 'a', val_max: 1 }],
            modeList: ['x', [1]],
            textSize: [9, '1'],
            minValue: ['1'],
            isNavigation: ['yes'],
            alexaTimer: [1, {}],
            native: [1, []],
            nativeFormat: ['x'],
            device: [
                1,
                {},
                { deviceId: 'a', entries: [1] },
                { deviceId: 'a', entries: [], shortPress: 1 },
                { deviceId: 'a', entries: [], devicePage: 1 },
                { deviceId: 'a', entries: [], longPress: 'x' },
            ],
        };
        for (const [field, values] of Object.entries(wrong)) {
            for (const value of values) {
                expect(pageError(pageText({ ...pageItem, [field]: value })), JSON.stringify(value)).to.deep.equal({
                    key: 'importErrorStructure',
                    detail: `item.${field}`,
                });
            }
        }
        expect(
            pageError(
                pageText({
                    ...pageItem,
                    valueEntry: { valueStateId: 'a', dateFormat: { local: 'de', format: { dateStyle: 'x' } } },
                }),
            ),
        ).to.have.property('detail', 'item.valueEntry');
    });

    it('refuses a screensaver item of the wrong form', () => {
        const wrong: Record<string, unknown[]> = {
            state: [null, 5, {}],
            iconOn: [1],
            iconSelect: ['x', [null], [{ value: '1', icon: 'x' }], [{ value: 1 }]],
            colorScale: [1, 'x', {}],
            factor: ['1'],
            dateFormat: ['x', [], { dateStyle: 'nope' }],
            action: [1, {}, { kind: 'popup' }, { kind: 'cycle', values: 'x' }, { kind: 'button', state: 1 }],
            longPress: [1, {}, { kind: 'cycle' }, { kind: 'navigate', page: {} }],
            readOptions: [1, { a: {} }, []],
            pinned: ['x'],
            iconTextSize: [7],
            raw: [1, {}, { format: 'x', config: {} }, { format: 'script', config: [] }],
        };
        for (const [field, values] of Object.entries(wrong)) {
            for (const value of values) {
                expect(ssError(ssText({ ...ssItem, [field]: value })), JSON.stringify(value)).to.deep.equal({
                    key: 'importErrorStructure',
                    detail: `item.${field}`,
                });
            }
        }
    });

    it('error texts', () => {
        const t = (key: string): string => (key.startsWith('screensaver_area_') ? key.slice(17) : `${key} %s %s`);
        expect(
            itemTransferErrorText({ key: 'itemTransfer_errorTemplateArea', template: 'x', area: 'bottom' }, k =>
                k === 'x' ? 'X' : t(k),
            ),
        ).to.equal('itemTransfer_errorTemplateArea X bottom');
        expect(itemTransferErrorText({ key: 'importErrorJson', detail: '$& x' }, k => `${k}: %s`)).to.equal(
            'importErrorJson: $& x',
        );
    });

    it('file name', () => {
        expect(itemTransferFileName('Küche / Flur', 'ss:main', 'indicator4')).to.equal(
            'Küche_Flur-ss_main-indicator4.json',
        );
        expect(itemTransferFileName('', 'main', '3')).to.equal('main-3.json');
        expect(itemTransferFileName(' ', '../..', '3')).to.equal('3.json');
    });

    it('panel part of the file name', () => {
        const panels = [
            { topic: 'nspanel/1', name: 'Flur' },
            { topic: 'nspanel/2', name: 'Küche' },
            { topic: 'nspanel/3', name: '' },
        ];
        expect(assignedPanelName(['nspanel/2'], panels)).to.equal('Küche');
        expect(assignedPanelName(['nspanel/2', 'nspanel/1'], panels)).to.equal('multiple');
        expect(assignedPanelName([ALL_PANELS_SPECIAL_ID], panels)).to.equal('all');
        expect(assignedPanelName(['nspanel/2', ALL_PANELS_SPECIAL_ID], panels)).to.equal('all');
        expect(assignedPanelName([], panels)).to.equal('unassigned');
        expect(itemTransferFileName(assignedPanelName([], panels), 'MeinScreensaver', 'indicator4')).to.equal(
            'unassigned-MeinScreensaver-indicator4.json',
        );
        expect(assignedPanelName(['nspanel/3'], panels)).to.equal('');
        expect(assignedPanelName(['gone'], panels)).to.equal('');
    });
});
