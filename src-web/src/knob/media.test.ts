import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KNOB_IMAGE_COVER, KNOB_MEDIA_FIELDS, KNOB_MEDIA_ICONS } from '../../../src/lib/types/knob';
import { crc32, KnobCoverImages } from './images';
import { coverColor } from './KnobRenderer';
import { marqueeOffset, marqueeOffsets, marqueeTurn } from './media';
import { parsePage, placeholderOf } from './messages';
import { Bench, example, exampleLine, MEDIA_PAGE as MEDIA } from './testing';

/** "select at once", focus timeout 5 s, automatic screensaver */
const DIRECT = 'knobCfg~1~5~~~0';
/** focus first, focus timeout 5 s */
const FOCUS = 'knobCfg~0~5~~~0';
/** acceleration 100 */
const FAST = 'knobCfg~0~30~~~0~100';
/** the German texts */
const CFG = exampleLine('cfg', 'knobCfg');

/** the example with other fields, by their numbers */
function changed(fields: Readonly<Record<number, string>>, line = MEDIA): string {
    const parts = line.split('~');
    for (const [n, value] of Object.entries(fields)) {
        parts[Number(n)] = value;
    }
    return parts.join('~');
}

const keys = (b: Bench): string => b.engine.mediaOptions.map(o => o.key).join(' ');
const chosen = (b: Bench): string => b.engine.mediaOptions[b.engine.selected]?.key ?? '';

describe('knob media page: messages', () => {
    it('reads every example, the one of an older adapter too', () => {
        for (const name of [
            'cardMedia',
            'cardMedia-pause',
            'cardMedia-radio',
            'cardMedia-empty',
            'cardMedia-cyrillic',
        ]) {
            const page = parsePage('cardMedia', exampleLine(name, 'entityUpd').split('~').slice(1));
            expect(page.view, name).toBe('media');
            expect(page.media.id, name).toBe('media');
            expect(page.items, name).toEqual([]);
        }
        const page = parsePage('cardMedia', MEDIA.split('~').slice(1));
        expect(page.title).toBe('Wohnzimmer');
        expect(page.media).toMatchObject({
            volume: 35,
            playing: true,
            duration: 372,
            position: 137,
            cover: 'c112-9b1f04ce',
        });
        const old = parsePage('cardMedia', exampleLine('cardMedia-old', 'entityUpd').split('~').slice(1));
        expect(old.media).toMatchObject({ cover: '', playing: true, volume: 35 });
        expect(old.media.duration).toBeUndefined();
        expect(old.media.items.map(item => item.type)).toEqual(['text', 'text', 'input_sel', 'number', 'button']);
        // still a blurred stand-in until the content is there
        expect(placeholderOf('cardMedia')).toBe('media');
    });

    it('is a page of its own, no notice', () => {
        const b = new Bench().toPage('cardMedia');
        expect(b.engine.stateName).toBe('page');
        expect(b.engine.isMedia).toBe(true);
        expect(b.engine.isNotice).toBe(false);
        expect(b.engine.deck.level).toBe('');
        expect(b.engine.title).toBe('Wohnzimmer');
    });
});

