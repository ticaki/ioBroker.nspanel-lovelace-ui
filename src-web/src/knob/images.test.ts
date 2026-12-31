import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KNOB_IMAGE, KNOB_WEATHER_IMAGES } from '../../../src/lib/types/knob';
import { crc32, decodeKnobImage, KnobImages, knobImageUrl, weatherImageOf } from './images';

function file(): ArrayBuffer {
    const buffer = new ArrayBuffer(KNOB_IMAGE.fileBytes);
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    bytes.set(new TextEncoder().encode(KNOB_IMAGE.magic));
    bytes.set([KNOB_IMAGE.version, KNOB_IMAGE.format], 4);
    view.setUint16(6, KNOB_IMAGE.width, true);
    view.setUint16(8, KNOB_IMAGE.height, true);
    bytes.set([1, 2, 3, 4, 5, 6], KNOB_IMAGE.headerBytes);
    view.setUint32(12, crc32(bytes.subarray(KNOB_IMAGE.headerBytes)), true);
    return buffer;
}

const WEATHER = new Uint8ClampedArray([7]);

function images(answers: ({ status: number; body?: ArrayBuffer } | 'down')[]): {
    images: KnobImages;
    urls: string[];
    changed: () => number;
} {
    const urls: string[] = [];
    let changes = 0;
    const loader = new KnobImages({
        onChange: () => changes++,
        loadWeather: () => Promise.resolve(WEATHER),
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
    return { images: loader, urls, changed: () => changes };
}

describe('pictures of the knob', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('knows the checksum of zlib', () => {
        expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcb_f4_39_26);
    });

    it('reads a file and drops a damaged one', () => {
        const good = decodeKnobImage(file());
        expect([...(good?.subarray(0, 8) ?? [])]).toEqual([1, 2, 3, 255, 4, 5, 6, 255]);
        for (const at of [0, 4, 5, 6, 8, 20]) {
            const bad = file();
            new Uint8Array(bad)[at] = 99;
            expect(decodeKnobImage(bad), `byte ${at}`).toBeUndefined();
        }
        expect(decodeKnobImage(file().slice(1))).toBeUndefined();
    });

    it('asks only the own server', () => {
        expect(knobImageUrl('/knobimg/', 'w-regen-00000000')).toBe('/knobimg/w-regen-00000000.rgb');
        expect(knobImageUrl('http://192.168.1.7:8091/3f/', 'u-1a2b3c4d')).toBeUndefined();
        expect(knobImageUrl('//example.com/', 'u-1a2b3c4d')).toBeUndefined();
        expect(knobImageUrl('/knobimg/', '')).toBeUndefined();
        expect(weatherImageOf('w-klare-nacht-9b1f04ce')).toBe('klare-nacht');
        expect(weatherImageOf('u-1a2b3c4d')).toBeUndefined();
        expect(weatherImageOf('w-unbekannt-9b1f04ce')).toBeUndefined();
    });

    it('has a drawing for every weather picture', () => {
        const drawings = Object.keys(import.meta.glob('./weather/*.svg')).map(p => p.slice(10, -4));
        expect(drawings.sort()).toEqual([...KNOB_WEATHER_IMAGES].sort());
    });

    it('takes the picture of the adapter and asks once', async () => {
        const t = images([{ status: 200, body: file() }]);
        t.images.want('/knobimg/', 'u-1a2b3c4d');
        t.images.want('/knobimg/', 'u-1a2b3c4d');
        await vi.advanceTimersByTimeAsync(10_000);
        expect(t.urls).toEqual(['/knobimg/u-1a2b3c4d.rgb']);
        expect(t.images.picture?.[0]).toBe(1);
        expect(t.changed()).toBe(1);
        t.images.want('/knobimg/', '');
        expect(t.images.picture).toBeUndefined();
        expect(t.changed()).toBe(2);
    });

    it('missing on the server: weather picture of the bundle, not asked again', async () => {
        const t = images([{ status: 404 }]);
        t.images.want('/knobimg/', 'w-regen-9b1f04ce');
        await vi.advanceTimersByTimeAsync(600_000);
        expect(t.urls).toHaveLength(1);
        expect(t.images.picture).toBe(WEATHER);
    });

    it('server away: tried again after 5 s, 30 s and every 5 min', async () => {
        const t = images(['down', 'down', 'down', 'down', { status: 200, body: file() }]);
        t.images.want('/knobimg/', 'u-1a2b3c4d');
        const asked: number[] = [];
        for (const wait of [0, 4999, 2, 29_998, 2, 299_998, 2, 300_002]) {
            await vi.advanceTimersByTimeAsync(wait);
            asked.push(t.urls.length);
        }
        expect(asked).toEqual([1, 1, 2, 2, 3, 3, 4, 5]);
        expect(t.images.picture?.[0]).toBe(1);
        t.images.stop();
    });

    it('drops an answer for a picture that is not wanted any more', async () => {
        const t = images([{ status: 200, body: file() }, { status: 404 }]);
        t.images.want('/knobimg/', 'u-1a2b3c4d');
        t.images.want('/knobimg/', 'u-ffffffff');
        await vi.advanceTimersByTimeAsync(100);
        expect(t.images.picture).toBeUndefined();
        expect(t.changed()).toBe(0);
    });
});
