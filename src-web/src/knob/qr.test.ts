import { describe, expect, it } from 'vitest';
import { parsePage } from './messages';
import { knobQrModules, MONO_ADVANCE, QR_GROUP, qrBox, qrCharKind, qrModuleSize, qrTitle, qrValue } from './qr';
import { Bench, example, exampleLine, measure } from './testing';
import { circleWidth } from './text';

const page = (name: string): ReturnType<typeof parsePage> =>
    parsePage('cardQR', exampleLine(name, 'entityUpd').split('~').slice(1));
const text = (name: string): string => page(name).qr?.text ?? '';
const lines = (value: string, password = false): string[] => qrValue(value, password).lines.map(l => l.join(''));
/** the page is entered with a press and shows the code */
const open = (name: string, ...before: string[]): Bench => new Bench().toPage(name, ...before);
/** the page as the adapter sends it with the switch on or off */
const SWITCHED = (on: boolean): string =>
    exampleLine('cardQR-switch', 'entityUpd').replace(/WlanOn~1$/, on ? 'WlanOn~1' : 'WlanOff~0');

describe('QR page: the code', () => {
    it('size of a module for every version', () => {
        const sizes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(version => qrModuleSize(17 + 4 * version));
        expect(sizes).toEqual([7, 6, 5, 4, 4, 3, 3, 3, 3, 2]);
        // the corners stay one module away from the rim, one px more would not (a message of 1017 bytes: version 22)
        for (let version = 1; version <= 25; version++) {
            const n = 17 + 4 * version;
            const m = qrModuleSize(n);
            expect((n * m) / Math.SQRT2 + m, `version ${version}`).toBeLessThanOrEqual(118);
            expect((n * (m + 1)) / Math.SQRT2 + m + 1, `version ${version}`).toBeGreaterThan(118);
        }
    });

    it('the smallest version: bytes with error correction L, M where it fits', () => {
        for (const [name, version, side] of [
            ['cardQR-short', 3, 145],
            ['cardQR', 4, 132],
            ['cardQR-long', 6, 123],
            ['cardQR-url', 3, 145],
        ] as const) {
            const code = knobQrModules(text(name));
            expect(code?.size, name).toBe(17 + 4 * version);
            expect(qrBox(code?.size ?? 0).side, name).toBe(side);
            // finder pattern: dark corner, light ring
            expect([code?.get(0, 0), code?.get(1, 1), code?.get(3, 3)], name).toEqual([true, false, true]);
        }
        // the two bits of the error correction in the format, unmasked: 01 = L, 00 = M
        const level = (t: string): number => {
            const code = knobQrModules(t);
            return ((code?.get(8, 0) ? 2 : 0) + (code?.get(8, 1) ? 1 : 0)) ^ 2;
        };
        // version 1 holds 14 bytes with M and 17 with L
        expect([level('a'.repeat(14)), level('a'.repeat(15))]).toEqual([0, 1]);
        expect(knobQrModules('a'.repeat(17))?.size).toBe(21);
        expect(knobQrModules('ä'.repeat(9))?.size).toBe(25);
    });

    it('no code without a text or for one that is too long', () => {
        expect(knobQrModules('')).toBeUndefined();
        expect(knobQrModules('a'.repeat(3000))).toBeUndefined();
    });

    it('the headline is whole as long as there is room and never touches the code', () => {
        for (const version of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
            const box = qrBox(17 + 4 * version);
            for (const title of ['WLAN', 'Gäste-WLAN', 'WLAN Ferienwohnung', 'Ein sehr langer Titel der Seite']) {
                const line = qrTitle(title, box, measure);
                expect(title.startsWith(line.text)).toBe(true);
                // lower edge of its last letter above the upper edge of the code
                const half = measure(line.text, line.size) / line.radius / 2;
                expect((line.radius - line.size / 2) * Math.cos(half), `${version} ${title}`).toBeGreaterThan(
                    box.side / 2,
                );
                if (title.length <= 10) {
                    expect(line.text, `${version}`).toBe(title);
                }
            }
        }
        expect(qrTitle('Gäste-WLAN', qrBox(33), measure).size).toBe(18);
    });
});

