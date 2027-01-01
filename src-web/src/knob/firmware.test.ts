/**
 * Rules the twin took over from the firmware 0.0.18 to 0.0.20: what fades after what, what stays after a report of the
 * adapter and where a list goes from the gap.
 */
import { describe, expect, it } from 'vitest';
import { lampColor, whiteTone } from './KnobEngine';
import { Bench, example, exampleLine, MEDIA_PAGE, measure } from './testing';
import { labelBig, labelParts, labelSmall, newsPages, underNews } from './text';

const CFG = exampleLine('cfg', 'knobCfg');
const ANALOG = exampleLine('cfg-analog', 'knobCfg');
const LIGHT = exampleLine('popupLight', 'entityUpdateDetail');
const THERMO = exampleLine('cardThermo2', 'entityUpd');
const NUMBER = exampleLine('screensaver-analog-number', 'weatherUpdate');
const SWITCH = exampleLine('screensaver-analog-boolean', 'weatherUpdate');
/** "select at once" */
const DIRECT = 'knobCfg~1~30~~~0';

describe('firmware rules: texts at the same place', () => {
    it('the small and the big version of a label are never there at once, the change is at 0.42 places', () => {
        for (let d = -1; d <= 1; d += 0.005) {
            const { small, big } = labelParts(d);
            expect(Math.min(small, big), String(d)).toBe(0);
        }
        expect(labelParts(0)).toEqual({ small: 0, big: 1 });
        expect(labelParts(0.32).big).toBe(1);
        expect(labelParts(0.42)).toEqual({ small: 0, big: 0 });
        expect(labelParts(-0.5)).toEqual({ small: 1, big: 0 });
        // the height of the icon still comes from the two that overlap
        expect(labelBig(0.45)).toBeGreaterThan(0);
        expect(labelSmall(0.45)).toBeGreaterThan(0);
    });

    it('a headline: entries of the ring below its heading and text are left out', () => {
        const pages = newsPages(
            measure,
            'Müllabfuhr',
            'Morgen wird die Biotonne abgeholt. Bitte bis 6 Uhr an die Straße.',
        );
        const lines = pages.flatMap(page => [...page.heading, ...page.lines]);
        expect(lines.length).toBeGreaterThan(1);
        for (const line of lines) {
            // an icon whose middle lies on the line
            expect(underNews(measure, pages, 120, line.y - 4)).toBe(true);
        }
        const widest = Math.max(...pages.flatMap(page => page.lines.map(line => measure(line.text, 16))));
        const y = pages[0]?.lines[0]?.y ?? 120;
        // beside the line: only when the text reaches it
        expect(underNews(measure, pages, 120 - widest / 2 - 40, y - 4)).toBe(false);
        expect(underNews(measure, pages, 120 - widest / 2 - 30, y - 4)).toBe(true);
        // the place at the top of the ring lies above the block, the one at the bottom below it
        expect(underNews(measure, pages, 120, 26)).toBe(false);
        expect(underNews(measure, [], 120, 120)).toBe(false);
    });
});

describe('firmware rules: the thermostat rests at the mode that is valid', () => {
    /** the first two entries are not active, the third one is */
    const THIRD = THERMO.replace('Heizkreis 1~1', 'Heizkreis 1~0').replace('Heizkreis 2~1', 'Heizkreis 2~0');

    it('the page selection and entering show it, not always the first entry', () => {
        const b = new Bench().toPage('cardThermo2');
        expect(b.engine.restPlace).toBe(0);
        b.send(THIRD).run(0.2);
        expect(b.engine.restPlace).toBe(2);
        // focused and turned to another mode, then the long presses to the page selection
        b.press().run(0.5).turn(9).run(1.5);
        expect(b.engine.selected).toBe(3);
        b.hold().run(0.5).hold().run(1);
        expect(b.engine.stateName).toBe('browse');
        // the bright page still shows where it was left, the ring already stands at rest
        expect(b.engine.holdPos).toBe(3);
        expect(b.engine.selected).toBe(2);
        b.press().run(1).press().run(0.5);
        expect(b.engine).toMatchObject({ stateName: 'page', heatFocus: true, selected: 2 });
    });

    it('a page that comes new starts there, "select at once" keeps the target in front', () => {
        const b = new Bench();
        b.engine.reset('0.0.21');
        b.send(CFG, 'pageType~cardThermo2', THIRD).run(4);
        expect(b.engine).toMatchObject({ stateName: 'page', restPlace: 2, selected: 2 });
        const direct = new Bench();
        direct.engine.reset('0.0.21');
        direct.send(DIRECT, 'pageType~cardThermo2', THIRD).run(4);
        expect(direct.engine).toMatchObject({ restPlace: 0, selected: 0 });
    });

    it('without any answer the own target stays', () => {
        const b = new Bench().toPage('cardThermo2');
        b.turn(3, 0.1).run(6);
        expect(b.engine.heatSet).toBe(225);
    });
});

