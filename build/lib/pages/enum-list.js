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
var enum_list_exports = {};
__export(enum_list_exports, {
  ENUM_LIST_LOWBAT_ICON_READ: () => ENUM_LIST_LOWBAT_ICON_READ,
  ENUM_LIST_LOWBAT_READ: () => ENUM_LIST_LOWBAT_READ,
  arrangeEnumListGroup: () => arrangeEnumListGroup,
  enumListDeviceOf: () => enumListDeviceOf,
  enumListHits: () => enumListHits,
  enumListItemOf: () => enumListItemOf,
  enumListMembers: () => enumListMembers,
  enumListOf: () => enumListOf,
  enumListRanks: () => enumListRanks,
  enumListShows: () => enumListShows,
  enumListSortOf: () => enumListSortOf,
  enumListStateDeviceOf: () => enumListStateDeviceOf,
  placeEnumListGroups: () => placeEnumListGroups
});
module.exports = __toCommonJS(enum_list_exports);
var import_text = require("../templates/text");
var import_Color = require("../const/Color");
var import_deviceDetails = require("../types/deviceDetails");
var import_enumList = require("../types/enumList");
function enumListOf(item) {
  if (!item || !("list" in item) || !(0, import_enumList.isEnumListConfig)(item.list) || "listGroup" in item) {
    return void 0;
  }
  const enums = typeof item.enums === "string" ? [item.enums] : Array.isArray(item.enums) ? item.enums : [];
  return { list: item.list, enums };
}
function enumListMembers(enumIds, enums) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const enumId of enumIds) {
    const obj = enums[enumId];
    const members = obj && obj.type === "enum" && Array.isArray(obj.common.members) ? obj.common.members : [];
    for (const member of members) {
      if (typeof member === "string" && member && !seen.has(member)) {
        seen.add(member);
        out.push(member);
      }
    }
  }
  return out;
}
async function enumListDeviceOf(memberId, stateId, source) {
  var _a;
  const nameOf = (id, obj) => (0, import_deviceDetails.deviceDetailsDeviceName)(id, obj, source.getStateValue, source.language);
  const memberObj = (_a = source.objects[memberId]) != null ? _a : await source.getObject(memberId);
  const member = { id: memberId, name: await nameOf(memberId, memberObj) };
  const named = async (id) => ({
    id,
    name: await nameOf(id, await source.getObject(id))
  });
  const deviceLevel = (0, import_deviceDetails.deviceDetailMaskOf)(memberId).deviceLevel;
  if (deviceLevel !== void 0) {
    const parts2 = memberId.split(".");
    return parts2.length > deviceLevel ? named(parts2.slice(0, deviceLevel).join(".")) : member;
  }
  if ((memberObj == null ? void 0 : memberObj.type) === "device") {
    return member;
  }
  const parts = stateId.split(".");
  let nearest;
  for (let n = parts.length - 1; n >= 3; n--) {
    const id = parts.slice(0, n).join(".");
    const obj = id === memberId ? memberObj : await source.getObject(id);
    const type = obj == null ? void 0 : obj.type;
    if (type === "device") {
      return id.startsWith(`${memberId}.`) ? member : { id, name: await nameOf(id, obj) };
    }
    if (nearest === void 0 && (type === "channel" || type === "folder")) {
      nearest = { id, name: await nameOf(id, obj) };
    }
  }
  return nearest != null ? nearest : member;
}
async function enumListStateDeviceOf(stateId, source) {
  var _a;
  const parts = stateId.split(".");
  const parent = parts.slice(0, -1).join(".");
  const deviceLevel = (0, import_deviceDetails.deviceDetailMaskOf)(stateId).deviceLevel;
  if (deviceLevel !== void 0) {
    return parts.length > deviceLevel ? parts.slice(0, deviceLevel).join(".") : parent;
  }
  let nearest;
  for (let n = parts.length - 1; n >= 3; n--) {
    const id = parts.slice(0, n).join(".");
    const type = (_a = await source.getObject(id)) == null ? void 0 : _a.type;
    if (type === "device") {
      return id;
    }
    if (nearest === void 0 && (type === "channel" || type === "folder")) {
      nearest = id;
    }
  }
  return nearest != null ? nearest : parent;
}
function listStateKind(obj, config) {
  var _a, _b;
  if (!obj || obj.type !== "state" || !obj.common) {
    return void 0;
  }
  const role = (_a = obj.common.role) != null ? _a : "";
  const type = obj.common.type;
  switch (config.kind) {
    case "battery":
      if (role === import_enumList.ENUM_LIST_BATTERY_LEVEL_ROLE && type === "number") {
        return { type: "number", lowbat: false };
      }
      if (import_enumList.ENUM_LIST_LOWBAT_ROLES.includes(role) && type === "boolean") {
        return { type: "boolean", lowbat: true };
      }
      return void 0;
    case "number":
    case "boolean":
      return type === config.kind && ((_b = config.roles) != null ? _b : []).includes(role) ? { type: config.kind, lowbat: false } : void 0;
  }
}
async function enumListHits(config, enumIds, source) {
  const choice = (0, import_enumList.enumListRoomChoiceOf)(config, enumIds);
  let members;
  if ("enums" in choice) {
    members = enumListMembers(choice.enums, source.enums);
  } else if (choice.rooms === "all") {
    const rooms = Object.keys(source.enums).filter((id) => id.startsWith("enum.rooms.")).sort();
    members = enumListMembers(rooms, source.enums);
  }
  if (members !== void 0 && members.length === 0) {
    return [];
  }
  const pathMatches = (0, import_enumList.enumListPathMatcher)(config.pathFilter);
  const found = [];
  for (const id in source.objects) {
    const kind = listStateKind(source.objects[id], config);
    if (kind && pathMatches(id)) {
      found.push({ id, ...kind });
    }
  }
  found.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const hits = [];
  if (members === void 0) {
    for (const state of found) {
      const named = await enumListDeviceOf(state.id, state.id, source);
      const deviceId = await enumListStateDeviceOf(state.id, source);
      hits.push({ ...state, deviceId, name: named.name });
    }
    return battery(config, hits);
  }
  const memberIndex = /* @__PURE__ */ new Map();
  members.forEach((m, i) => memberIndex.set(m, i));
  const byMember = members.map(() => []);
  for (const { id, ...kind } of found) {
    let first;
    const parts = id.split(".");
    for (let n = parts.length; n > 0; n--) {
      const index = memberIndex.get(n === parts.length ? id : parts.slice(0, n).join("."));
      if (index !== void 0 && (first === void 0 || index < first)) {
        first = index;
      }
    }
    if (first !== void 0) {
      byMember[first].push({ id, ...kind });
    }
  }
  for (let index = 0; index < members.length; index++) {
    for (const state of byMember[index]) {
      const named = await enumListDeviceOf(members[index], state.id, source);
      const deviceId = await enumListStateDeviceOf(state.id, source);
      hits.push({ ...state, deviceId, name: named.name });
    }
  }
  return battery(config, hits);
}
function battery(config, hits) {
  if (config.kind !== "battery") {
    return hits;
  }
  const withLevel = new Set(hits.filter((h) => !h.lowbat).map((h) => h.deviceId));
  return hits.filter((h) => !h.lowbat || !withLevel.has(h.deviceId));
}
const ENUM_LIST_LOWBAT_READ = `return val == null ? null : val ? ${import_enumList.ENUM_LIST_LOWBAT_TRUE_VALUE} : ${import_enumList.ENUM_LIST_LOWBAT_FALSE_VALUE};`;
const ENUM_LIST_LOWBAT_ICON_READ = `val = val == null ? val : val ? ${import_enumList.ENUM_LIST_LOWBAT_TRUE_VALUE} : ${import_enumList.ENUM_LIST_LOWBAT_FALSE_VALUE};
${import_text.BATTERY_ICON_READ}`;
function enumListItemOf(hit, config, group, icon, filter) {
  const value = (read) => read ? { type: "triggered", dp: hit.id, read } : { type: "triggered", dp: hit.id };
  const name = { type: "const", constVal: hit.name };
  const base = {
    type: "text",
    dpInit: "",
    listGroup: group,
    list: config,
    ...filter !== void 0 ? { filter } : {}
  };
  if (config.kind === "battery") {
    const iconRead = hit.lowbat ? ENUM_LIST_LOWBAT_ICON_READ : import_text.BATTERY_ICON_READ;
    const level = hit.lowbat ? value(ENUM_LIST_LOWBAT_READ) : value();
    return {
      ...base,
      role: "battery",
      data: {
        icon: {
          true: { value: value(iconRead), color: { type: "const", constVal: import_Color.Color.Green } },
          false: { value: value(iconRead), color: { type: "const", constVal: import_Color.Color.Red } },
          scale: { type: "const", constVal: { val_min: 10, val_max: 50, log10: "max" } }
        },
        entity1: { value: level },
        entity2: { value: level, unit: { type: "const", constVal: "%" } },
        text: { true: name, false: name }
      }
    };
  }
  return {
    ...base,
    role: "",
    data: {
      icon: icon ? structuredClone(icon) : void 0,
      entity1: { value: value() },
      ...config.kind === "number" ? { entity2: { value: value(), decimal: { type: "const", constVal: 1 } } } : {
        text1: {
          true: { type: "const", constVal: "on" },
          false: { type: "const", constVal: "off" }
        }
      },
      text: { true: name, false: name }
    }
  };
}
function enumListSortOf(config) {
  return config.kind === "battery" ? "asc" : config.sort;
}
function enumListRanks(values, sort) {
  const order = values.map((value, index) => ({ value, index }));
  if (sort) {
    order.sort((a, b) => {
      if (a.value === null || b.value === null) {
        return a.value === null ? b.value === null ? a.index - b.index : 1 : -1;
      }
      const diff = sort === "asc" ? a.value - b.value : b.value - a.value;
      return diff !== 0 ? diff : a.index - b.index;
    });
  }
  const ranks = new Array(values.length);
  order.forEach((entry, rank) => ranks[entry.index] = rank);
  return ranks;
}
function enumListShows(value, config) {
  if (value === null) {
    return true;
  }
  return (config.minValue === void 0 || value >= config.minValue) && (config.maxValue === void 0 || value <= config.maxValue);
}
function arrangeEnumListGroup(entries, config) {
  const shown = entries.filter((e) => enumListShows(e.value, config)).sort((a, b) => a.rank - b.rank);
  const max = config.maxItems !== void 0 && config.maxItems >= 1 ? Math.floor(config.maxItems) : shown.length;
  return shown.slice(0, max).map((e) => e.item);
}
function placeEnumListGroups(items, groupOf, arranged) {
  var _a, _b;
  const next = /* @__PURE__ */ new Map();
  const out = [];
  for (const item of items) {
    const group = groupOf(item);
    if (group === void 0) {
      out.push(item);
      continue;
    }
    const list = (_a = arranged.get(group)) != null ? _a : [];
    const index = (_b = next.get(group)) != null ? _b : 0;
    if (index < list.length) {
      out.push(list[index]);
      next.set(group, index + 1);
    }
  }
  return out;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ENUM_LIST_LOWBAT_ICON_READ,
  ENUM_LIST_LOWBAT_READ,
  arrangeEnumListGroup,
  enumListDeviceOf,
  enumListHits,
  enumListItemOf,
  enumListMembers,
  enumListOf,
  enumListRanks,
  enumListShows,
  enumListSortOf,
  enumListStateDeviceOf,
  placeEnumListGroups
});
//# sourceMappingURL=enum-list.js.map
