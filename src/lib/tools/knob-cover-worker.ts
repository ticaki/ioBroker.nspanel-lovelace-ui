/**
 * Worker thread of {@link ./knob-picture}: decodes one picture (a cover or a picture of the user) and ends. The adapter
 * stops it when it takes too long, and a picture that needs too much memory only ends this thread.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { decodePicture } from './knob-cover-decode';
import type { DecodeJob } from './knob-picture';

/**
 * @param value what the adapter handed over
 * @returns true for a picture with its target and limits
 */
function isDecodeJob(value: unknown): value is DecodeJob {
    return (
        typeof value === 'object' &&
        value !== null &&
        'data' in value &&
        value.data instanceof Uint8Array &&
        'target' in value &&
        'limits' in value
    );
}

if (parentPort) {
    try {
        if (!isDecodeJob(workerData)) {
            throw new Error('no data');
        }
        const pixels = decodePicture(workerData.data, workerData.target, workerData.limits);
        parentPort.postMessage({ pixels }, [pixels.buffer]);
    } catch (e) {
        parentPort.postMessage({ error: e instanceof Error ? e.message : String(e) });
    }
}
