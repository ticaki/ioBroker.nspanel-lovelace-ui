/**
 * Helpers of the tests: an engine with its events, the example messages of `scripts/examples/knob-*.txt`.
 *
 * The list of the examples is read when this file is transformed and vitest keeps that result (`.vitest-cache`): after
 * adding an example this file has to change as well, otherwise the tests do not see the new file. Last added: the ten
 * files of the alarm page (`knob-cardAlarm*.txt`).
 */
import { KnobEngine } from './KnobEngine';
import type { TextMeasure } from './text';

const files = import.meta.glob<string>('../../scripts/examples/knob-*.txt', {
    query: '?raw',
    import: 'default',
    eager: true,
});

/** names of all examples without `knob-` and extension */
export const EXAMPLES: readonly string[] = Object.keys(files).map(path => path.replace(/^.*\/knob-|\.txt$/g, ''));

/** lines of an example without comments and pauses, `\r\n` as real line breaks */
export function example(name: string): string[] {
    const text = files[`../../scripts/examples/knob-${name}.txt`];
    if (text === undefined) {
        throw new Error(`no example ${name}`);
    }
    return text
        .split('\n')
        .filter(line => line !== '' && !line.startsWith('#') && !line.startsWith('@'))
        .map(line => line.replaceAll(String.raw`\r`, '\r').replaceAll(String.raw`\n`, '\n'));
}

/** every line of an example with a command, in their order: the parts of a list */
export function exampleLines(name: string, command: string): string[] {
    return example(name).filter(line => line.startsWith(`${command}~`));
}

/** the line of an example with a command */
export function exampleLine(name: string, command: string): string {
    const line = example(name).find(l => l.startsWith(`${command}~`));
    if (line === undefined) {
        throw new Error(`no ${command} in ${name}`);
    }
    return line;
}

/** the `weatherUpdate` of the example with the main icon (house, two colors) in the fields 81 to 86 */
export const WEATHER_MAIN = [
    ...exampleLine('screensaver', 'weatherUpdate').split('~').slice(0, 81),
    ...['text', '', '\uE2DB', '64512:65504', 'Haus', '20,8°C'],
].join('~');

/** the example of popupNotify3 (cross on the left, check on the right) with a long text */
export const LARGE_NOTE = exampleLine('popupNotify3', 'entityUpdateDetail').replace(
    'Leck im Keller',
    'Wasser im Keller, bitte sofort nachsehen. '.repeat(4),
);

/** the media page of the example: playing, a long title, five places */
export const MEDIA_PAGE = exampleLine('cardMedia', 'entityUpd');

/** about the width of Noto Sans */
export const measure: TextMeasure = (text, size) => Math.ceil(text.length * size * 0.55);

/** an engine, everything it sent and a clock */
export class Bench {
    private sent: string[] = [];
    /** where the wheel of the alarm page starts: a tenth per digit */
    random = 0.35;
    readonly acks: (number | undefined)[] = [];
    readonly log: string[] = [];
    private time = 1000;
    /** false = a browser in the background, it draws nothing */
    drawing = true;
    readonly engine: KnobEngine;

    constructor() {
        this.engine = new KnobEngine({
            recv: payload => this.sent.push(payload),
            ack: seq => this.acks.push(seq),
            log: message => this.log.push(message),
            measure,
            random: () => this.random,
        });
    }

    /** the events since the last call, without the leading `event,` */
    took(): string[] {
        const events = this.sent.map(event => event.replace(/^event,/, ''));
        this.sent = [];
        return events;
    }

    /** time goes on in frames of 1/60 s */
    run(seconds: number): this {
        for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
            this.time += 1000 / 60;
            this.engine.tick(1 / 60);
            if (this.drawing) {
                this.engine.drawn();
            }
        }
        return this;
    }

    send(...messages: string[]): this {
        for (const message of messages) {
            this.engine.dispatch(message);
        }
        return this;
    }

    /** turns by some steps, `each` seconds apart */
    turn(steps: number, each = 0.05): this {
        for (let i = 0; i < Math.abs(steps); i++) {
            this.engine.step(steps > 0 ? 1 : -1, this.time);
            this.run(each);
        }
        return this;
    }

    /** long enough after the last step that a press counts for it, see `slip.ts` */
    rest(): this {
        return this.run(0.35);
    }

    press(seconds = 0.05): this {
        this.engine.key(true);
        this.run(seconds);
        this.engine.key(false);
        return this;
    }

    double(): this {
        return this.press().run(0.08).press();
    }

    hold(): this {
        return this.press(0.7).run(0.05);
    }

    /** started, the screensaver of the example is shown */
    toSaver(...before: string[]): this {
        this.engine.reset('0.0.9');
        this.send(...before, ...example('screensaver')).run(4);
        this.took();
        return this;
    }

    /** started, a page is shown and entered */
    toPage(name: string, ...before: string[]): this {
        this.engine.reset('0.0.9');
        this.send(...before, ...example(name)).run(4);
        this.took();
        return this;
    }
}
