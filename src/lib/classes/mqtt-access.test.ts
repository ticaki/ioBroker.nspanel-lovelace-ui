import { expect } from 'chai';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { AddressInfo } from 'node:net';
import { connect as connectTcp, createServer } from 'node:net';
import { Duplex } from 'node:stream';
import * as tls from 'node:tls';
import mqtt, { type IClientOptions, type MqttClient } from 'mqtt';
import * as mqttPacket from 'mqtt-packet';
import * as forge from 'node-forge';
import { MQTTServerClass } from './mqtt';
import {
    MQTT_ACCESS_UNLOCK_MS,
    MqttAccess,
    MqttAccessGate,
    MqttGuestStore,
    guestMayPublish,
    guestMaySubscribe,
    hostAddresses,
    isAdminSender,
    parseGuestName,
} from './mqtt-access';

type FakeTimer = { cb: () => void; ms: number };

function fakeAdapter(): any {
    const objects = new Map<string, any>();
    const timers = new Set<FakeTimer>();
    const logs: string[] = [];
    const log = (m: string): void => void logs.push(m);
    return {
        objects,
        timers,
        logs,
        failWrites: false,
        config: {},
        log: { silly: log, debug: log, info: log, warn: log, error: log },
        getObjectAsync: async (id: string) => objects.get(id),
        async setObjectAsync(id: string, obj: any) {
            await new Promise(resolve => setImmediate(resolve));
            if (this.failWrites) {
                throw new Error('db down');
            }
            objects.set(id, JSON.parse(JSON.stringify(obj)));
        },
        setTimeout: (cb: () => void, ms: number) => {
            const t = { cb, ms };
            timers.add(t);
            return t;
        },
        clearTimeout: (t: FakeTimer) => void timers.delete(t),
        setInterval: () => ({}),
        clearInterval: () => undefined,
    };
}

function access(adapter: any, over: Record<string, unknown> = {}): { access: MqttAccess; disconnected: string[] } {
    const disconnected: string[] = [];
    return {
        disconnected,
        access: new MqttAccess({
            adapter,
            isBrokerActive: () => true,
            hasBlePanel: () => false,
            disconnectGuest: name => void disconnected.push(name),
            mainUsername: 'main',
            port: 1883,
            addresses: () => ['192.168.1.5', '10.0.0.5'],
            ...over,
        }),
    };
}

describe('isAdminSender', () => {
    it('accepts admin instances only', () => {
        expect(isAdminSender('system.adapter.admin.0')).to.equal(true);
        expect(isAdminSender('system.adapter.admin.12')).to.equal(true);
        for (const from of ['system.adapter.javascript.0', 'system.adapter.admin', 'x.system.adapter.admin.0', '']) {
            expect(isAdminSender(from), from).to.equal(false);
        }
    });
});

