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
var http_api_exports = {};
__export(http_api_exports, {
  HttpApiControl: () => HttpApiControl,
  HttpApiOffError: () => HttpApiOffError,
  parseHttpApiAnswer: () => parseHttpApiAnswer,
  parseHttpApiStatus: () => parseHttpApiStatus
});
module.exports = __toCommonJS(http_api_exports);
var import_tasmota_wifi = require("./tasmota-wifi");
const ANSWER_TIMEOUT_MS = 2e3;
function parseHttpApiStatus(status) {
  if (typeof status !== "object" || status === null || !("StatusLOG" in status)) {
    return void 0;
  }
  const log = status.StatusLOG;
  return typeof log === "object" && log !== null && "SetOption" in log ? (0, import_tasmota_wifi.readSetOptionFlag5)(log.SetOption, 128) : void 0;
}
function parseHttpApiAnswer(answer) {
  if (typeof answer !== "object" || answer === null || !("SetOption128" in answer)) {
    return void 0;
  }
  switch (answer.SetOption128) {
    case "ON":
    case 1:
      return true;
    case "OFF":
    case 0:
      return false;
    default:
      return void 0;
  }
}
class HttpApiOffError extends Error {
  constructor(topic) {
    super(
      `The HTTP API of the panel ${topic} is off (SetOption128 0) and the adapter must not switch it on - nothing done. Switch it on at the panel (service pages, System) or allow the adapter to do it (admin, global settings).`
    );
    this.name = "HttpApiOffError";
  }
}
class HttpApiControl {
  constructor(options) {
    this.options = options;
  }
  options;
  /** running processes per panel */
  active = /* @__PURE__ */ new Map();
  /** switching one after the other per panel: a process must not start between the check and the restore of another */
  queue = /* @__PURE__ */ new Map();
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
  async run(target, work, after = {}) {
    if (!target || target.referer && this.options.allowed()) {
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
  async onPanelReport(id, topic, on) {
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
  async cancel(id) {
    if (this.options.isRestorePending(id)) {
      await this.options.setRestorePending(id, false);
    }
  }
  async inTurn(id, step) {
    const turn = (this.queue.get(id) ?? Promise.resolve()).then(step);
    const settled = turn.catch(() => {
    });
    this.queue.set(id, settled);
    try {
      await turn;
    } finally {
      if (this.queue.get(id) === settled) {
        this.queue.delete(id);
      }
    }
  }
  async prepare({ id, topic }) {
    const { log } = this.options;
    if (await this.send(topic, "") !== false) {
      return;
    }
    if (!this.options.allowed()) {
      throw new HttpApiOffError(topic);
    }
    log.info(`HTTP API of ${topic} is off - switching it on for this process.`);
    await this.options.setRestorePending(id, true);
    if (await this.send(topic, "1", true) !== true) {
      log.warn(`HTTP API of ${topic}: no confirmation that it is on.`);
    }
  }
  async restore(id, topic, restarts) {
    if (this.active.has(id) || !this.options.isRestorePending(id)) {
      return;
    }
    const off = await this.send(topic, "0", false) === false;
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
  async send(topic, payload, expected) {
    const { publish, subscribe, unsubscribe, timer } = this.options;
    let done = () => {
    };
    const answer = new Promise((resolve) => {
      done = resolve;
    });
    const listener = async (_topic, message) => {
      let on;
      try {
        on = parseHttpApiAnswer(JSON.parse(message));
      } catch {
      }
      if (on === void 0 || expected !== void 0 && on !== expected) {
        return false;
      }
      done(on);
      return true;
    };
    await subscribe(`${topic}/stat/RESULT`, listener);
    const cancelTimer = timer(() => {
      unsubscribe(listener);
      done(void 0);
    }, ANSWER_TIMEOUT_MS);
    await publish(`${topic}/cmnd/SetOption128`, payload);
    const result = await answer;
    cancelTimer();
    return result;
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  HttpApiControl,
  HttpApiOffError,
  parseHttpApiAnswer,
  parseHttpApiStatus
});
//# sourceMappingURL=http-api.js.map
