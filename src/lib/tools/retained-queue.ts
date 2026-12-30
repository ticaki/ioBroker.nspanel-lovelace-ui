import { Readable } from 'node:stream';

/** What is needed of a retained packet here */
export interface RetainedPacket {
    topic: string;
}

/** What aedes uses of the promise returned by storeRetained: it only calls then(onFulfilled, onRejected) */
export interface StoreResult {
    then(onFulfilled: () => void, onRejected: (error: unknown) => void): unknown;
}

/** The parts of an aedes persistence that are wrapped here */
export interface RetainedPersistence {
    storeRetained(packet: RetainedPacket): StoreResult;
    createRetainedStream(pattern: string): Readable;
    createRetainedStreamCombi(patterns: string[]): Readable;
}

/** Reports success without waiting for the next microtask */
const AT_ONCE: StoreResult = {
    then(onFulfilled: () => void): void {
        onFulfilled();
    },
};

/**
 * Workaround for https://github.com/moscajs/aedes/issues/1185: aedes numbers a packet, then waits until a retained
 * packet is stored and delivers it afterwards. If another packet overtakes it, connected clients never get the
 * retained one (dropped as a duplicate). Here aedes does not wait: the packets are stored one after the other in the
 * background, and reading retained packets waits for the pending ones.
 *
 * Not even a resolved promise is fast enough: a client may send retained and other packets in one TCP chunk
 * (Tasmota does on connect: retained `tele/<topic>/LWT` followed by other messages), aedes handles them in the same
 * tick and the other packet still overtakes. So the answer is a thenable that calls back at once. Packets with QoS 1
 * or 2 can still be overtaken by QoS 0 packets in the same chunk, that wait is inside aedes.
 *
 * @param persistence aedes persistence, is changed in place
 * @param onError called if a packet could not be stored
 * @returns waits until everything received so far is stored
 */
export function storeRetainedInBackground(
    persistence: RetainedPersistence,
    onError: (topic: string, error: unknown) => void,
): () => Promise<void> {
    const store = persistence.storeRetained.bind(persistence);
    const stream = persistence.createRetainedStream.bind(persistence);
    const streamCombi = persistence.createRetainedStreamCombi.bind(persistence);
    let queue: Promise<void> = Promise.resolve();

    persistence.storeRetained = (packet: RetainedPacket): StoreResult => {
        // aedes goes on working with the packet, so keep its present state
        const copy = { ...packet };
        queue = queue
            .then(() => new Promise<void>((resolve, reject) => void store(copy).then(resolve, reject)))
            .catch((e: unknown) => onError(copy.topic, e));
        return AT_ONCE;
    };

    const afterQueue = (open: () => Readable): Readable =>
        Readable.from(
            (async function* (): AsyncGenerator<unknown> {
                await queue;
                yield* open();
            })(),
        );
    persistence.createRetainedStream = (pattern: string): Readable => afterQueue(() => stream(pattern));
    persistence.createRetainedStreamCombi = (patterns: string[]): Readable => afterQueue(() => streamCombi(patterns));

    return () => queue;
}