describe('lib/classes/mqtt-access - rules', () => {
    it('checks the name', () => {
        expect(parseGuestName(' espresense.0 ', 'main')).to.equal('espresense.0');
        expect(parseGuestName('__proto__', 'main')).to.equal('__proto__');
        expect(parseGuestName('a'.repeat(64), 'main')).to.have.length(64);
        for (const bad of [
            '',
            '  ',
            'a'.repeat(65),
            'a b',
            'a/b',
            'ä',
            'a\nb',
            'main',
            ' main ',
            5,
            null,
            undefined,
            {},
        ]) {
            expect(parseGuestName(bad, 'main'), JSON.stringify(bad)).to.equal(undefined);
        }
    });

    it('publishing only below nlui-ble/', () => {
        expect(guestMayPublish('nlui-ble/a')).to.equal(true);
        expect(guestMayPublish('nlui-ble/a/b')).to.equal(true);
        for (const bad of [
            'nlui-ble',
            'nlui-ble/',
            'nlui-ble-fremd/x',
            'nlui-ble/+',
            'nlui-ble/#',
            '/nlui-ble/x',
            '$SYS/x',
            'nspanel/p/tele/LWT',
        ]) {
            expect(guestMayPublish(bad), bad).to.equal(false);
        }
    });

    it('subscribing below nlui-ble/ and the exact LWT topic of a panel', () => {
        for (const good of [
            'nlui-ble/#',
            'nlui-ble/+/info',
            'nlui-ble/a',
            'nspanel/ns_panel5/tele/LWT',
            'p/tele/LWT',
        ]) {
            expect(guestMaySubscribe(good), good).to.equal(true);
        }
        for (const bad of [
            '#',
            '+/x',
            '+/#',
            'nlui-ble/',
            'nlui-ble-fremd/x',
            '$SYS/#',
            '$share/g/nlui-ble/#',
            '$share/g/p/tele/LWT',
            '$SYS/tele/LWT',
            '+/tele/LWT',
            'nspanel/+/tele/LWT',
            '#/tele/LWT',
            'nspanel/p/tele/LWT/x',
            'nspanel/p/tele/xLWT',
            'nspanel/p/tele/#',
        ]) {
            expect(guestMaySubscribe(bad), bad).to.equal(false);
        }
    });

    it('lists the external IPv4 addresses, the selected one first', () => {
        const ip = (address: string, family: 'IPv4' | 'IPv6', internal: boolean): any => ({
            address,
            family,
            internal,
        });
        const interfaces = {
            lo: [ip('127.0.0.1', 'IPv4', true)],
            eth0: [ip('192.168.1.5', 'IPv4', false), ip('fe80::1', 'IPv6', false)],
            eth1: [ip('10.0.0.5', 'IPv4', false)],
        };
        expect(hostAddresses('', interfaces)).to.deep.equal(['192.168.1.5', '10.0.0.5']);
        expect(hostAddresses('10.0.0.5', interfaces)).to.deep.equal(['10.0.0.5', '192.168.1.5']);
        expect(hostAddresses('127.0.0.1', interfaces)).to.deep.equal(['192.168.1.5', '10.0.0.5']);
        expect(hostAddresses('1.2.3.4', interfaces)).to.deep.equal(['192.168.1.5', '10.0.0.5']);
        expect(hostAddresses('', { lo: interfaces.lo })).to.deep.equal([]);
    });
});

describe('lib/classes/mqtt-access - gate', () => {
    const realNow = Date.now;
    let now = 1_000_000;
    beforeEach(() => {
        now = 1_000_000;
        Date.now = () => now;
    });
    afterEach(() => {
        Date.now = realNow;
    });

    it('is closed, opens for 3 minutes and allows one request', () => {
        const adapter = fakeAdapter();
        const gate = new MqttAccessGate(adapter);
        expect(gate.consume()).to.equal(undefined);
        gate.open();
        expect(gate.remainingMs).to.equal(MQTT_ACCESS_UNLOCK_MS);
        now += 1000;
        expect(gate.consume()).to.equal(1_000_000 + MQTT_ACCESS_UNLOCK_MS);
        expect(gate.consume()).to.equal(undefined);
        expect(adapter.timers.size).to.equal(0);
    });

    it('expires', () => {
        const adapter = fakeAdapter();
        const gate = new MqttAccessGate(adapter);
        gate.open();
        now += MQTT_ACCESS_UNLOCK_MS;
        expect(gate.remainingMs).to.equal(0);
        expect(gate.consume()).to.equal(undefined);
    });

    it('gives a permission back only within its time and never shortens a newer one', () => {
        const gate = new MqttAccessGate(fakeAdapter());
        gate.open();
        const first = gate.consume() ?? 0;
        now += 60_000;
        gate.restore(first);
        expect(gate.remainingMs).to.equal(MQTT_ACCESS_UNLOCK_MS - 60_000);
        gate.open();
        gate.restore(first);
        expect(gate.remainingMs).to.equal(MQTT_ACCESS_UNLOCK_MS);
        gate.close();
        now += MQTT_ACCESS_UNLOCK_MS;
        gate.restore(first);
        expect(gate.remainingMs).to.equal(0);
    });
});

