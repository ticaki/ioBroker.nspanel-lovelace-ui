/**
 * HTTP API of Tasmota (`SetOption128`): 1 = commands over HTTP (`/cm`) are answered, 0 = only requests of Tasmota's own
 * web page. The option takes effect at once and is switched over MQTT. Some processes of the adapter need HTTP (Berry
 * driver, TFT, restart, setup): {@link HttpApiControl} switches the HTTP API on for them and back off afterwards.
 */
import { readSetOptionFlag5 } from './tasmota-wifi';

/** ms to wait for the answer of Tasmota to `SetOption128` */
const ANSWER_TIMEOUT_MS = 2000;

/**
 * Reads the HTTP API from a parsed `Status 0` answer.
 *
 * @param status parsed json of `stat/STATUS0`
 * @returns true = on, false = off, undefined = the answer does not tell it
 */
export function parseHttpApiStatus(status: unknown): boolean | undefined {
    if (typeof status !== 'object' || status === null || !('StatusLOG' in status)) {
        return undefined;
    }
    const log = status.StatusLOG;
    return typeof log === 'object' && log !== null && 'SetOption' in log
        ? readSetOptionFlag5(log.SetOption, 128)
        : undefined;
}

/**
 * Reads the answer to the command `SetOption128`.
 *
 * @param answer parsed json of `stat/RESULT`, e.g. `{"SetOption128":"ON"}`
 * @returns true = on, false = off, undefined = the answer of another command
 */
export function parseHttpApiAnswer(answer: unknown): boolean | undefined {
    if (typeof answer !== 'object' || answer === null || !('SetOption128' in answer)) {
        return undefined;
    }
    switch (answer.SetOption128) {
        case 'ON':
        case 1:
            return true;
        case 'OFF':
        case 0:
            return false;
        default:
            return undefined;
    }
}

/** The HTTP API of a panel is off and the adapter must not switch it on */
export class HttpApiOffError extends Error {
    constructor(topic: string) {
        super(
            `The HTTP API of the panel ${topic} is off (SetOption128 0) and the adapter must not switch it on - nothing done. Switch it on at the panel (service pages, System) or allow the adapter to do it (admin, global settings).`,
        );
        this.name = 'HttpApiOffError';
    }
}

/** The panel a process talks to over HTTP */
export interface HttpApiTarget {
    /** id of the panel in the object tree */
    id: string;
    topic: string;
    /** the requests carry the `Referer` that Tasmota answers also with the HTTP API off (NSKnob): no need to switch */
    referer: boolean;
}

/** What {@link HttpApiControl} needs from the adapter */
export interface HttpApiControlOptions {
    /** option of the admin: the adapter may switch the HTTP API on for a while */
    allowed: () => boolean;
    publish: (topic: string, payload: string) => Promise<void>;
    /** the listener is removed when it returns true */
    subscribe: (topic: string, listener: (topic: string, message: string) => Promise<boolean>) => Promise<void>;
    unsubscribe: (listener: (topic: string, message: string) => Promise<boolean>) => void;
    /** calls back after ms, gives back how to cancel it */
    timer: (callback: () => void, ms: number) => () => void;
    /** the HTTP API was switched on by the adapter and has to go off again - kept over a restart of the adapter */
    isRestorePending: (id: string) => boolean;
    setRestorePending: (id: string, pending: boolean) => Promise<void>;
    log: Pick<ioBroker.Logger, 'debug' | 'info' | 'warn'>;
}

/** Switches the HTTP API of the panels on for processes of the adapter and back off afterwards */
export class HttpApiControl {
    /** running processes per panel */
    private readonly active = new Map<string, number>();
    /** switching one after the other per panel: a process must not start between the check and the restore of another */
    private readonly queue = new Map<string, Promise<void>>();

    constructor(private readonly options: HttpApiControlOptions) {}