describe('knob media page: volume', () => {
    it('turning without focus sets the volume: the first step at once, then every 250 ms, the last one always', () => {
        const b = new Bench().toPage('cardMedia');
        // the scale follows the wheel: 120 degrees for 0 to 100 %, a step is 5 %
        b.turn(1, 0.02);
        expect(b.took()).toEqual(['buttonPress2,media,volumeSlider,40']);
        b.turn(4, 0.05);
        expect(b.took()).toEqual([]);
        expect(b.engine.deck.volume).toBe(60);
        b.run(0.3);
        expect(b.took()).toEqual(['buttonPress2,media,volumeSlider,60']);
        b.turn(-2, 0.3);
        expect(b.took()).toEqual(['buttonPress2,media,volumeSlider,55', 'buttonPress2,media,volumeSlider,50']);
        expect(b.engine.deck.level).toBe('');
    });

    it('the display opens with the first step and closes 4 s after the last one', () => {
        const b = new Bench().toPage('cardMedia');
        b.turn(1).run(0.3);
        expect(b.engine.deck.scale).toBe(1);
        b.run(3).turn(1).run(3.5);
        expect(b.engine.deck.scale).toBe(1);
        b.run(0.8);
        expect(b.engine.deck.scale).toBe(0);
        expect(b.engine.deck.level).toBe('');
    });

    it('three steps, the old volume comes back, a new one comes: the own value holds 2.5 s', () => {
        const b = new Bench().toPage('cardMedia');
        b.turn(3, 0.1);
        expect(b.engine.deck.volume).toBe(50);
        // the adapter still says 35, but another title: everything else counts at once
        b.send(changed({ [KNOB_MEDIA_FIELDS.title]: 'Nachtfahrt' })).run(1);
        expect(b.engine.deck.volume).toBe(50);
        expect(b.engine.deck.media.title).toBe('Nachtfahrt');
        // after the hold time the adapter counts again
        b.run(1.6);
        expect(b.engine.deck.volume).toBe(35);
        // its own value arrives
        b.send(changed({ [KNOB_MEDIA_FIELDS.volume]: '50' })).run(0.1);
        expect(b.engine.deck.volume).toBe(50);
        expect(b.engine.deck.volumeShown).toBeCloseTo(0.5, 1);
    });

    it('stops at 0 and 100, a value that does not change is not sent', () => {
        const b = new Bench().toPage('cardMedia');
        b.send(changed({ [KNOB_MEDIA_FIELDS.volume]: '99' })).run(0.1);
        b.turn(3, 0.3);
        expect(b.took()).toEqual(['buttonPress2,media,volumeSlider,100']);
        b.send(changed({ [KNOB_MEDIA_FIELDS.volume]: '1' })).run(3);
        b.turn(-3, 0.3);
        expect(b.took()).toEqual(['buttonPress2,media,volumeSlider,0']);
    });

    it('fast turning takes bigger steps with the acceleration, slow turning never', () => {
        const slow = new Bench().toPage('cardMedia', FAST);
        slow.turn(5, 0.2).run(0.3);
        expect(slow.engine.deck.volume).toBe(40);
        const fast = new Bench().toPage('cardMedia', FAST);
        fast.turn(5, 0.017).run(0.3);
        expect(fast.engine.deck.volume).toBeGreaterThan(45);
        const none = new Bench().toPage('cardMedia');
        // without the acceleration the scale follows the wheel: 5 steps are 30 degrees, a quarter of the scale
        none.turn(5, 0.017).run(0.3);
        expect(none.engine.deck.volume).toBe(60);
    });

    it('a player without a volume: turning does nothing', () => {
        const b = new Bench().toPage('cardMedia-empty');
        b.turn(5).run(1);
        expect(b.took()).toEqual([]);
        expect(b.engine.deck.volume).toBeUndefined();
        expect(b.engine.deck.scale).toBe(0);
    });

    it('a single step while the button is held sets nothing', () => {
        const b = new Bench().toPage('cardMedia');
        b.engine.key(true);
        b.turn(1).run(0.1);
        expect(b.engine.deck.volume).toBe(35);
        b.engine.key(false);
    });
});

