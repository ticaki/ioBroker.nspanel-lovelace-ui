import mqtt, { type IClientPublishOptions } from 'mqtt'; // import namespace "mqtt"
import { Level } from 'level';

import aedesPersistencelevel from 'aedes-persistence-level';
import * as factory from 'aedes-server-factory';
import { BaseClass, type AdapterClassDefinition } from '../controller/library';

import { Aedes, type Client } from 'aedes';
import { type Server } from 'node:net';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import * as forge from 'node-forge';
import type { Controller } from '../controller/controller';
import { parseUrlFetchResult } from '../tools/berry-install';
import { parseDisplayStartup, type DisplayStartupInfo } from '../tools/tft-version';
import { registerUsedResource } from '../tools/used-resources';
import { guestMayPublish, guestMaySubscribe, type MqttGuestStore } from './mqtt-access';
import { storeRetainedInBackground } from './retained-queue';

/**
 * Callback invoked when an MQTT message arrives on a subscribed topic.
 * Return `true` to automatically remove this handler after the current invocation (one-shot).
 * Return `false` / `void` to keep the handler registered for future messages.
 */
export type callbackMessageType = (topic: string, message: string) => Promise<void | boolean>;

/**
 * Callback invoked once when the MQTT connection is (re-)established.
 */
export type callbackConnectType = () => Promise<void>;

/**
 * Does the MQTT topic filter match the topic? Supports `+` (one level) and `#` (the rest including
 * the parent level, `a/#` matches `a` too). Compared level by level, so `a/b` does not match `a/bc`
 * and `a/#` does not match `ab/c`; the panel topic itself may contain `/`.
 *
 * @param filter topic filter
 * @param topic concrete topic
 * @returns true if the topic matches the filter
 */
export function mqttTopicMatches(filter: string, topic: string): boolean {
    const f = filter.split('/');
    const t = topic.split('/');
    for (let i = 0; i < f.length; i++) {
        if (f[i] === '#') {
            return true;
        }
        if (i >= t.length) {
            return false;
        }
        if (f[i] !== '+' && f[i] !== t[i]) {
            return false;
        }
    }
    return f.length === t.length;
}

/**
 * Does the subscription `filter` receive every message `other` receives?
 * Both are MQTT topic filters (`+` one level, `#` the rest including the parent level).
 *
 * @param filter the possibly broader filter
 * @param other the filter that may be covered
 * @returns true if `filter` covers `other`
 */
export function mqttFilterCovers(filter: string, other: string): boolean {
    const a = filter.split('/');
    const b = other.split('/');
    for (let i = 0; i < a.length; i++) {
        if (a[i] === '#') {
            return true;
        }
        if (i >= b.length || b[i] === '#') {
            return false;
        }
        if (a[i] !== '+' && a[i] !== b[i]) {
            return false;
        }
    }
    return a.length === b.length;
}

/**
 * The broker-side subscriptions needed for the given filters: filters covered by another one are dropped.
 * Overlapping subscriptions make brokers like mosquitto 2 deliver a message once per matching subscription.
 *
 * @param filters the filters handlers are registered for
 * @returns the distinct filters not covered by another one
 */
export function minimalMqttFilters(filters: string[]): string[] {
    const distinct = [...new Set(filters)];
    return distinct.filter(f => !distinct.some(o => o !== f && mqttFilterCovers(o, f)));
}

// RSA-Schlüsselpaar erzeugen (4096 Bit für hohe Sicherheit)

export class MQTTClientClass extends BaseClass {
    client: mqtt.MqttClient;
    data: any = {};
    ready: boolean = false;
    public messageCallback: callbackMessageType;
    clientId: string;

    // Flat registry of subscriptions (topic + callback)
    private subscriptDB: { topic: string; callback: callbackMessageType }[] = [];
    // Filters subscribed at the broker - never two overlapping ones, see minimalMqttFilters()
    private brokerTopics = new Set<string>();

    _onConnect?: { timeout: ioBroker.Timeout | undefined; callback: (timeout: ioBroker.Timeout | undefined) => void };
    _onDisconnect?: {
        timeout: ioBroker.Timeout | undefined;
        callback: (timeout: ioBroker.Timeout | undefined) => void;
    };