describe('lib/classes/mqtt-access - store', () => {
    it('stores only salt and hash and checks the password after a restart', async () => {
        const adapter = fakeAdapter();
        const password = await new MqttGuestStore(adapter).create('__proto__');
        expect(Buffer.from(password, 'base64url')).to.have.length(32);
        expect(JSON.stringify([...adapter.objects])).to.not.contain(password);
        const store = new MqttGuestStore(adapter);
        expect(await store.verify('__proto__', Buffer.from(password))).to.equal(true);
        expect(await store.verify('__proto__', Buffer.from(`${password}x`))).to.equal(false);
        expect(await store.verify('constructor', Buffer.from(password))).to.equal(false);
        expect(Object.keys(store.summaries()[0])).to.have.members(['name', 'createdAt']);
    });

    it('a new password replaces the old one, also while the old one is checked', async () => {
        const store = new MqttGuestStore(fakeAdapter());
        const old = await store.create('a');
        const next = await store.create('a');
        expect(await store.verify('a', Buffer.from(old))).to.equal(false);
        expect(await store.verify('a', Buffer.from(next))).to.equal(true);
        const check = store.verify('a', Buffer.from(next));
        await store.remove('a');
        expect(await check).to.equal(false);
    });

    it('simultaneous changes do not overwrite each other', async () => {
        const store = new MqttGuestStore(fakeAdapter());
        await store.create('a');
        await Promise.all([store.create('b'), store.remove('a'), store.create('c')]);
        expect(store.summaries().map(g => g.name)).to.have.members(['b', 'c']);
    });

    it('a failed read does not wipe the stored guests', async () => {
        const adapter = fakeAdapter();
        await new MqttGuestStore(adapter).create('a');
        const store = new MqttGuestStore(adapter);
        const read = adapter.getObjectAsync;
        adapter.getObjectAsync = async () => {
            throw new Error('db down');
        };
        let failed = false;
        await store.create('b').catch(() => (failed = true));
        expect(failed).to.equal(true);
        adapter.getObjectAsync = read;
        await store.create('b');
        expect(store.summaries().map(g => g.name)).to.have.members(['a', 'b']);
    });
});

describe('lib/classes/mqtt-access - request', () => {
    it('answers with the login once per permission', async () => {
        const adapter = fakeAdapter();
        const { access: a, disconnected } = access(adapter);
        expect(await a.request({ iam: 'x.0' })).to.include({ error: 'locked' });
        await a.unlock();
        const answer: any = await a.request({ iam: ' x.0 ' });
        expect(answer).to.deep.include({
            ok: true,
            host: '192.168.1.5',
            hosts: ['192.168.1.5', '10.0.0.5'],
            port: 1883,
            tls: true,
            rejectUnauthorized: false,
            username: 'x.0',
            topics: ['nlui-ble/#'],
        });
        expect(disconnected).to.deep.equal(['x.0']);
        expect(await a.request({ iam: 'x.0' })).to.include({ error: 'locked' });
        const list = JSON.stringify(await a.list());
        expect(list).to.contain('x.0').and.not.contain('hash').and.not.contain('salt');
        expect(adapter.logs.join()).to.not.contain(answer.password);
    });

    it('only one of two simultaneous requests gets through', async () => {
        const { access: a } = access(fakeAdapter());
        await a.unlock();
        const answers = await Promise.all([a.request({ iam: 'a' }), a.request({ iam: 'b' })]);
        expect(answers.filter(r => 'ok' in r)).to.have.length(1);
        expect((await a.list()).guests).to.have.length(1);
    });

    it('failed requests do not use the permission up', async () => {
        const adapter = fakeAdapter();
        let hosts: string[] = [];
        const { access: a } = access(adapter, { addresses: () => hosts });
        await a.unlock();
        for (const bad of [undefined, null, 'x', {}, { iam: '' }, { iam: 'main' }]) {
            expect(await a.request(bad)).to.include({ error: 'invalidName' });
        }
        expect(await a.request({ iam: 'a' })).to.include({ error: 'noAddress' });
        hosts = ['10.0.0.1'];
        adapter.failWrites = true;
        expect(await a.request({ iam: 'a' })).to.include({ error: 'saveFailed' });
        expect((await a.list()).guests).to.have.length(0);
        adapter.failWrites = false;
        expect(await a.request({ iam: 'a' })).to.include({ ok: true });
    });

    it('without the internal broker there is neither access nor permission', async () => {
        const { access: a } = access(fakeAdapter(), { isBrokerActive: () => false });
        expect(await a.unlock()).to.include({ error: 'noInternalBroker' });
        expect(await a.request({ iam: 'a' })).to.include({ error: 'noInternalBroker' });
        expect(await a.list()).to.deep.equal({
            active: false,
            remainingMs: 0,
            guests: [],
            relevant: false,
        });
    });

    it('is relevant with a panel with Bluetooth, a guest or a running permission only', async () => {
        expect(await access(fakeAdapter(), { hasBlePanel: () => true }).access.list()).to.include({ relevant: true });

        const { access: a } = access(fakeAdapter());
        expect(await a.list()).to.include({ relevant: false });
        expect(await a.unlock()).to.include({ relevant: true });
        await a.request({ iam: 'a' });
        expect(await a.list()).to.include({ remainingMs: 0, relevant: true });
        expect(await a.remove({ name: 'a' })).to.include({ ok: true, relevant: false });
    });

    it('deletes a guest', async () => {
        const { access: a, disconnected } = access(fakeAdapter());
        await a.unlock();
        await a.request({ iam: 'a' });
        expect(await a.remove({ name: 'b' })).to.include({ ok: false });
        expect(await a.remove({ name: 'a' })).to.deep.include({ ok: true, guests: [] });
        expect(disconnected).to.deep.equal(['a', 'a']);
    });
});