describe('knob media page: selection', () => {
    it('a press brings the arch with the rest position at the top, turning selects, a press triggers', () => {
        const b = new Bench().toPage('cardMedia');
        b.press().run(0.5);
        expect(b.took()).toEqual([]);
        expect(b.engine.deck.level).toBe('select');
        expect(b.engine.deck.arch).toBe(1);
        expect(chosen(b)).toBe('pause');
        expect(keys(b)).toBe('pause previous shuffle off item4 item3 item2 item1 item0 next');
        // three steps are a place; to the left next comes up, it stands right of the rest position
        b.turn(-3).run(0.6);
        expect(chosen(b)).toBe('next');
        b.press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,media,media-next']);
        expect(b.engine.deck.level).toBe('select');
        b.turn(6).run(0.6);
        expect(chosen(b)).toBe('previous');
        b.press().run(0.5);
        b.turn(3).run(0.6).press().run(0.5);
        b.turn(3).run(0.6).press().run(0.5);
        expect(b.took()).toEqual([
            'buttonPress2,media,media-back',
            'buttonPress2,media,media-shuffle',
            'buttonPress2,media,media-OnOff',
        ]);
        // selecting never sends anything and is never accelerated
        expect(b.engine.deck.volume).toBe(35);
    });

    it('goes round: ten options without an end', () => {
        const b = new Bench().toPage('cardMedia').press().run(0.5);
        b.turn(30, 0.03).run(1);
        expect(chosen(b)).toBe('pause');
        b.turn(-33, 0.03).run(1);
        expect(chosen(b)).toBe('next');
        b.turn(6, 0.03).run(1);
        expect(chosen(b)).toBe('previous');
    });

    it('a double click without focus is one click, with the arch two', () => {
        const b = new Bench().toPage('cardMedia');
        b.double().run(0.5);
        expect(b.engine.deck.level).toBe('select');
        expect(b.took()).toEqual([]);
        b.run(0.5).double().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,media,media-pause', 'buttonPress2,media,media-pause']);
    });

    it('a long press goes back one level: selection, unfocused, page selection', () => {
        const b = new Bench().toPage('cardMedia').press().run(0.5);
        b.hold().run(0.5);
        expect(b.engine.deck.level).toBe('');
        expect(b.engine.stateName).toBe('page');
        b.hold().run(0.5);
        expect(b.engine.stateName).toBe('browse');
        expect(b.took()).toEqual([]);
        // entered again: unfocused
        b.press().run(1);
        expect(b.engine.stateName).toBe('page');
        expect(b.engine.deck.level).toBe('');
    });

    it('the focus timeout drops the selection, the page stays', () => {
        const b = new Bench().toPage('cardMedia', FOCUS).press().run(4.5);
        expect(b.engine.deck.level).toBe('select');
        b.run(1);
        expect(b.engine.deck.level).toBe('');
        expect(b.engine.stateName).toBe('page');
        expect(b.took()).toEqual([]);
    });

    it('the places act by their type: a press, the slider, the timer', () => {
        const b = new Bench().toPage('cardMedia').press().run(0.5);
        // item3 is the button "Wiederholen", place 5 of the ring
        b.turn(15, 0.03).run(0.8);
        expect(chosen(b)).toBe('item3');
        b.press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,3,button']);
        expect(b.engine.stateName).toBe('page');
        b.turn(3).run(0.8);
        expect(chosen(b)).toBe('item2');
        b.press().run(0.5);
        expect(b.took()).toEqual(['pageOpenDetail,popupSlider,2']);
        expect(b.engine.stateName).toBe('slider');
        // closed again: the same card comes back, level and option stay
        b.hold().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,popupSlider,bExit']);
        b.send('pageType~cardMedia', MEDIA).run(1);
        expect(b.engine.stateName).toBe('page');
        expect(b.engine.deck.level).toBe('select');
        expect(chosen(b)).toBe('item2');
        b.turn(-6, 0.03).run(0.8);
        expect(chosen(b)).toBe('item4');
        b.press().run(0.5);
        expect(b.took()).toEqual(['renderCurrentPage,cardMedia', 'pageOpenDetail,popupTimer,4']);
        expect(b.engine.stateName).toBe('timer');
    });

    it('a text place shows its value, an empty one its name', () => {
        const b = new Bench().toPage('cardMedia', CFG);
        const texts = Object.fromEntries(b.engine.mediaOptions.map(o => [o.key, o.text]));
        expect(texts).toMatchObject({
            item0: '07:30',
            item1: 'Online',
            item2: 'Equalizer',
            pause: 'Pause',
            previous: 'Zurück',
            next: 'Weiter',
            shuffle: 'Zufall',
            off: 'Aus',
        });
    });

    it('when the chosen option vanishes the selection goes to the rest position', () => {
        const b = new Bench().toPage('cardMedia').press().run(0.5);
        b.turn(6).run(0.6);
        expect(chosen(b)).toBe('shuffle');
        // the volume changes: it stays
        b.send(changed({ [KNOB_MEDIA_FIELDS.volume]: '50' })).run(0.3);
        expect(chosen(b)).toBe('shuffle');
        // radio: no shuffle any more
        b.send(changed({ [KNOB_MEDIA_FIELDS.shuffle]: '' })).run(0.3);
        expect(chosen(b)).toBe('pause');
        expect(b.engine.deck.level).toBe('select');
    });

    it('without shuffle, on/off and places three options are left', () => {
        const b = new Bench().toPage('cardMedia-empty', CFG).press().run(0.5);
        expect(keys(b)).toBe('pause previous next');
        expect(b.engine.mediaOptions[0]).toMatchObject({ text: 'Start', icon: KNOB_MEDIA_ICONS.play });
        const radio = new Bench().toPage('cardMedia-radio');
        expect(keys(radio)).toBe('pause previous off item2 item1 item0 next');
    });
});

