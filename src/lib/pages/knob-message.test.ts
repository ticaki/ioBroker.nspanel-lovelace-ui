import { expect } from 'chai';
import { lockedPageNotification } from '../classes/navigation-locked';
import { Color } from '../const/Color';
import { Icons } from '../const/icon_mapping';
import { knobTexts } from '../const/knob-texts';
import { Dataitem } from '../controller/data-item';
import {
    KNOB_ALARM_INPUT_DEFAULT,
    KNOB_CFG_FIELD_COUNT,
    KNOB_CFG_FIELDS,
    KNOB_IMAGE_BASE_MAX_LENGTH,
    KNOB_MAX_ITEMS,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_PANEL_DEFAULTS,
    KNOB_TEXTS,
} from '../types/knob';
import { fitKnobItems, fitKnobText, hasKnobSecondFunction, knobCfgPayload } from './knob-message';
import { PageItem } from './pageItem';
import { POPUP_NOTIFY3_ICONS, popupNotify3Message, supportsPopupNotify3, usePopupNotify3 } from './popupNotify3';

const bytes = (text: string): number => Buffer.byteLength(text, 'utf8');
const items = (name: (k: number) => string, value = '1', color = '64000:65430'): string[] =>
    Array.from({ length: KNOB_MAX_ITEMS }, (_, k) => `light2~3?${k}~\uE335~${color}~${name(k)}~${value}`);

describe('lib/pages/knob-message - size of a message', () => {
    it('leaves a message that fits as it is, an empty place keeps its fields', () => {
        expect(fitKnobItems('entityUpd~x', ['a~b~c~d~e~f', ''], ['1'])).to.equal('entityUpd~x~a~b~c~d~e~f~~~~~~~1');
    });

    it('shortens the longest names first and only as far as needed', () => {
        const message = fitKnobItems(
            'entityUpd',
            items(k => (k === 0 ? 'Bad' : 'Deckenleuchte Wohnzimmer')),
        );
        const fields = message.split('~');
        expect(bytes(message)).to.be.within(990, 1017);
        expect(fields).to.have.length(1 + KNOB_MAX_ITEMS * 6);
        expect(fields[5]).to.equal('Bad');
        expect(fields[11]).to.match(/^Deckenleuchte.*\.\.\.$/);
        expect(fields[4]).to.equal('64000:65430');
    });

    it('counts bytes, not characters', () => {
        const message = fitKnobItems(
            'entityUpd',
            items(() => 'Светильник в гостиной'),
        );
        expect(bytes(message)).to.be.at.most(1017);
        expect(message).to.contain('Светиль');
        expect(message).to.not.contain('\uFFFD');
    });

    it('then the values, but no state and no value with sub fields', () => {
        const list = items(() => 'Name', 'ein sehr langer Text als Wert, der nicht passt');
        list[0] = 'switch~3?0~x~1~Name~1';
        list[1] = 'number~3?1~x~1~Name~42|0|100';
        const fields = fitKnobItems('entityUpd', list).split('~');
        expect(fields[6]).to.equal('1');
        expect(fields[12]).to.equal('42|0|100');
        expect(fields[18]).to.match(/^ein.*\.\.\.$/);
    });

    it('at last the second colors', () => {
        const message = fitKnobItems(
            'entityUpd',
            items(() => 'Name', 'Wert').map(i => i.replace('3?', 'temp253451_12?')),
            [],
            { maxBytes: 900 },
        );
        expect(bytes(message)).to.be.at.most(900);
        expect(message).to.not.contain(':');
        expect(message.split('~')).to.have.length(1 + KNOB_MAX_ITEMS * 6);
    });

    it('shortens the items behind the tail as well, the fields of the tail stay', () => {
        const list = items(() => 'Name', 'Wert');
        const behind = ['~~x~64000:65430~Ein sehr langer Name des Hauptsymbols~21,5°C'];
        const all = fitKnobItems('weatherUpdate', list, ['4', 'w-sonnig-9b1f04ce'], { behind });
        expect(all.split('~').slice(-8)).to.deep.equal(['4', 'w-sonnig-9b1f04ce', ...behind[0].split('~')]);
        const short = fitKnobItems('weatherUpdate', list, ['4', 'w-sonnig-9b1f04ce'], {
            behind,
            maxBytes: bytes(all) - 10,
        }).split('~');
        expect(short).to.have.length(all.split('~').length);
        expect(short.slice(-8, -6)).to.deep.equal(['4', 'w-sonnig-9b1f04ce']);
        expect(short.at(-2)).to.match(/^Ein sehr .*\.\.\.$/);
        expect(short[5]).to.equal('Name');
        // an empty one keeps its fields
        expect(fitKnobItems('weatherUpdate', [], ['0', ''], { behind: [''] })).to.equal('weatherUpdate~0~~~~~~~');
    });

    it('the fields at the end are never shortened', () => {
        const list = items(() => 'Name', 'Wert');
        const behind = ['~~x~64000:65430~Ein sehr langer Name des Hauptsymbols~21,5°C'];
        const end = ['', 'boolean', '0', '', '', '1', '', '65159:23903', 'ein sehr langer Text?aus', 'Fr 1'];
        const all = fitKnobItems('weatherUpdate', list, ['4', 'w-sonnig-9b1f04ce'], { behind, end });
        expect(all.split('~').slice(-10)).to.deep.equal(end);
        const short = fitKnobItems('weatherUpdate', list, ['4', 'w-sonnig-9b1f04ce'], {
            behind,
            end,
            maxBytes: bytes(all) - 30,
        });
        expect(bytes(short)).to.be.at.most(bytes(all) - 30);
        expect(short.split('~')).to.have.length(all.split('~').length);
        // also the second colors of the items go before a field at the end is touched
        expect(short.split('~').slice(-10)).to.deep.equal(end);
    });

    it('fits 20 items with the long ids of a generated page', () => {
        const message = fitKnobItems(
            `entityUpd~${'x'.repeat(24)}~button~bSubPrev~x~65535~~~button~bSubNext~x~65535~~`,
            items(() => 'Deckenleuchte Wohnzimmer').map(i => i.replace('3?', 'temp253451_12?')),
            ['1048575'],
        );
        expect(bytes(message)).to.be.at.most(1017);
    });

    it('shortens a text at a character border', () => {
        const build = (text: string): string => `a~${text}~b`;
        expect(fitKnobText(build, 'kurz')).to.equal('a~kurz~b');
        const message = fitKnobText(build, 'ä'.repeat(600));
        expect(bytes(message)).to.be.within(1015, 1017);
        expect(message).to.match(/^a~ä+\.\.\.~b$/);
    });
});

