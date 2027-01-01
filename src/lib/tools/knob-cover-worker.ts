/**
 * Worker thread of {@link ./knob-cover}: decodes one cover and ends. The adapter stops it when it takes too long, and
 * a picture that needs too much memory only ends this thread.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { decodeCover } from './knob-cover-decode';

if (parentPort) {
    try {
        if (!(workerData instanceof Uint8Array)) {
            throw new Error('no data');
        }
        const pixels = decodeCover(workerData);
        parentPort.postMessage({ pixels }, [pixels.buffer]);
    } catch (e) {
        parentPort.postMessage({ error: e instanceof Error ? e.message : String(e) });
    }
}
