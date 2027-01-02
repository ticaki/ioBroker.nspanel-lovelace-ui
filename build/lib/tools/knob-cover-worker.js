"use strict";
var import_node_worker_threads = require("node:worker_threads");
var import_knob_cover_decode = require("./knob-cover-decode");
function isDecodeJob(value) {
  return typeof value === "object" && value !== null && "data" in value && value.data instanceof Uint8Array && "target" in value && "limits" in value;
}
if (import_node_worker_threads.parentPort) {
  try {
    if (!isDecodeJob(import_node_worker_threads.workerData)) {
      throw new Error("no data");
    }
    const pixels = (0, import_knob_cover_decode.decodePicture)(import_node_worker_threads.workerData.data, import_node_worker_threads.workerData.target, import_node_worker_threads.workerData.limits);
    import_node_worker_threads.parentPort.postMessage({ pixels }, [pixels.buffer]);
  } catch (e) {
    import_node_worker_threads.parentPort.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
}
//# sourceMappingURL=knob-cover-worker.js.map