describe('lib/pages/knob-message - second function', () => {
    it('lights, fans, numbers and items with a long press', () => {
        const plain = { longPress: false };
        for (const type of ['light', 'light2', 'fan', 'number']) {
            expect(hasKnobSecondFunction(`${type}~1`, plain), type).to.equal(true);
            expect(hasKnobSecondFunction(`${type}~1`, { ...plain, role: 'volume.mute' }), type).to.equal(false);
        }
        for (const type of ['switch', 'button', 'text', 'shutter2', 'timer']) {
            expect(hasKnobSecondFunction(`${type}~1`, plain), type).to.equal(false);
            expect(hasKnobSecondFunction(`${type}~1`, { longPress: true }), type).to.equal(true);
        }
        // the knob cannot show its list
        expect(hasKnobSecondFunction('input_sel~1', { longPress: true })).to.equal(false);
        expect(hasKnobSecondFunction('~~~~~', { longPress: true })).to.equal(false);
        expect(hasKnobSecondFunction('light~1', undefined)).to.equal(false);
    });
});

describe('lib/pages/knob-message - settings', () => {
    it('builds the message of the interface description', () => {
        expect(knobCfgPayload(KNOB_PANEL_DEFAULTS, 'http://1.2.3.4:8091/k/', knobTexts('de'), 0, 'safe')).to.equal(
            'knobCfg~0~30~http://1.2.3.4:8091/k/~An?Aus?Schließen?Weißton?Farbe?Sättigung?Helligkeit?Hier nicht darstellbar?Keine Antwort?Auf?Stopp?Zu?Position?Lamellen?Zeit?Stufe?Kein Titel?Lautstärke?Zurück?Weiter?Pause?Start?Zufall?Keine Einträge?Keine Daten?Mo?Di?Mi?Do?Fr?Sa?So?Offen?Falsch?gesperrt?gelöscht?Löschen?Optionen?Code fehlt~0~0~0~2',
        );
        expect(
            knobCfgPayload(
                { mode: 'direct', focusTimeout: 0, manualScreensaver: true, screensaver: 'ring' },
                '',
                knobTexts('en'),
                50,
                'random',
            ),
        ).to.match(/^knobCfg~1~0~~On\?.*~1~50~0~0$/);
        // field 7: the analog clock, the message of the interface description
        const analog = knobCfgPayload(
            { ...KNOB_PANEL_DEFAULTS, screensaver: 'analog' },
            'http://192.168.1.7:8091/3f9a1c0d5e7b2468/',
            knobTexts('de'),
            0,
            'zero',
        );
        expect(analog).to.match(/~0~0~1~1$/);
        expect(analog.split('~')).to.have.length(KNOB_CFG_FIELD_COUNT + 1);
        expect(Buffer.byteLength(analog, 'utf8')).to.equal(363);
        // always all fields, the value as the knob takes it
        for (const [value, field] of [
            [100, '100'],
            [250, '100'],
            [-3, '0'],
            [12.4, '12'],
            [NaN, '0'],
        ] as const) {
            const fields = knobCfgPayload(KNOB_PANEL_DEFAULTS, '', knobTexts('en'), value, 'safe').split('~');
            expect(fields, String(value)).to.have.length(KNOB_CFG_FIELD_COUNT + 1);
            expect(fields[KNOB_CFG_FIELDS.acceleration], String(value)).to.equal(field);
        }
    });

    it('field 8: how a code is entered on the alarm page, always sent', () => {
        for (const [input, field] of [
            [KNOB_ALARM_INPUT_DEFAULT, '2'],
            ['safe', '2'],
            ['random', '0'],
            ['zero', '1'],
        ] as const) {
            const fields = knobCfgPayload(KNOB_PANEL_DEFAULTS, '', knobTexts('en'), 0, input).split('~');
            expect(fields, input).to.have.length(KNOB_CFG_FIELD_COUNT + 1);
            expect(fields[KNOB_CFG_FIELDS.alarmInput], input).to.equal(field);
        }
    });

    it('stays far below the limit of a message in every language, with the longest address', () => {
        for (const language of ['en', 'de', 'es', 'fr', 'it', 'nl', 'pl', 'pt', 'ru', 'uk', 'zh-cn'] as const) {
            const longest = knobCfgPayload(
                { mode: 'direct', focusTimeout: 99_999, manualScreensaver: true, screensaver: 'analog' },
                'h'.repeat(KNOB_IMAGE_BASE_MAX_LENGTH),
                knobTexts(language),
                100,
                'safe',
            );
            expect(Buffer.byteLength(longest, 'utf8'), language).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES - 200);
        }
    });

    it('no text contains a separator, in no language', () => {
        for (const language of ['en', 'de', 'es', 'fr', 'it', 'nl', 'pl', 'pt', 'ru', 'uk', 'zh-cn'] as const) {
            const texts = knobTexts(language);
            for (const key of KNOB_TEXTS) {
                expect(texts[key], `${language} ${key}`).to.match(/^[^?~]+$/);
            }
        }
    });
});

