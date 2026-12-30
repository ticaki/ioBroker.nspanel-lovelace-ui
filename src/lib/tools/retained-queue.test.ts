import { expect } from 'chai';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo, Server } from 'node:net';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { Aedes } from 'aedes';
import aedesPersistencelevel from 'aedes-persistence-level';
import { Level } from 'level';
import mqtt from 'mqtt';
import { storeRetainedInBackground, type RetainedPacket, type RetainedPersistence } from './retained-queue';

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

describe('storeRetainedInBackground', () => {
    // the broker and the persistence the adapter uses, see MQTTServerClass
    describe('with the real broker', () => {
        let dir: string;
        let db: Level;
        let broker: Aedes;
        let server: Server;
        let stored: () => Promise<void>;
        let clients: mqtt.MqttClient[];
        const errors: unknown[] = [];

        const connect = async (): Promise<mqtt.MqttClient> => {
            const client = await mqtt.connectAsync({ host: '127.0.0.1', port: (server.address() as AddressInfo).port });
            clients.push(client);
            return client;
        };

        beforeEach(async () => {
            clients = [];
            errors.length = 0;
            dir = await mkdtemp(join(tmpdir(), 'retained-'));
            db = new Level(dir);
            const persistence = aedesPersistencelevel(db);
            stored = storeRetainedInBackground(persistence, (_topic, e) => errors.push(e));
            broker = new Aedes({ persistence, maxSubscriptions: 100 });
            await broker.listen();
            server = createServer(broker.handle);
            await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
        });
        afterEach(async () => {
            clients.forEach(c => c.end(true));
            await new Promise<void>(resolve => broker.close(() => resolve()));
            await new Promise(resolve => server.close(resolve));
            await stored();
            await db.close();
            await rm(dir, { recursive: true, force: true });
        });

        for (const qos of [0, 1] as const) {
            it(`delivers every retained message in order next to other traffic (qos ${qos})`, async () => {
                const [sub, a, b] = [await connect(), await connect(), await connect()];
                const got: string[] = [];
                sub.on('message', (topic, payload) => topic === 'tele/a/LWT' && got.push(payload.toString()));
                await sub.subscribeAsync('tele/+/+', { qos });
                const sent: string[] = [];
                for (let i = 0; i < 100; i++) {
                    sent.push(String(i));
                    a.publish('tele/a/LWT', String(i), { retain: true, qos });
                    b.publish('tele/b/RESULT', String(i), { qos });
                    await sleep(5);
                }
                await sleep(200);
                expect(got).to.deep.equal(sent);

                const late = await connect();
                const retained: string[] = [];
                late.on('message', (_t, payload) => retained.push(payload.toString()));
                await late.subscribeAsync('tele/a/LWT');
                await sleep(100);
                expect(retained).to.deep.equal(['99']);
                expect(errors).to.deep.equal([]);
            }).timeout(10_000);
        }

        // what a Tasmota panel does when it connects: retained LWT and other messages in one write
        it('delivers a retained message followed by others in the same TCP chunk', async () => {
            const [sub, panel] = [await connect(), await connect()];
            const got: string[] = [];
            sub.on('message', (topic, payload) => got.push(`${topic}=${payload.toString()}`));
            await sub.subscribeAsync('tele/#');
            const sent: string[] = [];
            for (let i = 0; i < 50; i++) {
                panel.stream.cork();
                for (const [name, retain] of [
                    ['LWT', true],
                    ['INFO1', true],
                    ['INFO2', false],
                ] as const) {
                    panel.publish(`tele/panel/${name}`, String(i), { retain });
                    sent.push(`tele/panel/${name}=${i}`);
                }
                panel.stream.uncork();
                await sleep(5);
            }
            await sleep(200);
            expect(got).to.deep.equal(sent);
        }).timeout(10_000);

        it('an empty message still deletes the retained one', async () => {
            const [a, late] = [await connect(), await connect()];
            await a.publishAsync('tele/a/LWT', 'Online', { retain: true, qos: 1 });
            await a.publishAsync('tele/a/LWT', '', { retain: true, qos: 1 });
            const got: string[] = [];
            late.on('message', (_t, payload) => got.push(payload.toString()));
            await late.subscribeAsync('tele/a/LWT');
            await sleep(100);
            expect(got).to.deep.equal([]);
        });
    });

    describe('order and errors', () => {
        type Packet = RetainedPacket & { payload: string };
        const slow = (): { db: Map<string, string>; persistence: RetainedPersistence } => {
            const db = new Map<string, string>();
            let delay = 30;
            return {
                db,
                persistence: {
                    async storeRetained(packet: RetainedPacket): Promise<void> {
                        const p = packet as Packet;
                        // the first write takes longest
                        await sleep((delay -= 10));
                        if (p.payload === 'bad') {
                            throw new Error('disk full');
                        }
                        db.set(p.topic, p.payload);
                    },
                    createRetainedStream: () => Readable.from([...db.values()]),
                    createRetainedStreamCombi: () => Readable.from([...db.values()]),
                },
            };
        };
        const store = (persistence: RetainedPersistence, packet: Packet): Promise<void> =>
            new Promise<void>((resolve, reject) => void persistence.storeRetained(packet).then(resolve, reject));

        it('answers at once, before the packet is stored', () => {
            const { db, persistence } = slow();
            storeRetainedInBackground(persistence, () => {});
            let answered = false;
            void persistence.storeRetained({ topic: 't', payload: 'x' } as Packet).then(
                () => (answered = true),
                () => {},
            );
            expect(answered).to.equal(true);
            expect(db.size).to.equal(0);
        });

        it('keeps the order, and a reader waits for pending writes', async () => {
            const { persistence } = slow();
            storeRetainedInBackground(persistence, () => {});
            await store(persistence, { topic: 't', payload: 'old' });
            await store(persistence, { topic: 't', payload: 'new' });
            const got: unknown[] = [];
            for await (const p of persistence.createRetainedStreamCombi(['t'])) {
                got.push(p);
            }
            expect(got).to.deep.equal(['new']);
        });

        it('reports a failed write and goes on', async () => {
            const { db, persistence } = slow();
            const failed: string[] = [];
            const stored = storeRetainedInBackground(persistence, topic => failed.push(topic));
            await store(persistence, { topic: 'a', payload: 'bad' });
            await store(persistence, { topic: 'b', payload: 'ok' });
            await stored();
            expect(failed).to.deep.equal(['a']);
            expect(db.get('b')).to.equal('ok');
        });
    });
});