describe('firmware rules: light popup, color and tone of white', () => {
    /** the light popup of the first entry */
    function light(): Bench {
        const b = new Bench().toPage('cardGrid-6');
        b.double().run(0.3).send(LIGHT).run(0.5);
        return b;
    }

    it('a tone of white that was set here stays one after the report, "color" leads back to the color shown last', () => {
        const b = light();
        const { hue, saturation } = b.engine.lamp;
        expect(b.engine.lamp).toMatchObject({ colored: true, whiteOwn: false });
        expect(saturation).toBeGreaterThan(0.5);
        // options: switch, white, color, close
        b.press().run(0.8).turn(3).run(1.5).press().run(0.5);
        expect(b.engine).toMatchObject({ level: 'adjust', adjust: 'white' });
        b.turn(5).run(0.5).press().run(0.5);
        const warm = b.engine.lamp.warm;
        expect(warm).toBe(53);
        expect(lampColor(b.engine.lamp)).toEqual(whiteTone(warm / 100));
        // the lamp reports its white with the symbol color of the adapter
        b.run(3).send(LIGHT.replace('~64000~', '~65503~').replace('~1~75~42~', '~1~75~53~')).run(0.5);
        expect(b.engine.lamp).toMatchObject({ own: false, whiteOwn: true, colored: false, warm: 53 });
        expect(lampColor(b.engine.lamp)).toEqual(whiteTone(warm / 100));
        expect(lampColor(b.engine.lamp)).not.toEqual(b.engine.lamp.shown);
        // "color": not the hue of the tone of white
        b.turn(6).run(1.5).press().run(0.5);
        expect(b.engine).toMatchObject({ level: 'adjust', adjust: 'hue' });
        expect(b.engine.lamp).toMatchObject({ colored: true, whiteOwn: false, saturation });
        expect(b.engine.lamp.hue).toBe((6 * Math.round(hue / 6)) % 360);
    });

    it('a color of the adapter ends the tone of white', () => {
        const b = light();
        b.press().run(0.8).turn(3).run(1.5).press().run(0.5).turn(5).run(0.5).press().run(3.5);
        b.send(LIGHT.replace('~64000~', '~2016~')).run(0.5);
        expect(b.engine.lamp).toMatchObject({ own: false, whiteOwn: false, colored: true });
        expect(lampColor(b.engine.lamp)).toEqual(b.engine.lamp.shown);
    });
});