describe('knob media page: "select at once"', () => {
    it('starts in the selection, the volume is an option right of next', () => {
        const b = new Bench().toPage('cardMedia', DIRECT);
        expect(b.engine.deck.level).toBe('select');
        expect(keys(b)).toBe('pause previous shuffle off item4 item3 item2 item1 item0 volume next');
        b.turn(-6).run(0.6);
        expect(chosen(b)).toBe('volume');
        b.press().run(0.5);
        expect(b.engine.deck.level).toBe('volume');
        expect(b.engine.deck.arch).toBe(0);
        expect(b.engine.deck.scale).toBe(1);
        b.turn(2, 0.3);
        expect(b.took()).toEqual(['buttonPress2,media,volumeSlider,40', 'buttonPress2,media,volumeSlider,45']);
        // a press: done, back to the selection on the same option
        b.press().run(0.5);
        expect(b.engine.deck.level).toBe('select');
        expect(chosen(b)).toBe('volume');
        expect(b.took()).toEqual([]);
    });

    it('setting the volume ends 4 s after the last step or with a long press, the value stays', () => {
        const b = new Bench().toPage('cardMedia', DIRECT);
        b.turn(-6).run(0.6).press().run(0.5).turn(1).run(3.9);
        expect(b.engine.deck.level).toBe('volume');
        b.run(0.3);
        expect(b.engine.deck.level).toBe('select');
        b.press().run(0.5);
        expect(b.engine.deck.level).toBe('volume');
        b.hold().run(0.5);
        expect(b.engine.deck.level).toBe('select');
        expect(b.engine.stateName).toBe('page');
        b.hold().run(0.5);
        expect(b.engine.stateName).toBe('browse');
        expect(b.took()).toEqual(['buttonPress2,media,volumeSlider,40']);
    });

    it('the focus timeout only brings the selection back to the rest position', () => {
        const b = new Bench().toPage('cardMedia', DIRECT);
        b.turn(6).run(0.6);
        expect(chosen(b)).toBe('shuffle');
        b.run(6);
        expect(chosen(b)).toBe('pause');
        expect(b.engine.deck.level).toBe('select');
    });

    it('without a volume there is no such option', () => {
        const b = new Bench().toPage('cardMedia-empty', DIRECT);
        expect(keys(b)).toBe('pause previous next');
    });
});

