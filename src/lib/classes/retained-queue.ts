import type { AedesPublishPacket } from 'aedes';
import { Readable } from 'node:stream';

/** The part of a promise aedes uses to learn that a retained packet is stored */
export interface RetainedStored {
    then(onStored: (value: void) => void): unknown;
}

/** The parts of an aedes persistence that are wrapped here */
export interface RetainedPersistence {
    storeRetained(packet: AedesPublishPacket): RetainedStored;
    createRetainedStream(pattern: string): Readable;
    createRetainedStreamCombi(patterns: string[]): Readable;
    destroy(): Promise<void>;
}

/** What failed with the retained packets; `topic` is the filter when reading */
export type RetainedErrorHandler = (action: 'store' | 'read', topic: string, error: unknown) => void;

/**
 * Calls back at once. A real promise calls back one microtask later, and in this time the next packet of the same
 * block of data, which is not retained, overtakes the retained one.
 */
const STORED: RetainedStored = {
    then(onStored: (value: void) => void): void {
        onStored();
    },
};

/**
 * Workaround for https://github.com/moscajs/aedes/issues/1185: aedes numbers a packet, then waits until a retained
 * packet is stored and delivers it afterwards. If another packet overtakes it, connected clients never get the
 * retained one (dropped as a duplicate). Here aedes does not wait: the packets are stored one after the other in the
 * background; reading retained packets and closing the database wait for the pending ones.
 * The ESPresense adapter uses the same workaround.
 *
 * @param persistence aedes persistence, is changed in place
 * @param onError called if a packet could not be stored or the retained packets could not be read
 */
export function storeRetainedInBackground(persistence: RetainedPersistence, onError: RetainedErrorHandler): void {
    const store = persistence.storeRetained.bind(persistence);
    const stream = persistence.createRetainedStream.bind(persistence);
    const streamCombi = persistence.createRetainedStreamCombi.bind(persistence);
    const destroy = persistence.destroy.bind(persistence);
    let queue: Promise<void> = Promise.resolve();

    persistence.storeRetained = packet => {
        // aedes goes on working with the packet, so keep its present state
        const copy = { ...packet };
        queue = queue
            .then(async () => {
                await store(copy);
            })
            .catch(e => onError('store', copy.topic, e));
        return STORED;
    };

    const afterQueue = (topic: string, open: () => Readable): Readable =>
        Readable.from(
            (async function* (): AsyncGenerator<unknown> {
                await queue;
                try {
                    yield* open();
                } catch (e) {
                    // aedes has no error handler on this stream, so an error would end the process
                    onError('read', topic, e);
                }
            })(),
        );
    persistence.createRetainedStream = pattern => afterQueue(pattern, () => stream(pattern));
    persistence.createRetainedStreamCombi = patterns => afterQueue(patterns.join(', '), () => streamCombi(patterns));
    persistence.destroy = async () => {
        await queue;
        await destroy();
    };
}
