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
    menuCardItemLimits,
    panelModels,
    screensaverMaxEntries,
    webPanelButtonsDefault,
} from './adminShareConfig';
import {
    isKnobImageSetting,
    isKnobLargeImageId,
    isKnobSaverKind,
    clampKnobAcceleration,
    isKnobModel,
    knobAcceleratedSteps,
    isKnobTasmotaVersion,
    KNOB_CFG,
    KNOB_CFG_FIELD_COUNT,
    KNOB_CFG_ALARM_INPUT,
    KNOB_CFG_FIELDS,
    KNOB_CFG_SAVER_KIND,
    KNOB_COVER_ICONS,
    KNOB_COVER_NOT_ICONS,
    KNOB_IMAGE,
    KNOB_IMAGE_BASE_MAX_LENGTH,
    KNOB_IMAGE_FORMATS,
    KNOB_IMAGE_ID_PATTERN,
    KNOB_IMAGE_LARGE,
    KNOB_ITEM_FIELDS,
    KNOB_ITEMS_FIRST_FIELD,
    KNOB_LIST_MAX_ENTRIES,
    KNOB_MAX_ITEMS,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_NAVIGATION_FIELDS,
    KNOB_POPUPS,
    KNOB_PANEL_DEFAULTS,
    KNOB_PORT_DEFAULT,
    KNOB_SCREENSAVER_SLOTS,
    KNOB_LIST_FIELD_COUNT,
    KNOB_SECOND_FUNCTION_FIELD,
    KNOB_TEXT_SEPARATOR,
    KNOB_TEXTS,
    KNOB_WEATHER_FIELD_COUNT,
    KNOB_WEATHER_FIELD_COUNT_ANALOG,
    KNOB_WEATHER_FIELDS,
    KNOB_WEATHER_ICONS,
    KNOB_WEATHER_IMAGES,
    KNOB_WEATHER_PHOTOS,
    KNOB_FULL_MOON_MIN,
    isKnobWeatherPhoto,
    knobFullMoon,
    knobMoonLit,
    knobWeatherPhoto,
    type KnobWeatherImage,
    type KnobWeatherPhoto,
    knobCoverKind,
    knobDateWindow,
    knobImageSizeOf,
    knobImageSizeOfId,
    knobNumberField,
    knobOwnImageId,
    knobRotateEvent,
    knobWeatherImageId,
    knobZenithFields,
    knobZenithRotate,
    knobZenithStep,
    knobZenithTarget,
    knobHasSecondFunction,
    knobNavigationPair,
    knobPanelConfig,
    knobSecondFunctionMask,
    knobTwoColors,
    knobWeatherImage,
    parseKnobColors,
    parseKnobNavigationPair,
    parseKnobRotate,
    parseKnobAlarmInput,
    parseKnobSaverKind,
    parseKnobWeatherExtension,
    type KnobZenithValue,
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
        for (const card of ['cardGrid', 'cardGrid2', 'cardGrid3'] as const) {
            expect(menuMaxItems(card, 'knob'), card).to.equal(KNOB_MAX_ITEMS);
        }
        for (const card of ['cardEntities', 'cardSchedule'] as const) {
            expect(menuMaxItems(card, 'knob'), card).to.equal(KNOB_LIST_MAX_ENTRIES);
            expect(menuCardItemLimits[card].knob, card).to.equal(KNOB_LIST_MAX_ENTRIES);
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
        expect(KNOB_PANEL_DEFAULTS).to.deep.equal({
            mode: 'focus',
            focusTimeout: 30,
            manualScreensaver: false,
            screensaver: 'ring',
        });
        // the kind of the screensaver: ring unless the analog clock is chosen
        expect(knobPanelConfig({ screensaver: 'analog' })).to.deep.equal({
            ...KNOB_PANEL_DEFAULTS,
            screensaver: 'analog',
        });
        for (const invalid of ['clock', '', 1, null, undefined]) {
            expect(knobPanelConfig({ screensaver: invalid as never }).screensaver, String(invalid)).to.equal('ring');
            expect(isKnobSaverKind(invalid), String(invalid)).to.equal(false);
        }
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

    it('knows the large picture of the analog clock and its ids', () => {
        expect(KNOB_IMAGE_LARGE.width).to.equal(197);
        expect(KNOB_IMAGE_LARGE.height).to.equal(197);
        expect(KNOB_IMAGE_LARGE.fileBytes).to.equal(116_443);
        expect(
            KNOB_IMAGE_LARGE.headerBytes +
                KNOB_IMAGE_LARGE.width * KNOB_IMAGE_LARGE.height * KNOB_IMAGE_LARGE.bytesPerPixel,
        ).to.equal(KNOB_IMAGE_LARGE.fileBytes);
        expect(KNOB_IMAGE_FORMATS.small).to.equal(KNOB_IMAGE);
        expect(KNOB_IMAGE_FORMATS.large).to.equal(KNOB_IMAGE_LARGE);
        expect(knobImageSizeOf('ring')).to.equal('small');
        expect(knobImageSizeOf('analog')).to.equal('large');
        expect(knobWeatherImageId('sonnig', '9b1f04ce')).to.equal('w-sonnig-9b1f04ce');
        expect(knobWeatherImageId('sonnig', '9b1f04ce', 'large')).to.equal('w197-sonnig-9b1f04ce');
        expect(knobOwnImageId('1a2b3c4d')).to.equal('u-1a2b3c4d');
        expect(knobOwnImageId('1a2b3c4d', 'large')).to.equal('u197-1a2b3c4d');
        let longest = 0;
        for (const name of KNOB_WEATHER_PHOTOS) {
            const id = knobWeatherImageId(name, '9b1f04ce', 'large');
            expect(id, name).to.match(KNOB_IMAGE_ID_PATTERN);
            longest = Math.max(longest, id.length);
        }
        // the firmware keeps 43 characters of an id
        expect(longest).to.equal(35);
        expect(isKnobLargeImageId('u197-1a2b3c4d')).to.equal(true);
        for (const other of ['u-1a2b3c4d', 'u197-1a2b3c4', 'w197-sonnig-9b1f04ce', 'none', 197]) {
            expect(isKnobLargeImageId(other), String(other)).to.equal(false);
        }
        // an own picture of the ring is never one of the clock and the other way round
        expect(isKnobImageSetting('u197-1a2b3c4d')).to.equal(false);
        expect(knobImageSizeOfId('w-sonnig-9b1f04ce')).to.equal('small');
        expect(knobImageSizeOfId('u-1a2b3c4d')).to.equal('small');
        expect(knobImageSizeOfId('w197-sonnig-9b1f04ce')).to.equal('large');
        expect(knobImageSizeOfId('u197-1a2b3c4d')).to.equal('large');
        expect(knobImageSizeOfId('none')).to.equal(undefined);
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

    it('has a photo of the analog clock for every weather: storm for the tornado, the night with two moons', () => {
        expect(KNOB_WEATHER_PHOTOS).to.have.length(21);
        expect(new Set(KNOB_WEATHER_PHOTOS).size).to.equal(21);
        const other: Partial<Record<KnobWeatherImage, [KnobWeatherPhoto, KnobWeatherPhoto]>> = {
            tornado: ['sturm', 'sturm'],
            'klare-nacht': ['klare-nacht-sichel', 'klare-nacht-vollmond'],
            'teilweise-bewoelkt-nacht': ['wolkig-nacht-sichel', 'wolkig-nacht-vollmond'],
        };
        const used = new Set<string>();
        for (const image of KNOB_WEATHER_IMAGES) {
            const [crescent, full] = other[image] ?? [image, image];
            expect(knobWeatherPhoto(image), image).to.equal(crescent);
            expect(knobWeatherPhoto(image, false), image).to.equal(crescent);
            expect(knobWeatherPhoto(image, true), image).to.equal(full);
            expect(isKnobWeatherPhoto(crescent) && isKnobWeatherPhoto(full), image).to.equal(true);
            used.add(crescent).add(full);
        }
        expect(used).to.deep.equal(new Set(KNOB_WEATHER_PHOTOS));
        // the drawn pictures of the night and the tornado have no photo of their name
        for (const name of ['tornado', 'klare-nacht', 'teilweise-bewoelkt-nacht', '', undefined]) {
            expect(isKnobWeatherPhoto(name), String(name)).to.equal(false);
        }
        // icon -> photo: dangerous wind comes as tornado icon and shows the storm
        const photo = (icon: string, fullMoon = false): KnobWeatherPhoto | undefined => {
            const image = knobWeatherImage(Icons.GetIcon(icon));
            return image && knobWeatherPhoto(image, fullMoon);
        };
        expect(photo('weather-tornado')).to.equal('sturm');
        expect(photo('weather-hurricane', true)).to.equal('sturm');
        expect(photo('weather-night')).to.equal('klare-nacht-sichel');
        expect(photo('weather-night', true)).to.equal('klare-nacht-vollmond');
        expect(photo('weather-night-partly-cloudy')).to.equal('wolkig-nacht-sichel');
        expect(photo('weather-night-partly-cloudy', true)).to.equal('wolkig-nacht-vollmond');
        expect(photo('weather-sunny', true)).to.equal('sonnig');
    });

    it('the night shows the full moon in the half of the month around it', () => {
        expect(KNOB_FULL_MOON_MIN).to.equal(0.5);
        // full moons and new moons of the almanac
        for (const full of ['2025-03-14T06:55Z', '2026-12-24T01:28Z', '2027-01-22T12:17Z', '2030-06-15T18:41Z']) {
            expect(knobMoonLit(new Date(full)), full).to.be.greaterThan(0.98);
            expect(knobFullMoon(new Date(full)), full).to.equal(true);
        }
        for (const none of ['2025-03-29T10:58Z', '2027-01-07T20:24Z', '2030-06-01T06:21Z']) {
            expect(knobMoonLit(new Date(none)), none).to.be.lessThan(0.02);
            expect(knobFullMoon(new Date(none)), none).to.equal(false);
        }
        // four days after the new moon a crescent, four days before the full moon already the full one
        expect(knobFullMoon(new Date('2027-01-11T20:00Z'))).to.equal(false);
        expect(knobFullMoon(new Date('2027-01-18T12:00Z'))).to.equal(true);
        expect(knobFullMoon(new Date('2027-01-26T12:00Z'))).to.equal(true);
        expect(knobFullMoon(new Date('2027-02-01T12:00Z'))).to.equal(false);
        let lit = 0;
        for (let day = 0; day < 2953; day++) {
            const value = knobMoonLit(new Date(Date.UTC(2027, 0, 1) + day * 86_400_000));
            expect(value).to.be.within(0, 1);
            lit += value >= KNOB_FULL_MOON_MIN ? 1 : 0;
        }
        expect(lit / 2953).to.be.closeTo(0.5, 0.01);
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

    it('menu pages: 20 places, then the mask in field 134, no value of a blind', () => {
        const lists = of('entityUpd', /cardGrid|cardEntities|cardSchedule/);
        expect(lists).to.have.length(25);
        expect(KNOB_SECOND_FUNCTION_FIELD).to.equal(134);
        for (const { file, fields } of lists) {
            // a list page has two fields more: position and kind
            expect(fields.length - 1, file).to.equal(
                /cardGrid/.test(file) ? KNOB_SECOND_FUNCTION_FIELD : KNOB_LIST_FIELD_COUNT,
            );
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
        expect(pairs).to.equal(5);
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
        const updates = of('weatherUpdate').filter(m => !m.file.includes('-analog-'));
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
        expect(configs).to.have.length(3);
        for (const { file, fields } of configs) {
            expect(fields.length - 1, file).to.equal(KNOB_CFG_FIELD_COUNT);
            expect(parseKnobSaverKind(fields[KNOB_CFG_FIELDS.saverKind]), file).to.equal(
                file === 'knob-cfg-analog.txt' ? 'analog' : 'ring',
            );
            expect(fields[KNOB_CFG_FIELDS.manualScreensaver], file).to.match(/^[01]$/);
            expect(fields[KNOB_CFG_FIELDS.acceleration], file).to.match(/^(\d|[1-9]\d|100)$/);
            expect(fields[KNOB_CFG_FIELDS.alarmInput], file).to.equal('2');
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
        const rotates = messages.filter(m => m.file === 'knob-rotate.txt');
        for (const { line } of rotates) {
            expect(line).to.match(/^event,rotate,-?[1-9]\d*(,-?\d+(\.\d+)?)?$/);
            const [, , steps, value] = line.split(',');
            const rotate = parseKnobRotate(steps, value);
            expect(rotate?.steps, line).to.equal(Number(steps));
            expect(rotate?.value, line).to.equal(value === undefined ? undefined : Number(value));
            expect(knobRotateEvent(rotate?.steps ?? 0, rotate?.value), line).to.equal(line);
        }
        expect(rotates.filter(m => m.line.split(',').length === 4)).to.have.length(5);
    });

    it('analog clock: 96 fields, nothing at the rim, large picture, value of the main icon and date window', () => {
        const updates = of('weatherUpdate', /-analog-/);
        const expected: Record<string, KnobZenithValue | undefined> = {
            'knob-screensaver-analog-number.txt': { kind: 'number', value: 35, min: 0, max: 100, step: 1, unit: ' %' },
            'knob-screensaver-analog-state.txt': { kind: 'number', value: 35, min: 0, max: 100, step: 0, unit: ' %' },
            'knob-screensaver-analog-boolean.txt': {
                kind: 'boolean',
                value: false,
                step: 1,
                colors: { on: 65_159, off: 23_903 },
                texts: { on: 'an', off: 'aus' },
            },
            'knob-screensaver-analog-text.txt': undefined,
            'knob-screensaver-analog-empty.txt': undefined,
        };
        // byte lengths of the interface description
        const bytes: Record<string, number> = {
            'knob-screensaver-analog-number.txt': 197,
            'knob-screensaver-analog-state.txt': 197,
            'knob-screensaver-analog-boolean.txt': 207,
            'knob-screensaver-analog-text.txt': 183,
            'knob-screensaver-analog-empty.txt': 161,
        };
        expect(updates.map(m => m.file).sort()).to.deep.equal(Object.keys(expected).sort());
        for (const { file, line, fields } of updates) {
            expect(fields.length - 1, file).to.equal(KNOB_WEATHER_FIELD_COUNT_ANALOG);
            expect(Buffer.byteLength(line, 'utf8'), file).to.equal(bytes[file]);
            expect(fields.slice(KNOB_WEATHER_FIELDS.bottom, KNOB_WEATHER_FIELDS.longPressMask).join(''), file).to.equal(
                '',
            );
            expect(fields[KNOB_WEATHER_FIELDS.longPressMask], file).to.equal('0');
            const weather = knobWeatherImage(fields[KNOB_WEATHER_FIELDS.favorit + 2]);
            expect(weather, file).to.not.equal(undefined);
            const photo = knobWeatherPhoto(weather ?? 'sonnig');
            expect(fields[KNOB_WEATHER_FIELDS.image], file).to.match(new RegExp(`^w197-${photo}-[0-9a-f]{8}$`));
            expect(fields[KNOB_WEATHER_FIELDS.reserved], file).to.equal('');
            const extension = parseKnobWeatherExtension(fields);
            expect(extension, file).to.deep.equal(
                expected[file] ? { dateWindow: 'Fr 1', zenith: expected[file] } : { dateWindow: 'Fr 1' },
            );
            // built again from what was read
            expect(knobZenithFields(extension.zenith, extension.dateWindow), file).to.deep.equal(
                fields.slice(KNOB_WEATHER_FIELDS.reserved),
            );
        }
    });
});

describe('lib/types/knob - analog clock', () => {
    it('knobCfg field 7: 0 = ring, 1 = analog clock, everything else the ring', () => {
        expect(KNOB_CFG_FIELDS.saverKind).to.equal(7);
        expect(KNOB_CFG_FIELD_COUNT).to.equal(8);
        expect(KNOB_CFG_SAVER_KIND).to.deep.equal({ ring: '0', analog: '1' });
        expect(parseKnobSaverKind('1')).to.equal('analog');
        for (const field of ['0', '', '2', 'analog', undefined]) {
            expect(parseKnobSaverKind(field), String(field)).to.equal('ring');
        }
    });

    it('knobCfg field 8: 2 = like a safe, 0 and 1 = a press per digit, everything else the safe', () => {
        expect(KNOB_CFG_FIELDS.alarmInput).to.equal(8);
        expect(KNOB_CFG_ALARM_INPUT).to.deep.equal({ random: 0, zero: 1, safe: 2 });
        expect(['0', '1', '2', 0, 1, 2].map(parseKnobAlarmInput)).to.deep.equal([
            ...['random', 'zero', 'safe'],
            ...['random', 'zero', 'safe'],
        ]);
        for (const field of ['', '3', '00', 'safe', -1, 1.5, true, null, undefined]) {
            expect(parseKnobAlarmInput(field), String(field)).to.equal('safe');
        }
    });

    it('weatherUpdate: the fields 87 to 96', () => {
        expect(KNOB_WEATHER_FIELD_COUNT).to.equal(86);
        expect(KNOB_WEATHER_FIELD_COUNT_ANALOG).to.equal(96);
        expect(KNOB_WEATHER_FIELDS.mainIcon + 6).to.equal(KNOB_WEATHER_FIELDS.reserved);
        expect([
            KNOB_WEATHER_FIELDS.reserved,
            KNOB_WEATHER_FIELDS.zenithKind,
            KNOB_WEATHER_FIELDS.zenithValue,
            KNOB_WEATHER_FIELDS.zenithMin,
            KNOB_WEATHER_FIELDS.zenithMax,
            KNOB_WEATHER_FIELDS.zenithStep,
            KNOB_WEATHER_FIELDS.zenithUnit,
            KNOB_WEATHER_FIELDS.zenithColors,
            KNOB_WEATHER_FIELDS.zenithTexts,
            KNOB_WEATHER_FIELDS.dateWindow,
        ]).to.deep.equal([87, 88, 89, 90, 91, 92, 93, 94, 95, 96]);
        expect(knobZenithFields(undefined)).to.deep.equal(['', '', '', '', '', '', '', '', '', '']);
        expect(knobZenithFields(undefined, 'Mo 10')).to.deep.equal(['', '', '', '', '', '', '', '', '', 'Mo 10']);
        expect(
            knobZenithFields({ kind: 'number', value: 21.5, min: 5, max: 30, step: 0.5, unit: ' °C' }, 'Sa 31'),
        ).to.deep.equal(['', 'number', '21.5', '5', '30', '0.5', ' °C', '', '', 'Sa 31']);
        // a switch without colors and texts: the knob takes its defaults
        expect(knobZenithFields({ kind: 'boolean', value: true, step: 0 }, 'Fr 1')).to.deep.equal([
            '',
            'boolean',
            '1',
            '',
            '',
            '0',
            '',
            '',
            '',
            'Fr 1',
        ]);
        // separators of the message never get into a field
        const fields = knobZenithFields(
            { kind: 'boolean', value: false, step: 1, texts: { on: 'a~n?', off: 'a?us' } },
            'F~r 1',
        );
        expect(fields.join('~').split('~')).to.have.length(10);
        expect(fields[8].split(KNOB_TEXT_SEPARATOR)).to.deep.equal(['a-n ', 'a us']);
    });

    it('reads the fields like the firmware: missing = nothing, invalid = no value', () => {
        const message = (...extension: string[]): string[] => [...new Array<string>(87).fill(''), ...extension];
        expect(parseKnobWeatherExtension(new Array<string>(87).fill(''))).to.deep.equal({ dateWindow: '' });
        expect(
            parseKnobWeatherExtension(message('', 'number', '35', '0', '100', '1', '%', '', '', 'Fr 1')),
        ).to.deep.equal({
            dateWindow: 'Fr 1',
            zenith: { kind: 'number', value: 35, min: 0, max: 100, step: 1, unit: '%' },
        });
        for (const [name, extension] of [
            ['maximum not above the minimum', ['', 'number', '35', '100', '100', '1']],
            ['negative step', ['', 'number', '35', '0', '100', '-1']],
            ['value is no number', ['', 'number', 'x', '0', '100', '1']],
            ['no minimum', ['', 'number', '35', '', '100', '1']],
            ['unknown kind', ['', 'string', '35', '0', '100', '1']],
            ['switch without a value', ['', 'boolean', '', '', '', '1']],
        ] as const) {
            expect(parseKnobWeatherExtension(message(...extension)).zenith, name).to.equal(undefined);
        }
        // a single color is none for the two states
        expect(
            parseKnobWeatherExtension(message('', 'boolean', '1', '', '', '1', '', '65159', '')).zenith,
        ).to.deep.equal({
            kind: 'boolean',
            value: true,
            step: 1,
        });
    });

    it('numbers with a decimal point, without noise and without an exponent', () => {
        expect(knobNumberField(35)).to.equal('35');
        expect(knobNumberField(0.1 + 0.2)).to.equal('0.3');
        expect(knobNumberField(-0.5)).to.equal('-0.5');
        expect(knobNumberField(-1e-7)).to.equal('0');
        expect(knobNumberField(1e-7)).to.equal('0');
        expect(knobNumberField(2_000_000)).to.equal('2000000');
        expect(knobNumberField(NaN)).to.equal('');
    });

    it('step: the one of the datapoint, without one 1 % of the range', () => {
        expect(knobZenithStep(0, 100, 5)).to.equal(5);
        expect(knobZenithStep(0, 100)).to.equal(1);
        expect(knobZenithStep(0, 254, null)).to.equal(2.54);
        expect(knobZenithStep(5, 30, 0)).to.equal(0.25);
        expect(knobZenithStep(5, 30, -1)).to.equal(0.25);
        expect(knobZenithStep(0, 1, 0.1 + 0.2)).to.equal(0.3);
    });

    it('a reported value is limited to the range and put on the grid of the steps', () => {
        const number = (step: number): KnobZenithValue => ({
            kind: 'number',
            value: 35,
            min: 5,
            max: 30,
            step,
            unit: '',
        });
        expect(knobZenithTarget(number(0.5), 21.5)).to.equal(21.5);
        expect(knobZenithTarget(number(0.5), 21.6)).to.equal(21.5);
        expect(knobZenithTarget(number(0.5), 99)).to.equal(30);
        expect(knobZenithTarget(number(0.5), -4)).to.equal(5);
        expect(knobZenithTarget(number(2), 29.4)).to.equal(29);
        // the grid starts at the minimum, the maximum is never passed
        expect(knobZenithTarget(number(2), 30)).to.equal(30);
        expect(knobZenithTarget(number(0.1), 5.3)).to.equal(5.3);
        // told not to set: nothing is written
        expect(knobZenithTarget(number(0), 21)).to.equal(undefined);
        expect(knobZenithTarget(undefined, 21)).to.equal(undefined);
        expect(knobZenithTarget(number(1), NaN)).to.equal(undefined);
        const toggle = (step: 0 | 1): KnobZenithValue => ({ kind: 'boolean', value: false, step });
        expect(knobZenithTarget(toggle(1), 1)).to.equal(true);
        expect(knobZenithTarget(toggle(1), 0)).to.equal(false);
        expect(knobZenithTarget(toggle(1), 2)).to.equal(undefined);
        expect(knobZenithTarget(toggle(1), 0.5)).to.equal(undefined);
        expect(knobZenithTarget(toggle(0), 1)).to.equal(undefined);
    });

    it('rotate: steps and an optional value', () => {
        expect(parseKnobRotate('3')).to.deep.equal({ steps: 3 });
        expect(parseKnobRotate('3', '41')).to.deep.equal({ steps: 3, value: 41 });
        expect(parseKnobRotate('-2', '0')).to.deep.equal({ steps: -2, value: 0 });
        expect(parseKnobRotate('-1', '20.5')).to.deep.equal({ steps: -1, value: 20.5 });
        expect(parseKnobRotate('1', '-3.25')).to.deep.equal({ steps: 1, value: -3.25 });
        // a value that is none is left out, the steps still count
        for (const value of ['', 'x', '1e3', '4,5', '.5', 'true']) {
            expect(parseKnobRotate('3', value), value).to.deep.equal({ steps: 3 });
        }
        for (const steps of ['0', '', 'x', '1.5', undefined]) {
            expect(parseKnobRotate(steps, '41'), String(steps)).to.equal(undefined);
        }
        expect(knobRotateEvent(3)).to.equal('event,rotate,3');
        expect(knobRotateEvent(-3, 20.5)).to.equal('event,rotate,-3,20.5');
        expect(knobRotateEvent(1, true)).to.equal('event,rotate,1,1');
        expect(knobRotateEvent(-1, false)).to.equal('event,rotate,-1,0');
    });

    it('what turning does with the main icon: the state only unless set is chosen', () => {
        expect(knobZenithRotate('set')).to.equal('set');
        for (const value of ['state', undefined, null, '', 'both', true]) {
            expect(knobZenithRotate(value), String(value)).to.equal('state');
        }
    });

    it('date window: two letters of the weekday and the day without a leading zero', () => {
        // 2027-01-01 is a Friday
        const friday = new Date(2027, 0, 1, 12);
        expect(knobDateWindow(friday, 'de')).to.equal('Fr 1');
        expect(knobDateWindow(friday, 'en')).to.equal('Fr 1');
        expect(knobDateWindow(new Date(2027, 4, 10, 12), 'de')).to.equal('Mo 10');
        expect(knobDateWindow(new Date(2027, 6, 31, 12), 'de')).to.equal('Sa 31');
        expect(knobDateWindow(new Date(2027, 11, 31, 12), 'ru')).to.equal('Пт 31');
        // Chinese in the English form, an unknown language as well
        expect(knobDateWindow(friday, 'zh-cn')).to.equal('Fr 1');
        expect(knobDateWindow(friday, 'not a language')).to.equal('Fr 1');
        expect(knobDateWindow(friday, '')).to.equal('Fr 1');
        for (const language of ['en', 'de', 'ru', 'pt', 'nl', 'fr', 'it', 'es', 'pl', 'uk', 'zh-cn']) {
            for (let day = 1; day <= 7; day++) {
                expect(knobDateWindow(new Date(2027, 0, day, 12), language), `${language} ${day}`).to.match(
                    /^\p{Lu}\p{L} [1-7]$/u,
                );
            }
        }
    });
});

describe('lib/types/knob - acceleration of turning a value', () => {
    it('is a whole number from 0 to 100, everything else is 0', () => {
        expect(KNOB_CFG_FIELDS.acceleration).to.equal(6);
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
