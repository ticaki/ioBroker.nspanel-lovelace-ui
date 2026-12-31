/**
 * Pictures in the middle of the screensaver of a NSKnob: the weather pictures of the adapter (`templates/knob`) and the
 * pictures the admin stored in the files of the instance (`knob/<id>.rgb`). The knob loads them over plain HTTP from a
 * port of its own, the browser twin over the web panel server ({@link KnobImageServer.getFile}).
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    isKnobImageSetting,
    KNOB_IMAGE,
    KNOB_IMAGE_EXTENSION,
    KNOB_IMAGE_HEADER,
    KNOB_IMAGE_ID_PATTERN,
    KNOB_WEATHER_IMAGES,
    type KnobWeatherImage,
} from '../types/knob';
import { isUsableServerIp } from './tft-server';
import { registerUsedResource } from './used-resources';

/** Folder of the own pictures in the files of the instance */
export const KNOB_IMAGE_FOLDER = 'knob';
/** Characters of the HMAC that are the path of the pictures */
const KEY_LENGTH = 16;

/** Settings of the server */
export interface KnobImageServerOptions {
    /** directory with the weather pictures `<name>.rgb` */
    templatePath: string;
    /** secret of the ioBroker system, the path of the pictures is made from it */
    secret: string;
    /** `native.knobHost`: address the knobs reach the adapter on */
    host?: string;
    /** `native.internalServerIp` */
    serverIp?: string;
}

/**
 * Whether a file is a picture the knob takes: size and header.
 *
 * @param data content of the file
 * @returns true for a picture
 */
export function isKnobImageFile(data: Buffer): boolean {
    return (
        data.length === KNOB_IMAGE.fileBytes &&
        data.toString('latin1', 0, KNOB_IMAGE.magic.length) === KNOB_IMAGE.magic &&
        data.readUInt8(KNOB_IMAGE_HEADER.version) === KNOB_IMAGE.version &&
        data.readUInt8(KNOB_IMAGE_HEADER.format) === KNOB_IMAGE.format &&
        data.readUInt16LE(KNOB_IMAGE_HEADER.width) === KNOB_IMAGE.width &&
        data.readUInt16LE(KNOB_IMAGE_HEADER.height) === KNOB_IMAGE.height
    );
}

/** The part of `os.networkInterfaces()` used here */
type Interfaces = Record<string, { address: string; netmask: string; family: string; internal: boolean }[] | undefined>;

/**
 * Address of this host in the network of a device.
 *
 * @param deviceIp ip of the device
 * @param interfaces network interfaces of the host
 * @returns the address, undefined when no interface is in this network
 */
export function ownAddressFor(
    deviceIp: string | undefined,
    interfaces: Interfaces = os.networkInterfaces(),
): string | undefined {
    if (!isUsableServerIp(deviceIp)) {
        return undefined;
    }
    const toNumber = (ip: string): number => ip.split('.').reduce((sum, part) => sum * 256 + Number(part), 0);
    const network = (ip: string, netmask: string): number => (toNumber(ip) & toNumber(netmask)) >>> 0;
    for (const addresses of Object.values(interfaces)) {
        for (const { address, netmask, family, internal } of addresses ?? []) {
            if (family === 'IPv4' && !internal && network(address, netmask) === network(deviceIp, netmask)) {
                return address;
            }
        }
    }
    return undefined;
}

/**
 * Answers a request with a picture. Its id is made from the content, so it can be kept forever.
 *
 * @param req the request
 * @param res the response
 * @param image the picture
 */
export function sendKnobImage(req: http.IncomingMessage, res: http.ServerResponse, image: Buffer): void {
    res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': image.length,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : image);
}

export class KnobImageServer {
    private readonly adapter: ioBroker.Adapter;
    private readonly options: KnobImageServerOptions;
    /** path in front of every picture, only who knows it gets one */
    private readonly key: string;
    /** id -> weather picture */
    private readonly weather = new Map<string, Buffer>();
    private readonly weatherIds = new Map<KnobWeatherImage, string>();
    private server: http.Server | undefined;
    private port = 0;

