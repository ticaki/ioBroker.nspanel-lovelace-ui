import { describe, expect, it } from 'vitest';
import { KNOB_MAX_PAYLOAD_BYTES, KNOB_SECOND_FUNCTION_FIELD } from '../../../src/lib/types/knob';
import { COLORS } from './colors';
import {
    accentColor,
    cleanText,
    isIconGlyph,
    KNOB_SETTINGS_DEFAULT,
    type KnobPage,
    parseLargeNote,
    parseSignal,
    parseLight,
    parseNews,
    parseNote,
    parsePage,
    parseSaver,
    parseSettings,
    placeholderOf,
    tenthsText,
} from './messages';
import { isSideArrow, navigationEvent, navigationTarget, secondTargetColor } from './navigation';
import { saverRing } from './saverEvents';
import { EXAMPLES, example, exampleLine, WEATHER_MAIN } from './testing';

function args(name: string, command: string): string[] {
    return exampleLine(name, command).split('~').slice(1);
}

function page(name: string, card = 'cardGrid'): KnobPage {
    return parsePage(card, args(name, 'entityUpd'));
}

describe('knob messages', () => {
    it('every example stays within the limit of a message', () => {
        expect(EXAMPLES.length).toBeGreaterThanOrEqual(25);
        const encoder = new TextEncoder();
        for (const name of EXAMPLES) {
            for (const line of example(name)) {
                expect(encoder.encode(line).length, `${name}: ${line.slice(0, 40)}`).toBeLessThanOrEqual(
                    KNOB_MAX_PAYLOAD_BYTES,
                );
            }
        }
    });

    it('reads a grid: navigation, two colors, second functions', () => {
        const m = page('cardGrid-6');
        expect(m).toMatchObject({
            view: 'ring',
            title: 'Wohnen',
            left: { id: 'bSubPrev', there: true, second: undefined },
            right: { id: 'bSubNext', there: true },
        });
        expect(m.items.map(i => [i.id, i.kind, i.name, i.value, i.second])).toEqual([
            ['3?0', 'light', 'Decke', '1', true],
            ['3?1', 'switch', 'TV', '0', false],
            ['3?2', 'light', 'Stehlampe', '1', true],
            ['3?3', 'button', 'Filmabend', '', true],
            ['3?4', 'shutter', 'Rollladen', '', false],
            ['3?5', 'text', 'Temperatur', '21,5°C', false],
        ]);
        const [lamp, tv] = m.items;
        expect(lamp?.color).toEqual({ r: 255, g: 65, b: 0 });
        expect(lamp?.top).toEqual({ r: 255, g: 243, b: 181 });
        expect(tv?.top).toBeUndefined();
        expect(lamp && accentColor(lamp)).toEqual({ r: 255, g: 154, b: 90.5 });
        expect(tv && accentColor(tv)).toEqual(tv?.color);
        expect(m.items.every(i => isIconGlyph(i.icon))).toBe(true);
    });

    it('reads all 20 places, the mask stands behind the last one', () => {
        expect(KNOB_SECOND_FUNCTION_FIELD).toBe(134);
        const m = page('cardGrid-20', 'cardGrid2');
        expect(m.items).toHaveLength(20);
        // 106555 = places 0, 1, 3, 4, 5, 13, 15, 16
        expect(m.items.flatMap((i, k) => (i.second ? [k] : []))).toEqual([0, 1, 3, 4, 5, 13, 15, 16]);
        expect(page('cardGrid-long', 'cardGrid3').items.every(i => i.second)).toBe(true);
    });

    it('skips empty places, their number still counts for the mask', () => {
        const m = page('cardGrid-gap');
        expect(m.items.map(i => [i.id, i.second])).toEqual([
            ['3?0', true],
            ['3?1', false],
            ['3?2', true],
        ]);
        expect(m.left).toMatchObject({ id: 'bUp', there: true });
        expect(m.right.there).toBe(false);
    });

    it('reads two targets of a direction as `<first>:<second>` in the icon and the color field', () => {
        const single = page('cardGrid-6').left;
        expect(single.second).toBeUndefined();
        expect(navigationEvent(single, true)).toBe('buttonPress2,bSubPrev,button');
        const fields = args('cardGrid-6', 'entityUpd');
        fields.splice(1, 6, 'button', 'bUp', '\uE730:\uE736', '65504:65535', '', '');
        const { left, right } = parsePage('cardGrid', fields);
        expect(right.second).toBeUndefined();
        expect(navigationTarget(left, false)).toEqual({ icon: '\uE730', color: { r: 255, g: 255, b: 0 } });
        expect(navigationTarget(left, true)).toEqual({ icon: '\uE736', color: { r: 255, g: 255, b: 255 } });
        expect(navigationEvent(left, false)).toBe('buttonPress2,bUp,button');
        expect(navigationEvent(left, true)).toBe('buttonPress3,bUp,button');
        // without a second color the first one counts for both, without a colon there is one target, also behind bUp
        fields[4] = '65504';
        expect(parsePage('cardGrid', fields).left.second).toEqual({ icon: '\uE736', color: { r: 255, g: 255, b: 0 } });
        fields[3] = '\uE736';
        const up = parsePage('cardGrid', fields).left;
        expect(up).toMatchObject({ there: true, first: { icon: '\uE736' }, second: undefined });
        expect(navigationEvent(up, true)).toBe('buttonPress2,bUp,button');
        expect(isSideArrow('\uE730')).toBe(true);
        expect(isSideArrow('\uE736')).toBe(false);
        // the arc stands out from the light in the rim
        expect(secondTargetColor(COLORS.blue)).toEqual(COLORS.orange);
        expect(secondTargetColor(COLORS.orange)).toEqual(COLORS.blue);
        expect(secondTargetColor(COLORS.yellow)).toEqual(COLORS.blue);
    });

    it('shows lists as a list and never as a ring, every unknown card and cardThermo as a notice', () => {
        expect(page('cardEntities', 'cardEntities')).toMatchObject({ view: 'list', title: 'Service', items: [] });
        expect(page('cardSchedule', 'cardSchedule')).toMatchObject({ view: 'list', title: 'Termine' });
        expect(page('cardGrid-6', 'cardGrid').list).toBeUndefined();
        expect(placeholderOf('cardEntities')).toBe('list');
        expect(placeholderOf('cardSchedule', true)).toBe('ellipse');
        expect(placeholderOf('cardGrid2')).toBe('grid');
        expect(placeholderOf('screensaver')).toBe('unknown');
        for (const card of ['cardThermo', 'cardPower']) {
            expect(page('cardGrid-6', card)).toMatchObject({ view: 'notice', title: 'Wohnen', items: [] });
        }
        expect(placeholderOf('cardGrid3')).toBe('grid');
        expect(placeholderOf('cardThermo2')).toBe('thermo');
        expect(placeholderOf('cardAlarm')).toBe('alarm');
        expect(placeholderOf('cardPower')).toBe('unknown');
    });

    it('reads cardThermo2', () => {
        const m = page('cardThermo2', 'cardThermo2');
        expect(m.view).toBe('thermo');
        expect(m.heat).toMatchObject({
            id: 'bad',
            set: 215,
            low: 150,
            high: 300,
            step: 5,
            unit: '°C',
            mode: 'Automatik',
            off: false,
        });
        expect(m.heat.lines.map(l => [l.tenths, l.text])).toEqual([
            [240, '24,0 °C'],
            [480, '48 %'],
        ]);
        expect(m.items).toHaveLength(8);
        expect(m.items.at(-1)).toMatchObject({ id: 'bad?7', kind: 'select' });
        expect(page('cardThermo2-off', 'cardThermo2').heat.off).toBe(true);
        expect(tenthsText(-5)).toBe('-0,5');
    });

    it('reads the screensaver: favorit, entries, indicators, mask, picture', () => {
        const m = parseSaver(args('screensaver', 'weatherUpdate'));
        expect(m.favorit).toMatchObject({ id: '', value: '21,5°C' });
        expect(m.items).toHaveLength(12);
        expect(m.items.slice(0, 5).every(i => i.id === '')).toBe(true);
        expect(m.items.filter(i => i.second).map(i => i.id)).toEqual(['1?10']);
        expect(m.picture).toBe('w-sonnig-9b1f04ce');
        const none = parseSaver(args('screensaver-noimage', 'weatherUpdate'));
        expect(none.items.map(i => i.name)).toEqual(['Außen', 'Feuchte', 'Haustür', 'Licht']);
        expect(none.picture).toBe('');
        expect(parseSaver(args('screensaver-ownimage', 'weatherUpdate')).picture).toBe('u-1a2b3c4d');
        expect(parseSaver([]).favorit).toBeUndefined();
    });

    it('reads the main icon behind the picture; without it a clock stands at the top, never the favorit', () => {
        const fields = WEATHER_MAIN.split('~').slice(1);
        fields[81] = '1?99';
        const main = parseSaver(fields);
        expect(main.mainIcon).toMatchObject({ icon: '\uE2DB', name: 'Haus', value: '20,8°C' });
        expect(main.mainIcon?.top).toBeDefined();
        expect(main.favorit?.value).toBe('21,5°C');
        expect(main.items).toHaveLength(12);
        const ring = saverRing(main);
        expect(ring).toHaveLength(13);
        // an id that came by mistake does not count, this place is the way out
        expect(ring[0]).toMatchObject({ id: '', name: 'Haus', second: false });
        for (const rest of [fields.slice(0, 80), [...fields.slice(0, 80), '', '', '', '', '', '']]) {
            const none = parseSaver(rest);
            expect(none.mainIcon).toBeUndefined();
            expect(saverRing(none)[0]).toMatchObject({ id: '', icon: '\uE14F', name: '', value: '' });
        }
    });

    it('drops an id of a picture that could be a path', () => {
        const fields = args('screensaver', 'weatherUpdate');
        fields[79] = '../../etc';
        expect(parseSaver(fields).picture).toBe('');
    });

    it('reads the light popup', () => {
        expect(parseLight(args('popupLight', 'entityUpdateDetail'))).toMatchObject({
            id: '3?0',
            on: true,
            brightness: 75,
            white: 42,
            tint: true,
        });
        expect(parseLight(args('popupLight-dimmer', 'entityUpdateDetail'))).toMatchObject({
            on: false,
            brightness: 20,
            white: undefined,
            tint: false,
        });
        expect(parseLight('3?1~~2016~disable~disable~disable~disable'.split('~'))).toMatchObject({
            on: undefined,
            brightness: undefined,
        });
    });

    it('reads a message, a button without a text does not exist', () => {
        const two = parseNote(args('popupNotify', 'entityUpdateDetail'));
        expect(two).toMatchObject({ id: 'popupNotify', heading: 'Wasser', text: 'Leck im Keller', seconds: 0 });
        expect(two.buttons.map(b => [b.text, b.number])).toEqual([
            ['Ignorieren', 1],
            ['OK', 3],
        ]);
        expect(two.color2).toBeUndefined();
        const three = parseNote(args('popupNotify-long', 'entityUpdateDetail'));
        expect(three.buttons).toHaveLength(3);
        expect(three.seconds).toBe(60);
        expect(three.color2).toEqual({ r: 255, g: 255, b: 255 });
        expect(three.text).toContain('fertig. Bitte');
        // with an icon it stands above the text; plain text in the field is an unknown name, no icon
        const look = (icon: string): string => {
            const fields = args('popupNotify', 'entityUpdateDetail');
            fields[13] = icon;
            return parseNote(fields).look;
        };
        expect(parseNote(args('popupNotify-noicon', 'entityUpdateDetail'))).toMatchObject({ look: 'text', icon: '' });
        expect([two.look, three.look, look(''), look('no-icon')]).toEqual(['icon', 'icon', 'text', 'text']);
    });

    it('reads the big message popupNotify3: icons on the buttons, no heading, no middle button', () => {
        const fields = args('popupNotify3', 'entityUpdateDetail');
        const m = parseLargeNote(fields);
        // the content has the id of the other messages, only the page before it tells the kind
        expect(m).toMatchObject({
            id: 'popupNotify',
            look: 'large',
            heading: '',
            icon: '\uF501',
            text: 'Leck im Keller',
            seconds: 0,
        });
        expect(m.buttons.map(b => [b.icon, b.number])).toEqual([
            ['\uF397', 1],
            ['\uEE1D', 3],
        ]);
        expect(m.color2).toBeUndefined();
        fields[6] = '';
        expect(parseLargeNote([...fields, '2016']).buttons.map(b => b.number)).toEqual([3]);
        expect(parseLargeNote([...fields, '2016']).color2).toEqual({ r: 0, g: 255, b: 0 });
        const long = parseLargeNote(args('popupNotify3-long', 'entityUpdateDetail'));
        expect(long).toMatchObject({ look: 'large', seconds: 60, color2: { r: 255, g: 255, b: 255 } });
        expect(long.buttons.map(b => b.number)).toEqual([3]);
        expect(long.text).toContain('fertig. Bitte');
    });

    it('reads a signal: with an icon the ground changes to black, without one to color2', () => {
        const [red, yellow] = [
            { r: 255, g: 0, b: 0 },
            { r: 255, g: 255, b: 0 },
        ];
        const black = { r: 0, g: 0, b: 0 };
        const m = parseSignal(args('popupNotify4', 'entityUpdateDetail'));
        expect(m).toMatchObject({
            id: 'popupNotify',
            look: 'signal',
            icon: '\uF501',
            color: COLORS.pureWhite,
            seconds: 0,
        });
        expect(m.grounds).toEqual([red, black]);
        expect(m.buttons.map(b => b.number)).toEqual([3]);
        // without a color2 the icon is black, it disappears on the black ground
        expect(parseSignal(args('popupNotify4-nocolor2', 'entityUpdateDetail'))).toMatchObject({
            icon: '\uF501',
            color: black,
            grounds: [red, black],
        });
        const plain = args('popupNotify4-noicon', 'entityUpdateDetail');
        expect(parseSignal(plain)).toMatchObject({ icon: '', grounds: [red, yellow] });
        // blink = 0: the ground stays
        expect(parseSignal(plain.with(1, '0')).grounds).toEqual([red]);
    });

    it('reads a headline, both texts empty remove it', () => {
        expect(parseNews(args('notify', 'notify'))).toMatchObject({
            heading: 'Müllabfuhr',
            text: 'Morgen wird die Biotonne abgeholt. Bitte heute Abend rausstellen.',
        });
        expect(parseNews(['', ''])).toBeUndefined();
    });

    it('reads the settings, a missing field keeps its value', () => {
        const a = parseSettings(args('cfg', 'knobCfg'), KNOB_SETTINGS_DEFAULT);
        expect(a).toMatchObject({
            mode: 'focus',
            focusTimeout: 30,
            imageBase: 'http://192.168.1.7:8091/3f9a1c0d5e7b2468/',
        });
        expect(a.texts).toMatchObject({ on: 'An', brightness: 'Helligkeit', noAnswer: 'Keine Antwort' });
        const b = parseSettings(args('cfg-direct', 'knobCfg'), a);
        expect(b).toMatchObject({ mode: 'direct', focusTimeout: 0, imageBase: '' });
        expect(a.manualScreensaver).toBe(false);
        expect(b.manualScreensaver).toBe(true);
        const c = parseSettings(['0', '30', '', '', '1'], a);
        expect(c.manualScreensaver).toBe(true);
        expect(parseSettings(['0'], c).manualScreensaver).toBe(true);
        expect(parseSettings(['0'], b)).toMatchObject({ mode: 'focus', focusTimeout: 0, texts: b.texts });
        // the acceleration: field 6, missing or empty = none
        expect([KNOB_SETTINGS_DEFAULT.acceleration, a.acceleration, b.acceleration]).toEqual([0, 0, 50]);
        expect(parseSettings(['0'], b).acceleration).toBe(0);
        // the way to enter a code: field 8, missing, empty or unknown = like a safe
        const entry = (v: string): string[] => ['0', '30', '', '', '0', '0', '0', v];
        expect([KNOB_SETTINGS_DEFAULT.alarmInput, a.alarmInput, b.alarmInput]).toEqual(['safe', 'safe', 'safe']);
        expect(['0', '1', '2', '', '9'].map(v => parseSettings(entry(v), b).alarmInput)).toEqual([
            ...['random', 'zero', 'safe', 'safe', 'safe'],
        ]);
        expect(parseSettings(['0'], parseSettings(entry('0'), b)).alarmInput).toBe('safe');
        const fields = (value: string): string[] => ['0', '30', '', '', '0', value];
        expect(['', '7', '100', '250', '-4', 'x', '12.6'].map(v => parseSettings(fields(v), b).acceleration)).toEqual([
            0, 7, 100, 100, 0, 0, 13,
        ]);
    });

    it('cuts the font suffix and turns line breaks into blanks', () => {
        expect(cleanText('Text¬2')).toBe('Text');
        expect(cleanText('a \r\n b')).toBe('a b');
    });
});
