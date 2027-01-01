"use strict";
var import_node_worker_threads = require("node:worker_threads");
var import_knob_cover_decode = require("./knob-cover-decode");
if (import_node_worker_threads.parentPort) {
  try {
    if (!(import_node_worker_threads.workerData instanceof Uint8Array)) {
      throw new Error("no data");
    }
    const pixels = (0, import_knob_cover_decode.decodeCover)(import_node_worker_threads.workerData);
    import_node_worker_threads.parentPort.postMessage({ pixels }, [pixels.buffer]);
  } catch (e) {
    import_node_worker_threads.parentPort.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
}
//# sourceMappingURL=knob-cover-worker.js.map