    /**
     * @param adapter the adapter instance
     * @param options settings
     */
    constructor(adapter: ioBroker.Adapter, options: KnobImageServerOptions) {
        this.adapter = adapter;
        this.options = options;
        this.key = createHmac('sha256', options.secret).update('knob-images').digest('hex').slice(0, KEY_LENGTH);
        for (const name of KNOB_WEATHER_IMAGES) {
            try {
                const data = fs.readFileSync(path.join(options.templatePath, `${name}${KNOB_IMAGE_EXTENSION}`));
                if (!isKnobImageFile(data)) {
                    throw new Error('no picture for the knob');
                }
                const id = `w-${name}-${createHash('sha256').update(data).digest('hex').slice(0, 8)}`;
                this.weather.set(id, data);
                this.weatherIds.set(name, id);
            } catch (e) {
                adapter.log.warn(`NSKnob: weather picture ${name} cannot be read: ${String(e)}`);
            }
        }
    }

    /**
     * @param name name of a weather picture
     * @returns its id, undefined if the picture is missing
     */
    weatherImageId(name: KnobWeatherImage): string | undefined {
        return this.weatherIds.get(name);
    }

    /**
     * A picture by the last part of its address.
     *
     * @param name `<id>.rgb`
     * @returns the picture, undefined for anything else
     */
    async getFile(name: string): Promise<Buffer | undefined> {
        if (!name.endsWith(KNOB_IMAGE_EXTENSION)) {
            return undefined;
        }
        const id = name.slice(0, -KNOB_IMAGE_EXTENSION.length);
        if (!KNOB_IMAGE_ID_PATTERN.test(id)) {
            return undefined;
        }
        const weather = this.weather.get(id);
        if (weather || id === 'none' || !isKnobImageSetting(id)) {
            return weather;
        }
        try {
            const { file } = await this.adapter.readFileAsync(
                this.adapter.namespace,
                `${KNOB_IMAGE_FOLDER}/${id}${KNOB_IMAGE_EXTENSION}`,
            );
            return Buffer.isBuffer(file) && isKnobImageFile(file) ? file : undefined;
        } catch {
            return undefined;
        }
    }

    /**
     * Starts the server for the devices. Without it the knobs work without pictures.
     *
     * @param port the port
     * @returns true if the server is up
     */
    async start(port: number): Promise<boolean> {
        if (this.server) {
            return true;
        }
        const server = http.createServer((req, res) => {
            void this.onRequest(req, res);
        });
        try {
            await new Promise<void>((resolve, reject) => {
                server.once('error', reject);
                server.listen(port, () => {
                    server.off('error', reject);
                    resolve();
                });
            });
        } catch (e) {
            this.adapter.log.error(
                `NSKnob: the pictures cannot be served on port ${port}: ${String(e)} - the knobs show none. Choose another port in the instance settings.`,
            );
            return false;
        }
        server.on('error', e => this.adapter.log.error(`NSKnob: picture server: ${e.message}`));
        this.server = server;
        const address = server.address();
        this.port = address && typeof address === 'object' ? address.port : port;
        void registerUsedResource(this.adapter, 'tcpPort', { port: this.port });
        this.adapter.log.info(`NSKnob: pictures available on port ${this.port}`);
        return true;
    }

    /**
     * Start of the address a device loads its pictures from.
     *
     * @param deviceIp ip of the device
     * @returns the address with a slash at the end, '' without server or without a usable address of this host
     */
    baseUrl(deviceIp: string | undefined): string {
        if (!this.server) {
            return '';
        }
        const own = ownAddressFor(deviceIp);
        const ip = [this.options.host?.trim(), this.options.serverIp?.trim(), own].find(isUsableServerIp);
        if (!ip) {
            this.adapter.log.warn(
                `NSKnob ${deviceIp ?? ''}: no address of the ioBroker is known in its network - it shows no pictures. Set the address in the instance settings.`,
            );
            return '';
        }
        return `http://${ip}:${this.port}/${this.key}/`;
    }

    private async onRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
        try {
            const [, key = '', name = '', ...rest] = (req.url ?? '').split('?', 1)[0].split('/');
            const given = Buffer.from(key);
            const expected = Buffer.from(this.key);
            const allowed =
                (req.method === 'GET' || req.method === 'HEAD') &&
                rest.length === 0 &&
                given.length === expected.length &&
                timingSafeEqual(given, expected);
            const image = allowed ? await this.getFile(name) : undefined;
            if (image) {
                sendKnobImage(req, res, image);
                return;
            }
        } catch (e) {
            this.adapter.log.debug(`NSKnob: picture request failed: ${String(e)}`);
        }
        if (!res.headersSent) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        }
        res.end();
    }

    /** Stops the server */
    async stop(): Promise<void> {
        const server = this.server;
        this.server = undefined;
        if (server) {
            await new Promise<void>(resolve => {
                server.close(() => resolve());
                server.closeAllConnections();
            });
        }
    }
}
