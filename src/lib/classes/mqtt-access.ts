import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import type { AdapterClassDefinition } from '../controller/library';

/** sendTo command: another adapter or a script asks for its own login to the internal broker */
export const SENDTO_GET_MQTT_ACCESS_COMMAND = 'getMqttAccess';

/** Object (below the instance namespace) that holds the guests (salt + hash, never the password) */
export const MQTT_GUESTS_OBJECT_ID = 'mqtt.guests';

/** How long the admin button allows one request */
export const MQTT_ACCESS_UNLOCK_MS = 3 * 60 * 1000;

/** The only topics a guest may publish to; everything below may be subscribed */
const GUEST_TOPIC_PREFIX = 'nlui-ble/';

/** Online state of the panels (Tasmota last will), read only for guests */
const PANEL_LWT_SUFFIX = '/tele/LWT';

const PASSWORD_BYTES = 32;
const SALT_BYTES = 16;
const HASH_BYTES = 32;

/** One guest as stored in the object */
export type MqttGuestRecord = {
    name: string;
    /** base64url */
    salt: string;
    /** scrypt hash of the password, base64url */
    hash: string;
    /** ms since epoch */
    createdAt: number;
};

/** What the admin shows */
export type MqttGuestSummary = Pick<MqttGuestRecord, 'name' | 'createdAt'>;

export type MqttAccessErrorCode = 'noInternalBroker' | 'locked' | 'invalidName' | 'noAddress' | 'saveFailed';

export type MqttAccessError = { error: MqttAccessErrorCode; message: string };

export type MqttAccessGranted = {
    ok: true;
    host: string;
    hosts: string[];
    port: number;
    tls: true;
    rejectUnauthorized: false;
    username: string;
    password: string;
    topics: string[];
};

/** Answer of mqttAccessList, mqttAccessUnlock and mqttAccessDelete */
export type MqttAccessListResult = {
    /** the internal broker is running */
    active: boolean;
    /** time left for a request, 0 = locked */
    remainingMs: number;
    guests: MqttGuestSummary[];
    /** the admin shows the access: a panel with Bluetooth, a guest or a running permission exists */
    relevant: boolean;
};

/** The adapter functions the store needs */
export type MqttGuestStoreAdapter = Pick<AdapterClassDefinition, 'getObjectAsync' | 'setObjectAsync'> & {
    log: Pick<ioBroker.Log, 'warn'>;
};

/** The adapter functions the gate needs */
export type MqttAccessGateAdapter = Pick<AdapterClassDefinition, 'setTimeout' | 'clearTimeout'>;

/**
 * May a guest publish to this topic (also as last will)?
 *
 * @param topic concrete topic
 * @returns true if allowed
 */
