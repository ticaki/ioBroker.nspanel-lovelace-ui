import { expect } from 'chai';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Icons } from '../const/icon_mapping';
import { formatHMS } from '../const/tools';
import {
    cutKnobMediaText,
    isKnobCoverImageId,
    KNOB_IMAGE_COVER,
    KNOB_IMAGE_ID_PATTERN,
    KNOB_ITEM_FIELDS,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_MEDIA_ARTIST_MAX_CHARS,
    KNOB_MEDIA_FIELD_COUNT,
    KNOB_MEDIA_FIELD_COUNT_OLD,
    KNOB_MEDIA_FIELDS,
    KNOB_MEDIA_ICON_NAMES,
    KNOB_MEDIA_ICONS,
    KNOB_MEDIA_ITEMS,
    KNOB_MEDIA_TITLE_MAX_CHARS,
    KNOB_TEXTS,
    knobCoverImageId,
    knobImageFormatOfId,
    knobMediaExtension,
    knobMediaItemAction,
    knobMediaOptionKey,
    knobMediaOptions,
    knobMediaRing,
    knobMediaPositionAt,
    knobMediaTime,
    knobMediaTimes,
    parseKnobMedia,
} from './knob';

const EXAMPLES = path.join(__dirname, '../../../src-web/scripts/examples');

/**
 * The `entityUpd` of an example.
 *
 * @param name name of the example without `knob-`
 * @returns its fields, the command first
 */
function example(name: string): string[] {
    const line = fs
        .readFileSync(path.join(EXAMPLES, `knob-${name}.txt`), 'utf8')
        .split('\n')
        .find(l => l.startsWith('entityUpd~'));
    if (line === undefined) {
        throw new Error(`no entityUpd in ${name}`);
    }
    return line.split('~');
}

