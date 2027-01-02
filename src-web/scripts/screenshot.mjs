#!/usr/bin/env node
/* eslint-env browser, node */
/* global window, document, PointerEvent */
/**
 * Renders a list of CustomSend payloads in the web panel (mock mode) and saves a
 * screenshot of the stage (native size of the model) at 2x.
 *
 *   node scripts/screenshot.mjs --in commands.txt --out shot.png [--port 4174] [--wait 300] [--model eu|us-l|us-p|web-p|web-l|knob]
 *       [--frame] [--buttons 0] [--extensions 1] [--alarm-input 0|1|2]
 *
 * `--frame` saves the whole device (stage plus the two hardware buttons below it) instead of
 * the stage alone; `--buttons 0` opens the mock with `?buttons=0` (no hardware buttons);
 * `--extensions 1` opens it with `?extensions=1` (web panel extensions allowed, e.g. the controls of cardSchedule);
 * `--alarm-input` opens it with `?alarmInput=…`: how a code is entered on the alarm page of the `knob` (0 from a random digit
 * on, 1 from 0 on, 2 like a real safe), without it as `knobCfg` says (the safe).
 *
 * Needs a running `npm start` (vite dev server) or `vite preview` on the port and the
 * globally installed puppeteer (`npm i -g puppeteer`). One payload per line, empty lines
 * and lines starting with # are skipped. A line `@sleep <ms>` waits, `@touch` triggers a
 * touch on the stage (resets the screensaver timeout, enables audio), `@click <selector>`
 * taps the first element matching the css selector inside the stage (e.g. a tile or the
 * icon of an entity row - the frontend then opens the popup itself with the entity colour,
 * the payload lines after it play the answer of the adapter). The `knob` has no touch: `@turn <steps>` turns it by
 * so many steps of the encoder (negative = left, 60 ms each), `@press`, `@double` and `@hold` use its button; lines
 * starting with `event,` (direction device -> adapter) are skipped. `\r` and `\n` in a payload
 * stand for the line breaks the adapter sends (e.g. in `notify~…`).
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

function arg(name, fallback) {
    const i = process.argv.indexOf(`--${name}`);
    return i !== -1 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

const input = arg('in');
const output = arg('out', 'shot.png');
const port = Number(arg('port', '4174'));
const waitMs = Number(arg('wait', '700'));
const scale = Number(arg('scale', '2'));
const model = arg('model', 'eu');
// viewport = stage in native size + hardware buttons below, so the stage renders at 1x
const STAGES = {
    eu: { width: 480, height: 320 },
    'us-l': { width: 480, height: 320 },
    'us-p': { width: 320, height: 480 },
    'web-p': { width: 320, height: 640 },
    'web-l': { width: 640, height: 320 },
    knob: { width: 240, height: 240 },
};
const stage = STAGES[model] ?? STAGES.eu;
const isKnob = model === 'knob';
// housing around the round display and help below it, see KnobPanel.tsx
const KNOB_FRAME = { width: 200, height: 116 };
const frame = process.argv.includes('--frame');
const showButtons = !isKnob && arg('buttons', '1') !== '0';
const extensions = arg('extensions', '0') === '1';
const alarmInput = arg('alarm-input', '');
// theme.hardwareButtonsHeight
const HARDWARE_BUTTONS_HEIGHT = 68;
if (!input) {
    console.error('usage: node scripts/screenshot.mjs --in commands.txt --out shot.png [--port 4174]');
    process.exit(2);
}

const globalRoot = execSync('npm root -g').toString().trim();
const require = createRequire(path.join(globalRoot, 'x.js'));
let puppeteer;
try {
    puppeteer = require('puppeteer');
} catch (e) {
    console.error(`puppeteer not found in ${globalRoot}: ${e.message}`);
    process.exit(2);
}

const lines = readFileSync(input, 'utf8')
    .split(/\r?\n/)
    .map(l => l.replace(/\s+$/, ''))
    .filter(l => l !== '' && !l.startsWith('#'));

const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
try {
    const page = await browser.newPage();
    await page.setViewport({
        width: stage.width + (isKnob ? KNOB_FRAME.width : 0),
        height: stage.height + (isKnob ? KNOB_FRAME.height : showButtons ? HARDWARE_BUTTONS_HEIGHT : 0),
        deviceScaleFactor: scale,
    });
    page.on('pageerror', err => console.error(`page error: ${err.message}`));
    await page.goto(
        `http://localhost:${port}/demo?mock=1&model=${model}${showButtons ? '' : '&buttons=0'}${extensions ? '&extensions=1' : ''}${alarmInput ? `&alarmInput=${alarmInput}` : ''}`,
        {
            waitUntil: 'networkidle0',
        },
    );
    await page.waitForFunction(() => window.__panel !== undefined, { timeout: 10_000 });
    // icons are fetched after mount - wait until the page renders
    await page.waitForSelector('[data-stage] [data-page]', { timeout: 10_000 });

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const press = async ms => {
        await page.keyboard.down('Space');
        await sleep(ms);
        await page.keyboard.up('Space');
    };
    for (const line of lines) {
        if (line.startsWith('@sleep')) {
            await sleep(Number(line.split(/\s+/)[1] ?? '100'));
        } else if (line.startsWith('@turn ')) {
            const steps = Number(line.split(/\s+/)[1]);
            for (let i = 0; i < Math.abs(steps); i++) {
                await page.keyboard.press(steps > 0 ? 'ArrowRight' : 'ArrowLeft');
                await sleep(60);
            }
        } else if (line === '@press') {
            await press(50);
        } else if (line === '@double') {
            await press(50);
            await sleep(60);
            await press(50);
        } else if (line === '@hold') {
            await press(700);
        } else if (line.startsWith('event,')) {
            continue;
        } else if (line.startsWith('@click ')) {
            const selector = line.slice('@click '.length).trim();
            const handle = await page.$(`[data-stage] ${selector}`);
            if (!handle) {
                throw new Error(`@click: no element for ${selector}`);
            }
            // a real pointer sequence: Pressable listens to pointerdown/pointerup
            await handle.click();
            await new Promise(r => setTimeout(r, 100));
        } else if (line === '@touch') {
            await page.evaluate(() => {
                document
                    .querySelector('[data-stage]')
                    ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
            });
        } else {
            await page.evaluate(raw => window.__panel.dispatch(raw), line.replace(/\\r/g, '\r').replace(/\\n/g, '\n'));
        }
    }
    await new Promise(r => setTimeout(r, waitMs));

    const box = await page.evaluate(withFrame => {
        const el = document.querySelector('[data-stage]');
        if (!el) {
            return null;
        }
        const r = el.getBoundingClientRect();
        const buttons = withFrame ? document.querySelector('[data-hardware-buttons]') : null;
        if (!buttons) {
            return { x: r.left, y: r.top, width: r.width, height: r.height };
        }
        // stage plus the hardware buttons below it
        const b = buttons.getBoundingClientRect();
        const left = Math.min(r.left, b.left);
        const top = Math.min(r.top, b.top);
        return {
            x: left,
            y: top,
            width: Math.max(r.right, b.right) - left,
            height: Math.max(r.bottom, b.bottom) - top,
        };
    }, frame);
    if (!box) {
        throw new Error('stage not found');
    }
    await page.screenshot({ path: output, clip: box });
    const sent = await page.evaluate(() => window.__panel.sent);
    console.log(`saved ${output} (${Math.round(box.width * scale)}x${Math.round(box.height * scale)})`);
    console.log(`frontend sent: ${JSON.stringify(sent)}`);
} finally {
    await browser.close();
}
