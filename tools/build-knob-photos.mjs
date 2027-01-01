#!/usr/bin/env node
/**
 * Builds the weather photos of the analog clock of the NSKnob: <source>/b-foto_<motif>_<seed>.png (square, 1024 x 1024)
 * -> templates/knob/197/<name>.jpg (197 x 197, Lanczos). Which file is taken per motif says the key `b-foto-alle` of
 * <source>/auswahl.json. The sources are not part of the repository (30 MB).
 *
 *   node tools/build-knob-photos.mjs <source folder>
 *
 * The adapter decodes the files at its start into the format of the knob (src/lib/tools/knob-photo.ts). The result is
 * committed - run it again only after a change of a picture. Every changed file gets a new id on the panel.
 * The pictures were generated with Juggernaut XL (Ragnarok) by RunDiffusion/KandooAI.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SIZE = 197;
const QUALITY = 95;
/** motif of the selection -> name of the file; the storm takes the place of the tornado, which is not built */
const NAMES = {
  sonnig: "sonnig",
  "teilweise-bewoelkt": "teilweise-bewoelkt",
  bewoelkt: "bewoelkt",
  dunst: "dunst",
  nebel: "nebel",
  wind: "wind",
  schauer: "schauer",
  regen: "regen",
  starkregen: "starkregen",
  gewitter: "gewitter",
  "gewitter-regen": "gewitter-regen",
  hagel: "hagel",
  schneeregen: "schneeregen",
  schnee: "schnee",
  "schnee-stark": "schnee-stark",
  sturm: "sturm",
  sonnenuntergang: "sonnenuntergang",
  "klare-nacht-sichel": "klare-nacht-sichel",
  "klare-nacht-vollmond": "klare-nacht-vollmond",
  "teilweise-bewoelkt-nacht-sichel": "wolkig-nacht-sichel",
  "teilweise-bewoelkt-nacht-vollmond": "wolkig-nacht-vollmond",
};

const source = process.argv[2];
if (!source) {
  throw new Error("usage: node tools/build-knob-photos.mjs <source folder>");
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { PNG } = require("pngjs");
const jpeg = require("jpeg-js");
const target = path.join(root, "templates", "knob", "197");
mkdirSync(target, { recursive: true });

const choice = JSON.parse(
  readFileSync(path.join(source, "auswahl.json"), "utf8"),
)["b-foto-alle"];

/** weights of the source points per target point, Lanczos 3 widened by the scale (no aliasing) */
function taps(length, size) {
  const scale = length / size;
  const support = 3 * scale;
  const lanczos = (x) => {
    if (x === 0) {
      return 1;
    }
    if (Math.abs(x) >= 3) {
      return 0;
    }
    const p = Math.PI * x;
    return (3 * Math.sin(p) * Math.sin(p / 3)) / (p * p);
  };
  const result = [];
  for (let i = 0; i < size; i++) {
    const center = (i + 0.5) * scale;
    const first = Math.max(0, Math.floor(center - support));
    const last = Math.min(length - 1, Math.ceil(center + support));
    const weights = [];
    let sum = 0;
    for (let s = first; s <= last; s++) {
      const w = lanczos((s + 0.5 - center) / scale);
      weights.push(w);
      sum += w;
    }
    result.push({ first, weights: weights.map((w) => w / sum) });
  }
  return result;
}

/** RGBA of a square picture -> RGBA in SIZE x SIZE */
function resize(rgba, side) {
  const t = taps(side, SIZE);
  const rows = new Float64Array(side * SIZE * 3);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < SIZE; x++) {
      const { first, weights } = t[x];
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let k = 0; k < weights.length; k++) {
          v += weights[k] * rgba[4 * (y * side + first + k) + c];
        }
        rows[3 * (y * SIZE + x) + c] = v;
      }
    }
  }
  const out = Buffer.alloc(SIZE * SIZE * 4, 255);
  for (let y = 0; y < SIZE; y++) {
    const { first, weights } = t[y];
    for (let x = 0; x < SIZE; x++) {
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let k = 0; k < weights.length; k++) {
          v += weights[k] * rows[3 * ((first + k) * SIZE + x) + c];
        }
        out[4 * (y * SIZE + x) + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
    }
  }
  return out;
}

let bytes = 0;
for (const [motif, name] of Object.entries(NAMES)) {
  const seed = choice[motif];
  if (seed === undefined) {
    throw new Error(`${motif}: not in auswahl.json`);
  }
  const png = PNG.sync.read(
    readFileSync(path.join(source, `b-foto_${motif}_${seed}.png`)),
  );
  if (png.width !== png.height) {
    throw new Error(`${motif}: not a square picture`);
  }
  const file = jpeg.encode(
    { data: resize(png.data, png.width), width: SIZE, height: SIZE },
    QUALITY,
  ).data;
  writeFileSync(path.join(target, `${name}.jpg`), file);
  bytes += file.length;
  console.log(
    `${path.relative(root, path.join(target, `${name}.jpg`))}: ${file.length} bytes (${motif}, ${seed})`,
  );
}
console.log(`${Object.keys(NAMES).length} pictures, ${bytes} bytes`);