describe('lib/pages/popupNotify3 - knob', () => {
    const target = { model: 'knob', isVirtual: false, allowWebExtensions: false, displayVersion: '0.0.9' } as const;
    const details = (text: string, icon: string): Parameters<typeof popupNotify3Message>[0]['details'] => ({
        ...lockedPageNotification(text, 'knob'),
        icon: icon as 'cancel',
    });

    it('has the page with every version of its firmware, on the device and in the browser', () => {
        for (const isVirtual of [false, true]) {
            expect(supportsPopupNotify3({ ...target, isVirtual })).to.equal(true);
            // an icon that is not one of the 88 of the large font of the NSPanel
            expect(POPUP_NOTIFY3_ICONS).to.not.include('ab-testing');
            expect(usePopupNotify3(details('x', 'ab-testing'), { ...target, isVirtual })).to.deep.equal({ use: true });
        }
        expect(usePopupNotify3({ ...details('x', 'home'), largeIcon: false }, target)).to.deep.equal({ use: false });
        expect(supportsPopupNotify3({ ...target, model: 'eu' })).to.equal(false);
    });

    it('gets its icon and the whole text, only the size of the message limits it', () => {
        const text = 'Leck im Keller ~ bitte sofort nachsehen.\nDer Haupthahn ist im Hausanschlussraum. '.repeat(4);
        const send = (t: string): string[] =>
            popupNotify3Message({
                id: '7',
                details: details(t, 'ab-testing'),
                queueLength: 1,
                timeout: 0,
                target,
            }).payload.split('~');
        const fields = send(text);
        expect(fields).to.have.length(12);
        expect(fields[2]).to.equal(Icons.GetIcon('ab-testing'));
        expect(fields[4]).to.equal(text.replaceAll('~', '-').replaceAll('\n', '\r\n'));
        const long = send(text.repeat(10));
        expect(bytes(long.join('~'))).to.be.within(1000, 1017);
        expect(long[4]).to.match(/\.\.\.$/);
        expect(long).to.have.length(12);
    });
});