export function guestMayPublish(topic: string): boolean {
    return topic.length > GUEST_TOPIC_PREFIX.length && topic.startsWith(GUEST_TOPIC_PREFIX) && !/[+#]/.test(topic);
}

/**
 * May a guest subscribe to this filter? Everything below `nlui-ble/` and the exact LWT topic of a panel.
 *
 * @param filter topic filter
 * @returns true if allowed
 */
export function guestMaySubscribe(filter: string): boolean {
    if (filter.startsWith(GUEST_TOPIC_PREFIX)) {
        return filter.length > GUEST_TOPIC_PREFIX.length;
    }
    return !/[+#]/.test(filter) && !filter.startsWith('$') && filter.endsWith(PANEL_LWT_SUFFIX);
}

/**
 * Does a message come from the admin? Only its button may allow a request, otherwise an adapter or
 * script could allow its own one.
 *
 * @param from `obj.from` of the message
 * @returns true for an admin instance
 */
export function isAdminSender(from: string): boolean {
    return /^system\.adapter\.admin\.\d+$/.test(from);
}

/**
 * Checks the field `iam` of a request.
 *
 * @param value the field
 * @param mainUsername user of the panels, not available for guests
 * @returns the trimmed name or undefined if it is not usable
 */
export function parseGuestName(value: unknown, mainUsername: string): string | undefined {
    if (typeof value !== 'string') {
        return undefined;
    }
    const name = value.trim();
    return /^[A-Za-z0-9._-]{1,64}$/.test(name) && name !== mainUsername ? name : undefined;
}

/**
 * Network addresses (IPv4) of the host this adapter runs on, never loopback.
 *
 * @param preferred address selected in the admin (`internalServerIp`); comes first if the host has it
 * @param interfaces the interfaces of the host
 * @returns the addresses
 */
export function hostAddresses(
    preferred: string | undefined,
    interfaces: ReturnType<typeof networkInterfaces> = networkInterfaces(),
): string[] {
    const addresses = new Set<string>();
    for (const list of Object.values(interfaces)) {
        for (const info of list ?? []) {
            if (info.family === 'IPv4' && !info.internal) {
                addresses.add(info.address);
            }
        }
    }
    const result = [...addresses];
    return preferred && addresses.has(preferred) ? [preferred, ...result.filter(a => a !== preferred)] : result;
}

/**
 * Hash of a password; asynchronous, so the broker keeps serving the displays meanwhile.
 *
 * @param password the password
 * @param salt the salt, base64url
 * @returns the hash
 */
function hashPassword(password: string | Buffer, salt: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scrypt(password, Buffer.from(salt, 'base64url'), HASH_BYTES, (err, key) => (err ? reject(err) : resolve(key)));
    });
}

function isRecord(value: unknown): value is MqttGuestRecord {
    return (
        typeof value === 'object' &&
        value !== null &&
        'name' in value &&
        typeof value.name === 'string' &&
        'salt' in value &&
        typeof value.salt === 'string' &&
        'hash' in value &&
        typeof value.hash === 'string' &&
        'createdAt' in value &&
        typeof value.createdAt === 'number'
    );
}

/**
 * Guests of the internal broker, persisted in the object `<namespace>.mqtt.guests` (`native.guests`).
 * An own object instead of the instance settings, because writing those restarts the adapter.
 */
export class MqttGuestStore {
    private readonly adapter: MqttGuestStoreAdapter;
    private guests = new Map<string, MqttGuestRecord>();
    private loading: Promise<void> | undefined;
    /** changes run one after another, otherwise one would overwrite the other */
    private queue: Promise<unknown> = Promise.resolve();

    constructor(adapter: MqttGuestStoreAdapter) {
        this.adapter = adapter;
    }

    /**
     * Reads the guests once. A failed read is reported and tried again with the next call.
     */
    load(): Promise<void> {
        this.loading ??= this.read().catch(e => {
            this.loading = undefined;
            throw e;
        });
        return this.loading;
    }

    /** name and creation time of every guest */
    summaries(): MqttGuestSummary[] {
        return [...this.guests.values()].map(({ name, createdAt }) => ({ name, createdAt }));
    }

    /**
     * Creates a guest with a new password; replaces the password of an existing one.
     *
     * @param name checked name
     * @returns the password, only known here
     */
    async create(name: string): Promise<string> {
        const password = randomBytes(PASSWORD_BYTES).toString('base64url');
        const salt = randomBytes(SALT_BYTES).toString('base64url');
        const hash = (await hashPassword(password, salt)).toString('base64url');
        await this.change(guests => guests.set(name, { name, salt, hash, createdAt: Date.now() }));
        return password;
    }

    /**
     * Removes a guest.
     *
     * @param name name of the guest
     * @returns true if it existed
     */
    async remove(name: string): Promise<boolean> {
        let removed = false;
        await this.change(guests => {
            removed = guests.delete(name);
        });
        return removed;
    }

