"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var retained_queue_exports = {};
__export(retained_queue_exports, {
  storeRetainedInBackground: () => storeRetainedInBackground
});
module.exports = __toCommonJS(retained_queue_exports);
var import_node_stream = require("node:stream");
const AT_ONCE = {
  then(onFulfilled) {
    onFulfilled();
  }
};
function storeRetainedInBackground(persistence, onError) {
  const store = persistence.storeRetained.bind(persistence);
  const stream = persistence.createRetainedStream.bind(persistence);
  const streamCombi = persistence.createRetainedStreamCombi.bind(persistence);
  let queue = Promise.resolve();
  persistence.storeRetained = (packet) => {
    const copy = { ...packet };
    queue = queue.then(() => new Promise((resolve, reject) => void store(copy).then(resolve, reject))).catch((e) => onError(copy.topic, e));
    return AT_ONCE;
  };
  const afterQueue = (open) => import_node_stream.Readable.from(
    (async function* () {
      await queue;
      yield* open();
    })()
  );
  persistence.createRetainedStream = (pattern) => afterQueue(() => stream(pattern));
  persistence.createRetainedStreamCombi = (patterns) => afterQueue(() => streamCombi(patterns));
  return () => queue;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  storeRetainedInBackground
});
//# sourceMappingURL=retained-queue.js.map