/** What {@link payload} builds */
interface ItemOptions {
    model?: string;
    type?: 'button' | 'switch' | 'text';
    on?: boolean;
    /** colors of the icon as `#rrggbb` */
    colors?: { on?: string; on2?: string; off?: string; off2?: string };
    scale?: boolean;
    /** item of the screensaver */
    indicator?: boolean;
}

/**
 * The payload of an item as the page gets it.
 *
 * @param o the item
 * @returns its fields
 */
async function payload(o: ItemOptions): Promise<string[]> {
    const noop = (): void => undefined;
    const log = { debug: noop, warn: noop, error: noop, info: noop, silly: noop };
    const controller = { statesControler: { activateTrigger: async (): Promise<void> => Promise.resolve() } };
    const adapter = { log, controller } as never;
    const c = (v: string | boolean | object | undefined): Dataitem | undefined =>
        v === undefined
            ? undefined
            : new Dataitem(adapter, { type: 'const', constVal: v } as never, {} as never, {} as never);
    const rgb = (hex: string | undefined): Dataitem | undefined => c(hex && Color.ConvertHexToRgb(hex));
    const item = Object.create(PageItem.prototype) as PageItem;
    Object.assign(item, {
        id: '3?0',
        log,
        adapter,
        basePanel: { info: { nspanel: { model: o.model ?? 'knob' } } },
        config: o.indicator ? { modeScr: 'indicator' } : {},
        library: { getTranslation: (k: string): string => k },
        parent: { card: o.indicator ? 'screensaver5' : 'cardGrid' },
        isEnabled: async (): Promise<boolean> => Promise.resolve(true),
        dataItems: {
            type: o.type ?? 'button',
            role: '',
            data: {
                icon: {
                    true: { value: c('home'), color: rgb(o.colors?.on), color2: rgb(o.colors?.on2) },
                    false: { value: c('home'), color: rgb(o.colors?.off), color2: rgb(o.colors?.off2) },
                    scale: o.scale ? c({ val_min: 0, val_max: 1 }) : undefined,
                },
                entity1: { value: c(o.on ?? true) },
                entity2: { value: c('21.5') },
                text: { true: c('Name'), false: c('Name') },
            },
        },
    });
    return (await item.getPageItemPayload()).split('~');
}

describe('lib/pages/pageItem - knob', () => {
    const colors = { on: '#ff0000', on2: '#00ff00', off: '#0000ff', off2: '#ffffff' };

    it('sends two colors of the state that is shown', async () => {
        expect((await payload({ colors }))[3]).to.equal('63488:2016');
        expect((await payload({ colors, on: false }))[3]).to.equal('31:65535');
        expect((await payload({ colors: { ...colors, off2: undefined }, on: false }))[3]).to.equal('31');
    });

    it('the same color for on and off: the state decides', async () => {
        const same = { ...colors, off: colors.on };
        expect((await payload({ colors: same }))[3]).to.equal('63488:2016');
        expect((await payload({ colors: same, on: false }))[3]).to.equal('63488:65535');
    });

    it('no second color with a color scale, and never on another model', async () => {
        expect((await payload({ colors, scale: true }))[3]).to.not.contain(':');
        for (const model of ['eu', 'us-l', 'us-p', 'web-l', 'web-p']) {
            expect((await payload({ colors, model }))[3], model).to.equal('63488');
        }
    });

    it('an indicator brings its name and its value, on another model neither', async () => {
        const knob = await payload({ indicator: true });
        expect(knob.slice(4)).to.deep.equal(['Name', '21,5']);
        const eu = await payload({ indicator: true, model: 'eu' });
        expect(eu.slice(4)).to.deep.equal(['', '']);
    });
});
