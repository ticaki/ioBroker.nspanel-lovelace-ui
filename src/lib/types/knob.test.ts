import { expect } from 'chai';
import * as fs from 'node:fs';
import * as path from 'node:path';
import ioPackage from '../../../io-package.json';
import icons from '../../../script/icons.json';
import { MAX_PANEL_PAYLOAD_BYTES, ScreenSaverConst } from '../const/definition';
import { Icons } from '../const/icon_mapping';
import { headlineMaxChars, menuMaxItems, notifyLines, webButtonsVisible } from '../const/tools';
import { CARD_DEVICE_MODELS } from '../pages/device-page';
import { POPUP_NOTIFY3_MODELS } from '../pages/popupNotify3';
import { indicatorTextSlotCount } from '../pages/screensaver';
import {
    hardwarePanelModels,
    isWebPanelModel,
    panelModels,
    screensaverMaxEntries,
    webPanelButtonsDefault,
} from './adminShareConfig';
import {
    isKnobImageSetting,
    clampKnobAcceleration,
    isKnobModel,
    knobAcceleratedSteps,
    isKnobTasmotaVersion,
    KNOB_CFG,
    KNOB_CFG_FIELD_COUNT,
    KNOB_CFG_FIELDS,
    KNOB_COVER_ICONS,
    KNOB_COVER_NOT_ICONS,
    KNOB_IMAGE,
    KNOB_IMAGE_BASE_MAX_LENGTH,
    KNOB_IMAGE_ID_PATTERN,
    KNOB_ITEM_FIELDS,
    KNOB_ITEMS_FIRST_FIELD,
    KNOB_MAX_ITEMS,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_NAVIGATION_FIELDS,
    KNOB_POPUPS,
    KNOB_PANEL_DEFAULTS,
    KNOB_PORT_DEFAULT,
    KNOB_SCREENSAVER_SLOTS,
    KNOB_SECOND_FUNCTION_FIELD,
    KNOB_TEXT_SEPARATOR,
    KNOB_TEXTS,
    KNOB_WEATHER_FIELD_COUNT,
    KNOB_WEATHER_FIELDS,
    KNOB_WEATHER_ICONS,
    KNOB_WEATHER_IMAGES,
    knobCoverKind,
    knobHasSecondFunction,
    knobNavigationPair,
    knobPanelConfig,
    knobSecondFunctionMask,
    knobTwoColors,
    knobWeatherImage,
    parseKnobColors,
    parseKnobNavigationPair,
} from './knob';

const EXAMPLES = path.join(__dirname, '../../../src-web/scripts/examples');

