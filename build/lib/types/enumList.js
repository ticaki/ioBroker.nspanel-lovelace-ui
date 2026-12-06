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
var enumList_exports = {};
__export(enumList_exports, {
  ENUM_LIST_BATTERY_LEVEL_ROLE: () => ENUM_LIST_BATTERY_LEVEL_ROLE,
  ENUM_LIST_DEFAULT_ICON: () => ENUM_LIST_DEFAULT_ICON,
  ENUM_LIST_KINDS: () => ENUM_LIST_KINDS,
  ENUM_LIST_LOWBAT_FALSE_VALUE: () => ENUM_LIST_LOWBAT_FALSE_VALUE,
  ENUM_LIST_LOWBAT_ROLES: () => ENUM_LIST_LOWBAT_ROLES,
  ENUM_LIST_LOWBAT_TRUE_VALUE: () => ENUM_LIST_LOWBAT_TRUE_VALUE,
  SENDTO_GET_ENUM_LIST_OPTIONS_COMMAND: () => SENDTO_GET_ENUM_LIST_OPTIONS_COMMAND,
  copyEnumListConfig: () => copyEnumListConfig,
  enumListPathMatcher: () => enumListPathMatcher,
  enumListRoomChoiceOf: () => enumListRoomChoiceOf,
  isEnumListAdminConfig: () => isEnumListAdminConfig,
  isEnumListComplete: () => isEnumListComplete,
  isEnumListConfig: () => isEnumListConfig,
  isEnumListKind: () => isEnumListKind,
  isEnumListOptionsInfo: () => isEnumListOptionsInfo
});
module.exports = __toCommonJS(enumList_exports);
const ENUM_LIST_KINDS = ["battery", "number", "boolean"];
const ENUM_LIST_BATTERY_LEVEL_ROLE = "value.battery";
const ENUM_LIST_LOWBAT_ROLES = ["indicator.lowbat", "indicator.maintenance.lowbat"];
const ENUM_LIST_LOWBAT_TRUE_VALUE = 5;
const ENUM_LIST_LOWBAT_FALSE_VALUE = 100;
const ENUM_LIST_DEFAULT_ICON = {
  number: "numeric",
  boolean: "toggle-switch"
};
function isEnumListKind(value) {
  return value === "battery" || value === "number" || value === "boolean";
}
function isOptionalFiniteNumber(value) {
  return value === void 0 || typeof value === "number" && Number.isFinite(value);
}
function isStringArray(value) {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}
function isEnumListConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const v = { ...value };
  return isEnumListKind(v.kind) && (v.roles === void 0 || isStringArray(v.roles)) && (v.sort === void 0 || v.sort === "asc" || v.sort === "desc") && isOptionalFiniteNumber(v.minValue) && isOptionalFiniteNumber(v.maxValue) && isOptionalFiniteNumber(v.maxItems) && (v.pathFilter === void 0 || typeof v.pathFilter === "string") && (v.allRooms === void 0 || typeof v.allRooms === "boolean");
}
function isEnumListAdminConfig(value) {
  return isEnumListConfig(value) && "enums" in value && isStringArray(value.enums);
}
function copyEnumListConfig(config) {
  var _a;
  const out = { kind: config.kind };
  if (config.kind !== "battery") {
    if (config.roles && config.roles.length > 0) {
      out.roles = [...config.roles];
    }
    if (config.sort) {
      out.sort = config.sort;
    }
  }
  if (config.minValue !== void 0 && Number.isFinite(config.minValue)) {
    out.minValue = config.minValue;
  }
  if (config.maxValue !== void 0 && Number.isFinite(config.maxValue)) {
    out.maxValue = config.maxValue;
  }
  if (config.maxItems !== void 0 && Number.isFinite(config.maxItems) && config.maxItems >= 1) {
    out.maxItems = Math.floor(config.maxItems);
  }
  const pathFilter = (_a = config.pathFilter) == null ? void 0 : _a.trim();
  if (pathFilter) {
    out.pathFilter = pathFilter;
  }
  if (config.allRooms === true) {
    out.allRooms = true;
  }
  return out;
}
function enumListPathMatcher(pattern) {
  const p = pattern == null ? void 0 : pattern.trim();
  if (!p) {
    return () => true;
  }
  const re = new RegExp(
    `^${p.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`
  );
  return (id) => re.test(id);
}
function isEnumListComplete(config) {
  return !!config && (config.kind === "battery" || config.roles !== void 0 && config.roles.length > 0);
}
function enumListRoomChoiceOf(config, enums) {
  if (config.allRooms === true) {
    return { rooms: "all" };
  }
  if (enums && enums.length > 0) {
    return { enums: [...enums] };
  }
  return { rooms: "none" };
}
const SENDTO_GET_ENUM_LIST_OPTIONS_COMMAND = "getEnumListOptions";
function isEnumListOptionsInfo(value) {
  if (!value || typeof value !== "object" || !("rooms" in value) || !("roles" in value)) {
    return false;
  }
  const { rooms, roles } = value;
  return Array.isArray(rooms) && rooms.every(
    (r) => !!r && typeof r === "object" && "id" in r && typeof r.id === "string" && "name" in r && typeof r.name === "string"
  ) && !!roles && typeof roles === "object" && "number" in roles && isStringArray(roles.number) && "boolean" in roles && isStringArray(roles.boolean);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ENUM_LIST_BATTERY_LEVEL_ROLE,
  ENUM_LIST_DEFAULT_ICON,
  ENUM_LIST_KINDS,
  ENUM_LIST_LOWBAT_FALSE_VALUE,
  ENUM_LIST_LOWBAT_ROLES,
  ENUM_LIST_LOWBAT_TRUE_VALUE,
  SENDTO_GET_ENUM_LIST_OPTIONS_COMMAND,
  copyEnumListConfig,
  enumListPathMatcher,
  enumListRoomChoiceOf,
  isEnumListAdminConfig,
  isEnumListComplete,
  isEnumListConfig,
  isEnumListKind,
  isEnumListOptionsInfo
});
//# sourceMappingURL=enumList.js.map
