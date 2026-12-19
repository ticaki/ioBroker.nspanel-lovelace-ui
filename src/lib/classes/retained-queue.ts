import type { AedesPublishPacket } from 'aedes';
import { Readable } from 'node:stream';

/** The parts of an aedes persistence that are wrapped here */
export interface RetainedPersistence {
    storeRetained(packet: AedesPublishPacket): Promise<void>;
    createRetainedStream(pattern: string): Readable;
    createRetainedStreamCombi(patterns: string[]): Readable;
    destroy(): Promise<void>;
}

/**
 * Workaround for https://github.com/moscajs/aedes/issues/1185: aedes numbers a packet, then waits until a retained
 * packet is stored and delivers it afterwards. If another packet overtakes it, connected clients never get the
 * retained one (dropped as a duplicate). Here aedes does not wait: the packets are stored one after the other in the
 * background; reading retained packets and closing the database wait for the pending ones.
 * The ESPresense adapter uses the same workaround.
 *
 * @param persistence aedes persistence, is changed in place
 * @param onError called if a packet could not be stored
 */
export function storeRetainedInBackground(
    persistence: RetainedPersistence,
    onError: (topic: string, error: unknown) => void,
): void {
    const store = persistence.storeRetained.bind(persistence);
    const stream = persistence.createRetainedStream.bind(persistence);
    const streamCombi = persistence.createRetainedStreamCombi.bind(persistence);
    const destroy = persistence.destroy.bind(persistence);
    let queue: Promise<void> = Promise.resolve();

    persistence.storeRetained = packet => {
        // aedes goes on working with the packet, so keep its present state
        const copy = { ...packet };
        queue = queue.then(() => store(copy)).catch(e => onError(copy.topic, e));
        return Promise.resolve();
    };

    const afterQueue = (open: () => Readable): Readable =>
        Readable.from(
            (async function* (): AsyncGenerator<unknown> {
                await queue;
                yield* open();
            })(),
        );
    persistence.createRetainedStream = pattern => afterQueue(() => stream(pattern));
    persistence.createRetainedStreamCombi = patterns => afterQueue(() => streamCombi(patterns));
    persistence.destroy = async () => {
        await queue;
        await destroy();
    };
}