describe('lib/types - panel model knob', () => {
    it('is a hardware model, no other model is a knob', () => {
        expect(panelModels.filter(m => isKnobModel(m))).to.deep.equal(['knob']);
        expect(hardwarePanelModels).to.include('knob');
        expect(isWebPanelModel('knob')).to.equal(false);
        expect(isKnobModel(undefined)).to.equal(false);
    });

    it('has its places, lines and characters', () => {
        for (const card of ['cardGrid', 'cardGrid2', 'cardGrid3', 'cardEntities', 'cardSchedule'] as const) {
            expect(menuMaxItems(card, 'knob'), card).to.equal(KNOB_MAX_ITEMS);
        }
        expect(menuMaxItems('cardThermo2', 'knob')).to.equal(9);
        expect(menuMaxItems('cardMedia', 'knob')).to.equal(5);
        expect(headlineMaxChars('knob')).to.equal(24);
        expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(size => notifyLines(size, 'knob'))).to.deep.equal(
            new Array<number>(9).fill(99),
        );
        for (const place of ['favorit', 'bottom', 'indicator', 'mainIcon'] as const) {
            expect(ScreenSaverConst.tiles[place].maxEntries.knob, place).to.equal(KNOB_SCREENSAVER_SLOTS[place]);
            expect(screensaverMaxEntries('tiles', place, 'knob'), place).to.equal(KNOB_SCREENSAVER_SLOTS[place]);
        }
        expect(indicatorTextSlotCount('knob', 7)).to.equal(7);
        expect(webButtonsVisible('knob')).to.equal(false);
        expect(webPanelButtonsDefault('knob')).to.equal(false);
        expect(POPUP_NOTIFY3_MODELS.has('knob')).to.equal(true);
        expect(CARD_DEVICE_MODELS.has('knob')).to.equal(false);
    });

    it('finds the tag of the image in the Tasmota version', () => {
        expect(isKnobTasmotaVersion('16.1.0.1(nsknob)')).to.equal(true);
        expect(isKnobTasmotaVersion('16.1.0.1(1a2b3c4-nsknob)')).to.equal(true);
        expect(isKnobTasmotaVersion('16.1.0.1(tasmota32)')).to.equal(false);
        expect(isKnobTasmotaVersion('16.1.0.1(nsknobx)')).to.equal(false);
        expect(isKnobTasmotaVersion('nsknob')).to.equal(false);
        expect(isKnobTasmotaVersion(undefined)).to.equal(false);
    });

    it('fills missing and invalid settings with the defaults', () => {
        expect(KNOB_PANEL_DEFAULTS).to.deep.equal({ mode: 'focus', focusTimeout: 30, manualScreensaver: false });
        expect(knobPanelConfig(undefined)).to.deep.equal(KNOB_PANEL_DEFAULTS);
        expect(knobPanelConfig({ mode: 'direct' })).to.deep.equal({ ...KNOB_PANEL_DEFAULTS, mode: 'direct' });
        expect(knobPanelConfig({ focusTimeout: 0 })).to.deep.equal({ ...KNOB_PANEL_DEFAULTS, focusTimeout: 0 });
        expect(knobPanelConfig({ manualScreensaver: true }).manualScreensaver).to.equal(true);
        expect(knobPanelConfig({ focusTimeout: -1 })).to.deep.equal(KNOB_PANEL_DEFAULTS);
        expect(ioPackage.native.knobPort).to.equal(KNOB_PORT_DEFAULT);
        expect(ioPackage.native.knobHost).to.equal('');
    });

    it('builds and reads the mask of the second functions', () => {
        expect(knobSecondFunctionMask([])).to.equal(0);
        expect(knobSecondFunctionMask([true, false, true, true])).to.equal(13);
        const all = knobSecondFunctionMask(new Array<boolean>(40).fill(true));
        expect(all).to.equal(1_048_575);
        expect(knobHasSecondFunction(all, 19)).to.equal(true);
        expect(knobHasSecondFunction(13, 1)).to.equal(false);
        expect(knobHasSecondFunction(13, 3)).to.equal(true);
    });

    it('writes and reads two colors', () => {
        expect(knobTwoColors(64_000, 65_430)).to.equal('64000:65430');
        expect(parseKnobColors('64000:65430')).to.deep.equal({ bottom: 64_000, top: 65_430 });
        expect(parseKnobColors('0')).to.deep.equal({ bottom: 0 });
        for (const invalid of ['', '1:', ':1', '1:2:3', '65536', 'disable']) {
            expect(parseKnobColors(invalid), invalid).to.equal(undefined);
        }
    });

    it('writes and reads two targets of a direction', () => {
        expect(knobNavigationPair('\uE730', '\uE736')).to.equal('\uE730:\uE736');
        expect(parseKnobNavigationPair('65535:65504')).to.deep.equal({ first: '65535', second: '65504' });
        expect(parseKnobNavigationPair('65535')).to.deep.equal({ first: '65535' });
        expect(parseKnobNavigationPair('')).to.deep.equal({ first: '' });
    });

    it('knows the picture format and the ids of own pictures', () => {
        expect(KNOB_IMAGE.headerBytes + KNOB_IMAGE.width * KNOB_IMAGE.height * KNOB_IMAGE.bytesPerPixel).to.equal(
            KNOB_IMAGE.fileBytes,
        );
        expect(isKnobImageSetting('none')).to.equal(true);
        expect(isKnobImageSetting('u-1a2b3c4d')).to.equal(true);
        expect(isKnobImageSetting('u-1a2b3c4')).to.equal(false);
        expect(isKnobImageSetting('w-sonnig-9b1f04ce')).to.equal(false);
        for (const name of KNOB_WEATHER_IMAGES) {
            expect(`w-${name}-9b1f04ce`, name).to.match(KNOB_IMAGE_ID_PATTERN);
        }
    });

    it('maps every weather icon by the character of icon_mapping', () => {
        for (const { icon, glyph, image } of KNOB_WEATHER_ICONS) {
            expect(Icons.iconMap.get(icon), icon).to.equal(glyph);
            expect(knobWeatherImage(glyph), icon).to.equal(image);
        }
        const names = new Set(KNOB_WEATHER_ICONS.map(entry => entry.icon));
        expect(names.size).to.equal(KNOB_WEATHER_ICONS.length);
        expect([...Icons.iconMap.keys()].filter(name => name.startsWith('weather-') && !names.has(name))).to.deep.equal(
            [],
        );
        expect(new Set(KNOB_WEATHER_ICONS.map(entry => entry.image))).to.deep.equal(new Set(KNOB_WEATHER_IMAGES));
        expect(knobWeatherImage(Icons.GetIcon('home'))).to.equal(undefined);
    });

    it('tells a cover by the character of its icon, everything else is a shutter', () => {
        for (const { icon, glyph, kind } of KNOB_COVER_ICONS) {
            expect(Icons.iconMap.get(icon), icon).to.equal(glyph);
            expect(knobCoverKind(glyph), icon).to.equal(kind);
        }
        expect(new Set(KNOB_COVER_ICONS.map(entry => entry.icon)).size).to.equal(67);
        for (const other of ['', 'text', Icons.GetIcon('home'), Icons.GetIcon('arrow-up')]) {
            expect(knobCoverKind(other)).to.equal('shutter');
        }
    });

    it('knows every icon whose name sounds like a cover: new ones belong to one of the two lists', () => {
        const words = [
            'shutter',
            'blinds',
            'shade',
            'awning',
            'curtain',
            'curtains',
            'garage',
            'gate',
            'window',
            'door',
        ];
        words.push('umbrella');
        const sounds = (name: string): boolean => name.split('-').some(part => words.includes(part));
        const known = new Set([...KNOB_COVER_ICONS.map(entry => entry.icon), ...KNOB_COVER_NOT_ICONS]);
        const names = [...icons.map(icon => icon.name), ...Icons.iconMap.keys()].filter(sounds);
        expect(names).to.include('window-shutter');
        expect(names.filter(name => !known.has(name))).to.deep.equal([]);
        expect(KNOB_COVER_NOT_ICONS.filter(name => !names.includes(name))).to.deep.equal([]);
        expect(KNOB_COVER_ICONS.filter(entry => KNOB_COVER_NOT_ICONS.includes(entry.icon))).to.deep.equal([]);
    });
});