describe('knob media page: pause and position', () => {
    it('pause shows the other state at once and holds it 2.5 s against the adapter', () => {
        const b = new Bench().toPage('cardMedia', CFG).press().run(0.5);
        b.press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,media,media-pause']);
        expect(b.engine.deck.playing).toBe(false);
        expect(b.engine.mediaOptions[0]).toMatchObject({ text: 'Start', icon: KNOB_MEDIA_ICONS.play });
        // an old message: still playing
        b.send(changed({ [KNOB_MEDIA_FIELDS.volume]: '36' })).run(1);
        expect(b.engine.deck.playing).toBe(false);
        expect(b.engine.deck.volume).toBe(36);
        // the new one: paused
        b.send(exampleLine('cardMedia-pause', 'entityUpd')).run(2);
        expect(b.engine.deck.playing).toBe(false);
        expect(b.engine.mediaOptions[0]?.text).toBe('Start');
    });

    it('a player that does not react: the display goes back after 2.5 s', () => {
        const b = new Bench().toPage('cardMedia', CFG).press().run(0.5).press().run(2.3);
        expect(b.engine.deck.playing).toBe(false);
        b.run(0.4);
        expect(b.engine.deck.playing).toBe(true);
        expect(b.engine.mediaOptions[0]?.text).toBe('Pause');
    });

    it('the position counts on while it plays, jumps with a message and stands while paused', () => {
        const b = new Bench();
        b.engine.reset('0.0.9');
        b.send(...example('cardMedia')).run(4);
        expect(b.engine.deck.position).toBeCloseTo(141, 0);
        b.run(10);
        expect(b.engine.deck.position).toBeCloseTo(151, 0);
        expect(b.engine.deck.part).toBeCloseTo(151 / 372, 2);
        b.send(changed({ [KNOB_MEDIA_FIELDS.position]: '300' })).run(1);
        expect(b.engine.deck.position).toBeCloseTo(301, 0);
        // up to the end, not beyond it; nothing is sent, the page stays awake by itself only as long as the timeout
        b.send('timeout~0').run(100);
        expect(b.engine.deck.position).toBe(372);
        b.send(exampleLine('cardMedia-pause', 'entityUpd')).run(5);
        expect(b.engine.deck.position).toBe(61);
        expect(b.took().filter(event => !/^(renderCurrentPage|startup),/.test(event))).toEqual([]);
    });

    it('pressed pause stops the count at once, start lets it run again', () => {
        const b = new Bench().toPage('cardMedia').press().run(0.5);
        const before = b.engine.deck.position;
        b.press().run(2);
        expect(b.engine.deck.position).toBeCloseTo(before, 0);
        b.send(exampleLine('cardMedia-pause', 'entityUpd')).run(3);
        b.press().run(2);
        expect(b.engine.deck.playing).toBe(true);
        expect(b.engine.deck.position).toBeCloseTo(63, 0);
    });

    it('radio: no duration, no progress', () => {
        const b = new Bench().toPage('cardMedia-radio');
        b.run(5);
        expect(b.engine.deck.duration).toBe(0);
        expect(b.engine.deck.part).toBe(-1);
    });
});

describe('knob media page: standby', () => {
    it('after the timeout the screensaver is asked for', () => {
        const b = new Bench().toPage('cardMedia');
        b.run(21);
        expect(b.took()).toEqual(['sleepReached,cardMedia']);
    });

    it('screensaver by hand only: the page rests unfocused, turning sets the volume from the first step on', () => {
        const b = new Bench().toPage('cardMedia', 'knobCfg~0~30~~~1').press().run(0.5);
        expect(b.engine.deck.level).toBe('select');
        b.run(21);
        expect(b.took()).toEqual(['standby,cardMedia,1,15']);
        expect(b.engine.deck.level).toBe('');
        b.turn(1).run(0.1);
        expect(b.took()).toEqual(['standby,cardMedia,0,80', 'buttonPress2,media,volumeSlider,40']);
        // dimmed again, a press only wakes
        b.run(21);
        b.took();
        b.press().run(0.5);
        expect(b.took()).toEqual(['standby,cardMedia,0,80']);
        expect(b.engine.deck.level).toBe('');
    });
});