    constructor(
        adapter: AdapterClassDefinition,
        ip: string,
        port: number,
        username: string,
        password: string,
        tls: boolean,
        callback: callbackMessageType,
    ) {
        super(adapter, 'mqttClient');
        this.clientId = `iobroker_${randomUUID()}`;
        this.messageCallback = callback;

        this.client = mqtt.connect(`${tls ? 'tls' : 'mqtt'}://${ip}:${port}`, {
            username,
            password,
            clientId: this.clientId,
            rejectUnauthorized: false,
        });

        this.client.on('connect', () => {
            this.log.debug('MQTT connected.');
            this.ready = true;
            if (this._onConnect) {
                this._onConnect.callback(this._onConnect.timeout);
            }
            void this.adapter.setState('info.connection', true, true);
        });

        this.client.on('disconnect', () => {
            this.ready = false;
            this.log.info('MQTT disconnected (graceful).');
            if (this._onDisconnect) {
                void this._onDisconnect.callback(this._onDisconnect.timeout);
            }
            void this.adapter.setState('info.connection', false, true);
        });

        this.client.on('error', err => {
            this.ready = false;

            this.log.error(`MQTT error: ${JSON.stringify(err)}`);
        });

        this.client.on('close', () => {
            this.ready = false;
            this.log.info('MQTT connection closed.');
            if (this._onDisconnect) {
                void this._onDisconnect.callback(this._onDisconnect.timeout);
            }
            void this.adapter.setState('info.connection', false, true);
        });

        this.client.on('message', (topic, message) => {
            const _helper = async (topic: string, message: Buffer): Promise<void> => {
                const strMessage = message.toString();

                // Guard: Tasmota sends this specific payload as a background status message on connect
                // and occasionally at random intervals. It carries no actionable data (all sensor
                // readings are zero/default). Dispatching it to callbacks would cause the panel
                // firmware to re-trigger its own reconnect sequence, so we drop it here before
                // any handler ever sees it.
                if (strMessage.startsWith('{"T1":')) {
                    return;
                }

                const callbacks = this.subscriptDB.filter(entry => mqttTopicMatches(entry.topic, topic));

                if (this.adapter.config.debugLogMqtt) {
                    this.log.debug(
                        `MQTT message: matched ${callbacks.length} handler(s) | topic="${topic}" | payload="${message.toString()}"`,
                    );
                }

                // Deferred-removal list — implements the one-shot subscriber pattern:
                // A callback signals "I am done, remove me" by returning `true`.
                // We must NOT remove entries while iterating `callbacks` (the slice was already
                // taken, but removing from subscriptDB mid-loop would still be confusing and
                // error-prone). Instead we collect finished entries here and process them after
                // all callbacks have been invoked.
                // After the loop each collected entry is removed from subscriptDB.
                // Only when no callbacks remain for a given topic is the broker-level
                // MQTT unsubscribe sent, so other still-active handlers on the same topic
                // are never accidentally dropped.
                const toRemove: Array<{ topic: string; callback: callbackMessageType }> = [];
                for (const c of callbacks) {
                    try {
                        if (await c.callback(topic, strMessage)) {
                            toRemove.push({ topic: c.topic, callback: c.callback });
                        }
                    } catch (e) {
                        this.log.warn(
                            `MQTT handler threw for topic="${topic}": ${String(e)} (handler kept, no unsubscribe)`,
                        );
                    }
                }

                if (toRemove.length > 0) {
                    // Remove only the finished callback entries.
                    for (const rem of toRemove) {
                        const before = this.countCallbacks(rem.topic);
                        this.removeSubscriptionEntry(rem.topic, rem.callback);
                        const after = this.countCallbacks(rem.topic);

                        if (after > 0 && this.adapter.config.debugLogMqtt) {
                            this.log.debug(
                                `MQTT keep subscription: topic="${rem.topic}" still has ${after}/${before} handler(s)`,
                            );
                        }
                    }
                    // No remaining callbacks for a topic -> broker unsubscribe
                    this.updateBrokerSubscriptions();
                }
            };
            void _helper(topic, message);
        });
    }

    async waitConnectAsync(timeout: number): Promise<void> {
        return new Promise((resolve, reject) => {
            this._onConnect = {
                timeout: this.adapter.setTimeout(() => {
                    reject(new Error(`Timeout for main mqttclient after ${timeout}ms`));
                }, timeout),
                callback: (timeoutRef: ioBroker.Timeout | undefined) => {
                    if (timeoutRef) {
                        this.adapter.clearTimeout(timeoutRef);
                    }
                    this._onConnect = undefined;
                    resolve();
                },
            };
        });
    }

    async waitPanelConnectAsync(_topic: string, timeout: number): Promise<void> {
        return new Promise((resolve, reject) => {
            const topic = `${_topic}/tele/INFO1`;
            this.log.debug(`Wait for panel connect on: ${topic}`);
            let ref: ioBroker.Timeout | undefined;
            if (timeout > 0) {
                ref = this.adapter.setTimeout(() => {
                    reject(new Error(`Timeout for main mqttclient after ${timeout}ms`));
                }, timeout);
            }

            void this.subscribe(topic, async () => {
                if (ref) {
                    this.adapter.clearTimeout(ref);
                }
                this.log.debug(`Panel connect detected: ${topic}`);
                resolve();
                return true; // remove this one-shot listener
            });
        });
    }

