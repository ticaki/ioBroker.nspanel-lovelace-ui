#!/usr/bin/env node
/**
 * Builds the weather photos of the NSKnob: <source>/b-foto_<motif>_<seed>.png (square, 1024 x 1024)
 * -> templates/knob/197/<name>.jpg (197 x 197, analog clock) and templates/knob/148/<name>.jpg (148 x 132, a part of the
 * same photo for the field of the ring), both with Lanczos. Which file is taken per motif says the key `b-foto-alle` of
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

/** the two sizes, KNOB_IMAGE_LARGE and KNOB_IMAGE in src/lib/types/knob.ts */
const LARGE = { folder: "197", width: 197, height: 197 };
const RING = { folder: "148", width: 148, height: 132 };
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

/**
 * The part of the photo the ring shows: left and top edge and width as parts of the side of the photo, the height follows
 * from the format. The sky is free between y 68 and 105 of the display only - that is row 6 to 43 of the picture, below it
 * stand clock and texts. So the sun, the moon or the edge of the clouds has to be there.
 */
const RING_TOP = { x: 0, y: 0, width: 1 };
const RING_PARTS = {
  bewoelkt: { x: 0, y: 0.108, width: 1 },
  dunst: { x: 0.025, y: 0.15, width: 0.95 },
  regen: { x: 0, y: 0.108, width: 1 },
  starkregen: { x: 0, y: 0.108, width: 1 },
  gewitter: { x: 0.27, y: 0.554, width: 0.5 },
  "gewitter-regen": { x: 0.225, y: 0.52, width: 0.5 },
  sonnenuntergang: { x: 0.1, y: 0.37, width: 0.7 },
  "klare-nacht-sichel": { x: 0, y: 0.108, width: 1 },
  "klare-nacht-vollmond": { x: 0, y: 0.108, width: 1 },
  "wolkig-nacht-vollmond": { x: 0.085, y: 0.268, width: 0.82 },
};

const source = process.argv[2];
if (!source) {
  throw new Error("usage: node tools/build-knob-photos.mjs <source folder>");
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { PNG } = require("pngjs");
const jpeg = require("jpeg-js");
for (const { folder } of [LARGE, RING]) {
  mkdirSync(path.join(root, "templates", "knob", folder), { recursive: true });
}

const choice = JSON.parse(
  readFileSync(path.join(source, "auswahl.json"), "utf8"),
)["b-foto-alle"];

/**
 * weights of the source points per target point, Lanczos 3 widened by the scale (no aliasing)
 *
 * @param side points of the source
 * @param start first point of the part that is taken
 * @param length length of this part
 * @param size points of the target
 */
function taps(side, start, length, size) {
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
    const center = start + (i + 0.5) * scale;
    const first = Math.max(0, Math.floor(center - support));
    const last = Math.min(side - 1, Math.ceil(center + support));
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

/** RGBA of a part of a square picture -> RGBA in width x height */
function resize(rgba, side, { width, height }, part) {
  const columns = taps(side, part.x * side, part.width * side, width);
  const lines = taps(
    side,
    part.y * side,
    (part.width * side * height) / width,
    height,
  );
  const rows = new Float64Array(side * width * 3);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < width; x++) {
      const { first, weights } = columns[x];
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let k = 0; k < weights.length; k++) {
          v += weights[k] * rgba[4 * (y * side + first + k) + c];
        }
        rows[3 * (y * width + x) + c] = v;
      }
    }
  }
  const out = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y++) {
    const { first, weights } = lines[y];
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let k = 0; k < weights.length; k++) {
          v += weights[k] * rows[3 * ((first + k) * width + x) + c];
        }
        out[4 * (y * width + x) + c] = Math.max(0, Math.min(255, Math.round(v)));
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
  for (const size of [LARGE, RING]) {
    const part = size === RING ? (RING_PARTS[name] ?? RING_TOP) : RING_TOP;
    if (
      part.x + part.width > 1 ||
      part.y + (part.width * size.height) / size.width > 1
    ) {
      throw new Error(`${name}: the part lies outside of the photo`);
    }
    const file = jpeg.encode(
      {
        data: resize(png.data, png.width, size, part),
        width: size.width,
        height: size.height,
      },
      QUALITY,
    ).data;
    const target = path.join("templates", "knob", size.folder, `${name}.jpg`);
    writeFileSync(path.join(root, target), file);
    bytes += file.length;
    console.log(`${target}: ${file.length} bytes (${motif}, ${seed})`);
  }
}
console.log(`${2 * Object.keys(NAMES).length} pictures, ${bytes} bytes`);