describe('knob media page: scrolling texts', () => {
    it('a line that fits stands still', () => {
        expect(marqueeTurn(0)).toBe(0);
        expect(marqueeOffset(5, 0)).toBe(0);
    });

    it('2 s at the start, 24 px/s to the end, 2 s there, back in 0.6 s - in whole pixels', () => {
        const over = 120;
        expect(marqueeTurn(over)).toBeCloseTo(2 + 5 + 2 + 0.6);
        expect(marqueeOffset(1.9, over)).toBe(0);
        expect(marqueeOffset(3, over)).toBe(24);
        expect(marqueeOffset(3.03, over)).toBe(24);
        expect(marqueeOffset(6.99, over)).toBe(119);
        expect(marqueeOffset(8, over)).toBe(120);
        expect(marqueeOffset(9.3, over)).toBeGreaterThanOrEqual(59);
        expect(marqueeOffset(9.3, over)).toBeLessThanOrEqual(60);
        expect(marqueeOffset(9.7, over)).toBe(0);
    });

    it('first the title, then the artist, never both', () => {
        const over: [number, number] = [120, 48];
        const first = marqueeTurn(120);
        expect(marqueeOffsets(3, over)).toEqual([24, 0]);
        expect(marqueeOffsets(first + 3, over)).toEqual([0, 24]);
        expect(marqueeOffsets(first + marqueeTurn(48) + 3, over)).toEqual([24, 0]);
        // only the artist is too long
        expect(marqueeOffsets(3, [0, 48])).toEqual([0, 24]);
        expect(marqueeOffsets(3, [0, 0])).toEqual([0, 0]);
    });

    it('a long title runs, stands while the volume is set and starts anew with another title', () => {
        const b = new Bench().toPage('cardMedia').run(4);
        // 2 s standing, then running
        const [title, artist] = b.engine.mediaOffsets;
        expect(title).toBeGreaterThan(30);
        expect(artist).toBe(0);
        b.turn(1).run(2);
        expect(b.engine.mediaOffsets[0]).toBe(title);
        b.send(changed({ [KNOB_MEDIA_FIELDS.title]: `${'Ein anderer langer Titel '.repeat(3)}` })).run(1);
        expect(b.engine.mediaOffsets).toEqual([0, 0]);
    });
});