    /**
     * Runs a process that needs HTTP to a panel. A HTTP API that is off is on meanwhile, afterwards it is switched off
     * again, also after an error.
     *
     * @param target the panel, undefined = not known over MQTT (a new device): the process runs as it is
     * @param work the process
     * @param after what the process does to the panel
     * @param after.restarts the panel restarts: the restore is repeated when it is back
     * @param after.forget the process resets the settings of the panel, there is nothing to restore when it succeeded
     * @param after.topic topic of the panel afterwards, default the one of the target
     * @returns the result of the process
     * @throws {HttpApiOffError} when the HTTP API is off and the adapter must not switch it on
     */
    async run<T>(
        target: HttpApiTarget | undefined,
        work: () => Promise<T>,
        after: { restarts?: boolean; forget?: boolean; topic?: () => string } = {},
    ): Promise<T> {
        if (!target || (target.referer && this.options.allowed())) {
            return await work();
        }
        const { id } = target;
        this.active.set(id, (this.active.get(id) ?? 0) + 1);
        let forget = false;
        try {
            await this.inTurn(id, () => this.prepare(target));
            const result = await work();
            forget = after.forget === true;
            return result;
        } finally {
            const left = (this.active.get(id) ?? 1) - 1;
            if (left > 0) {
                this.active.set(id, left);
            } else {
                this.active.delete(id);
                if (forget) {
                    await this.cancel(id);
                } else {
                    const topic = after.topic?.() ?? target.topic;
                    await this.inTurn(id, () => this.restore(id, topic, after.restarts === true));
                }
            }
        }
    }

    /**
     * The panel is back (`tele/INFO1`) or told its state (`stat/STATUS0`): brings the restore to an end that got lost
     * while the panel restarted or the adapter was stopped.
     *
     * @param id id of the panel
     * @param topic topic of the panel
     * @param on reported state, undefined = unknown
     */
    async onPanelReport(id: string, topic: string, on?: boolean): Promise<void> {
        if (this.active.has(id) || !this.options.isRestorePending(id)) {
            return;
        }
        if (on === false) {
            await this.cancel(id);
            return;
        }
        await this.inTurn(id, () => this.restore(id, topic, false));
    }

    /**
     * Somebody switches the HTTP API on purpose: that counts, nothing is restored any more.
     *
     * @param id id of the panel
     */
    async cancel(id: string): Promise<void> {
        if (this.options.isRestorePending(id)) {
            await this.options.setRestorePending(id, false);
        }
    }

    private async inTurn(id: string, step: () => Promise<void>): Promise<void> {
        const turn = (this.queue.get(id) ?? Promise.resolve()).then(step);
        const settled = turn.catch(() => {});
        this.queue.set(id, settled);
        try {
            await turn;
        } finally {
            if (this.queue.get(id) === settled) {
                this.queue.delete(id);
            }
        }
    }

    private async prepare({ id, topic }: HttpApiTarget): Promise<void> {
        const { log } = this.options;
        if ((await this.send(topic, '')) !== false) {
            // on, or no answer over MQTT (also a device that was flashed again): the request itself shows what works
            return;
        }
        if (!this.options.allowed()) {
            throw new HttpApiOffError(topic);
        }
        log.info(`HTTP API of ${topic} is off - switching it on for this process.`);
        // noted before it happens: a crash in between must not leave it on
        await this.options.setRestorePending(id, true);
        if ((await this.send(topic, '1', true)) !== true) {
            log.warn(`HTTP API of ${topic}: no confirmation that it is on.`);
        }
    }

    private async restore(id: string, topic: string, restarts: boolean): Promise<void> {
        if (this.active.has(id) || !this.options.isRestorePending(id)) {
            return;
        }
        const off = (await this.send(topic, '0', false)) === false;
        if (off && !restarts) {
            await this.cancel(id);
            this.options.log.info(`HTTP API of ${topic} is off again.`);
            return;
        }
        this.options.log.debug(`HTTP API of ${topic}: checked again as soon as the panel reports back.`);
    }

    /**
     * Sends `SetOption128` and waits for the answer.
     *
     * @param topic topic of the panel
     * @param payload '' asks for the state, '1' / '0' switch
     * @param expected only this state counts as answer
     * @returns the state, undefined without an answer
     */
    private async send(topic: string, payload: '' | '0' | '1', expected?: boolean): Promise<boolean | undefined> {
        const { publish, subscribe, unsubscribe, timer } = this.options;
        let done: (on: boolean | undefined) => void = () => {};
        const answer = new Promise<boolean | undefined>(resolve => {
            done = resolve;
        });
        const listener = async (_topic: string, message: string): Promise<boolean> => {
            let on: boolean | undefined;
            try {
                on = parseHttpApiAnswer(JSON.parse(message));
            } catch {
                // no json: the answer of another command
            }
            if (on === undefined || (expected !== undefined && on !== expected)) {
                return false;
            }
            done(on);
            return true;
        };
        await subscribe(`${topic}/stat/RESULT`, listener);
        const cancelTimer = timer(() => {
            unsubscribe(listener);
            done(undefined);
        }, ANSWER_TIMEOUT_MS);
        await publish(`${topic}/cmnd/SetOption128`, payload);
        const result = await answer;
        cancelTimer();
        return result;
    }
}