    /**
     * Waits for the `UrlFetch` answer of Tasmota on `stat/RESULT`.
     *
     * @param _topic panel topic
     * @param timeout ms, 0 = no timeout
     * @returns resolves with `{"UrlFetch":"Done"}`, rejects with any other UrlFetch answer (`Failed`) or on timeout
     */
    async waitTasmotaUrlFetch(_topic: string, timeout: number): Promise<void> {
        return new Promise((resolve, reject) => {
            const topic = `${_topic}/stat/RESULT`;
            this.log.debug(`Check if Tasmota install berry: ${topic}`);
            let ref: ioBroker.Timeout | undefined;
            if (timeout > 0) {
                ref = this.adapter.setTimeout(() => {
                    reject(new Error(`Timeout for main mqttclient after ${timeout}ms`));
                }, timeout);
            }

            void this.subscribe(topic, async (_topic, _message) => {
                const result = parseUrlFetchResult(_message);
                if (result === 'none') {
                    return false; // keep listener, answer of another command
                }
                if (ref) {
                    this.adapter.clearTimeout(ref);
                }
                if (result === 'failed') {
                    this.log.debug(`Tasmota berry download failed: ${_topic} with message: ${_message}`);
                    reject(new Error(`UrlFetch failed: ${_message}`));
                    return true; // remove this one-shot listener
                }
                this.log.debug(`Tasmota install berry detected: ${_topic} with message: ${_message}`);
                resolve();
                return true; // remove this one-shot listener
            });
        });
    }
    /**
     * Asks the display for its startup event (`CustomSend pageType~pageStartup`) and waits for
     * `{"CustomRecv":"event,startup,..."}` on `tele/RESULT`. The listener is removed afterwards,
     * also on timeout.
     *
     * @param _topic panel topic
     * @param timeout ms to wait for the answer
     * @returns model and version of the display, null without an answer within the timeout
     */
    async requestDisplayStartup(_topic: string, timeout: number): Promise<DisplayStartupInfo | null> {
        const topic = `${_topic}/tele/RESULT`;
        this.log.debug(`Request display startup on: ${_topic}`);
        let done: (info: DisplayStartupInfo | null) => void = () => {};
        const result = new Promise<DisplayStartupInfo | null>(resolve => {
            done = resolve;
        });
        const timer: { ref?: ioBroker.Timeout } = {};
        const listener: callbackMessageType = async (_t, message) => {
            const info = parseDisplayStartup(message);
            if (!info) {
                return false; // keep listener, another message of the display or Tasmota
            }
            if (timer.ref) {
                this.adapter.clearTimeout(timer.ref);
            }
            this.log.debug(`Display startup detected: ${_t} with message: ${message}`);
            done(info);
            return true; // remove this one-shot listener
        };
        await this.subscribe(topic, listener);
        timer.ref = this.adapter.setTimeout(() => {
            this.removeByFunction(listener);
            done(null);
        }, timeout);
        await this.publish(`${_topic}/cmnd/CustomSend`, 'pageType~pageStartup');
        return result;
    }

    async waitTasmotaHasInternet(_topic: string, timeout: number, hostname: string): Promise<void> {
        return new Promise((resolve, reject) => {
            const topic = `${_topic}/tele/RESULT`;
            this.log.debug(`Check if Tasmota has internet access on: ${topic}`);
            let ref: ioBroker.Timeout | undefined;
            if (timeout > 0) {
                ref = this.adapter.setTimeout(() => {
                    reject(new Error(`Timeout for main mqttclient after ${timeout}ms`));
                }, timeout);
            }

            void this.subscribe(topic, async (_topic, _message) => {
                const payload = JSON.parse(_message) as {
                    Ping?: Record<
                        string,
                        {
                            Reachable: boolean;
                            IP: string;
                            Success: number;
                            Timeout: number;
                            MinTime: number;
                            MaxTime: number;
                            AvgTime: number;
                        }
                    >;
                };
                //  {"Ping":{"raw.githubusercontent.com":{"Reachable":true,"IP":"185.199.111.133","Success":1,"Timeout":0,"MinTime":108,"MaxTime":108,"AvgTime":108}}}
                if (!payload.Ping?.[hostname]?.Reachable) {
                    return false; // keep listener, wait for next ping result
                }
                if (ref) {
                    this.adapter.clearTimeout(ref);
                }
                this.log.debug(
                    `Tasmota connect to raw.githubusercontent.com detected: ${_topic} with message: ${_message}`,
                );
                resolve();
                return true; // remove this one-shot listener
            });
        });
    }

    async publish(topic: string, message: string, opt?: IClientPublishOptions): Promise<void> {
        try {
            if (!this.client.connected) {
                if (this.adapter.config.debugLogMqtt) {
                    this.log.debug(`Publish skipped (not connected): topic="${topic}" payload="${message}"`);
                }
                return;
            }
            if (this.adapter.config.debugLogMqtt) {
                this.log.debug(`Publish: topic="${topic}" payload="${message}"`);
            }
            await this.client.publishAsync(topic, message, opt);
        } catch (e) {
            this.log.error(`Error in publish (topic="${topic}"): ${e as string}`);
        }
    }