describe('QR page: values', () => {
    it('a password in groups of four, 63 characters at once', () => {
        expect(qrValue('kaffee2024', true)).toMatchObject({ size: 28, grouped: true });
        expect(lines('Sonne-1l0O-Regen_84', true)).toEqual(['Sonne-1l0O-R', 'egen_84']);
        const long = page('cardQR-long').items[1]?.value ?? '';
        expect(long).toHaveLength(63);
        expect(qrValue(long, true)).toMatchObject({ size: 18, height: 21 });
        expect(lines(long, true).map(l => l.length)).toEqual([16, 16, 16, 15]);
        expect(lines(long, true).join('')).toBe(long);
    });

    it('a name is broken at blanks, if possible without tearing a word apart', () => {
        expect(lines('FRITZ!Box 7590 Gäste')).toEqual(['FRITZ!Box', '7590 Gäste']);
        expect(qrValue('FRITZ!Box 7590 Gäste', false)).toMatchObject({ size: 24, grouped: false });
        expect(lines('Ferienwohnung Seeblick 5GHz')).toEqual(['Ferienwohnung', 'Seeblick 5GHz']);
        // blanks at both ends belong to the name
        expect(lines(' Gast ')).toEqual([' Gast ']);
        const url = 'https://www.example.org/ferienwohnung/hausordnung';
        expect(lines(url).join('')).toBe(url);
    });

    it('everything fits into the circle, only a text above 120 characters is cut', () => {
        for (let length = 1; length <= 140; length++) {
            for (const password of [true, false]) {
                const { size, height, lines: rows } = qrValue('x'.repeat(length), password);
                expect(rows.flat(), `${length}`).toHaveLength(Math.min(120, length));
                rows.forEach((row, n) => {
                    const width =
                        row.length * size * MONO_ADVANCE +
                        (password ? Math.floor((row.length - 1) / QR_GROUP.length) * QR_GROUP.gap : 0);
                    const y = 128 + (n - (rows.length - 1) / 2) * height;
                    expect(width, `${length} ${password}`).toBeLessThanOrEqual(circleWidth(y, size * 0.36, 112));
                    // below the name
                    expect(y - size * 0.5).toBeGreaterThan(70);
                });
            }
        }
    });

    it('tells the kinds of characters apart', () => {
        expect(['a', 'Ä', '1', '-', ' '].map(qrCharKind)).toEqual(['letter', 'letter', 'digit', 'sign', 'blank']);
    });
});

describe('QR page: entries of the message', () => {
    it('network and password, every blank counts', () => {
        const { view, items, qr, title } = page('cardQR');
        expect([view, title]).toEqual(['qr', 'Gäste-WLAN']);
        expect(items.map(i => [i.id, i.kind, i.name, i.value])).toEqual([
            ['5?0', 'text', 'SSID', 'FRITZ!Box 7590 Gäste'],
            ['5?1', 'text', 'Password', 'Sonne-1l0O-Regen_84'],
        ]);
        expect(qr?.password).toBe(items[1]);
        const args = exampleLine('cardQR', 'entityUpd').replace('Sonne-1l0O-Regen_84~', '').split('~').slice(1);
        args[25] = ' a  b¬1 ';
        expect(parsePage('cardQR', args).items[1]?.value).toBe(' a  b¬1 ');
    });

    it('a hidden password has a name and no value, a switch takes the place of the password', () => {
        expect(page('cardQR-hidden').items.map(i => [i.name, i.value])).toEqual([
            ['SSID', 'Gast'],
            ['Password', ''],
        ]);
        const { items, qr } = page('cardQR-switch');
        expect(items.map(i => i.kind)).toEqual(['text', 'switch']);
        expect(qr?.password).toBeUndefined();
        expect(items.some(i => i.value.includes('Sonne'))).toBe(false);
    });

    it('a web address is one entry, a free text none', () => {
        expect(page('cardQR-url').items.map(i => i.name)).toEqual(['URL / Website']);
        expect(page('cardQR-url').qr?.password).toBeUndefined();
        expect(page('cardQR-free').items).toEqual([]);
        expect(page('cardQR-free').qr?.text).toBe('Bitte die Fenster schließen');
    });
});

