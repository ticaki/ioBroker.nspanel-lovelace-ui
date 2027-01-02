import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { knobPhotoFile } from '../../../src/lib/tools/knob-photo';
import { KNOB_IMAGE_LARGE, KNOB_WEATHER_PHOTOS, type KnobWeatherPhoto } from '../../../src/lib/types/knob';
import { DIAL, dialPicture, dodge, measureDial, paintDial, pictureInk, readClock } from './dial';
import { decodeKnobImage } from './images';
import { KNOB_SETTINGS_DEFAULT, parseSaver, parseSettings } from './messages';
import { Bench, example, exampleLine } from './testing';

const CFG = exampleLine('cfg-analog', 'knobCfg');
const RING_CFG = exampleLine('cfg', 'knobCfg');
const NUMBER = exampleLine('screensaver-analog-number', 'weatherUpdate');
const SWITCH = exampleLine('screensaver-analog-boolean', 'weatherUpdate');

function args(line: string): string[] {
    return line.split('~').slice(1);
}

/** the example with a number, other fields: field n of the message is `fields[n]` */
function weather(line: string, fields: Readonly<Record<number, string>>): string {
    const parts = line.split('~');
    for (const [n, text] of Object.entries(fields)) {
        parts[Number(n)] = text;
    }
    return parts.join('~');
}

function number(value: string, text: string, step = '1'): string {
    return weather(NUMBER, { 86: text, 89: value, 92: step });
}

function toggle(on: boolean): string {
    return weather(SWITCH, { 84: on ? '65159' : '23903', 86: on ? 'an' : 'aus', 89: on ? '1' : '0' });
}

/** started, the analog clock with an example is shown */
function analog(name: string, ...after: string[]): Bench {
    const b = new Bench();
    b.engine.reset('0.0.16');
    b.send(CFG, ...example(`screensaver-analog-${name}`), ...after).run(4);
    b.took();
    return b;
}

/** the file of a weather photo of the package as the picture server delivers it */
function photoFile(name: string): ArrayBuffer {
    const file = knobPhotoFile(
        readFileSync(new URL(`../../../templates/knob/197/${name}.jpg`, import.meta.url)),
        'large',
    );
    return new Uint8Array(file).buffer;
}

/** a weather photo of the package as the picture server delivers it */
function packaged(name: string): Uint8ClampedArray | undefined {
    return decodeKnobImage(photoFile(name), 'large');
}

