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
const STORED = {
  then(onStored) {
    onStored();
  }
};
function storeRetainedInBackground(persistence, onError) {
  const store = persistence.storeRetained.bind(persistence);
  const stream = persistence.createRetainedStream.bind(persistence);
  const streamCombi = persistence.createRetainedStreamCombi.bind(persistence);
  const destroy = persistence.destroy.bind(persistence);
  let queue = Promise.resolve();
  persistence.storeRetained = (packet) => {
    const copy = { ...packet };
    queue = queue.then(async () => {
      await store(copy);
    }).catch((e) => onError("store", copy.topic, e));
    return STORED;
  };
  const afterQueue = (topic, open) => import_node_stream.Readable.from(
    (async function* () {
      await queue;
      try {
        yield* open();
      } catch (e) {
        onError("read", topic, e);
      }
    })()
  );
  persistence.createRetainedStream = (pattern) => afterQueue(pattern, () => stream(pattern));
  persistence.createRetainedStreamCombi = (patterns) => afterQueue(patterns.join(", "), () => streamCombi(patterns));
  persistence.destroy = async () => {
    await queue;
    await destroy();
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  storeRetainedInBackground
});
//# sourceMappingURL=retained-queue.js.map
