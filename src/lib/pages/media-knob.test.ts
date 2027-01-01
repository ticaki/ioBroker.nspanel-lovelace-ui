import { expect } from 'chai';
import { Icons } from '../const/icon_mapping';
import {
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_MEDIA_ARTIST_MIN_CHARS,
    KNOB_MEDIA_FIELD_COUNT,
    KNOB_MEDIA_FIELDS,
    KNOB_MEDIA_TITLE_MAX_CHARS,
    parseKnobMedia,
} from '../types/knob';
import type * as pages from '../types/pages';
import { fitKnobMedia, type KnobMediaMessage } from './knob-message';
import { knobMediaClock, KnobMediaPosition, parseMediaTime } from './media-knob';
import { PageMedia } from './pageMedia';

const NAV = 'button~bSubPrev~\uE730~65535~~~button~bSubNext~\uE733~65535~~';
const ITEMS = [
    'text~0~\uE01F~2047~Erinnerung~07:30',
    'text~1~\uE5A8~2016~Online~',
    'number~2~\uEEA1~2047~Equalizer~',
    'button~3~\uE455~1374~Wiederholen~0',
    'timer~4~\uE51A~2047~Timer~',
];

const message = (change: Partial<KnobMediaMessage> = {}): KnobMediaMessage => ({
    headline: 'Wohnzimmer',
    navigation: NAV,
    title: 'Die unendlich lange Nacht am Rand der bekannten Welt (Live in Hamburg)',
    titleColor: '65535',
    artist: 'Kapelle Morgenrot',
    artistColor: '48631',
    volume: '35',
    playIcon: Icons.GetIcon('pause'),
    power: '65535',
    shuffle: Icons.GetIcon('shuffle-variant'),
    items: ITEMS,
    extension: ['c112-9b1f04ce', '1', '372', '137'],
    ...change,
});

const bytes = (text: string): number => Buffer.byteLength(text, 'utf8');