describe('lib/types/knob - media page', () => {
    it('fields: 59 to 62 behind the 58 of the NSPanel, five places of six fields', () => {
        expect(KNOB_MEDIA_FIELDS.items + KNOB_MEDIA_ITEMS * KNOB_ITEM_FIELDS).to.equal(KNOB_MEDIA_FIELDS.cover);
        expect(KNOB_MEDIA_FIELD_COUNT_OLD + 1).to.equal(KNOB_MEDIA_FIELDS.cover);
        expect(KNOB_MEDIA_FIELDS.position).to.equal(KNOB_MEDIA_FIELD_COUNT);
        expect(KNOB_MEDIA_FIELDS.logo + KNOB_ITEM_FIELDS).to.equal(KNOB_MEDIA_FIELDS.items);
    });

    it('texts 17 to 23 stand behind the old ones, text 24 of the lists behind them', () => {
        expect(KNOB_TEXTS.slice(16, 24)).to.deep.equal([
            'noTitle',
            'volume',
            'previous',
            'next',
            'pause',
            'play',
            'shuffle',
            'noEntries',
        ]);
        expect(KNOB_TEXTS[1]).to.equal('off');
    });

    it('icons are the characters of icon_mapping', () => {
        for (const [key, glyph] of Object.entries(KNOB_MEDIA_ICONS)) {
            const name = Object.entries(KNOB_MEDIA_ICON_NAMES).find(([k]) => k === key)?.[1] ?? '';
            expect(Icons.GetIcon(name), key).to.equal(glyph);
        }
    });

    it('cover: 112 x 112 in the format of the other pictures, id c112-<8 hex>', () => {
        expect(KNOB_IMAGE_COVER.fileBytes).to.equal(16 + 112 * 112 * 3);
        expect(KNOB_IMAGE_COVER.fileBytes).to.equal(37_648);
        expect(knobCoverImageId('9b1f04ce')).to.equal('c112-9b1f04ce');
        expect(KNOB_IMAGE_ID_PATTERN.test(knobCoverImageId('9b1f04ce'))).to.equal(true);
        expect(isKnobCoverImageId('c112-9b1f04ce')).to.equal(true);
        for (const id of ['c112-9b1f04c', 'c112-9B1F04CE', 'u-9b1f04ce', 'c113-9b1f04ce', '', 7, undefined]) {
            expect(isKnobCoverImageId(id), String(id)).to.equal(false);
        }
        expect(knobImageFormatOfId('c112-9b1f04ce')).to.equal(KNOB_IMAGE_COVER);
        expect(knobImageFormatOfId('u197-9b1f04ce')?.width).to.equal(197);
        expect(knobImageFormatOfId('w-sonnig-9b1f04ce')?.width).to.equal(148);
        expect(knobImageFormatOfId('none')).to.equal(undefined);
    });

    it('builds the fields 59 to 62: times only as a valid pair', () => {
        expect(
            knobMediaExtension({ cover: 'c112-9b1f04ce', playing: true, duration: 372, position: 137 }),
        ).to.deep.equal(['c112-9b1f04ce', '1', '372', '137']);
        expect(knobMediaExtension({ cover: 'nonsense', playing: false, duration: 372.9, position: 0.4 })).to.deep.equal(
            ['', '0', '372', '0'],
        );
        for (const [duration, position] of [
            [0, 0],
            [100, 101],
            [undefined, 5],
            [100, undefined],
            [Number.NaN, 5],
            [100, -1],
            [null, null],
        ]) {
            expect(knobMediaExtension({ playing: true, duration, position })).to.deep.equal(['', '1', '', '']);
        }
        expect(knobMediaTimes(100, 100)).to.deep.equal({ duration: 100, position: 100 });
    });

    it('reads the example of a playing title', () => {
        const fields = example('cardMedia');
        expect(fields.length - 1).to.equal(KNOB_MEDIA_FIELD_COUNT);
        const media = parseKnobMedia(fields);
        expect(media).to.deep.include({
            id: 'media',
            title: 'Die unendlich lange Nacht am Rand der bekannten Welt (Live in Hamburg)',
            artist: 'Kapelle Morgenrot',
            volume: 35,
            playIcon: KNOB_MEDIA_ICONS.pause,
            power: true,
            shuffle: true,
            cover: 'c112-9b1f04ce',
            playing: true,
            duration: 372,
            position: 137,
        });
        expect(media.items.map(i => `${i.slot} ${i.type} ${i.action}`)).to.deep.equal([
            '0 text button',
            '1 text button',
            '2 number popupSlider',
            '3 button button',
            '4 timer popupTimer',
        ]);
        expect(fields.slice(KNOB_MEDIA_FIELDS.logo, KNOB_MEDIA_FIELDS.items)).to.deep.equal(['', '', '', '', '', '']);
    });

    it('reads pause, radio and the empty page', () => {
        const pause = parseKnobMedia(example('cardMedia-pause'));
        expect(pause).to.deep.include({ playing: false, shuffle: false, position: 61, duration: 245 });
        expect(pause.shuffleIcon).to.equal(KNOB_MEDIA_ICONS.shuffleOff);
        const radio = parseKnobMedia(example('cardMedia-radio'));
        expect(radio).to.deep.include({ playing: true, artist: 'SWR3', shuffleIcon: '', cover: 'c112-77aa01c3' });
        expect(radio.duration).to.equal(undefined);
        expect(radio.position).to.equal(undefined);
        expect(radio.items).to.have.length(3);
        const empty = parseKnobMedia(example('cardMedia-empty'));
        expect(empty).to.deep.include({ title: '', power: false, shuffleIcon: '', cover: '', playing: false });
        expect(empty.volume).to.equal(undefined);
        expect(empty.items).to.deep.equal([]);
    });

    it('the examples have the sizes of the document', () => {
        const bytes = (name: string): number => Buffer.byteLength(example(name).join('~'), 'utf8');
        expect(bytes('cardMedia')).to.equal(372);
        expect(bytes('cardMedia-radio')).to.equal(250);
        expect(bytes('cardMedia-empty')).to.equal(148);
        expect(bytes('cardMedia-cyrillic')).to.be.within(780, KNOB_MAX_PAYLOAD_BYTES);
        const cyrillic = parseKnobMedia(example('cardMedia-cyrillic'));
        expect(Array.from(cyrillic.title)).to.have.length(KNOB_MEDIA_TITLE_MAX_CHARS);
        expect(Array.from(cyrillic.artist).length).to.be.at.most(KNOB_MEDIA_ARTIST_MAX_CHARS);
    });

    it('a message of an older adapter (58 fields): no cover, no times, the state from the icon', () => {
        const fields = example('cardMedia-old');
        expect(fields.length - 1).to.equal(KNOB_MEDIA_FIELD_COUNT_OLD);
        const media = parseKnobMedia(fields);
        expect(media).to.deep.include({ cover: '', playing: true });
        expect(media.duration).to.equal(undefined);
        expect(media.items.map(i => i.slot)).to.deep.equal([0, 1, 2, 3, 4]);
        expect(parseKnobMedia(fields.with(KNOB_MEDIA_FIELDS.playIcon, KNOB_MEDIA_ICONS.play)).playing).to.equal(false);
    });

    it('nonsense in the new fields is no cover and no time', () => {
        const fields = example('cardMedia');
        const media = parseKnobMedia(
            fields
                .with(KNOB_MEDIA_FIELDS.cover, '../etc')
                .with(KNOB_MEDIA_FIELDS.duration, 'abc')
                .with(KNOB_MEDIA_FIELDS.state, '')
                .with(KNOB_MEDIA_FIELDS.volume, '101'),
        );
        expect(media).to.deep.include({ cover: '', playing: false });
        expect(media.duration).to.equal(undefined);
        expect(media.position).to.equal(undefined);
        expect(media.volume).to.equal(undefined);
        expect(parseKnobMedia(fields.with(KNOB_MEDIA_FIELDS.position, '373')).duration).to.equal(undefined);
        expect(parseKnobMedia([]).items).to.deep.equal([]);
    });

    it('places: what a click does, a selection list opens its popup', () => {
        for (const type of ['button', 'switch', 'text', 'light', 'light2', 'fan']) {
            expect(knobMediaItemAction(type), type).to.equal('button');
        }
        expect(knobMediaItemAction('number')).to.equal('popupSlider');
        expect(knobMediaItemAction('timer')).to.equal('popupTimer');
        expect(knobMediaItemAction('shutter')).to.equal('popupShutter');
        expect(knobMediaItemAction('shutter2')).to.equal('popupShutter2');
        expect(knobMediaItemAction('input_sel')).to.equal('popupInSel');
        for (const type of ['', 'delete', 'nonsense']) {
            expect(knobMediaItemAction(type), type).to.equal(undefined);
        }
    });

    it('options: pause first, previous last, the volume only with "select at once"', () => {
        const kinds = (name: string, mode: 'focus' | 'direct'): string =>
            knobMediaOptions(parseKnobMedia(example(name)), mode)
                .map(o => (o.kind === 'item' ? `item${o.item.slot}` : o.kind))
                .join(' ');
        expect(kinds('cardMedia', 'focus')).to.equal('pause next item0 item1 item2 item3 item4 off shuffle previous');
        expect(kinds('cardMedia', 'direct')).to.equal(
            'pause next volume item0 item1 item2 item3 item4 off shuffle previous',
        );
        expect(kinds('cardMedia-radio', 'focus')).to.equal('pause next item0 item1 item2 off previous');
        expect(kinds('cardMedia-empty', 'focus')).to.equal('pause next previous');
        // without a volume there is nothing to set
        expect(kinds('cardMedia-empty', 'direct')).to.equal('pause next previous');
        expect(kinds('cardMedia-old', 'focus')).to.equal(
            'pause next item0 item1 item2 item3 item4 off shuffle previous',
        );
    });

    it('the ring counts to the left: a step to the right brings previous up, next is the last place', () => {
        const ring = (name: string, mode: 'focus' | 'direct'): string =>
            knobMediaRing(parseKnobMedia(example(name)), mode)
                .map(knobMediaOptionKey)
                .join(' ');
        expect(ring('cardMedia', 'focus')).to.equal('pause previous shuffle off item4 item3 item2 item1 item0 next');
        expect(ring('cardMedia', 'direct')).to.equal(
            'pause previous shuffle off item4 item3 item2 item1 item0 volume next',
        );
        expect(ring('cardMedia-empty', 'focus')).to.equal('pause previous next');
    });

    it('the position counts on while it plays and stops at the end', () => {
        expect(knobMediaPositionAt(137, 372, true, 0)).to.equal(137);
        expect(knobMediaPositionAt(137, 372, true, 10_500)).to.equal(147.5);
        expect(knobMediaPositionAt(137, 372, false, 10_500)).to.equal(137);
        expect(knobMediaPositionAt(370, 372, true, 60_000)).to.equal(372);
        expect(knobMediaPositionAt(137, 372, true, -500)).to.equal(137);
    });

    it('times as text like formatHMS of the adapter', () => {
        for (const seconds of [0, 5, 59, 60, 137, 372, 3599, 3600, 3605, 4210, 36_000, 93_784]) {
            expect(knobMediaTime(seconds), String(seconds)).to.equal(formatHMS(seconds * 1000));
        }
        expect(knobMediaTime(137.9)).to.equal('2:17');
        expect(knobMediaTime(Number.NaN)).to.equal('0:00');
        expect(knobMediaTime(-3)).to.equal('0:00');
    });

    it('cuts at a character and without dots', () => {
        expect(cutKnobMediaText('abcdef', 6)).to.equal('abcdef');
        expect(cutKnobMediaText('abcdef', 3)).to.equal('abc');
        expect(cutKnobMediaText('ab cdef', 3)).to.equal('ab');
        expect(cutKnobMediaText('a😀b😀c', 3)).to.equal('a😀b');
        expect(cutKnobMediaText('Привет', 2)).to.equal('Пр');
        expect(cutKnobMediaText('abc', 0)).to.equal('');
    });
});