    unsubscribe(topic: string): void {
        // Remove a single entry then unsubscribe broker-side; this mirrors original behavior.
        const index = this.subscriptDB.findIndex(m => m.topic === topic);
        if (index !== -1) {
            this.subscriptDB.splice(index, 1);
            const count = this.countCallbacks(topic);
            if (count === 0) {
                this.updateBrokerSubscriptions();
            } else if (this.adapter.config.debugLogMqtt) {
                this.log.debug(`keep subscription: topic="${topic}" still has ${count} handler(s)`);
            }
        }
    }
    removeByFunction(callback: callbackMessageType): void {
        // Remove all entries with this callback, then unsubscribe broker-side if needed.
        const toRemove = this.subscriptDB.filter(m => m.callback === callback);
        for (const rem of toRemove) {
            this.removeSubscriptionEntry(rem.topic, rem.callback);
            const count = this.countCallbacks(rem.topic);
            if (count > 0 && this.adapter.config.debugLogMqtt) {
                this.log.debug(`keep subscription: topic="${rem.topic}" still has ${count} handler(s)`);
            }
        }
        this.updateBrokerSubscriptions();
    }

    async subscribe(topic: string, callback: callbackMessageType): Promise<void> {
        // Prevent duplicate (topic+callback) pairs
        if (this.subscriptDB.findIndex(m => m.topic === topic && m.callback === callback) !== -1) {
            if (this.adapter.config.debugLogMqtt) {
                this.log.debug(`subscribe skipped (duplicate handler): ${topic}`);
            }
            return;
        }

        const firstOnTopic = this.subscriptDB.findIndex(m => m.topic === topic) === -1;
        this.subscriptDB.push({ topic, callback });

        if (firstOnTopic) {
            await this.syncBrokerSubscriptions();
        } else if (this.adapter.config.debugLogMqtt) {
            const count = this.countCallbacks(topic);
            this.log.debug(`added handler for topic="${topic}" (handlers on topic: ${count})`);
        }
    }

    /** Fire-and-forget variant of syncBrokerSubscriptions() for the removal paths. */
    private updateBrokerSubscriptions(): void {
        this.syncBrokerSubscriptions().catch(e =>
            this.log.warn(`MQTT subscription update failed: ${e instanceof Error ? e.message : String(e)}`),
        );
    }

    /**
     * Bring the broker-side subscriptions in line with the registered handlers.
     * A filter covered by another one is not subscribed (its handlers get the messages of the covering
     * subscription), so every message arrives exactly once. A covering filter is subscribed before the
     * ones it replaces are unsubscribed - no message gets lost in between.
     */
    private async syncBrokerSubscriptions(): Promise<void> {
        const wanted = new Set(minimalMqttFilters(this.subscriptDB.map(m => m.topic)));
        const toSubscribe = [...wanted].filter(t => !this.brokerTopics.has(t));
        const toUnsubscribe = [...this.brokerTopics].filter(t => !wanted.has(t));
        for (const t of toSubscribe) {
            this.brokerTopics.add(t);
        }
        for (const t of toUnsubscribe) {
            this.brokerTopics.delete(t);
        }
        try {
            await Promise.all(
                toSubscribe.map(t => {
                    this.log.debug(`subscribe to: ${t}`);
                    return this.client.subscribeAsync(t, { qos: 1 });
                }),
            );
        } catch (e) {
            // keep the old subscriptions - the next sync tries again
            for (const t of toSubscribe) {
                this.brokerTopics.delete(t);
            }
            for (const t of toUnsubscribe) {
                this.brokerTopics.add(t);
            }
            throw e;
        }
        for (const t of toUnsubscribe) {
            // a later sync may have taken the filter back in the meantime
            if (!this.brokerTopics.has(t)) {
                this.log.debug(`unsubscribe from: ${t}`);
                this.client.unsubscribe(t);
            }
        }
        if (this.adapter.config.debugLogMqtt && toSubscribe.length + toUnsubscribe.length > 0) {
            for (const t of new Set(this.subscriptDB.map(m => m.topic))) {
                if (!wanted.has(t)) {
                    this.log.debug(`topic="${t}" is covered by another subscription - no own broker subscription`);
                }
            }
        }
    }

    async destroy(): Promise<void> {
        await this.delete();
        const endMqttClient = (): Promise<void> =>
            new Promise(resolve => {
                this.client.end(false, () => resolve());
            });
        await endMqttClient();
    }

    // ========= Internal helpers (no change to external API/returns) =========

    /**
     * Count registered callbacks for a given topic.
     *
     * @param topic the topic to check
     */
    private countCallbacks(topic: string): number {
        return this.subscriptDB.reduce((acc, m) => (m.topic === topic ? acc + 1 : acc), 0);
    }