describe('lib/classes/mqtt-access - real broker', function () {
    this.timeout(20_000);
    let server: MQTTServerClass;
    let store: MqttGuestStore;
    let adapter: any;
    let dir: string;
    let port: number;
    let password: string;
    let keyPair: Record<string, string>;
    const clients: MqttClient[] = [];

    const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));
    const waitFor = async (check: () => boolean, what: string): Promise<void> => {
        for (let i = 0; i < 300; i++) {
            if (check()) {
                return;
            }
            await sleep(10);
        }
        throw new Error(`timeout: ${what}`);
    };
    const connect = (username: string, pw: string, options: IClientOptions = {}): Promise<MqttClient> =>
        new Promise((resolve, reject) => {
            const client = mqtt.connect(`tls://127.0.0.1:${port}`, {
                username,
                password: pw,
                rejectUnauthorized: false,
                reconnectPeriod: 0,
                ...options,
            });
            clients.push(client);
            client.once('connect', () => resolve(client));
            client.once('error', reject);
            client.once('close', () => reject(new Error('closed')));
        });
    const main = (options?: IClientOptions): Promise<MqttClient> => connect('main', 'mainpw', options);
    const guest = (options?: IClientOptions): Promise<MqttClient> => connect('guest.0', password, options);
    const denied = async (p: Promise<MqttClient>): Promise<void> => {
        let error = '';
        await p.catch(e => (error = String(e)));
        expect(error).to.match(/not authorized/i);
    };
    const granted = async (client: MqttClient, filter: string): Promise<boolean> => {
        try {
            const result = await client.subscribeAsync(filter, { qos: 1 });
            return result.every(r => r.qos !== 128);
        } catch {
            return false;
        }
    };
    const collect = (client: MqttClient): string[] => {
        const got: string[] = [];
        client.on('message', (topic, payload) => got.push(`${topic}=${payload.toString()}`));
        return got;
    };
    const startServer = async (db = 'db'): Promise<void> => {
        server = new MQTTServerClass(adapter, port, 'main', 'mainpw', path.join(dir, db), keyPair, false, store);
        await server.start(port);
    };

    /**
     * Sends CONNECT and the next packet as two TLS records in one TCP segment: the broker handles the second one
     * before it starts the login. With two segments it usually pauses the client in between, and mqtt.js would wait
     * for the CONNACK.
     *
     * @param username user
     * @param pw password
     * @param packet sent right after CONNECT
     * @returns everything the broker answered within 300 ms
     */
    const sendEarly = async (username: string, pw: string, packet: mqttPacket.Packet): Promise<mqttPacket.Packet[]> => {
        const got: mqttPacket.Packet[] = [];
        const parser = mqttPacket.parser();
        parser.on('packet', p => got.push(p));
        const tcp = connectTcp(port, '127.0.0.1');
        let held: Buffer[] | undefined;
        const transport = new Duplex({
            read: () => undefined,
            write: (chunk: Buffer, _encoding, done) => {
                if (held) {
                    held.push(chunk);
                } else {
                    tcp.write(chunk);
                }
                done();
            },
        });
        tcp.on('error', () => undefined);
        tcp.on('data', data => transport.push(data));
        tcp.on('close', () => transport.push(null));
        const socket = tls.connect({ socket: transport, rejectUnauthorized: false });
        socket.on('error', () => undefined);
        socket.on('data', data => parser.parse(data));
        await new Promise<void>(resolve => socket.once('secureConnect', resolve));
        // the handshake is through
        await sleep(20);
        const records: Buffer[] = [];
        held = records;
        socket.write(
            mqttPacket.generate({
                cmd: 'connect',
                protocolId: 'MQTT',
                protocolVersion: 4,
                clean: true,
                clientId: 'early',
                keepalive: 60,
                username,
                password: Buffer.from(pw),
            }),
        );
        socket.write(mqttPacket.generate(packet));
        await waitFor(() => records.length === 2, 'two TLS records');
        held = undefined;
        tcp.write(Buffer.concat(records));
        await sleep(300);
        socket.destroy();
        tcp.destroy();
        return got;
    };

    before(() => {
        const keys = forge.pki.rsa.generateKeyPair(2048);
        const cert = forge.pki.createCertificate();
        cert.publicKey = keys.publicKey;
        cert.serialNumber = '01';
        cert.validity.notBefore = new Date();
        cert.validity.notAfter = new Date(Date.now() + 86_400_000);
        cert.setSubject([{ name: 'commonName', value: 'localhost' }]);
        cert.setIssuer([{ name: 'commonName', value: 'localhost' }]);
        cert.sign(keys.privateKey, forge.md.sha256.create());
        keyPair = { privateKey: forge.pki.privateKeyToPem(keys.privateKey), certPem: forge.pki.certificateToPem(cert) };
    });

    beforeEach(async () => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nlui-mqtt-'));
        port = await new Promise<number>(resolve => {
            const s = createServer();
            s.listen(0, '127.0.0.1', () => {
                const free = (s.address() as AddressInfo).port;
                s.close(() => resolve(free));
            });
        });
        adapter = fakeAdapter();
        adapter.setInterval = (): object => {
            adapter.intervalCount = (adapter.intervalCount ?? 0) + 1;
            return {};
        };
        store = new MqttGuestStore(adapter);
        password = await store.create('guest.0');
        await startServer();
    });

    afterEach(async () => {
        for (const c of clients.splice(0)) {
            c.on('error', () => undefined);
            await c.endAsync(true);
        }
        await server.destroy();
        await sleep(50);
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it('guest and main user exchange messages below nlui-ble', async () => {
        const [m, g] = [await main(), await guest()];
        expect(await granted(m, '#')).to.equal(true);
        expect(await granted(g, 'nlui-ble/#')).to.equal(true);
        const [gotMain, gotGuest] = [collect(m), collect(g)];
        await g.publishAsync('nlui-ble/x', '1', { qos: 1, retain: true });
        await m.publishAsync('nlui-ble/y', '2', { qos: 1 });
        await m.publishAsync('nspanel/p/cmnd/z', '3', { qos: 1 });
        await waitFor(() => gotMain.length === 3 && gotGuest.length === 2, 'messages');
        expect(gotGuest).to.have.members(['nlui-ble/x=1', 'nlui-ble/y=2']);
    });

    it('denies foreign filters, the LWT of a panel is readable', async () => {
        const [m, g] = [await main(), await guest()];
        await m.publishAsync('nspanel/p/tele/LWT', 'Online', { qos: 1, retain: true });
        const got = collect(g);
        for (const bad of ['#', '+/x', 'nlui-ble-fremd/x', '$SYS/#', '$share/g/nlui-ble/#', '+/tele/LWT']) {
            expect(await granted(g, bad), bad).to.equal(false);
        }
        expect(await granted(g, 'nspanel/p/tele/LWT')).to.equal(true);
        await waitFor(() => got.length === 1, 'retained LWT');
        await m.publishAsync('nspanel/p/stat/x', '1', { qos: 1 });
        await sleep(100);
        expect(got).to.deep.equal(['nspanel/p/tele/LWT=Online']);
    });

    it('a forbidden publish closes the connection and reaches nobody, not even retained', async () => {
        const m = await main();
        await granted(m, '#');
        const got = collect(m);
        for (const topic of ['nspanel/p/cmnd/x', 'nspanel/p/tele/LWT', '$SYS/x', 'nlui-ble']) {
            const g = await guest();
            let closed = false;
            g.on('close', () => (closed = true));
            g.publish(topic, 'evil', { qos: 0, retain: true });
            await waitFor(() => closed, `closed after ${topic}`);
        }
        const late = await main();
        const retained = collect(late);
        await granted(late, '#');
        await sleep(100);
        expect(got).to.deep.equal([]);
        expect(retained).to.deep.equal([]);
    });

    it('last will: foreign topic denied at login, own topic published', async () => {
        const will = (topic: string): IClientOptions => ({
            will: { topic, payload: Buffer.from('gone'), qos: 1, retain: false },
        });
        await denied(guest(will('nspanel/p/cmnd/x')));
        await denied(guest(will('nspanel/p/tele/LWT')));
        const m = await main();
        await granted(m, '#');
        const got = collect(m);
        const g = await guest(will('nlui-ble/lwt'));
        g.stream.destroy();
        await waitFor(() => got.length === 1, 'last will');
        expect(got).to.deep.equal(['nlui-ble/lwt=gone']);
    });

    it('a persistent session keeps nothing for a guest', async () => {
        const options = { clientId: 'session', clean: false };
        const g = await guest(options);
        // one allowed filter in the packet: aedes would store the denied one too
        await g.subscribeAsync(['nlui-ble/#', 'nspanel/#'], { qos: 1 }).catch(() => undefined);
        await g.endAsync();
        const m = await main();
        await m.publishAsync('nspanel/p/cmnd/x', 'secret', { qos: 1 });
        const got: string[] = [];
        const again = mqtt.connect(`tls://127.0.0.1:${port}`, {
            ...options,
            username: 'guest.0',
            password,
            rejectUnauthorized: false,
            reconnectPeriod: 0,
        });
        clients.push(again);
        again.on('message', topic => got.push(topic));
        const connack = await new Promise<any>(resolve => again.once('connect', resolve));
        expect(connack.sessionPresent).to.equal(false);
        await m.publishAsync('nspanel/p/cmnd/x', 'secret', { qos: 1 });
        await sleep(150);
        expect(got).to.deep.equal([]);
    });

    it('a guest cannot read the stored session of another client id', async () => {
        const panel = await main({ clientId: 'panel', clean: false });
        await granted(panel, 'nspanel/#');
        await panel.endAsync();
        const m = await main();
        await m.publishAsync('nspanel/p/cmnd/x', 'secret', { qos: 1 });
        const g = await guest({ clientId: 'panel', clean: false });
        const got = collect(g);
        await m.publishAsync('nspanel/p/cmnd/x', 'secret', { qos: 1 });
        await sleep(150);
        expect(got).to.deep.equal([]);
    });

    it('a guest cannot throw out the main user or another guest, but itself', async () => {
        const other = await store.create('other.0');
        const m = await main({ clientId: 'panel' });
        const o = await connect('other.0', other, { clientId: 'other' });
        await denied(guest({ clientId: 'panel' }));
        await denied(guest({ clientId: 'other' }));
        await sleep(50);
        expect(m.connected && o.connected).to.equal(true);
        const first = await guest({ clientId: 'own' });
        const second = await guest({ clientId: 'own' });
        await waitFor(() => !first.connected, 'old connection closed');
        expect(second.connected).to.equal(true);
        // after a regular end the id is free again
        await m.endAsync();
        await sleep(50);
        expect((await guest({ clientId: 'panel' })).connected).to.equal(true);
    });

    it('simultaneous logins with the same client id: the main user stays', async () => {
        for (let i = 0; i < 15; i++) {
            const id = `race${i}`;
            const guestTry = guest({ clientId: id }).catch(() => undefined);
            if (i % 3) {
                // the guest needs some ms for the hash
                await sleep(20 + i * 4);
            }
            const m = await main({ clientId: id });
            await guestTry;
            await sleep(30);
            expect(m.connected, id).to.equal(true);
            await m.publishAsync('a/b', '1', { qos: 1 });
        }
    });

    it('deleting closes the connection at once and denies the next login', async () => {
        const g = await guest();
        let closed = false;
        g.on('close', () => (closed = true));
        await store.remove('guest.0');
        server.disconnectGuest('guest.0');
        await waitFor(() => closed, 'closed');
        await denied(guest());
    });

    it('main user unchanged: login, panel callback and interval - not for guests', async () => {
        let called = 0;
        server.callbacks.dev = { callback: () => called++, timeout: undefined };
        await guest({ clientId: 'dev_1' });
        expect(called).to.equal(0);
        expect(adapter.intervalCount ?? 0).to.equal(0);
        await main({ clientId: 'dev_2' });
        expect(called).to.equal(1);
        expect(adapter.intervalCount).to.equal(1);
        await denied(connect('main', password));
        await denied(connect('nobody', 'x'));
        const m = await main();
        let closed = false;
        m.on('close', () => (closed = true));
        m.publish('$SYS/x', '1');
        await waitFor(() => closed, '$SYS publish of the main user is still reserved');
    });

    for (const [who, user, pw] of [
        ['unknown user', 'nobody', () => 'x'],
        ['main user with a wrong password', 'main', () => 'wrong'],
        ['guest with a wrong password', 'guest.0', () => 'wrong'],
        ['guest with the right password', 'guest.0', () => password],
    ] as const) {
        it(`packets before the end of the login: PUBLISH, ${who}`, async () => {
            const m = await main();
            await granted(m, '#');
            const got = collect(m);
            for (let i = 0; i < 3; i++) {
                await sendEarly(user, pw(), {
                    cmd: 'publish',
                    topic: 'nspanel/p/cmnd/x',
                    payload: `evil${i}`,
                    qos: 0,
                    dup: false,
                    retain: true,
                });
            }
            expect(got).to.deep.equal([]);
            const late = await main();
            const retained = collect(late);
            await granted(late, '#');
            await sleep(100);
            expect(retained).to.deep.equal([]);
        });

        it(`packets before the end of the login: SUBSCRIBE, ${who}`, async () => {
            const m = await main();
            await m.publishAsync('nspanel/p/cmnd/x', 'secret', { qos: 1, retain: true });
            const got: string[] = [];
            for (let i = 0; i < 3; i++) {
                const answers = await sendEarly(user, pw(), {
                    cmd: 'subscribe',
                    messageId: 1,
                    subscriptions: [{ topic: '#', qos: 0 }],
                });
                got.push(...answers.flatMap(p => (p.cmd === 'publish' ? [`${i}: ${p.topic}`] : [])));
            }
            expect(got).to.deep.equal([]);
        });
    }

    it('last will with more topic levels than the broker can publish: denied for everybody', async () => {
        const will = (levels: number): IClientOptions => ({
            will: {
                topic: `nlui-ble${'/a'.repeat(levels - 1)}`,
                payload: Buffer.from('gone'),
                qos: 1,
                retain: false,
            },
        });
        for (const login of [main, guest]) {
            let error = '';
            await login(will(101)).catch(e => (error = String(e)));
            expect(error).to.contain('closed');
            expect((await login(will(100))).connected).to.equal(true);
        }
        expect(adapter.logs.filter((l: string) => l.includes('too many levels'))).to.have.length(2);
    });

    it('an error reported by the broker is only logged', async () => {
        const m = await main();
        server.aedes.emit('error', new Error('topic has too many levels'));
        expect(adapter.logs.join()).to.contain('MQTT broker error: Error: topic has too many levels');
        await m.publishAsync('a/b', '1', { qos: 1 });
    });

    it('guests survive a restart of the broker', async () => {
        await guest();
        await server.destroy();
        store = new MqttGuestStore(adapter);
        await startServer();
        expect((await guest()).connected).to.equal(true);
    });

    it('closing waits for pending retained messages and closes the database', async () => {
        const m = await main();
        for (let i = 0; i < 200; i++) {
            m.publish(`a/${i}`, 'x', { qos: 0, retain: true });
        }
        await m.publishAsync('a/last', 'x', { qos: 1, retain: true });
        await server.destroy();
        // a second call does no harm
        await server.destroy();
        // the same database: it would still be locked if it was not closed
        await startServer();
        const again = await main();
        const got = collect(again);
        await granted(again, 'a/#');
        await waitFor(() => got.length === 201, 'all retained messages');
        expect(adapter.logs.filter((l: string) => /could not be/.test(l))).to.deep.equal([]);
    });

    it('closing ends although the database hangs or fails', async () => {
        const hanging = server as any;
        const close = hanging.closePersistence;
        for (const broken of [
            (): Promise<void> => new Promise(() => undefined),
            (): Promise<void> => Promise.reject(new Error('disk broken')),
        ]) {
            hanging.closePersistence = broken;
            const start = Date.now();
            await server.destroy();
            expect(Date.now() - start).to.be.lessThan(1000);
        }
        expect(adapter.logs.join()).to.contain('MQTT database could not be closed: Error: disk broken');
        await close();
    });

    it('a connection that fails between login and registration does not block its client id', async () => {
        const other = await store.create('other.0');
        const { persistence } = server.aedes as any;
        const pending: Set<unknown> = (server as any).pendingClients;
        const clean = persistence.cleanSubscriptions;
        for (const [name, broken] of [
            ['connection lost', (): Promise<void> => new Promise(() => undefined)],
            ['database error', (): Promise<void> => Promise.reject(new Error('disk broken'))],
        ] as const) {
            for (const login of [main, guest]) {
                persistence.cleanSubscriptions = broken;
                let seen = false;
                const add = pending.add.bind(pending);
                pending.add = client => ((seen = true), add(client));
                const failed = login({ clientId: 'same' }).catch(() => undefined);
                await waitFor(() => seen, `${name}: login`);
                if (name === 'connection lost') {
                    await sleep(20);
                    expect(pending.size, name).to.equal(1);
                    clients.at(-1)?.stream.destroy();
                }
                await failed;
                await waitFor(() => pending.size === 0, `${name}: forgotten`);
                persistence.cleanSubscriptions = clean;
                const o = await connect('other.0', other, { clientId: 'same' });
                expect(o.connected, name).to.equal(true);
                await o.endAsync();
                await sleep(50);
            }
        }
    });

    it('a closed client that is still pending does not count as using its client id', () => {
        const s = server as any;
        const client = { id: 'same', closed: false };
        s.pendingClients.add(client);
        expect(s.isClientIdTaken('same', 'guest.0')).to.equal(true);
        client.closed = true;
        expect(s.isClientIdTaken('same', 'guest.0')).to.equal(false);
    });

    it('last will below $SYS/: denied for everybody, nothing is stored', async () => {
        const will = (topic: string): IClientOptions => ({
            will: { topic, payload: Buffer.from('gone'), qos: 1, retain: false },
        });
        for (const login of [main, guest]) {
            let error = '';
            await login(will('$SYS/x')).catch(e => (error = String(e)));
            expect(error).to.contain('closed');
        }
        expect(adapter.logs.filter((l: string) => l.includes('last will is reserved'))).to.have.length(2);
        const stored: unknown[] = [];
        for await (const w of (server.aedes as any).persistence.streamWill()) {
            stored.push(w);
        }
        expect(stored).to.deep.equal([]);
        // only the topics of the broker
        expect((await main(will('$SYSTEM/x'))).connected).to.equal(true);
    });
});