describe('lib/types - examples of the knob messages (src-web/scripts/examples/knob-*.txt)', () => {
    const messages = fs
        .readdirSync(EXAMPLES)
        .filter(file => /^knob-.*\.txt$/.test(file))
        .flatMap(file =>
            fs
                .readFileSync(path.join(EXAMPLES, file), 'utf8')
                .split('\n')
                .filter(line => line !== '' && !line.startsWith('#') && !line.startsWith('@'))
                .map(line => ({ file, line, fields: line.split('~') })),
        );
    const of = (command: string, file = /./): typeof messages =>
        messages.filter(m => m.fields[0] === command && file.test(m.file));

    it('stay within the size limit of the NSPanel', () => {
        expect(KNOB_MAX_PAYLOAD_BYTES).to.equal(MAX_PANEL_PAYLOAD_BYTES);
        for (const { file, line } of messages) {
            expect(Buffer.byteLength(line, 'utf8'), file).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        }
    });

    it('lists: 20 places, then the mask in field 134, no value of a blind', () => {
        const lists = of('entityUpd', /cardGrid|cardEntities/);
        expect(lists).to.have.length(8);
        expect(KNOB_SECOND_FUNCTION_FIELD).to.equal(134);
        for (const { file, fields } of lists) {
            expect(fields.length - 1, file).to.equal(KNOB_SECOND_FUNCTION_FIELD);
            const mask = Number(fields[KNOB_SECOND_FUNCTION_FIELD]);
            for (let k = 0; k < KNOB_MAX_ITEMS; k++) {
                const [type, , , color, , value] = fields.slice(KNOB_ITEMS_FIRST_FIELD + k * KNOB_ITEM_FIELDS);
                if (type === '') {
                    expect(knobHasSecondFunction(mask, k), `${file} ${k}`).to.equal(false);
                    continue;
                }
                expect(parseKnobColors(color), `${file} ${k}`).to.not.equal(undefined);
                if (type === 'shutter' || type === 'shutter2') {
                    expect(value, `${file} ${k}`).to.equal('');
                }
                if (['light', 'light2', 'fan', 'number'].includes(type)) {
                    expect(knobHasSecondFunction(mask, k), `${file} ${k}`).to.equal(true);
                }
            }
        }
    });

    it('navigation: two icons and two colors only together, the other fields stay empty', () => {
        let pairs = 0;
        for (const { file, fields } of of('entityUpd')) {
            for (const start of [KNOB_NAVIGATION_FIELDS.left, KNOB_NAVIGATION_FIELDS.right]) {
                const [, id, icon, color, name, value] = fields.slice(start, start + 6);
                const double = parseKnobNavigationPair(icon).second !== undefined;
                expect(parseKnobNavigationPair(color).second !== undefined, file).to.equal(double);
                expect([name, value], file).to.deep.equal(['', '']);
                if (double) {
                    pairs++;
                    expect(id, file).to.equal(start === KNOB_NAVIGATION_FIELDS.left ? 'bUp' : 'bHome');
                }
            }
        }
        expect(pairs).to.equal(3);
    });

    it('popups: fields of every kind, as a page the same', () => {
        const counts: Record<string, number> = {
            popupLight: 11,
            popupLight2: 11,
            popupShutter: 19,
            popupShutter2: 22,
            popupTimer: 13,
            popupFan: 9,
            popupSlider: 28,
        };
        let page: string[] = [];
        const seen = new Set<string>();
        for (const { file, fields } of messages) {
            if (fields[0] === 'pageType') {
                page = fields;
                if (fields[1] in counts) {
                    expect(fields, file).to.have.length(5);
                }
            } else if (fields[0] === 'entityUpdateDetail' && page[1] in counts) {
                seen.add(page[1]);
                expect(fields.length - 1, file).to.equal(counts[page[1]]);
                expect(fields[1], file).to.equal(page[3]);
            }
        }
        expect([...seen].sort()).to.deep.equal(Object.keys(counts).sort());
        for (const popup of KNOB_POPUPS) {
            expect(
                messages.some(m => m.fields[1] === popup || m.line.includes(`,${popup},`)),
                popup,
            ).to.equal(true);
        }
    });

    it('cardThermo2: 9 entries without a mask', () => {
        for (const { file, fields } of of('entityUpd', /cardThermo2/)) {
            expect(fields.length - 1, file).to.equal(116);
            expect(fields[62], file).to.equal(file.includes('-off') ? '0' : '1');
        }
    });

    it('weatherUpdate: places, long press mask and picture', () => {
        const updates = of('weatherUpdate');
        expect(updates.length).to.be.greaterThan(0);
        for (const { file, fields } of updates) {
            expect(fields.length - 1, file).to.equal(KNOB_WEATHER_FIELD_COUNT);
            expect(fields[KNOB_WEATHER_FIELDS.mainIcon + 1], `${file} id of the main icon`).to.equal('');
            expect(fields[KNOB_WEATHER_FIELDS.longPressMask], file).to.match(/^\d+$/);
            const image = fields[KNOB_WEATHER_FIELDS.image];
            const weather = knobWeatherImage(fields[KNOB_WEATHER_FIELDS.favorit + 2]);
            if (image.startsWith('w-')) {
                expect(image, file).to.match(new RegExp(`^w-${weather}-[0-9a-f]{8}$`));
            } else {
                expect(image === '' || isKnobImageSetting(image), file).to.equal(true);
            }
            expect(fields[KNOB_WEATHER_FIELDS.indicator + 1], file).to.not.equal('');
        }
    });

    it('knobCfg: mode, timeout, address and all texts', () => {
        const configs = of(KNOB_CFG);
        expect(configs).to.have.length(2);
        for (const { file, fields } of configs) {
            expect(fields.length - 1, file).to.equal(KNOB_CFG_FIELD_COUNT);
            expect(fields[KNOB_CFG_FIELDS.manualScreensaver], file).to.match(/^[01]$/);
            expect(fields[KNOB_CFG_FIELDS.acceleration], file).to.match(/^(\d|[1-9]\d|100)$/);
            const base = fields[KNOB_CFG_FIELDS.imageBase];
            expect(base === '' || base.endsWith('/'), file).to.equal(true);
            expect(base.length, file).to.be.at.most(KNOB_IMAGE_BASE_MAX_LENGTH);
            expect(fields[KNOB_CFG_FIELDS.texts].split(KNOB_TEXT_SEPARATOR), file).to.have.length(KNOB_TEXTS.length);
        }
    });

    it('events: start and rotate', () => {
        expect(messages.filter(m => m.file === 'knob-startup.txt').map(m => m.line)).to.deep.equal([
            'event,startup,1,knob,0.0.9',
        ]);
        for (const { line } of messages.filter(m => m.file === 'knob-rotate.txt')) {
            expect(line).to.match(/^event,rotate,-?[1-9]\d*$/);
        }
    });
});