describe('lib/pages/knob-message - media page', () => {
    it('builds the example of the document: 62 fields, 372 bytes', () => {
        const payload = fitKnobMedia(message());
        expect(payload.split('~').length - 1).to.equal(KNOB_MEDIA_FIELD_COUNT);
        expect(bytes(payload)).to.equal(372);
        expect(payload.split('~').slice(KNOB_MEDIA_FIELDS.logo, KNOB_MEDIA_FIELDS.items)).to.deep.equal(
            Array.from({ length: 6 }, () => ''),
        );
        expect(payload.endsWith('~c112-9b1f04ce~1~372~137')).to.equal(true);
    });

    it('radio and the empty page have the sizes of the document', () => {
        const radio = fitKnobMedia(
            message({
                headline: 'Küche',
                title: 'Hitradio am Morgen',
                artist: 'SWR3',
                volume: '20',
                shuffle: '',
                items: ITEMS.slice(0, 3),
                extension: ['c112-77aa01c3', '1', '', ''],
            }),
        );
        expect(bytes(radio)).to.equal(250);
        expect(radio.split('~').length - 1).to.equal(KNOB_MEDIA_FIELD_COUNT);
        const empty = fitKnobMedia(
            message({
                title: '',
                artist: '',
                volume: '',
                playIcon: '',
                power: 'disable',
                shuffle: '',
                items: [],
                extension: ['', '0', '', ''],
            }),
        );
        expect(bytes(empty)).to.equal(148);
        expect(empty.split('~').length - 1).to.equal(KNOB_MEDIA_FIELD_COUNT);
    });

    it('always five places: more are dropped, a selection list keeps its place', () => {
        const payload = fitKnobMedia(
            message({
                items: [
                    ...ITEMS.slice(0, 2),
                    'input_sel~7~\uE4C2~2047~Lautsprecher~PRESS',
                    ...ITEMS.slice(2),
                    ITEMS[0],
                ],
            }),
        );
        const fields = payload.split('~');
        expect(fields.length - 1).to.equal(KNOB_MEDIA_FIELD_COUNT);
        expect(fields.filter(field => field === 'input_sel')).to.have.length(1);
        expect(parseKnobMedia(fields).items.map(i => i.slot)).to.deep.equal([0, 1, 2, 3, 4]);
        expect(parseKnobMedia(fields).items[2].action).to.equal('popupInSel');
    });

    it('title and artist are cut at 120 and 80 characters without dots, whatever the size is', () => {
        const payload = fitKnobMedia(message({ title: 'ä'.repeat(300), artist: 'ö'.repeat(300) }));
        const media = parseKnobMedia(payload.split('~'));
        expect(media.title).to.equal('ä'.repeat(120));
        expect(media.artist).to.equal('ö'.repeat(80));
        expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
    });

    it('too long: first the names of the places, then the artist down to 20, then the title', () => {
        const nav = 'button~bUp~\uE730:\uE736~65535:2047~~~button~bHome~\uE733:\uE72D~65535:2047~~';
        const items = [
            'text~0~\uE01F~2047:65504~Напоминание о встрече~07:30',
            'text~1~\uE5A8~2016:1055~Подключено к сети~Гостиная на первом этаже',
            'number~2~\uEEA1~2047:64512~Эквалайзер и тембр~',
            'button~3~\uE455~1374:65535~Повторять весь альбом~1',
            'timer~4~\uE51A~2047:63488~Таймер на кухне~12:30',
        ];
        const all = message({
            headline: 'Гостиная на первом этаже',
            navigation: nav,
            title: 'Ж'.repeat(120),
            artist: 'Щ'.repeat(80),
            items,
            extension: ['c112-0a1b2c3d', '1', '4210', '3605'],
        });
        // fits as it is
        const whole = fitKnobMedia(all);
        expect(bytes(whole)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        expect(whole).to.contain('Повторять весь альбом');

        // step 2: only names and values of the places give way
        const limit = bytes(whole) - 40;
        const step2 = parseKnobMedia(fitKnobMedia(all, limit).split('~'));
        expect(bytes(fitKnobMedia(all, limit))).to.be.at.most(limit);
        expect(Array.from(step2.title)).to.have.length(KNOB_MEDIA_TITLE_MAX_CHARS);
        expect(Array.from(step2.artist)).to.have.length(80);
        expect(step2.items.some(i => i.name.endsWith('...'))).to.equal(true);

        // step 3: the artist, the title still whole
        const step3 = fitKnobMedia(all, 700);
        const media3 = parseKnobMedia(step3.split('~'));
        expect(bytes(step3)).to.be.at.most(700);
        expect(Array.from(media3.title)).to.have.length(KNOB_MEDIA_TITLE_MAX_CHARS);
        expect(Array.from(media3.artist).length).to.be.within(KNOB_MEDIA_ARTIST_MIN_CHARS, 79);
        expect(media3.artist.endsWith('.')).to.equal(false);

        // then the title, the artist stays at 20
        const step4 = fitKnobMedia(all, 560);
        const media4 = parseKnobMedia(step4.split('~'));
        expect(bytes(step4)).to.be.at.most(560);
        expect(Array.from(media4.artist)).to.have.length(KNOB_MEDIA_ARTIST_MIN_CHARS);
        expect(Array.from(media4.title).length).to.be.within(1, 119);

        // never: headline, navigation, the fields 59 to 62, the number of fields
        for (const payload of [whole, step3, step4, fitKnobMedia(all, 100)]) {
            const fields = payload.split('~');
            expect(fields.length - 1).to.equal(KNOB_MEDIA_FIELD_COUNT);
            expect(fields[1]).to.equal('Гостиная на первом этаже');
            expect(fields.slice(2, 14).join('~')).to.equal(nav);
            expect(fields.slice(59)).to.deep.equal(['c112-0a1b2c3d', '1', '4210', '3605']);
        }
        // what cannot fit stays too long, the send queue drops it
        expect(bytes(fitKnobMedia(all, 100))).to.be.above(100);
    });

    it('a title of 400 characters in the unfavorable case never leaves more than 1017 bytes', () => {
        const payload = fitKnobMedia(
            message({
                headline: 'Гостиная на первом этаже',
                title: 'Ж'.repeat(400),
                artist: 'Щ'.repeat(200),
                items: ITEMS.map(item =>
                    item.replace(/~([^~]*)~([^~]*)$/, '~Очень длинное название кнопки~Очень длинное значение'),
                ),
            }),
        );
        expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        expect(payload.split('~').length - 1).to.equal(KNOB_MEDIA_FIELD_COUNT);
    });
});

describe('lib/pages/media-knob - position', () => {
    it('counts the position of the state on by its age while it plays', () => {
        const now = 1_000_000;
        expect(
            knobMediaClock({ durationMs: 372_000, elapsedMs: 137_000, ts: now - 4000, playing: true }, now),
        ).to.deep.equal({ duration: 372, position: 141 });
        expect(
            knobMediaClock({ durationMs: 372_000, elapsedMs: 137_000, ts: now - 4000, playing: false }, now),
        ).to.deep.equal({ duration: 372, position: 137 });
        expect(
            knobMediaClock({ durationMs: 372_000, elapsedMs: 370_000, ts: now - 9000, playing: true }, now),
        ).to.deep.equal({ duration: 372, position: 372 });
        // a state older than the title says nothing about now
        expect(
            knobMediaClock({ durationMs: 372_000, elapsedMs: 10_000, ts: now - 900_000, playing: true }, now),
        ).to.deep.equal({ duration: 372, position: 10 });
        expect(knobMediaClock({ durationMs: 372_000, elapsedMs: 137_000, playing: true }, now)?.position).to.equal(137);
        for (const [durationMs, elapsedMs] of [
            [0, 0],
            [null, 5000],
            [372_000, null],
            [372_000, -1],
            [372_000, 400_000],
            [Number.NaN, 1],
        ]) {
            expect(knobMediaClock({ durationMs, elapsedMs, playing: true }, now)).to.equal(undefined);
        }
    });

    it('reads a position given as text', () => {
        expect(parseMediaTime('2:17')).to.equal(137_000);
        expect(parseMediaTime('1:01:40')).to.equal(3_700_000);
        expect(parseMediaTime(' 0:05 ')).to.equal(5000);
        for (const text of ['', '17', 'abc', '1:2', null, undefined]) {
            expect(parseMediaTime(text)).to.equal(null);
        }
    });

    it('playing: no news while the knob counts right, a jump of 2 s is one', () => {
        const position = new KnobMediaPosition();
        const start = { duration: 372, position: 137 };
        expect(position.times(start, true, 0)).to.deep.equal({ last: start, now: start, jumped: true });
        position.told(start, true, 0);
        // 10 s later the player is where the knob counts it: the times of the last message
        expect(position.times({ duration: 372, position: 147.4 }, true, 10_000).last).to.equal(start);
        expect(position.times({ duration: 372, position: 148.9 }, true, 10_000).jumped).to.equal(false);
        // sought forward and back
        const forward = { duration: 372, position: 149 };
        expect(position.times(forward, true, 10_000)).to.deep.equal({ last: forward, now: forward, jumped: true });
        expect(position.times({ duration: 372, position: 145 }, true, 10_000).jumped).to.equal(true);
        // a whole title without a message: the end is no jump
        expect(position.times({ duration: 372, position: 372 }, true, 300_000).jumped).to.equal(false);
    });

    it('paused: the position stands, starting again is news', () => {
        const position = new KnobMediaPosition();
        const at = { duration: 372, position: 137 };
        position.told(at, false, 0);
        expect(position.times({ duration: 372, position: 137 }, false, 60_000).jumped).to.equal(false);
        expect(position.times({ duration: 372, position: 139 }, false, 60_000).jumped).to.equal(true);
        expect(position.times({ duration: 372, position: 137 }, true, 60_000).jumped).to.equal(true);
    });

    it('another title, times that appear or vanish and a shown page are news', () => {
        const position = new KnobMediaPosition();
        position.told({ duration: 372, position: 137 }, true, 0);
        expect(position.times({ duration: 245, position: 137 }, true, 0).jumped).to.equal(true);
        expect(position.times(undefined, true, 0).jumped).to.equal(true);
        position.told(undefined, true, 0);
        expect(position.times(undefined, true, 50_000)).to.deep.equal({
            last: undefined,
            now: undefined,
            jumped: false,
        });
        expect(position.times({ duration: 245, position: 1 }, true, 50_000).jumped).to.equal(true);
        position.reset();
        expect(position.times(undefined, true, 50_000).jumped).to.equal(true);
    });
});

interface Sent {
    page: PageMedia;
    sent: string[];
    state: { elapsedMs: number; ts: number; durationMs: number; cover: string; coverLc: number };
    loads: string[];
    finishCover: (id: string) => void;
    send: (change?: Partial<pages.PageMediaMessage & { station: string }>) => Promise<void>;
}

/**
 * A media page of a knob without constructor: only what sendKnobMessage touches.
 *
 * @param model panel model
 * @returns the page and what it sent
 */
function makePage(model: string = 'knob'): Sent {
    const sent: string[] = [];
    const loads: string[] = [];
    const known = new Map<string, string>();
    let finish: ((id: string) => void) | undefined;
    const state = { elapsedMs: 137_000, ts: Date.now(), durationMs: 372_000, cover: '', coverLc: 1 };
    const item = {
        card: 'cardMedia',
        data: {
            duration: { getNumber: async (): Promise<number> => Promise.resolve(state.durationMs) },
            elapsed: {
                type: 'number',
                getNumber: async (): Promise<number> => Promise.resolve(state.elapsedMs),
                getState: async (): Promise<{ ts: number }> => Promise.resolve({ ts: state.ts }),
            },
            cover: {
                getState: async (): Promise<{ val: string; lc: number }> =>
                    Promise.resolve({ val: state.cover, lc: state.coverLc }),
            },
        },
    };
    const page = Object.create(PageMedia.prototype) as PageMedia;
    let last = '';
    Object.assign(page, {
        visibility: true,
        sleep: false,
        unload: false,
        knobPosition: new KnobMediaPosition(),
        basePanel: { info: { nspanel: { model } } },
        log: { debug: (): void => undefined },
        adapter: {
            setTimeout: (cb: () => void, ms: number) => setTimeout(cb, ms),
            clearTimeout: (timer: NodeJS.Timeout) => clearTimeout(timer),
            knobImages: {
                covers: {
                    known: (source: string): string | undefined => known.get(source),
                    load: async (source: string): Promise<string> => {
                        loads.push(source);
                        return new Promise<string>(resolve => {
                            finish = (id: string): void => {
                                known.set(source, id);
                                resolve(id);
                            };
                        });
                    },
                },
            },
        },
        isLastMessage: (payload: string): boolean => payload === last,
        sendToPanel: (payload: string): void => {
            last = payload;
            sent.push(payload);
        },
        update: async (): Promise<void> => Promise.resolve(),
    });
    const base: pages.PageMediaMessage & { station: string } = {
        event: 'entityUpd',
        headline: 'Wohnzimmer',
        navigation: NAV,
        id: 'media',
        name: 'Die unendlich lange Nacht am Rand der bekannten Welt (Live in Hamburg)',
        titelColor: '65535',
        artist: 'Kapelle Morgenrot',
        artistColor: '48631',
        volume: '35',
        iconplaypause: 'pause',
        onoffbuttonColor: '65535',
        shuffle_icon: 'shuffle-variant',
        logo: 'number~logo~x~2016~Seek~',
        options: ITEMS,
        station: '',
    };
    return {
        page,
        sent,
        state,
        loads,
        finishCover: (id: string): void => finish?.(id),
        send: async (change = {}): Promise<void> =>
            page['sendKnobMessage'](item as unknown as pages.cardMediaDataItems, { ...base, ...change }),
    };
}

describe('lib/pages/pageMedia - panel model knob', () => {
    it('sends 62 fields: texts whole, the logo empty, state and times as numbers', async () => {
        const { send, sent } = makePage();
        await send();
        expect(sent).to.have.length(1);
        const fields = sent[0].split('~');
        expect(fields.length - 1).to.equal(KNOB_MEDIA_FIELD_COUNT);
        expect(Buffer.byteLength(sent[0], 'utf8')).to.equal(372 - 'c112-9b1f04ce'.length);
        expect(parseKnobMedia(fields)).to.deep.include({
            title: 'Die unendlich lange Nacht am Rand der bekannten Welt (Live in Hamburg)',
            artist: 'Kapelle Morgenrot',
            cover: '',
            playing: true,
            duration: 372,
            position: 137,
            volume: 35,
        });
        expect(fields.slice(KNOB_MEDIA_FIELDS.logo, KNOB_MEDIA_FIELDS.items)).to.deep.equal(['', '', '', '', '', '']);
    });

    it('the position alone is no reason for a message, a jump is', async () => {
        const { send, sent, state } = makePage();
        await send();
        // the player reports on: 3 s later at 140 - where the knob counts it
        state.elapsedMs = 140_000;
        const real = Date.now;
        try {
            Date.now = (): number => real() + 3000;
            state.ts = Date.now();
            await send();
            expect(sent).to.have.length(1);
            // the volume changed: the message carries the position of now
            await send({ volume: '36' });
            expect(sent).to.have.length(2);
            expect(parseKnobMedia(sent[1].split('~'))).to.deep.include({ volume: 36, position: 140 });
            // sought to 3:20
            state.elapsedMs = 200_000;
            await send({ volume: '36' });
            expect(sent).to.have.length(3);
            expect(parseKnobMedia(sent[2].split('~')).position).to.equal(200);
            // and the same again: nothing
            await send({ volume: '36' });
            expect(sent).to.have.length(3);
        } finally {
            Date.now = real;
        }
    });

    it('pause: state 0, the position stands; radio: no times', async () => {
        const { send, sent } = makePage();
        await send();
        await send({ iconplaypause: 'play' });
        expect(sent).to.have.length(2);
        expect(parseKnobMedia(sent[1].split('~'))).to.deep.include({ playing: false, position: 137 });
        await send({ iconplaypause: 'play' });
        expect(sent).to.have.length(2);
        await send({ station: 'SWR3', artist: 'SWR3', name: 'Hitradio am Morgen' });
        const radio = sent[2].split('~');
        expect(radio.slice(59)).to.deep.equal(['', '1', '', '']);
        expect(parseKnobMedia(radio).artist).to.equal('SWR3');
    });

    it('a cover that is known goes out at once, one that loads holds the message back at most 500 ms', async function () {
        this.timeout(5000);
        const { send, sent, state, loads, finishCover } = makePage();
        state.cover = 'https://example.org/a.jpg';
        // arrives within the 500 ms: one message, with the cover
        const fast = send();
        await new Promise(resolve => setTimeout(resolve, 50));
        expect(sent).to.have.length(0);
        finishCover('c112-9b1f04ce');
        await fast;
        expect(sent).to.have.length(1);
        expect(parseKnobMedia(sent[0].split('~')).cover).to.equal('c112-9b1f04ce');
        // the next title: its cover takes longer - the message goes out without it
        state.cover = 'https://example.org/b.jpg';
        const started = Date.now();
        await send({ name: 'Nachtfahrt' });
        expect(Date.now() - started).to.be.within(450, 900);
        expect(sent).to.have.length(2);
        expect(parseKnobMedia(sent[1].split('~'))).to.deep.include({ title: 'Nachtfahrt', cover: '' });
        // asked again while it loads: no second request, no second wait
        await send({ name: 'Nachtfahrt' });
        expect(loads).to.deep.equal(['https://example.org/a.jpg', 'https://example.org/b.jpg']);
        expect(sent).to.have.length(2);
        // there it is
        finishCover('c112-77aa01c3');
        await send({ name: 'Nachtfahrt' });
        expect(sent).to.have.length(3);
        expect(parseKnobMedia(sent[2].split('~')).cover).to.equal('c112-77aa01c3');
        // back to the first title: known, at once
        state.cover = 'https://example.org/a.jpg';
        await send();
        expect(parseKnobMedia(sent[3].split('~')).cover).to.equal('c112-9b1f04ce');
    });

    it('a file that keeps its name is told apart by the time it was written', async () => {
        const { send, state, loads, finishCover } = makePage();
        state.cover = '/sonos.0/192_168_1_5/cover.png';
        state.coverLc = 1111;
        const first = send();
        await new Promise(resolve => setTimeout(resolve, 10));
        finishCover('c112-9b1f04ce');
        await first;
        state.coverLc = 2222;
        const second = send();
        await new Promise(resolve => setTimeout(resolve, 10));
        finishCover('c112-77aa01c3');
        await second;
        state.cover = '/sonos/coverImage/192_168_1_5.png?v=1a2b3c4d';
        const third = send();
        await new Promise(resolve => setTimeout(resolve, 10));
        finishCover('c112-0a1b2c3d');
        await third;
        expect(loads).to.deep.equal([
            '/sonos.0/192_168_1_5/cover.png#1111',
            '/sonos.0/192_168_1_5/cover.png#2222',
            '/sonos/coverImage/192_168_1_5.png?v=1a2b3c4d',
        ]);
    });

    it('a page that was left while the cover loaded sends nothing', async () => {
        const { page, send, sent, state, finishCover } = makePage();
        state.cover = 'https://example.org/a.jpg';
        const waiting = send();
        await new Promise(resolve => setTimeout(resolve, 10));
        Object.assign(page, { visibility: false });
        finishCover('c112-9b1f04ce');
        await waiting;
        expect(sent).to.deep.equal([]);
    });

    it('places with a selection list stay where they are, on a knob like on every panel', async () => {
        const types = ['text', 'input_sel', 'button', 'input_sel', 'number'];
        const placed = async (model: string): Promise<string[]> => {
            const { page } = makePage(model);
            Object.assign(page, {
                card: 'cardMedia',
                config: { card: 'cardMedia' },
                maxItems: 5,
                step: 0,
                pageItems: [],
                getEnabledPageItems: async (): Promise<unknown[]> =>
                    Promise.resolve(
                        types.map((type, n) => ({
                            dataItems: { type },
                            getPageItemPayload: async (): Promise<string> => Promise.resolve(`${type}~${n}~i~1~n~v`),
                        })),
                    ),
            });
            return (await page.getOptions([])).map(payload => payload.split('~')[0]);
        };
        expect(await placed('knob')).to.deep.equal(types);
        expect(await placed('eu')).to.deep.equal(types);
        expect(await placed('web-p')).to.deep.equal(types);
    });
});