    /**
     * Remove exactly one (topic, callback) pair from registry (no logging, no broker action).
     *
     * @param topic the topic
     * @param callback the callback
     */
    private removeSubscriptionEntry(topic: string, callback: callbackMessageType): void {
        const idx = this.subscriptDB.findIndex(m => m.topic === topic && m.callback === callback);
        if (idx !== -1) {
            this.subscriptDB.splice(idx, 1);
        }
    }
}

/**
 * Reads a file of the ioBroker file storage as text.
 *
 * @param adapter the adapter
 * @param metaId id of the meta object
 * @param fileName name of the file
 * @returns the content
 */
async function readTextFile(adapter: AdapterClassDefinition, metaId: string, fileName: string): Promise<string> {
    const { file } = await adapter.readFileAsync(metaId, fileName);
    if (file == null) {
        throw new Error(`${metaId}/${fileName} is empty`);
    }
    return file.toString();
}

/**
 * How long the broker waits for a client that no longer reads. Its waiting messages take the 100 places the broker
 * has for all clients, then nobody gets anything. The time starts only when the send buffer of the client is full.
 * Not shorter: the broker runs in the process of the adapter, whose own computing time counts too.
 */
const DRAIN_TIMEOUT_MS = 5000;

/** Limit of aedes, used if the broker does not tell its own */
const DEFAULT_MAX_TOPIC_LEVELS = 100;

/** Topics below it belong to the broker, aedes lets nobody publish there */
const SYS_PREFIX = '$SYS/';

/** Longest wait for the broker and its database at the end: js-controller stops the adapter after 500 ms anyway */
const CLOSE_TIMEOUT_MS = 300;

export class MQTTServerClass extends BaseClass {
    aedes: Aedes;
    server: Server;
    controller: Controller | undefined;
    intervals: (ioBroker.Interval | undefined)[] = [];
    callbacks: { [key: string]: { callback: () => void; timeout: ioBroker.Timeout | undefined } } = {};
    ready: boolean = false;
    test: Promise<void> | undefined = undefined;
    /** clients that logged in with the main user. A client that is neither here nor in guestNames may do nothing */
    private readonly mainClients = new WeakSet<Client>();
    /** guest name of a client that logged in as guest */
    private readonly guestNames = new WeakMap<Client, string>();
    /** guests that announced a last will outside of their topics */
    private readonly forbiddenWills = new WeakSet<Client>();
    /** clients that passed the login but are not registered in the broker yet */
    private readonly pendingClients = new Set<Client>();
    /** pending guests to close as soon as they are registered */
    private readonly revokedClients = new WeakSet<Client>();
    /** registered clients by client id */
    private readonly activeClients = new Map<string, Client>();
    /** waits for pending retained messages and closes the database; aedes itself does not */
    private readonly closePersistence: () => Promise<void>;