    /**
     * Checks a login.
     *
     * @param name user name
     * @param password password as received
     * @returns true if the guest exists and the password matches
     */
    async verify(name: string, password: Buffer): Promise<boolean> {
        await this.load();
        const guest = this.guests.get(name);
        if (!guest) {
            return false;
        }
        const expected = Buffer.from(guest.hash, 'base64url');
        const actual = await hashPassword(password, guest.salt);
        // deleted or replaced while the hash was calculated: the old password is no longer valid
        return (
            expected.length === actual.length && timingSafeEqual(expected, actual) && this.guests.get(name) === guest
        );
    }

    private async read(): Promise<void> {
        const obj = await this.adapter.getObjectAsync(MQTT_GUESTS_OBJECT_ID);
        const raw: unknown = obj?.native?.guests;
        const list: unknown[] = Array.isArray(raw) ? raw : [];
        const valid = list.filter(isRecord);
        if (valid.length !== list.length) {
            this.adapter.log.warn(`${MQTT_GUESTS_OBJECT_ID}: ${list.length - valid.length} invalid guest(s) ignored`);
        }
        this.guests = new Map(valid.map(g => [g.name, g]));
    }

    /**
     * Applies a change: written first, effective only if writing worked.
     *
     * @param apply changes the copy it gets
     */
    private change(apply: (guests: Map<string, MqttGuestRecord>) => void): Promise<void> {
        const run = async (): Promise<void> => {
            await this.load();
            const next = new Map(this.guests);
            apply(next);
            await this.adapter.setObjectAsync(MQTT_GUESTS_OBJECT_ID, {
                type: 'meta',
                common: {
                    name: 'Guests of the internal MQTT server',
                    type: 'meta.user',
                    expert: true,
                },
                native: { guests: [...next.values()] },
            });
            this.guests = next;
        };
        const result = this.queue.then(run);
        this.queue = result.catch(() => undefined);
        return result;
    }
}

/** Time window opened by the admin button; allows one successful request. In memory only. */
export class MqttAccessGate {
    private readonly adapter: MqttAccessGateAdapter;
    private timer: ioBroker.Timeout | undefined;
    private expiresAt = 0;

    constructor(adapter: MqttAccessGateAdapter) {
        this.adapter = adapter;
    }

    /** time left in ms, 0 = locked */
    get remainingMs(): number {
        return Math.max(0, this.expiresAt - Date.now());
    }

    /** Allows one request for the next 3 minutes. */
    open(): void {
        this.openUntil(Date.now() + MQTT_ACCESS_UNLOCK_MS);
    }

    /**
     * Uses the permission up. Synchronous, so only one of several simultaneous requests gets it.
     *
     * @returns end of the window for `restore()`, undefined if locked
     */
    consume(): number | undefined {
        const expiresAt = this.remainingMs > 0 ? this.expiresAt : undefined;
        this.close();
        return expiresAt;
    }

    /**
     * Gives an unused permission back, as long as its time is not over.
     *
     * @param expiresAt result of `consume()`
     */
    restore(expiresAt: number): void {
        if (expiresAt > Date.now() && expiresAt > this.expiresAt) {
            this.openUntil(expiresAt);
        }
    }

    /** Locks and stops the timer. */
    close(): void {
        this.expiresAt = 0;
        if (this.timer) {
            this.adapter.clearTimeout(this.timer);
            this.timer = undefined;
        }
    }

    private openUntil(expiresAt: number): void {
        this.close();
        this.expiresAt = expiresAt;
        this.timer = this.adapter.setTimeout(() => this.close(), expiresAt - Date.now());
    }
}

export type MqttAccessOptions = {
    adapter: MqttGuestStoreAdapter & MqttAccessGateAdapter & { log: Pick<ioBroker.Log, 'info' | 'warn' | 'error'> };
    /** the internal broker is configured and running */
    isBrokerActive: () => boolean;
    /** at least one panel runs the Tasmota image with Bluetooth */
    hasBlePanel: () => boolean;
    /** closes all connections of a guest */
    disconnectGuest: (name: string) => void;
    mainUsername: string;
    port: number;
    /** addresses of this host */
    addresses: () => string[];
};

