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
var trashPickup_exports = {};
__export(trashPickup_exports, {
  TRASH_SHOWN_MAX: () => TRASH_SHOWN_MAX,
  TRASH_STATE_COUNT_MAX: () => TRASH_STATE_COUNT_MAX,
  getTrashSettings: () => getTrashSettings,
  nextTrashChangeDelay: () => nextTrashChangeDelay,
  parseTrashPickupTime: () => parseTrashPickupTime,
  parseTrashStateCount: () => parseTrashStateCount,
  trashDay: () => trashDay,
  trashHasOwnTime: () => trashHasOwnTime,
  trashMessagesAfterPickup: () => trashMessagesAfterPickup,
  trashPickupDate: () => trashPickupDate,
  trashPickupEnd: () => trashPickupEnd,
  trashSourceComplete: () => trashSourceComplete
});
module.exports = __toCommonJS(trashPickup_exports);
const maxTimerDelay = 2147483647;
function parseTrashPickupTime(value) {
  if (typeof value !== "string") {
    return void 0;
  }
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return void 0;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? { hours, minutes } : void 0;
}
function trashDay(time) {
  return new Date(time).setHours(0, 0, 0, 0);
}
function trashHasOwnTime(message) {
  return typeof message.time === "number" && Number.isFinite(message.time);
}
function trashPickupEnd(message, pickup) {
  if (typeof message.date !== "number" || !Number.isFinite(message.date)) {
    return void 0;
  }
  const day = new Date(message.date);
  if (pickup) {
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), pickup.hours, pickup.minutes).getTime();
  }
  if (trashHasOwnTime(message)) {
    return message.time;
  }
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
}
const TRASH_SHOWN_MAX = 6;
function trashSourceComplete(messages, now) {
  const today = new Date(now);
  const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2).getTime();
  return messages.filter((m) => !(m.date !== void 0 && m.date < limit)).length >= TRASH_SHOWN_MAX;
}
function trashMessagesAfterPickup(messages, pickup, now) {
  return messages.filter((m) => {
    const end = trashPickupEnd(m, pickup);
    return end === void 0 || now < end;
  }).slice(0, TRASH_SHOWN_MAX);
}
function nextTrashChangeDelay(times, now) {
  let next = Infinity;
  for (const t of times) {
    if (t > now && t < next) {
      next = t;
    }
  }
  return Number.isFinite(next) ? Math.min(next - now, maxTimerDelay) : void 0;
}
const TRASH_STATE_COUNT_MAX = 5;
function parseTrashStateCount(value) {
  const count = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof count === "number" && Number.isInteger(count) && count > 0 ? Math.min(count, TRASH_STATE_COUNT_MAX) : 0;
}
function getTrashSettings(entry) {
  return entry.trashImport ? { pickup: void 0, stateCount: 0 } : { pickup: parseTrashPickupTime(entry.pickupTime), stateCount: parseTrashStateCount(entry.stateCount) };
}
function trashPickupDate(message, pickup) {
  if (typeof message.date !== "number" || !Number.isFinite(message.date)) {
    return 0;
  }
  if (pickup) {
    const day = new Date(message.date);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), pickup.hours, pickup.minutes).getTime();
  }
  if (typeof message.time === "number" && Number.isFinite(message.time)) {
    return message.time;
  }
  return message.date;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  TRASH_SHOWN_MAX,
  TRASH_STATE_COUNT_MAX,
  getTrashSettings,
  nextTrashChangeDelay,
  parseTrashPickupTime,
  parseTrashStateCount,
  trashDay,
  trashHasOwnTime,
  trashMessagesAfterPickup,
  trashPickupDate,
  trashPickupEnd,
  trashSourceComplete
});
//# sourceMappingURL=trashPickup.js.map