describe('analog clock: messages', () => {
    it('knobCfg field 7 selects the screensaver, missing or unknown is the ring', () => {
        expect(parseSettings(args(CFG), KNOB_SETTINGS_DEFAULT).saverKind).toBe('analog');
        expect(parseSettings(args(RING_CFG), KNOB_SETTINGS_DEFAULT).saverKind).toBe('ring');
        const analogNow = { ...KNOB_SETTINGS_DEFAULT, saverKind: 'analog' as const };
        expect(parseSettings(args('knobCfg~0~30~~~0~0'), analogNow).saverKind).toBe('ring');
        expect(parseSettings(args('knobCfg~0~30~~~0~0~2'), analogNow).saverKind).toBe('ring');
    });

    it('reads the value of the main icon and the date window from the fields 88 to 96', () => {
        const a = parseSaver(args(NUMBER));
        expect(a.zenith).toEqual({ kind: 'number', value: 35, min: 0, max: 100, step: 1, unit: ' %' });
        expect(a).toMatchObject({ dateWindow: 'Fr 1', stepDecimals: 0, items: [] });
        expect(a.mainIcon).toMatchObject({ name: 'Stehlampe', value: '35 %' });
        expect(a.favorit?.value).toBe('3,4 °C');
        expect(a.picture).toMatch(/^w197-teilweise-bewoelkt-/);
        expect(parseSaver(args(SWITCH)).zenith).toEqual({
            kind: 'boolean',
            value: false,
            step: 1,
            colors: { on: 65_159, off: 23_903 },
            texts: { on: 'an', off: 'aus' },
        });
        expect(parseSaver(args(exampleLine('screensaver-analog-state', 'weatherUpdate'))).zenith).toMatchObject({
            kind: 'number',
            step: 0,
        });
        const text = parseSaver(args(exampleLine('screensaver-analog-text', 'weatherUpdate')));
        expect(text.zenith).toBeUndefined();
        expect(text.mainIcon?.value).toBe('21,5 °C');
        const empty = parseSaver(args(exampleLine('screensaver-analog-empty', 'weatherUpdate')));
        expect(empty).toMatchObject({ mainIcon: undefined, zenith: undefined, dateWindow: 'Fr 1' });
    });

    it('an invalid value is none, a number outside of its range is limited, the ring has neither', () => {
        expect(parseSaver(args(weather(NUMBER, { 91: '0' }))).zenith).toBeUndefined();
        expect(parseSaver(args(weather(NUMBER, { 92: '-1' }))).zenith).toBeUndefined();
        expect(parseSaver(args(weather(NUMBER, { 89: 'x' }))).zenith).toBeUndefined();
        expect(parseSaver(args(weather(NUMBER, { 89: '120' }))).zenith).toMatchObject({ value: 100 });
        expect(parseSaver(args(number('20.25', '20,25 %', '0.5')))).toMatchObject({ stepDecimals: 1 });
        const ring = parseSaver(args(exampleLine('screensaver', 'weatherUpdate')));
        expect(ring).toMatchObject({ zenith: undefined, dateWindow: '' });
    });

    it('reads hour and minute of the time, the hands only need the hour modulo 12', () => {
        expect(readClock('14:05')).toEqual({ hour: 2, minute: 5 });
        expect(readClock('9:15 PM')).toEqual({ hour: 9, minute: 15 });
        expect(readClock('12:00')).toEqual({ hour: 0, minute: 0 });
        expect(readClock('4:59:10')).toEqual({ hour: 4, minute: 59 });
        expect(readClock('--:--')).toBeUndefined();
        expect(readClock('12:75')).toBeUndefined();
    });
});