    static async createMQTTServer(
        adapter: AdapterClassDefinition,
        port: number,
        username: string,
        password: string,
        path: string,
        testCase: boolean = false,
        guests?: MqttGuestStore,
    ): Promise<MQTTServerClass> {
        let mqttKeys: Record<'certPem' | 'privateKey' | 'publicKey', string> | undefined;

        if (
            (await adapter.fileExistsAsync(adapter.namespace, 'keys/private-key.pem')) &&
            (await adapter.fileExistsAsync(adapter.namespace, 'keys/public-key.pem')) &&
            (await adapter.fileExistsAsync(adapter.namespace, 'keys/certificate.pem'))
        ) {
            try {
                const privateKey = await readTextFile(adapter, adapter.namespace, 'keys/private-key.pem');
                const publicKey = await readTextFile(adapter, adapter.namespace, 'keys/public-key.pem');
                const certificate = await readTextFile(adapter, adapter.namespace, 'keys/certificate.pem');

                await adapter.writeFileAsync(`${adapter.namespace}.keys`, 'private-key.pem', privateKey);
                await adapter.writeFileAsync(`${adapter.namespace}.keys`, 'public-key.pem', publicKey);
                await adapter.writeFileAsync(`${adapter.namespace}.keys`, 'certificate.pem', certificate);

                await adapter.delFileAsync(adapter.namespace, 'keys/private-key.pem');
                await adapter.delFileAsync(adapter.namespace, 'keys/public-key.pem');
                await adapter.delFileAsync(adapter.namespace, 'keys/certificate.pem');
                adapter.log.info(`Moved keys to ${adapter.namespace}.keys`);
            } catch (err) {
                adapter.log.error(`Failed to migrate key files: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (
            (await adapter.fileExistsAsync(`${adapter.namespace}.keys`, 'private-key.pem')) &&
            (await adapter.fileExistsAsync(`${adapter.namespace}.keys`, 'public-key.pem')) &&
            (await adapter.fileExistsAsync(`${adapter.namespace}.keys`, 'certificate.pem'))
        ) {
            try {
                mqttKeys = { privateKey: '', publicKey: '', certPem: '' };
                mqttKeys.privateKey = await readTextFile(adapter, `${adapter.namespace}.keys`, 'private-key.pem');
                mqttKeys.publicKey = await readTextFile(adapter, `${adapter.namespace}.keys`, 'public-key.pem');
                mqttKeys.certPem = await readTextFile(adapter, `${adapter.namespace}.keys`, 'certificate.pem');
                await adapter.extendObject(`${adapter.namespace}`, {
                    type: 'meta',
                    native: {
                        mqttKeys,
                    },
                });

                await adapter.delFileAsync(`${adapter.namespace}.keys`, 'private-key.pem');
                await adapter.delFileAsync(`${adapter.namespace}.keys`, 'public-key.pem');
                await adapter.delFileAsync(`${adapter.namespace}.keys`, 'certificate.pem');
                adapter.log.info(`Moved keys to ${adapter.namespace}.keys`);
            } catch (err) {
                adapter.log.error(`Failed to migrate key files: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        const obj = await adapter.getObjectAsync(`${adapter.namespace}`);
        if (obj?.native?.mqttKeys) {
            mqttKeys = obj.native.mqttKeys as keyof typeof mqttKeys;
        }

        if (!(mqttKeys?.privateKey && mqttKeys?.publicKey && mqttKeys?.certPem)) {
            adapter.log.info(`Create new keys for MQTT server.`);
            mqttKeys = { privateKey: '', publicKey: '', certPem: '' };

            // Schlüsselpaar generieren
            const prekeys = forge.pki.rsa.generateKeyPair(4096);
            mqttKeys.privateKey = forge.pki.privateKeyToPem(prekeys.privateKey);
            mqttKeys.publicKey = forge.pki.publicKeyToPem(prekeys.publicKey);

            // Zertifikat erstellen
            const cert = forge.pki.createCertificate();
            cert.publicKey = prekeys.publicKey;
            cert.serialNumber = '01'; // Eine eindeutige Seriennummer als HEX
            cert.validity.notBefore = new Date();
            cert.validity.notAfter = new Date();
            cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 1); // 1 Jahr gültig

            // Zertifikats-Infos (X.509 Subject & Issuer)
            const attrs = [
                { name: 'commonName', value: 'localhost' },
                { name: 'countryName', value: 'DE' },
                { name: 'organizationName', value: 'Meine Firma' },
            ];
            cert.setSubject(attrs);
            cert.setIssuer(attrs);

            // Selbstsignieren mit SHA-256
            cert.sign(prekeys.privateKey, forge.md.sha256.create());

            // PEM-Format exportieren
            mqttKeys.certPem = forge.pki.certificateToPem(cert);

            // In Dateien speichern

            // Schlüssel in Objekt speichern
            await adapter.extendObject(`${adapter.namespace}`, {
                type: 'meta',
                native: {
                    mqttKeys,
                },
            });
        }
        const instance = new MQTTServerClass(adapter, port, username, password, path, mqttKeys, testCase, guests);
        await instance.start(port);
        return instance;
    }

    constructor(
        adapter: AdapterClassDefinition,
        port: number,
        username: string,
        password: string,
        path: string,
        keyPair: Record<string, string>,
        testCase: boolean = false,
        guests?: MqttGuestStore,
    ) {
        super(adapter, 'mqttServer');
        const persistence = aedesPersistencelevel(new Level(path));
        storeRetainedInBackground(persistence, (action, topic, e) =>
            this.log.warn(
                `Retained message could not be ${action === 'store' ? 'stored' : 'read'}: topic="${topic}", ${String(e)}`,
            ),
        );
        this.closePersistence = () => persistence.destroy();

        this.aedes = new Aedes({ persistence: persistence, drainTimeout: DRAIN_TIMEOUT_MS });
        // without a listener an error reported by the broker would end the adapter
        this.aedes.addListener('error', (err: unknown) => {
            this.log.warn(`MQTT broker error: ${String(err)}`);
        });
        if (testCase) {
            //nothing
        }
        this.server = factory.createServer(this.aedes, {
            tls: {
                key: Buffer.from(keyPair.privateKey),
                cert: Buffer.from(keyPair.certPem),
            },
        });
        //this.server = createServer(this.aedes.handle);

        // Logge explizit Fehler beim Server-Socket (z. B. Port schon belegt)
        this.server.on('error', err => {
            this.ready = false;
            this.log.error(`MQTT server error on port ${port}: ${String(err)}`);
        });
        this.aedes.authenticate = (
            client: Client,
            un: Readonly<string | undefined>,
            pw: Readonly<Buffer | undefined>,
            callback: any,
        ) => {
            if (guests && un !== undefined && un !== username && pw !== undefined) {
                void this.confirmGuest(guests, client, un, pw).then(confirmed => callback(null, confirmed));
                return;
            }
            const confirm = username === un && password === pw?.toString();
            if (!confirm) {
                this.log.warn(`Login denied: client="${client.id}", username="${un ?? 'undefined'}"`);
            } else {
                this.log.debug(`Client "${client.id}" login successful (user="${un ?? 'undefined'}").`);
                this.mainClients.add(client);
                if (!client.closed) {
                    this.displacePendingGuests(client.id);
                    this.addPendingClient(client);
                }
            }
            callback(null, confirm);
        };
        this.aedes.preConnect = (client, packet, callback) => {
            const willError = packet.will ? this.checkWillTopic(packet.will.topic) : '';
            if (willError) {
                this.log.warn(
                    `Connection denied: client="${packet.clientId}", username="${packet.username ?? 'undefined'}" (${willError})`,
                );
                // only an error closes the connection
                callback(new Error(willError), false);
                return;
            }
            if (packet.username !== username) {
                // Guests never get a persistent session: aedes would store all filters of a SUBSCRIBE (also the
                // denied ones), queue their messages and deliver them with the next connection.
                packet.clean = true;
                // aedes stores the will before it checks it and publishes it after a crash without knowing the user
                if (packet.will && !guestMayPublish(packet.will.topic)) {
                    this.forbiddenWills.add(client);
                }
            }
            callback(null, true);
        };
        const defaultAuthorizePublish = this.aedes.authorizePublish;
        this.aedes.authorizePublish = (client, packet, callback) => {
            // a will another broker run left behind only shares the client id with this guest
            const isOldWill = 'brokerId' in packet && packet.brokerId !== this.aedes.id;
            // without a client it is the broker itself
            if (!client || this.mainClients.has(client) || isOldWill) {
                defaultAuthorizePublish(client, packet, callback);
                return;
            }
            const guest = this.guestNames.get(client);
            if (guest === undefined) {
                // aedes already handles packets that arrive before the login is checked
                this.log.warn(`Publish denied: client="${client.id}" is not logged in, topic="${packet.topic}"`);
                callback(new Error('not logged in'));
                return;
            }
            if (guestMayPublish(packet.topic)) {
                callback(null);
                return;
            }
            this.log.warn(`Publish denied: guest="${guest}", topic="${packet.topic}"`);
            callback(new Error('topic not allowed'));
        };
        const defaultAuthorizeSubscribe = this.aedes.authorizeSubscribe;
        this.aedes.authorizeSubscribe = (client, subscription, callback) => {
            if (this.mainClients.has(client)) {
                defaultAuthorizeSubscribe(client, subscription, callback);
                return;
            }
            const guest = this.guestNames.get(client);
            if (guest === undefined) {
                this.log.warn(
                    `Subscribe denied: client="${client.id}" is not logged in, topic="${subscription.topic}"`,
                );
                callback(null, null);
                return;
            }
            if (guestMaySubscribe(subscription.topic)) {
                callback(null, subscription);
                return;
            }
            this.log.warn(`Subscribe denied: guest="${guest}", topic="${subscription.topic}"`);
            callback(null, null);
        };
        const defaultAuthorizeForward = this.aedes.authorizeForward;
        this.aedes.authorizeForward = (client, packet) =>
            this.mainClients.has(client) || (this.guestNames.has(client) && guestMaySubscribe(packet.topic))
                ? defaultAuthorizeForward(client, packet)
                : null;
        this.aedes.on('clientDisconnect', (client: Client) => {
            if (this.activeClients.get(client.id) === client) {
                this.activeClients.delete(client.id);
            }
        });
        this.aedes.on('client', (client: Client) => {
            this.pendingClients.delete(client);
            this.activeClients.set(client.id, client);
            if (this.guestNames.has(client)) {
                if (this.revokedClients.has(client)) {
                    client.close();
                }
                // the rest is for panels
                return;
            }
            for (const key in this.callbacks) {
                if (this.callbacks[key]) {
                    if (client.id.startsWith(key)) {
                        if (this.adapter.config.debugLogMqtt) {
                            this.log.debug(`Client ${client.id} connected. Call callback.`);
                        }
                        if (this.callbacks[key].timeout) {
                            this.adapter.clearTimeout(this.callbacks[key].timeout);
                            this.callbacks[key].timeout = undefined;
                        }
                        this.callbacks[key].callback();
                        delete this.callbacks[key];
                    }
                }
            }
            const interval: ioBroker.Interval | undefined = this.adapter.setInterval(
                index => {
                    if (this.controller) {
                        const result = this.controller.mqttClientConnected(client.id);
                        if (result) {
                            this.log.debug(`Client ${client.id} connected.`);
                        }
                        if (result || result === undefined) {
                            this.adapter.clearInterval(this.intervals[index]);
                            this.intervals[index] = undefined;

                            // clear outdated intervals from top to bottom. Break if one is not undefined
                            for (let a = this.intervals.length - 1; a >= 0; a--) {
                                if (this.intervals[a] === undefined) {
                                    this.intervals.splice(a, 1);
                                } else {
                                    break;
                                }
                            }
                        }
                    }
                },
                1000,
                this.intervals.length,
            );
            this.intervals.push(interval);
        });
    }

    /** Most levels a topic may have; aedes has the value, but not in its types */
    private get maxTopicLevels(): number {
        return 'maxTopicLevels' in this.aedes && typeof this.aedes.maxTopicLevels === 'number'
            ? this.aedes.maxTopicLevels
            : DEFAULT_MAX_TOPIC_LEVELS;
    }

    /**
     * Can the broker publish a last will with this topic? If not, aedes stores it all the same, but can neither
     * publish nor delete it after a crash.
     *
     * @param topic topic of the last will
     * @returns what is wrong with it, empty if nothing
     */
    private checkWillTopic(topic: string): string {
        if (topic.split('/').length > this.maxTopicLevels) {
            return 'topic of the last will has too many levels';
        }
        return topic.startsWith(SYS_PREFIX) ? `topic of the last will is reserved (${SYS_PREFIX})` : '';
    }

    /**
     * Remembers a client between its login and its registration in the broker. If that fails in between, the
     * broker reports nothing, but closes the connection.
     *
     * @param client the client
     */
    private addPendingClient(client: Client): void {
        this.pendingClients.add(client);
        client.conn.once('close', () => this.pendingClients.delete(client));
    }

    /**
     * Closes all connections of a guest (deleted or new password).
     *
     * @param name name of the guest
     */
    disconnectGuest(name: string): void {
        for (const client of this.pendingClients) {
            if (this.guestNames.get(client) === name) {
                this.revokedClients.add(client);
            }
        }
        for (const client of [...this.activeClients.values()]) {
            if (this.guestNames.get(client) === name) {
                client.close();
            }
        }
    }

    /**
     * Login of a guest.
     *
     * @param guests the known guests
     * @param client the connecting client
     * @param name user name
     * @param password password as received
     * @returns true if the client may connect
     */
    private async confirmGuest(
        guests: MqttGuestStore,
        client: Client,
        name: string,
        password: Buffer,
    ): Promise<boolean> {
        let reason = '';
        try {
            if (!(await guests.verify(name, password))) {
                reason = 'wrong user or password';
            } else if (this.forbiddenWills.has(client)) {
                reason = 'topic of the last will not allowed';
            } else if (this.isClientIdTaken(client.id, name)) {
                reason = 'client id is used by another client';
            }
        } catch (e) {
            reason = String(e);
        }
        if (client.closed) {
            return false;
        }
        if (reason) {
            this.log.warn(`Login denied: client="${client.id}", username="${name}" (${reason})`);
            return false;
        }
        this.guestNames.set(client, name);
        this.addPendingClient(client);
        this.log.debug(`Client "${client.id}" login successful (guest="${name}").`);
        return true;
    }

    /**
     * Would a guest with this client id throw out somebody else? The broker closes the older connection with the
     * same id. Only a guest's own older connection may be replaced.
     *
     * @param id client id
     * @param name name of the guest
     * @returns true if the id is in use by the main user or another guest
     */
    private isClientIdTaken(id: string, name: string): boolean {
        const active = this.activeClients.get(id);
        return [...this.pendingClients, ...(active ? [active] : [])].some(
            c => !c.closed && c.id === id && this.guestNames.get(c) !== name,
        );
    }

    /**
     * The main user takes a client id that a guest is just about to register: the guest would come second and
     * throw the panel out, so it gets another id and is closed.
     *
     * @param id client id
     */
    private displacePendingGuests(id: string): void {
        for (const client of this.pendingClients) {
            if (client.id === id && this.guestNames.has(client)) {
                client.id = `displaced_${randomUUID()}`;
                this.revokedClients.add(client);
            }
        }
    }

    async start(port: number): Promise<void> {
        // aedes 1.x: broker.closed is true after construction until listen() is called.
        // Without listen(), the connect handler silently drops CONNACK.
        await this.aedes.listen();
        await new Promise<void>((resolve, reject) => {
            this.server.once('error', reject);
            this.server.listen(port, () => {
                this.server.removeListener('error', reject);
                this.ready = true;
                this.log.info(`MQTT server started and listening on port ${port}`);
                void registerUsedResource(this.adapter, 'tcpPort', { port });
                resolve();
            });
        });
    }

    /** Stops the server. Resolves when the database is closed, at the latest after {@link CLOSE_TIMEOUT_MS} */
    async destroy(): Promise<void> {
        void this.delete();
        for (let a = this.intervals.length - 1; a >= 0; a--) {
            if (this.intervals[a] !== undefined) {
                this.adapter.clearInterval(this.intervals[a]);
            }
        }
        this.intervals = [];
        this.server.close();
        const closed = new Promise<void>(resolve => this.aedes.close(() => resolve()))
            .then(() => this.closePersistence())
            .catch(e => this.log.warn(`MQTT database could not be closed: ${String(e)}`));
        // not adapter.setTimeout: it refuses to work while the adapter is stopping
        await Promise.race([closed, sleep(CLOSE_TIMEOUT_MS, undefined, { ref: false })]);
    }
}
