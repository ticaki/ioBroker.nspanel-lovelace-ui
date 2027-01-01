/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { crc32 } from 'node:zlib';
import react from '@vitejs/plugin-react';
import { type Connect, defineConfig, type Plugin } from 'vite';

/**
 * Writes `<meta name="nspanel-web-build" content="<id>">` into the built index.html. The id is a hash
 * of the names of all emitted files - they carry content hashes, so every changed build gets a new id,
 * also without a version change. The adapter reads it from www/index.html and sends it in `hello`,
 * the page compares it with its own and reloads once when they differ (bundle older than the adapter).
 */
function webBuildId(): Plugin {
    return {
        name: 'nspanel-web-build-id',
        apply: 'build',
        transformIndexHtml: {
            order: 'post',
            handler(_html, ctx) {
                if (!ctx.bundle) {
                    return undefined;
                }
                const names = Object.keys(ctx.bundle)
                    .filter(name => !name.endsWith('.html'))
                    .sort();
                const id = createHash('sha256').update(names.join('\n')).digest('hex').slice(0, 16);
                return [{ tag: 'meta', attrs: { name: 'nspanel-web-build', content: id }, injectTo: 'head' }];
            },
        },
    };
}

/**
 * A cover for the media page of the mock: a picture made of the 8 hex characters of its id - two colors, a sun and a
 * horizon. In the format of the knob pictures, 112 x 112 (src/lib/types/knob.ts KNOB_IMAGE_COVER).
 *
 * @param hash the 8 hex characters behind `c112-`
 * @returns the file
 */
function mockCover(hash: string): Buffer {
    const size = 112;
    const [a, b, c, d] = [0, 2, 4, 6].map(at => Number.parseInt(hash.slice(at, at + 2), 16));
    const hue = (h: number, light: number): number[] =>
        [0, 8, 4].map(n => {
            const k = (n + h / 30) % 12;
            return Math.round(
                255 * (light - 0.75 * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1))),
            );
        });
    const sky = hue((a / 255) * 360, 0.5);
    const ground = hue((a / 255) * 360 + 30 + (b % 60), 0.22);
    const sun = hue((a / 255) * 360 + 150 + (c % 60), 0.72);
    const file = Buffer.alloc(16 + size * size * 3);
    file.write('KIMG', 0, 'latin1');
    file.writeUInt8(1, 4);
    file.writeUInt8(1, 5);
    file.writeUInt16LE(size, 6);
    file.writeUInt16LE(size, 8);
    const horizon = 58 + (d % 24);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const far = Math.hypot(x - 30 - (b % 50), y - 34);
            const color = far < 17 ? sun : y > horizon + 5 * Math.sin((x + d) / 9) ? ground : sky;
            const shade = y > horizon ? 1 : 0.62 + (0.38 * y) / horizon;
            file.set(
                color.map(v => Math.round(v * shade)),
                16 + (y * size + x) * 3,
            );
        }
    }
    file.writeUInt32LE(crc32(file.subarray(16)), 12);
    return file;
}

/**
 * The dev server and `vite preview` answer `/knobimg/w-<name>-<hash>.rgb` like the adapter with the weather picture of
 * the package, so the mock of the `knob` shows one as well; `w197-<name>-<hash>.rgb` is the photo of the analog clock,
 * decoded like the adapter does. A cover of the media page (`c112-<hash>.rgb`) is a picture made of its id.
 */
/**
 * A weather photo of the package as the picture file the adapter makes of it (src/lib/tools/knob-photo.ts).
 *
 * @param name name of the photo
 * @returns header and RGB888, 197 x 197
 */
async function knobPhoto(name: string): Promise<Buffer> {
    const jpeg = await import('jpeg-js');
    const file = await readFile(new URL(`../templates/knob/197/${name}.jpg`, import.meta.url));
    const { data, width, height } = jpeg.decode(file, { useTArray: true, formatAsRGBA: false });
    const header = Buffer.alloc(16);
    header.write('KIMG', 0, 'latin1');
    header.writeUInt8(1, 4);
    header.writeUInt8(1, 5);
    header.writeUInt16LE(width, 6);
    header.writeUInt16LE(height, 8);
    header.writeUInt32LE(crc32(data), 12);
    return Buffer.concat([header, data]);
}

function knobPictures(): Plugin {
    const serve: Connect.NextHandleFunction = (req, res) => {
        const cover = /^\/c112-([0-9a-f]{8})\.rgb$/.exec(req.url ?? '');
        if (cover) {
            res.setHeader('Content-Type', 'application/octet-stream').end(mockCover(cover[1] ?? ''));
            return;
        }
        const match = /^\/w(197)?-([a-z-]+)-[0-9a-f]{8}\.rgb$/.exec(req.url ?? '');
        const name = match?.[2] ?? 'none';
        const picture = match?.[1]
            ? knobPhoto(name)
            : readFile(new URL(`../templates/knob/${name}.rgb`, import.meta.url));
        picture.then(
            data => res.setHeader('Content-Type', 'application/octet-stream').end(data),
            () => {
                res.statusCode = 404;
                res.end();
            },
        );
    };
    return {
        name: 'nspanel-knob-pictures',
        apply: 'serve',
        configureServer(server) {
            server.middlewares.use('/knobimg', serve);
        },
        configurePreviewServer(server) {
            server.middlewares.use('/knobimg', serve);
        },
    };
}

// The web panel is served by the adapter at http://<host>:<webPort>/<topic>,
// its assets at /assets/*. The dev server proxies the websocket to a running adapter.
export default defineConfig({
    plugins: [react(), webBuildId(), knobPictures()],
    base: '/',
    server: {
        port: 4174,
        // src/knob takes the constants of the protocol from the adapter (../src/lib/types/knob.ts)
        fs: { allow: ['..'] },
        proxy: {
            '/ws': {
                target: 'ws://localhost:8090',
                ws: true,
            },
        },
    },
    build: {
        target: 'chrome89',
        outDir: '../www',
        emptyOutDir: true,
        chunkSizeWarningLimit: 3000,
    },
    test: {
        include: ['src/**/*.test.ts'],
    },
});
