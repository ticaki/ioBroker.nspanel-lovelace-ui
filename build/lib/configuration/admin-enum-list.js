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
var admin_enum_list_exports = {};
__export(admin_enum_list_exports, {
  enumListOptionsInfo: () => enumListOptionsInfo,
  enumListOptionsOf: () => enumListOptionsOf
});
module.exports = __toCommonJS(admin_enum_list_exports);
var import_tools = require("../const/tools");
function enumListOptionsOf(objects, rooms, nameOf) {
  const numberRoles = /* @__PURE__ */ new Set();
  const booleanRoles = /* @__PURE__ */ new Set();
  for (const obj of objects) {
    if (!obj || obj.type !== "state" || !obj.common || typeof obj.common.role !== "string" || !obj.common.role) {
      continue;
    }
    if (obj.common.type === "number") {
      numberRoles.add(obj.common.role);
    } else if (obj.common.type === "boolean") {
      booleanRoles.add(obj.common.role);
    }
  }
  const roomList = Object.entries(rooms).filter(([id, obj]) => id.startsWith("enum.rooms.") && obj && obj.type === "enum").map(([id, obj]) => {
    var _a;
    return { id, name: ((_a = obj == null ? void 0 : obj.common) == null ? void 0 : _a.name) ? nameOf(obj.common.name, id) : id };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return {
    rooms: roomList,
    roles: { number: [...numberRoles].sort(), boolean: [...booleanRoles].sort() }
  };
}
async function enumListOptionsInfo(adapter) {
  var _a, _b, _c;
  const nameOf = (name, def) => (0, import_tools.getStringFromStringOrTranslated)(adapter, name, def.split(".").pop());
  const statesControler = (_a = adapter.controller) == null ? void 0 : _a.statesControler;
  if (statesControler) {
    const { data, enums } = await statesControler.getAllObjectsAndEnums();
    return enumListOptionsOf(Object.values(data), enums, nameOf);
  }
  const view = await adapter.getObjectViewAsync("system", "state", {});
  const rooms = await adapter.getEnumAsync("rooms");
  return enumListOptionsOf(
    ((_b = view == null ? void 0 : view.rows) != null ? _b : []).map((row) => row.value),
    (_c = rooms == null ? void 0 : rooms.result) != null ? _c : {},
    nameOf
  );
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  enumListOptionsInfo,
  enumListOptionsOf
});
//# sourceMappingURL=admin-enum-list.js.map