describe('QR page: turning and pressing', () => {
    it('a press changes to the entries and back, three steps per entry, nothing is sent', () => {
        const b = open('cardQR');
        expect(b.engine).toMatchObject({ stateName: 'page', isQr: true, qrInfo: false });
        // the code does not turn
        b.turn(6).run(0.5);
        expect(b.engine).toMatchObject({ qrInfo: false, selected: 0 });
        b.press().run(0.5);
        expect(b.engine).toMatchObject({ qrInfo: true, selected: 0 });
        b.turn(3).run(1.5);
        expect(b.engine.selected).toBe(1);
        // one step alone is none
        b.turn(1).run(1.5);
        expect(b.engine.selected).toBe(1);
        b.turn(3).run(1.5);
        expect(b.engine.selected).toBe(0);
        b.turn(-3).run(1.5);
        expect(b.engine.selected).toBe(1);
        b.press().run(0.5);
        expect(b.engine.qrInfo).toBe(false);
        // again from the first entry on
        b.press().run(0.5);
        expect(b.engine).toMatchObject({ qrInfo: true, selected: 0 });
        expect(b.took()).toEqual([]);
    });

    it('a long press: entries, code, page selection, screensaver', () => {
        const b = open('cardQR');
        b.press().run(0.5).hold().run(0.5);
        expect(b.engine).toMatchObject({ stateName: 'page', qrInfo: false });
        b.hold().run(1);
        expect(b.engine.stateName).toBe('browse');
        expect(b.took()).toEqual([]);
        b.hold().run(1);
        expect(b.took()[0]).toBe('sleepReached,cardQR');
    });

    it('a switch is set like on the HMI and waits for the adapter', () => {
        const b = open('cardQR-switch');
        b.press().run(0.5).turn(3).run(1.5);
        b.press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,5?1,OnOff,0']);
        expect(b.engine).toMatchObject({ qrInfo: true, selected: 1 });
        expect(b.engine.items[1]?.value).toBe('1');
        // the answer: the same entry with its new state
        b.send(SWITCHED(false)).run(0.3);
        expect(b.engine).toMatchObject({ qrInfo: true, selected: 1 });
        b.press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,5?1,OnOff,1']);
        b.hold().run(0.3);
        expect(b.engine.qrInfo).toBe(false);
        // on the network a press leads back to the code
        b.press().run(0.5).press().run(0.5);
        expect(b.engine.qrInfo).toBe(false);
        expect(b.took()).toEqual([]);
    });

    it('without entries a press does nothing, one entry does not turn', () => {
        const free = open('cardQR-free');
        free.press().run(0.5).turn(3).run(1);
        expect(free.engine).toMatchObject({ stateName: 'page', qrInfo: false });
        expect(free.took()).toEqual([]);
        const url = open('cardQR-url');
        url.press().run(0.5).turn(5).run(0.1);
        expect(url.engine).toMatchObject({ qrInfo: true, selected: 0 });
        expect(url.engine.ring.pos).toBe(0);
    });

    it('the entries are gone: the code again', () => {
        const b = open('cardQR');
        b.press().run(0.5);
        b.send(exampleLine('cardQR-free', 'entityUpd')).run(0.3);
        expect(b.engine.qrInfo).toBe(false);
    });

    it('left alone the page never keeps the password: screensaver, or the code on the dimmed page', () => {
        const b = open('cardQR');
        b.press().run(0.5).turn(3).run(25);
        expect(b.engine.stateName).toBe('saver');
        const manual = open('cardQR', 'knobCfg~0~30~~~1');
        manual.press().run(0.5).turn(3).run(25);
        expect(manual.engine).toMatchObject({ stateName: 'page', qrInfo: false, brightness: 19 });
    });

    it('comes as a page of the selection: behind it stands the code', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.hold().run(1);
        b.turn(2).run(0.1);
        b.send(...example('cardQR').filter(line => /^(pageType|entityUpd)~/.test(line))).run(1.5);
        expect(b.engine).toMatchObject({ stateName: 'browse', isQr: true, qrInfo: false });
        b.took();
        b.press().run(1);
        expect(b.engine).toMatchObject({ stateName: 'page', qrInfo: false });
    });
});