describe('lib/types/knob - acceleration of turning a value', () => {
    it('is a whole number from 0 to 100, everything else is 0', () => {
        expect(KNOB_CFG_FIELDS.acceleration).to.equal(KNOB_CFG_FIELD_COUNT);
        for (const [value, expected] of [
            [0, 0],
            [50, 50],
            [49.6, 50],
            [100, 100],
            [101, 100],
            [1e9, 100],
            [-1, 0],
            ['30', 30],
            ['', 0],
            ['x', 0],
            [null, 0],
            [undefined, 0],
            [true, 0],
            [NaN, 0],
            [Infinity, 0],
        ] as const) {
            expect(clampKnobAcceleration(value), String(value)).to.equal(expected);
        }
    });

    it('has the curve of the firmware', () => {
        const speeds = [10, 30, 50, 100];
        const expected: Record<number, number[]> = { 0: [1, 1, 1, 1], 50: [1, 2, 3, 6], 100: [1, 5, 9, 12] };
        for (const a of [0, 50, 100]) {
            expect(
                speeds.map(v => knobAcceleratedSteps(a, 1 / v)),
                String(a),
            ).to.deep.equal(expected[a]);
        }
        // the table of the interface description
        const table: Record<number, number[]> = {
            10: [1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
            25: [1, 1, 1, 1, 1, 1, 2, 2, 3, 4],
            50: [1, 1, 1, 2, 2, 3, 3, 5, 6, 7],
            75: [1, 1, 2, 2, 3, 4, 6, 9, 9, 9],
            100: [1, 3, 3, 4, 5, 8, 11, 12, 12, 12],
        };
        for (const [a, steps] of Object.entries(table)) {
            expect(
                [10, 15, 20, 25, 30, 45, 60, 83, 100, 150].map(v => knobAcceleratedSteps(Number(a), 1 / v)),
                a,
            ).to.deep.equal(steps);
        }
    });

    it('below 15 steps per second every step counts once, at every setting', () => {
        for (let a = 0; a <= 100; a++) {
            expect(knobAcceleratedSteps(a, 1 / 14.9), String(a)).to.equal(1);
            expect(knobAcceleratedSteps(a, 1), String(a)).to.equal(1);
        }
    });

    it('never more than 2 + a div 10, however fast', () => {
        for (let a = 1; a <= 100; a++) {
            const most = 2 + Math.floor(a / 10);
            expect(knobAcceleratedSteps(a, 0), String(a)).to.be.within(1, most);
            if (a >= 10) {
                expect(knobAcceleratedSteps(a, 0), String(a)).to.equal(most);
            }
        }
    });
});
