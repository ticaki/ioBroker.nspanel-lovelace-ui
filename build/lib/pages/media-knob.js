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
var media_knob_exports = {};
__export(media_knob_exports, {
  KnobMediaPosition: () => KnobMediaPosition,
  knobMediaClock: () => knobMediaClock,
  parseMediaTime: () => parseMediaTime
});
module.exports = __toCommonJS(media_knob_exports);
var import_knob = require("../types/knob");
function knobMediaClock(clock, now) {
  const { durationMs, elapsedMs, ts, playing } = clock;
  if (typeof durationMs !== "number" || typeof elapsedMs !== "number" || !(durationMs > 0) || !(elapsedMs >= 0) || // the player reports a new title and still the length of the one before
  elapsedMs > durationMs) {
    return void 0;
  }
  const duration = durationMs / 1e3;
  const age = playing && typeof ts === "number" && now > ts ? now - ts : 0;
  const position = Math.min(duration, elapsedMs / 1e3 + (age < durationMs ? age / 1e3 : 0));
  return (0, import_knob.knobMediaTimes)(duration, position) ? { duration, position } : void 0;
}
function parseMediaTime(text) {
  const match = /^(?:(\d{1,3}):)?(\d{1,3}):(\d{2})$/.exec((text ?? "").trim());
  if (!match) {
    return null;
  }
  return (Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1e3;
}
class KnobMediaPosition {
  sent;
  /** The page is shown again or the knob got nothing yet */
  reset() {
    this.sent = void 0;
  }
  /**
   * The times to send. As long as the player is where the knob counts it, these are the ones of the last message:
   * a message that is the same as the last one is not sent again.
   *
   * @param clock where the player is now, undefined = no times
   * @param playing true while it plays
   * @param now the time now
   * @returns `last` = the times of the last message (the knob is right), `now` = the current ones
   */
  times(clock, playing, now) {
    const sent = this.sent;
    if (!sent) {
      return { last: clock, now: clock, jumped: true };
    }
    let jumped = playing !== sent.playing || clock === void 0 !== (sent.clock === void 0);
    if (!jumped && clock && sent.clock) {
      const counted = (0, import_knob.knobMediaPositionAt)(sent.clock.position, sent.clock.duration, sent.playing, now - sent.at);
      jumped = Math.floor(clock.duration) !== Math.floor(sent.clock.duration) || Math.abs(clock.position - counted) >= import_knob.KNOB_MEDIA_POSITION_JUMP_S;
    }
    return { last: jumped ? clock : sent.clock, now: clock, jumped };
  }
  /**
   * A message went out.
   *
   * @param clock the times in it
   * @param playing the state in it
   * @param now the time now
   */
  told(clock, playing, now) {
    this.sent = { clock, playing, at: now };
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KnobMediaPosition,
  knobMediaClock,
  parseMediaTime
});
//# sourceMappingURL=media-knob.js.map