describe('analog clock: drawing', () => {
    it('date window and temperature make way for the hands', () => {
        // 9:15: the temperature moves 8 px down, the date window 15 px up - the minute hand lies exactly on its line
        expect(dodge(64, 25, 7.2, 9, 15)).toBe(128);
        expect(dodge(168, 24, 9, 9, 15)).toBe(105);
        expect(dodge(64, 25, 7.2, 2, 45)).toBe(107);
        expect(dodge(168, 24, 9, 2, 45)).not.toBe(120);
        // 10:09 and no time at all: nothing in the way
        expect(dodge(64, 25, 7.2, 10, 9)).toBe(120);
        expect(dodge(168, 24, 9, -1, 0)).toBe(120);
    });

    it('takes rim and hands from the pixels of every weather photo', () => {
        const tones = (name: KnobWeatherPhoto): ReturnType<typeof measureDial> => {
            const raw = packaged(name);
            expect(raw?.length, name).toBe(4 * KNOB_IMAGE_LARGE.width * KNOB_IMAGE_LARGE.height);
            return measureDial(dialPicture(raw, undefined));
        };
        // the bright pictures of the day get dark hands, marks and date window, everything else white ones
        const darkHands: readonly KnobWeatherPhoto[] = [
            'sonnig',
            'teilweise-bewoelkt',
            'bewoelkt',
            'dunst',
            'nebel',
            'wind',
            'schneeregen',
            'schnee',
            'schnee-stark',
        ];
        for (const name of KNOB_WEATHER_PHOTOS) {
            const t = tones(name);
            expect(t.darkHands, name).toBe(darkHands.includes(name));
            // only the fog is bright and gray enough for a bright rim
            expect(t.rimBright, name).toBe(name === 'nebel');
        }
        expect(tones('nebel').rimLuminance).toBeGreaterThanOrEqual(0.5);
        expect(tones('klare-nacht-vollmond').rimLuminance).toBeLessThanOrEqual(0.105);
        // the rim keeps the tone of the picture: green below the hail, red at sunset, blue in the sun
        const { rim: hail } = tones('hagel');
        expect(hail.g).toBeGreaterThan(Math.max(hail.r, hail.b));
        const { rim: sunset } = tones('sonnenuntergang');
        expect(sunset.r).toBeGreaterThan(Math.max(sunset.g, sunset.b));
        const { rim: sunny } = tones('sonnig');
        expect(sunny.b).toBeGreaterThan(Math.max(sunny.r, sunny.g));
    });

    it('without a picture the clock stands on a calm surface in the tone of the favorit', () => {
        const picture = dialPicture(undefined, { r: 255, g: 220, b: 0 });
        const tones = measureDial(picture);
        expect(tones).toMatchObject({ rimBright: false, darkHands: false });
        // a picture of the ring in the place of the large one counts as none
        expect(dialPicture(new Uint8ClampedArray(4 * 148 * 132), undefined).raw).toBeUndefined();
    });

    it('the ground is the picture up to radius 94.5, then the rim and the bezel', () => {
        const raw = new Uint8ClampedArray(4 * DIAL.size * DIAL.size);
        for (let i = 0; i < raw.length; i += 4) {
            raw.set([200, 40, 40, 255], i);
        }
        const picture = dialPicture(raw, undefined);
        const tones = measureDial(picture);
        const { data, size } = paintDial(240, picture, tones);
        const at = (x: number, y: number): number[] =>
            Array.from(data.subarray(4 * (y * size + x), 4 * (y * size + x) + 3));
        expect(at(120, 120)).toEqual([200, 40, 40]);
        expect(at(120, 28)).toEqual([200, 40, 40]);
        const rim = [tones.rim.r, tones.rim.g, tones.rim.b].map(v => Math.round(v));
        expect(at(120, 16).map((v, i) => Math.abs(v - (rim[i] ?? 0)) <= 1)).toEqual([true, true, true]);
        // outside of the round display nothing is painted
        expect(data[3]).toBe(0);
        expect(paintDial(480, picture, tones).data).toHaveLength(4 * 480 * 480);
    });

    it('the text on the picture is black or white, with a veil only where the contrast needs one', () => {
        const ground = (r: number, g: number, b: number, speck?: number): Uint8ClampedArray => {
            const data = new Uint8ClampedArray(4 * 240 * 240);
            for (let i = 0; i < data.length; i += 4) {
                const v = speck !== undefined && (i / 4) % 13 === 0 ? speck : undefined;
                data.set([v ?? r, v ?? g, v ?? b, 255], i);
            }
            return data;
        };
        const tone = { r: 40, g: 90, b: 160 };
        expect(pictureInk(ground(20, 60, 140), 64, 120, 50, 16, tone)).toMatchObject({ bright: false, veil: 0 });
        expect(pictureInk(ground(230, 235, 240), 64, 120, 50, 16, tone)).toMatchObject({ bright: true, veil: 0 });
        // a dark ground with bright specks: white text, the veil darkens them
        const speckled = pictureInk(ground(20, 60, 140, 250), 64, 120, 50, 16, tone);
        expect(speckled.bright).toBe(false);
        expect(speckled.veil).toBeGreaterThan(0);
        expect(speckled.veil).toBeLessThanOrEqual(0.46);
    });
});

