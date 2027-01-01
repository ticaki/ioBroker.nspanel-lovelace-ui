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
var knob_texts_exports = {};
__export(knob_texts_exports, {
  knobTexts: () => knobTexts
});
module.exports = __toCommonJS(knob_texts_exports);
const KNOB_INTERFACE_TEXTS = {
  en: {
    on: "On",
    off: "Off",
    close: "Close",
    whiteTone: "White tone",
    color: "Color",
    saturation: "Saturation",
    brightness: "Brightness",
    notDisplayable: "Cannot be shown here",
    noAnswer: "No answer",
    up: "Up",
    stop: "Stop",
    down: "Down",
    position: "Position",
    tilt: "Slats",
    time: "Time",
    level: "Level"
  },
  de: {
    on: "An",
    off: "Aus",
    close: "Schlie\xDFen",
    whiteTone: "Wei\xDFton",
    color: "Farbe",
    saturation: "S\xE4ttigung",
    brightness: "Helligkeit",
    notDisplayable: "Hier nicht darstellbar",
    noAnswer: "Keine Antwort",
    up: "Auf",
    stop: "Stopp",
    down: "Zu",
    position: "Position",
    tilt: "Lamellen",
    time: "Zeit",
    level: "Stufe"
  },
  es: {
    on: "Encendido",
    off: "Apagado",
    close: "Cerrar",
    whiteTone: "Tono de blanco",
    color: "Color",
    saturation: "Saturaci\xF3n",
    brightness: "Brillo",
    notDisplayable: "No se puede mostrar aqu\xED",
    noAnswer: "Sin respuesta",
    up: "Subir",
    stop: "Parar",
    down: "Bajar",
    position: "Posici\xF3n",
    tilt: "Lamas",
    time: "Tiempo",
    level: "Nivel"
  },
  fr: {
    on: "Allum\xE9",
    off: "\xC9teint",
    close: "Fermer",
    whiteTone: "Ton de blanc",
    color: "Couleur",
    saturation: "Saturation",
    brightness: "Luminosit\xE9",
    notDisplayable: "Non affichable ici",
    noAnswer: "Pas de r\xE9ponse",
    up: "Monter",
    stop: "Stop",
    down: "Descendre",
    position: "Position",
    tilt: "Lames",
    time: "Dur\xE9e",
    level: "Niveau"
  },
  it: {
    on: "Acceso",
    off: "Spento",
    close: "Chiudi",
    whiteTone: "Tono di bianco",
    color: "Colore",
    saturation: "Saturazione",
    brightness: "Luminosit\xE0",
    notDisplayable: "Non visualizzabile qui",
    noAnswer: "Nessuna risposta",
    up: "Su",
    stop: "Stop",
    down: "Gi\xF9",
    position: "Posizione",
    tilt: "Lamelle",
    time: "Tempo",
    level: "Livello"
  },
  nl: {
    on: "Aan",
    off: "Uit",
    close: "Sluiten",
    whiteTone: "Wittint",
    color: "Kleur",
    saturation: "Verzadiging",
    brightness: "Helderheid",
    notDisplayable: "Hier niet weer te geven",
    noAnswer: "Geen antwoord",
    up: "Open",
    stop: "Stop",
    down: "Dicht",
    position: "Positie",
    tilt: "Lamellen",
    time: "Tijd",
    level: "Stand"
  },
  pl: {
    on: "W\u0142.",
    off: "Wy\u0142.",
    close: "Zamknij",
    whiteTone: "Odcie\u0144 bieli",
    color: "Kolor",
    saturation: "Nasycenie",
    brightness: "Jasno\u015B\u0107",
    notDisplayable: "Nie mo\u017Cna tu wy\u015Bwietli\u0107",
    noAnswer: "Brak odpowiedzi",
    up: "G\xF3ra",
    stop: "Stop",
    down: "D\xF3\u0142",
    position: "Pozycja",
    tilt: "Lamele",
    time: "Czas",
    level: "Poziom"
  },
  pt: {
    on: "Ligado",
    off: "Desligado",
    close: "Fechar",
    whiteTone: "Tom de branco",
    color: "Cor",
    saturation: "Satura\xE7\xE3o",
    brightness: "Brilho",
    notDisplayable: "N\xE3o pode ser exibido aqui",
    noAnswer: "Sem resposta",
    up: "Subir",
    stop: "Parar",
    down: "Descer",
    position: "Posi\xE7\xE3o",
    tilt: "L\xE2minas",
    time: "Tempo",
    level: "N\xEDvel"
  },
  ru: {
    on: "\u0412\u043A\u043B.",
    off: "\u0412\u044B\u043A\u043B.",
    close: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C",
    whiteTone: "\u041E\u0442\u0442\u0435\u043D\u043E\u043A \u0431\u0435\u043B\u043E\u0433\u043E",
    color: "\u0426\u0432\u0435\u0442",
    saturation: "\u041D\u0430\u0441\u044B\u0449\u0435\u043D\u043D\u043E\u0441\u0442\u044C",
    brightness: "\u042F\u0440\u043A\u043E\u0441\u0442\u044C",
    notDisplayable: "\u0417\u0434\u0435\u0441\u044C \u043D\u0435 \u043E\u0442\u043E\u0431\u0440\u0430\u0436\u0430\u0435\u0442\u0441\u044F",
    noAnswer: "\u041D\u0435\u0442 \u043E\u0442\u0432\u0435\u0442\u0430",
    up: "\u0412\u0432\u0435\u0440\u0445",
    stop: "\u0421\u0442\u043E\u043F",
    down: "\u0412\u043D\u0438\u0437",
    position: "\u041F\u043E\u0437\u0438\u0446\u0438\u044F",
    tilt: "\u041B\u0430\u043C\u0435\u043B\u0438",
    time: "\u0412\u0440\u0435\u043C\u044F",
    level: "\u0421\u0442\u0443\u043F\u0435\u043D\u044C"
  },
  uk: {
    on: "\u0423\u0432\u0456\u043C\u043A.",
    off: "\u0412\u0438\u043C\u043A.",
    close: "\u0417\u0430\u043A\u0440\u0438\u0442\u0438",
    whiteTone: "\u0412\u0456\u0434\u0442\u0456\u043D\u043E\u043A \u0431\u0456\u043B\u043E\u0433\u043E",
    color: "\u041A\u043E\u043B\u0456\u0440",
    saturation: "\u041D\u0430\u0441\u0438\u0447\u0435\u043D\u0456\u0441\u0442\u044C",
    brightness: "\u042F\u0441\u043A\u0440\u0430\u0432\u0456\u0441\u0442\u044C",
    notDisplayable: "\u0422\u0443\u0442 \u043D\u0435 \u0432\u0456\u0434\u043E\u0431\u0440\u0430\u0436\u0430\u0454\u0442\u044C\u0441\u044F",
    noAnswer: "\u041D\u0435\u043C\u0430\u0454 \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u0456",
    up: "\u0412\u0433\u043E\u0440\u0443",
    stop: "\u0421\u0442\u043E\u043F",
    down: "\u0412\u043D\u0438\u0437",
    position: "\u041F\u043E\u0437\u0438\u0446\u0456\u044F",
    tilt: "\u041B\u0430\u043C\u0435\u043B\u0456",
    time: "\u0427\u0430\u0441",
    level: "\u0421\u0442\u0443\u043F\u0456\u043D\u044C"
  },
  "zh-cn": {
    on: "\u5F00",
    off: "\u5173",
    close: "\u5173\u95ED",
    whiteTone: "\u767D\u5149\u8272\u8C03",
    color: "\u989C\u8272",
    saturation: "\u9971\u548C\u5EA6",
    brightness: "\u4EAE\u5EA6",
    notDisplayable: "\u6B64\u5904\u65E0\u6CD5\u663E\u793A",
    noAnswer: "\u65E0\u54CD\u5E94",
    up: "\u6253\u5F00",
    stop: "\u505C\u6B62",
    down: "\u5173\u95ED",
    position: "\u4F4D\u7F6E",
    tilt: "\u53F6\u7247",
    time: "\u65F6\u95F4",
    level: "\u6863\u4F4D"
  }
};
function knobTexts(language) {
  return KNOB_INTERFACE_TEXTS[language] ?? KNOB_INTERFACE_TEXTS.en;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  knobTexts
});
//# sourceMappingURL=knob-texts.js.map
