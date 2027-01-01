#!/usr/bin/env node
/**
 * Builds the weather pictures of the NSKnob: tools/knob-weather/<name>.svg -> templates/knob/<name>.rgb (148x132,
 * ring) and templates/knob/197/<name>.rgb (197x197, analog clock; the middle of the picture, the sides are cut off).
 *
 *   node tools/build-knob-images.mjs [small|large]    without an argument both sizes
 *
 * Format of the files: src/lib/types/knob.ts, KNOB_IMAGE and KNOB_IMAGE_LARGE (16 bytes header, RGB888). Needs the globally
 * installed puppeteer like the other render tools (`npm i -g puppeteer`), the pictures use svg filters. The result is
 * committed - run it again only after a change of a picture. Every changed file gets a new id on the panel.
 */
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";

const SIZES = {
  small: { width: 148, height: 132, folder: "" },
  large: { width: 197, height: 197, folder: "197" },
};
const HEADER = 16;
const wanted = process.argv[2];
if (wanted && !(wanted in SIZES)) {
  throw new Error(`unknown size ${wanted}: small or large`);
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "tools", "knob-weather");
const require = createRequire(
  path.join(execSync("npm root -g").toString().trim(), "x.js"),
);
const puppeteer = require("puppeteer");

const browser = await puppeteer.launch({
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  for (const [size, { width: WIDTH, height: HEIGHT, folder }] of Object.entries(
    SIZES,
  )) {
    if (wanted && wanted !== size) {
      continue;
    }
    const target = path.join(root, "templates", "knob", folder);
    mkdirSync(target, { recursive: true });
    for (const file of readdirSync(source).filter((f) => f.endsWith(".svg"))) {
      await build(page, file, target, WIDTH, HEIGHT);
    }
  }
} finally {
  await browser.close();
}

async function build(page, file, target, WIDTH, HEIGHT) {
  {
    const rgba = await page.evaluate(
      async (svg, w, h) => {
        const image = new Image();
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        await image.decode();
        // four times the size, covering the whole field, then scaled down
        const big = document.createElement("canvas");
        big.width = 4 * w;
        big.height = 4 * h;
        const k = Math.max(big.width / image.width, big.height / image.height);
        const [iw, ih] = [image.width * k, image.height * k];
        big
          .getContext("2d")
          .drawImage(
            image,
            (big.width - iw) / 2,
            (big.height - ih) / 2,
            iw,
            ih,
          );
        const small = document.createElement("canvas");
        small.width = w;
        small.height = h;
        const context = small.getContext("2d");
        context.imageSmoothingQuality = "high";
        context.drawImage(big, 0, 0, w, h);
        return Array.from(context.getImageData(0, 0, w, h).data);
      },
      readFileSync(path.join(source, file), "utf8"),
      WIDTH,
      HEIGHT,
    );
    const pixels = Buffer.from(rgba.filter((_, i) => i % 4 !== 3));
    if (
      pixels.length !== WIDTH * HEIGHT * 3 ||
      rgba.some((v, i) => i % 4 === 3 && v !== 255)
    ) {
      throw new Error(`${file}: not an opaque picture of ${WIDTH}x${HEIGHT}`);
    }
    const header = Buffer.alloc(HEADER);
    header.write("KIMG", 0, "latin1");
    header.writeUInt8(1, 4);
    header.writeUInt8(1, 5);
    header.writeUInt16LE(WIDTH, 6);
    header.writeUInt16LE(HEIGHT, 8);
    header.writeUInt32LE(crc32(pixels), 12);
    const name = file.replace(/\.svg$/, ".rgb");
    writeFileSync(path.join(target, name), Buffer.concat([header, pixels]));
    console.log(
      `${path.relative(root, path.join(target, name))}: ${HEADER + pixels.length} bytes`,
    );
  }
}