/** Answers the messages around the guest access to the internal broker. */
export class MqttAccess {
    readonly store: MqttGuestStore;
    readonly gate: MqttAccessGate;
    private readonly options: MqttAccessOptions;

    constructor(options: MqttAccessOptions) {
        this.options = options;
        this.store = new MqttGuestStore(options.adapter);
        this.gate = new MqttAccessGate(options.adapter);
    }

    /**
     * `getMqttAccess`: creates the login of the caller.
     *
     * @param message `{ iam: string }`
     * @returns the login or an error
     */
    async request(message: unknown): Promise<MqttAccessGranted | MqttAccessError> {
        const { adapter, mainUsername, port } = this.options;
        if (!this.options.isBrokerActive()) {
            return this.noInternalBroker();
        }
        const iam = typeof message === 'object' && message !== null && 'iam' in message ? message.iam : undefined;
        const name = parseGuestName(iam, mainUsername);
        if (name === undefined) {
            return {
                error: 'invalidName',
                message: 'Field "iam" must be a name of 1 to 64 characters (A-Z a-z 0-9 . _ -) that is not in use',
            };
        }
        const hosts = this.options.addresses();
        if (hosts.length === 0) {
            return { error: 'noAddress', message: 'This host has no IPv4 network address' };
        }
        // before the first await: a second request at the same time finds the gate closed
        const permission = this.gate.consume();
        if (permission === undefined) {
            return {
                error: 'locked',
                message: 'Not allowed. Press the button for the MQTT access in the admin of the adapter and try again',
            };
        }
        let password: string;
        try {
            password = await this.store.create(name);
        } catch (e) {
            this.gate.restore(permission);
            adapter.log.error(`MQTT access for "${name}" could not be saved: ${String(e)}`);
            return { error: 'saveFailed', message: 'The access could not be saved, see the log of the adapter' };
        }
        // connections with a replaced password
        this.options.disconnectGuest(name);
        adapter.log.info(`MQTT access for "${name}" created`);
        return {
            ok: true,
            host: hosts[0],
            hosts,
            port,
            tls: true,
            rejectUnauthorized: false,
            username: name,
            password,
            topics: [`${GUEST_TOPIC_PREFIX}#`],
        };
    }

    /**
     * `mqttAccessUnlock`: allows one request for 3 minutes.
     *
     * @returns the list or an error
     */
    async unlock(): Promise<MqttAccessListResult | MqttAccessError> {
        if (!this.options.isBrokerActive()) {
            return this.noInternalBroker();
        }
        this.gate.open();
        return this.list();
    }

    /**
     * `mqttAccessList`: the guests without any secrets.
     *
     * @returns the list
     */
    async list(): Promise<MqttAccessListResult> {
        await this.store.load();
        const remainingMs = this.gate.remainingMs;
        const guests = this.store.summaries();
        return {
            active: this.options.isBrokerActive(),
            remainingMs,
            guests,
            relevant: remainingMs > 0 || guests.length > 0 || this.options.hasBlePanel(),
        };
    }

    /**
     * `mqttAccessDelete`: removes a guest and closes its connections.
     *
     * @param message `{ name: string }`
     * @returns the remaining guests
     */
    async remove(message: unknown): Promise<MqttAccessListResult & { ok: boolean }> {
        const name = typeof message === 'object' && message !== null && 'name' in message ? message.name : undefined;
        const ok = typeof name === 'string' && (await this.store.remove(name));
        if (ok) {
            this.options.disconnectGuest(name);
            this.options.adapter.log.info(`MQTT access for "${name}" removed`);
        }
        return { ok, ...(await this.list()) };
    }

    private noInternalBroker(): MqttAccessError {
        return { error: 'noInternalBroker', message: 'The internal MQTT server of this instance is not running' };
    }
}