describe('firmware rules: media page', () => {
    /** every frame of some seconds */
    function frames(b: Bench, seconds: number, each: () => void): void {
        for (let t = 0; t < seconds; t += 1 / 60) {
            b.run(1 / 60);
            each();
        }
    }

    it('the volume display and the arch come one after the other, never one above the other', () => {
        const b = new Bench().toPage('cardMedia');
        b.turn(1).run(0.5);
        expect(b.engine.deck).toMatchObject({ scale: 1, arch: 0 });
        // a press right away: first the display goes (0.08 s), then the arch comes
        b.press(1 / 60);
        const seen: string[] = [];
        frames(b, 0.6, () => {
            const { scale, arch } = b.engine.deck;
            expect(Math.min(scale, arch)).toBe(0);
            const state = scale > 0 ? 'scale' : arch > 0 ? 'arch' : 'none';
            if (seen.at(-1) !== state) {
                seen.push(state);
            }
        });
        expect(seen.filter(state => state !== 'none')).toEqual(['scale', 'arch']);
        expect(b.engine.deck).toMatchObject({ scale: 0, arch: 1 });
        // the other way round with "select at once": the arch goes first, then the display comes
        const d = new Bench().toPage('cardMedia', DIRECT);
        d.turn(-6)
            .run(1.2)
            .press(1 / 60);
        expect(d.engine.deck.level).toBe('volume');
        const order: string[] = [];
        frames(d, 0.8, () => {
            const { scale, arch } = d.engine.deck;
            expect(Math.min(scale, arch)).toBe(0);
            const state = scale > 0 ? 'scale' : arch > 0 ? 'arch' : 'none';
            if (order.at(-1) !== state) {
                order.push(state);
            }
        });
        expect(order.filter(state => state !== 'none')).toEqual(['arch', 'scale']);
    });

    it('the scrolling text stays where it was on the way to the page selection and starts anew when entered', () => {
        const b = new Bench().toPage('cardMedia');
        b.run(3);
        expect(b.engine.mediaOffsets[0]).toBeGreaterThan(0);
        b.hold();
        const [before] = b.engine.mediaOffsets;
        expect(before).toBeGreaterThan(0);
        b.run(0.2);
        expect(b.engine.stateName).toBe('browse');
        // the bright page still shows it there while the dimmed one comes
        expect(b.engine.mediaOffsets[0]).toBe(before);
        expect(b.engine.enter).toBeLessThan(1);
        b.run(1.5);
        expect(b.engine.enter).toBe(1);
        expect(b.engine.mediaOffsets).toEqual([0, 0]);
        b.press().run(2.5);
        expect(b.engine.stateName).toBe('page');
        expect(b.engine.mediaOffsets[0]).toBeLessThan(before);
    });

    it('the position counts on while the page is left and entered again, only a message sets it', () => {
        const b = new Bench().toPage('cardMedia');
        const start = b.engine.deck.position;
        b.hold().run(5).press().run(1);
        expect(b.engine.stateName).toBe('page');
        expect(b.engine.deck.position).toBeGreaterThan(start + 6);
        // behind the screensaver as well
        b.send('pageType~screensaver5', ...example('screensaver').slice(-1)).run(10);
        expect(b.engine.deck.position).toBeGreaterThan(start + 16);
        b.send('pageType~cardMedia', MEDIA_PAGE).run(0.5);
        expect(b.engine.deck.position).toBeLessThan(start);
    });

    it('a volume that comes while the scale is open glides, with the scale closed it stands there at once; a value near the old own one does not bring the old place back', () => {
        const b = new Bench().toPage('cardMedia');
        b.turn(1).run(3);
        // the hold time is over, the scale still open
        expect(b.engine.deck.scale).toBe(1);
        b.send(MEDIA_PAGE.replace('~35~', '~80~')).run(1 / 60);
        expect(b.engine.deck.volume).toBe(80);
        expect(b.engine.deck.volumeShown).toBeGreaterThan(0.35);
        expect(b.engine.deck.volumeShown).toBeLessThan(0.7);
        b.run(3);
        expect(b.engine.deck).toMatchObject({ scale: 0, volumeShown: 0.8 });
        b.send(MEDIA_PAGE).run(1 / 60);
        expect(b.engine.deck.volumeShown).toBe(0.35);
    });
});

describe('firmware rules: the screensaver changes softly', () => {
    /** started, the analog clock with a number at the main icon */
    function analog(): Bench {
        const b = new Bench();
        b.engine.reset('0.0.21');
        b.send(ANALOG, 'pageType~screensaver5', NUMBER).run(4);
        b.took();
        return b;
    }

    it('another kind at the main icon fades over in 0.35 s', () => {
        const b = analog();
        const { fadeSerial } = b.engine;
        expect(b.engine.fade).toBe(0);
        // the same kind: nothing fades
        b.send(NUMBER.replace('~35~', '~36~')).run(1 / 60);
        expect(b.engine.fadeSerial).toBe(fadeSerial);
        b.send(SWITCH).run(1 / 60);
        expect(b.engine.fadeSerial).toBe(fadeSerial + 1);
        expect(b.engine.fade).toBeGreaterThan(0.9);
        b.run(0.2);
        expect(b.engine.fade).toBeGreaterThan(0);
        b.run(0.2);
        expect(b.engine.fade).toBe(0);
    });

    it('the other screensaver: the picture before stays until the new one is there, at most 0.8 s', () => {
        const b = new Bench().toSaver(CFG);
        expect(b.engine.saverKind).toBe('ring');
        const { fadeSerial } = b.engine;
        b.send(ANALOG, 'pageType~screensaver5', NUMBER).run(0.5);
        expect(b.engine.saverKind).toBe('analog');
        // the picture before is kept and still covers everything
        expect(b.engine.fadeSerial).toBe(fadeSerial + 1);
        expect(b.engine.fade).toBe(1);
        // the picture of the analog clock has arrived: now one change
        b.engine.fadePicture();
        expect(b.engine.fadeSerial).toBe(fadeSerial + 1);
        b.run(0.25);
        expect(b.engine.fade).toBeGreaterThan(0.3);
        expect(b.engine.fade).toBeLessThan(0.7);
        b.run(0.3);
        expect(b.engine.fade).toBe(0);
        // without a picture it fades after 0.8 s
        const c = analog();
        c.send(CFG, 'pageType~screensaver5', ...example('screensaver').slice(-1)).run(0.75);
        expect(c.engine).toMatchObject({ saverKind: 'ring', fade: 1 });
        c.run(0.3);
        expect(c.engine.fade).toBeLessThan(1);
        c.run(0.5);
        expect(c.engine.fade).toBe(0);
    });
});