describe('knob media page: cover', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    function file(red: number): ArrayBuffer {
        const { fileBytes, headerBytes, magic, version, format, width, height } = KNOB_IMAGE_COVER;
        const buffer = new ArrayBuffer(fileBytes);
        const bytes = new Uint8Array(buffer);
        const view = new DataView(buffer);
        bytes.set(new TextEncoder().encode(magic));
        bytes.set([version, format], 4);
        view.setUint16(6, width, true);
        view.setUint16(8, height, true);
        for (let at = headerBytes; at < fileBytes; at += 3) {
            bytes.set([red, 40, 60], at);
        }
        view.setUint32(12, crc32(bytes.subarray(headerBytes)), true);
        return buffer;
    }

    function covers(answers: ({ status: number; body?: ArrayBuffer } | 'down')[]): {
        covers: KnobCoverImages;
        urls: string[];
        changed: () => number;
    } {
        const urls: string[] = [];
        let changes = 0;
        const loader = new KnobCoverImages({
            onChange: () => changes++,
            fetch: url => {
                urls.push(url);
                const answer = answers.shift() ?? 'down';
                return answer === 'down'
                    ? Promise.reject(new Error('down'))
                    : Promise.resolve({
                          ok: answer.status === 200,
                          status: answer.status,
                          arrayBuffer: () => Promise.resolve(answer.body ?? new ArrayBuffer(0)),
                      });
            },
        });
        return { covers: loader, urls, changed: () => changes };
    }

    it('loads a cover from the own server, 112 x 112', async () => {
        const c = covers([{ status: 200, body: file(200) }]);
        c.covers.want('http://192.168.1.7:8091/key/', 'c112-9b1f04ce');
        await vi.advanceTimersByTimeAsync(10);
        expect(c.urls).toEqual(['/knobimg/c112-9b1f04ce.rgb']);
        expect(c.covers.id).toBe('c112-9b1f04ce');
        expect(c.covers.picture?.length).toBe(4 * 112 * 112);
        expect(c.changed()).toBe(1);
        // the same again: nothing
        c.covers.want('http://192.168.1.7:8091/key/', 'c112-9b1f04ce');
        expect(c.urls).toHaveLength(1);
    });

    it('a cover in memory is shown at once, the fifth one drops the oldest', async () => {
        const ids = ['c112-00000001', 'c112-00000002', 'c112-00000003', 'c112-00000004', 'c112-00000005'];
        const c = covers(ids.map((_id, k) => ({ status: 200, body: file(10 * k) })));
        for (const id of ids.slice(0, 4)) {
            c.covers.want('/knobimg/', id);
            await vi.advanceTimersByTimeAsync(10);
        }
        expect(c.urls).toHaveLength(4);
        c.covers.want('/knobimg/', ids[0] ?? '');
        expect(c.covers.id).toBe(ids[0]);
        expect(c.urls).toHaveLength(4);
        c.covers.want('/knobimg/', ids[4] ?? '');
        await vi.advanceTimersByTimeAsync(10);
        // the second one was the oldest
        c.covers.want('/knobimg/', ids[1] ?? '');
        await vi.advanceTimersByTimeAsync(10);
        expect(c.urls).toHaveLength(6);
    });

    it('while a new one loads the old one stays a second at most', async () => {
        let answer:
            | ((value: { ok: boolean; status: number; arrayBuffer: () => Promise<ArrayBuffer> }) => void)
            | undefined;
        let changes = 0;
        const loader = new KnobCoverImages({
            onChange: () => changes++,
            fetch: url =>
                url.includes('00000001')
                    ? Promise.resolve({ ok: true, status: 200, arrayBuffer: () => Promise.resolve(file(1)) })
                    : new Promise(resolve => {
                          answer = resolve;
                      }),
        });
        loader.want('/knobimg/', 'c112-00000001');
        await vi.advanceTimersByTimeAsync(10);
        loader.want('/knobimg/', 'c112-00000002');
        await vi.advanceTimersByTimeAsync(900);
        expect(loader.id).toBe('c112-00000001');
        await vi.advanceTimersByTimeAsync(200);
        expect(loader.picture).toBeUndefined();
        expect(loader.id).toBe('');
        answer?.({ ok: true, status: 200, arrayBuffer: () => Promise.resolve(file(2)) });
        await vi.advanceTimersByTimeAsync(10);
        expect(loader.id).toBe('c112-00000002');
        expect(changes).toBe(3);
    });

    it('404, a wrong size and no id are no cover; a server that is down is tried again after 5 s and 30 s', async () => {
        const c = covers([{ status: 404 }, { status: 200, body: new ArrayBuffer(58_624) }, 'down', 'down', 'down']);
        c.covers.want('/knobimg/', 'c112-00000001');
        await vi.advanceTimersByTimeAsync(60_000);
        expect(c.urls).toHaveLength(1);
        c.covers.want('/knobimg/', 'c112-00000002');
        await vi.advanceTimersByTimeAsync(60_000);
        expect(c.urls).toHaveLength(2);
        expect(c.covers.picture).toBeUndefined();
        c.covers.want('/knobimg/', '');
        c.covers.want('/knobimg/', 'u-1a2b3c4d');
        c.covers.want('', 'c112-00000009');
        expect(c.urls).toHaveLength(2);
        c.covers.want('/knobimg/', 'c112-00000003');
        await vi.advanceTimersByTimeAsync(4000);
        expect(c.urls).toHaveLength(3);
        await vi.advanceTimersByTimeAsync(2000);
        expect(c.urls).toHaveLength(4);
        await vi.advanceTimersByTimeAsync(31_000);
        expect(c.urls).toHaveLength(5);
        await vi.advanceTimersByTimeAsync(600_000);
        expect(c.urls).toHaveLength(5);
    });

    it('takes the accent color from the pixels of the file, only inside of the circle', () => {
        const { width, height } = KNOB_IMAGE_COVER;
        const picture = new Uint8ClampedArray(4 * width * height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const inside = (x - 55.5) ** 2 + (y - 55.5) ** 2 <= 55 ** 2;
                picture.set(inside ? [30, 60, 220, 255] : [240, 20, 20, 255], 4 * (y * width + x));
            }
        }
        const color = coverColor(picture);
        expect(Math.round(color.r)).toBe(30);
        expect(Math.round(color.g)).toBe(60);
        expect(Math.round(color.b)).toBe(220);
    });
});