describe('analog clock: turning sets the value of the main icon', () => {
    it('is chosen with knobCfg and shows the main icon alone, the hands follow the time', () => {
        const b = analog('number');
        expect(b.engine).toMatchObject({ stateName: 'saver', analog: true, hour: 2, minute: 5, dialText: '35 %' });
        expect(b.engine.items).toHaveLength(1);
        expect(b.engine.dialShown).toBeCloseTo(0.35, 5);
        b.send('time~14:06');
        expect(b.engine.minute).toBe(6);
        b.send('time~??');
        expect(b.engine).toMatchObject({ hour: 2, minute: 6 });
    });

    it('the first step goes out at once with its value, then at most every 250 ms', () => {
        const b = analog('number');
        // the value arc follows the wheel: 332 degrees for 0 to 100 %, a step is 1.81 %
        b.turn(1, 1 / 60);
        expect(b.took()).toEqual(['rotate,1,37']);
        expect(b.engine.dialText).toBe('37 %');
        b.turn(2, 1 / 60);
        expect(b.took()).toEqual([]);
        expect(b.engine.dialText).toBe('40 %');
        b.run(0.25);
        expect(b.took()).toEqual(['rotate,2,40']);
        b.turn(3, 0.05).run(0.3);
        expect(b.engine.dialPanel).toBeGreaterThan(0.9);
        // the arc shows the unrounded place: 35 + 6 * 600 / 332
        expect(b.engine.dialText).toBe('46 %');
        expect(b.engine.dialShown).toBeCloseTo(0.4584, 3);
        // the panel goes 1.5 s after the last step
        b.run(2);
        expect(b.engine.dialPanel).toBe(0);
    });

    it('three steps, an old answer, a new answer: the own value holds for 2.5 s', () => {
        const b = analog('number');
        b.turn(3, 0.05);
        b.send(number('35', '35 %')).run(0.5);
        expect(b.engine.dialText).toBe('40 %');
        b.send(number('37', '37 %')).run(1);
        expect(b.engine.dialText).toBe('40 %');
        // after the time the adapter counts again: a value it rounded or refused is shown
        b.run(1.5);
        expect(b.engine.dialText).toBe('37 %');
        expect(b.engine.dialShown).toBeCloseTo(0.37, 2);
    });

    it('without any answer the own value stays', () => {
        const b = analog('number');
        b.turn(3, 0.05).run(5);
        expect(b.engine.dialText).toBe('40 %');
        b.send(number('40', '40 %')).run(0.1);
        expect(b.engine.dialText).toBe('40 %');
    });

    it('stops at the end of the range, the steps are still reported', () => {
        const b = analog('number', number('98', '98 %'));
        b.turn(5, 0.05).run(0.3);
        const events = b.took();
        expect(events.reduce((sum, e) => sum + Number(e.split(',')[1]), 0)).toBe(5);
        // the value goes out once, steps that do not change it only come as the rotate state
        expect(events).toEqual(['rotate,1,100', 'rotate,4']);
        expect(b.engine.dialText).toBe('100 %');
        expect(b.engine.dialShown).toBe(1);
        b.turn(1, 1 / 60).run(0.3);
        expect(b.took()).toEqual(['rotate,1']);
        const low = analog('number', number('1', '1 %'));
        low.turn(-3, 0.05).run(0.5);
        expect(low.took()).toEqual(['rotate,-1,0', 'rotate,-2']);
        expect(low.engine.dialShown).toBe(0);
    });

    it('a value beside the grid lands on it, decimals like the step and the sign of the adapter', () => {
        // a step is 1.81: 20.25 + 1.81 is nearest to 22
        const up = analog('number', number('20.25', '20,25 %', '0.5'));
        up.turn(1, 1 / 60);
        expect(up.took()).toEqual(['rotate,1,22']);
        expect(up.engine.dialText).toBe('22,0 %');
        const down = analog('number', number('20.25', '20.25 %', '0.5'));
        down.turn(-1, 1 / 60);
        expect(down.took()).toEqual(['rotate,-1,18.5']);
        expect(down.engine.dialText).toBe('18.5 %');
        down.run(0.3).turn(-1, 1 / 60);
        expect(down.took()).toEqual(['rotate,-1,16.5']);
    });

    it('with the acceleration a value beside the grid first goes to the next step', () => {
        const fast = 'knobCfg~0~30~~An?Aus~0~50~1';
        const up = analog('number', fast, number('20.25', '20,25 %', '0.5'));
        up.turn(1, 1 / 60);
        expect(up.took()).toEqual(['rotate,1,20.5']);
        expect(up.engine.dialText).toBe('20,5 %');
        const down = analog('number', fast, number('20.25', '20.25 %', '0.5'));
        down.turn(-1, 1 / 60);
        expect(down.took()).toEqual(['rotate,-1,20']);
        expect(down.engine.dialText).toBe('20.0 %');
        down.run(0.3).turn(-1, 1 / 60);
        expect(down.took()).toEqual(['rotate,-1,19.5']);
    });

    it('a calculated step: the value exact to three decimals, the text like the one of the adapter', () => {
        const b = analog('number', weather(NUMBER, { 86: '35%', 89: '35.294118', 92: '0.392157', 93: '%' }));
        b.turn(1, 1 / 60);
        // 35.294 + 1.807 lands on level 95 of 0.392157, the next step on level 99
        expect(b.took()).toEqual(['rotate,1,37.255']);
        expect(b.engine.dialText).toBe('37%');
        b.turn(1, 1 / 60).run(0.3);
        expect(b.took()).toEqual(['rotate,1,38.824']);
    });

    it('steps that cancel each other are not reported twice, a 0 never goes out', () => {
        const b = analog('number', number('50', '50 %'));
        b.turn(2, 1 / 60)
            .turn(-1, 1 / 60)
            .run(0.3);
        expect(b.took()).toEqual(['rotate,1,52']);
    });

    it('the acceleration counts: steps are reported, not the amounts', () => {
        const b = analog('number', 'knobCfg~0~30~~An?Aus~0~50~1');
        expect(b.engine.analog).toBe(true);
        b.turn(4, 1 / 30);
        expect(b.engine.dialText).toBe('42 %');
        b.run(0.4);
        const events = b.took();
        expect(events.reduce((sum, e) => sum + Number(e.split(',')[1]), 0)).toBe(4);
        expect(events.at(-1)).toMatch(/,42$/);
    });

    it('a switch: right is on, left is off, one step is enough and it cross-fades in 0.35 s', () => {
        const b = analog('boolean');
        expect(b.engine).toMatchObject({ dialText: 'aus', dialOn: false, dialSwitch: 0 });
        b.turn(1, 1 / 60);
        expect(b.took()).toEqual(['rotate,1,1']);
        expect(b.engine).toMatchObject({ dialText: 'an', dialOn: true });
        b.run(0.16);
        expect(b.engine.dialSwitch).toBeGreaterThan(0.35);
        expect(b.engine.dialSwitch).toBeLessThan(0.65);
        b.run(0.3);
        expect(b.engine.dialSwitch).toBe(1);
        b.turn(1, 1 / 60);
        expect(b.took()).toEqual(['rotate,1,1']);
        b.run(0.3).send(toggle(true)).run(3);
        expect(b.engine).toMatchObject({ dialText: 'an', dialOn: true });
        b.took();
        b.turn(-1, 1 / 60);
        expect(b.took()).toEqual(['rotate,-1,0']);
        expect(b.engine.dialText).toBe('aus');
        b.run(0.5);
        expect(b.engine.dialSwitch).toBe(0);
    });

    it('a switch without texts takes the ones of knobCfg', () => {
        const b = analog('boolean', weather(SWITCH, { 95: '' }));
        b.turn(1, 1 / 60);
        expect(b.engine.dialText).toBe('An');
    });

    it('a step that slips while pressing sets nothing, the press leaves', () => {
        const b = analog('boolean');
        b.engine.key(true);
        b.turn(1, 1 / 60);
        b.engine.key(false);
        b.run(0.1);
        const events = b.took();
        expect(events.some(e => e.startsWith('rotate'))).toBe(false);
        expect(events.some(e => e.startsWith('buttonPress2,screensaver,bExit,'))).toBe(true);
        expect(b.engine.dialOn).toBe(false);
        b.run(3.5);
        expect(b.engine.stateName).toBe('saver');
    });

    it('the last value goes out before the press', () => {
        const b = analog('number');
        b.turn(2, 1 / 60)
            .rest()
            .press()
            .run(0.1);
        expect(b.took()).toEqual(['rotate,1,37', 'rotate,1,39', 'buttonPress2,screensaver,bExit,2']);
    });

    it('"rotate state only" (step 0): the rim shows, nothing is set, rotate comes without a value', () => {
        const b = analog('state');
        b.turn(3, 0.05);
        expect(b.engine.dialText).toBe('35 %');
        b.run(0.3);
        expect(b.took()).toEqual(['rotate,3']);
        // the panel appears all the same, and the arc follows the adapter alone
        expect(b.engine.dialPanel).toBeGreaterThan(0.9);
        b.send(weather(NUMBER, { 86: '80 %', 89: '80', 92: '0' })).run(1);
        expect(b.engine.dialText).toBe('80 %');
        expect(b.engine.dialShown).toBeCloseTo(0.8, 2);
    });

    it('a text has no value for the rim, without a main icon a press leaves all the same', () => {
        const text = analog('text');
        text.turn(2, 0.05).run(0.3);
        expect(text.took()).toEqual(['rotate,2']);
        expect(text.engine).toMatchObject({ dialText: '21,5 °C', dialPanel: 0 });
        const empty = analog('empty');
        expect(empty.engine.saver.mainIcon).toBeUndefined();
        empty.press().run(0.1);
        expect(empty.took()).toEqual(['buttonPress2,screensaver,bExit,1']);
    });

    it('86 fields on the analog clock: clock with main icon, no rim, no date window, entries are not shown', () => {
        const b = new Bench();
        b.engine.reset('0.0.16');
        b.send(CFG, ...example('screensaver')).run(4);
        expect(b.engine).toMatchObject({ analog: true, selected: 0 });
        expect(b.engine.items).toHaveLength(1);
        expect(b.engine.saver).toMatchObject({ zenith: undefined, dateWindow: '' });
        b.took();
        b.turn(3, 0.05).run(0.3);
        expect(b.took()).toEqual(['rotate,3']);
        expect(b.engine.selected).toBe(0);
    });

    it('turning a dark knob sets at once, the press after it carries the 2', () => {
        const b = analog('number', 'dimmode~0~80~0~65535');
        expect(b.engine.brightness).toBe(0);
        b.turn(1, 1 / 60);
        expect(b.took()).toEqual(['rotate,1,37']);
        expect(b.engine.brightness).toBe(100);
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,2']);
    });

    it('with a headline turning browses its text and sets nothing', () => {
        const b = analog('number');
        b.send('notify~Müllabfuhr~Morgen wird die Biotonne abgeholt.~65504~65535~14791').run(1.5);
        expect(b.engine.stateName).toBe('news');
        b.took();
        b.turn(3, 0.05).run(0.3);
        expect(b.took()).toEqual([]);
        expect(b.engine.dialText).toBe('35 %');
        b.send('notify~~').run(1);
        expect(b.engine).toMatchObject({ stateName: 'saver', analog: true });
    });

    it('"clock blinks" blinks on the analog clock as well', () => {
        const b = analog('number');
        b.send('statusUpdate~~~~~~~1').run(0.3);
        const red = b.engine.clockRed;
        b.run(0.5);
        expect(b.engine.clockRed).toBe(!red);
        b.send('statusUpdate~~~~~~').run(1);
        expect(b.engine.clockRed).toBe(false);
    });

    it('a kind changed on the screensaver counts from the next pageType on, on a page at once', () => {
        const b = analog('number');
        b.send(RING_CFG).run(0.3);
        expect(b.engine.analog).toBe(true);
        b.send('pageType~screensaver5', exampleLine('screensaver', 'weatherUpdate')).run(1.5);
        expect(b.engine).toMatchObject({ analog: false, saverKind: 'ring' });
        expect(b.engine.items.length).toBeGreaterThan(1);
        b.took();
        b.turn(3, 0.05).run(0.3);
        expect(b.took()).toEqual(['rotate,3']);
        b.send(CFG).run(0.3);
        expect(b.engine.saverKind).toBe('ring');
        b.send('pageType~screensaver5', NUMBER).run(1.5);
        expect(b.engine).toMatchObject({ analog: true, selected: 0 });
        const page = new Bench().toPage('cardGrid-6', RING_CFG);
        page.send(CFG);
        expect(page.engine).toMatchObject({ dialMode: true, analog: false });
    });

    it('the ring stays as it is: a message with 96 fields sets nothing there', () => {
        const b = new Bench();
        b.engine.reset('0.0.16');
        b.send(RING_CFG, ...example('screensaver-analog-number')).run(4);
        b.took();
        expect(b.engine.analog).toBe(false);
        b.turn(2, 0.05).run(0.3);
        expect(b.took()).toEqual(['rotate,2']);
        expect(b.engine).toMatchObject({ dialPanel: 0, selected: 0 });
    });

    it('a picture is taken in the size its id stands for', () => {
        const large = packaged('sonnig');
        expect(large).toBeDefined();
        const buffer = photoFile('sonnig');
        expect(decodeKnobImage(buffer, 'small')).toBeUndefined();
        expect(decodeKnobImage(buffer)).toBeUndefined();
    });
});
