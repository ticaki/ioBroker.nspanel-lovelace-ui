'use strict';

const { VirtualNSPanel } = require('./virtual-nspanel');
const { VirtualWebPanel } = require('./virtual-webpanel');
const { panelFrameCrc } = require('../../../build/lib/tools/crc16');

/** largest payload in bytes */
const MAX_BYTES = 1017;

/**
 * Structure check of the payloads for the model `knob` (instead of payload-validator.js, which describes the pages of
 * an eu panel): size of one message and number of fields (src/lib/types/knob.ts). A knob with the analog clock gets
 * `weatherUpdate` with 96 fields, every other one with 86.
 */
class KnobValidator {
    constructor() {
        this.card = '';
        /** knobCfg field 7: the knob draws the analog clock, its weatherUpdate has 96 fields */
        this.analog = false;
        this.violations = [];
    }

    /**
     * @param {string} payload CustomSend payload
     * @param {number} index number of the payload
     */
    check(payload, index) {
        const problems = [];
        const [cmd, first] = payload.split('~', 2);
        const fields = payload.split('~').length - 1;
        const bytes = Buffer.byteLength(payload, 'utf8');
        if (bytes > MAX_BYTES) {
            problems.push(`${bytes} bytes`);
        }
        if (cmd === 'pageType') {
            this.card = first;
        }
        if (cmd === 'knobCfg') {
            this.analog = payload.split('~')[7] === '1';
        }
        const expected =
            cmd === 'entityUpd' && this.card === 'cardGrid'
                ? 134
                : cmd === 'entityUpd' && this.card === 'cardThermo2'
                  ? 116
                  : cmd === 'weatherUpdate'
                    ? this.analog
                        ? 96
                        : 86
                    : cmd === 'knobCfg'
                      ? 7
                      : fields;
        if (fields !== expected) {
            problems.push(`${fields} fields instead of ${expected}`);
        }
        if (problems.length) {
            this.violations.push({ index, payload, problems });
        }
    }

    /** @returns {{ index: number, payload: string, problems: string[] }[]} violations since the last call */
    takeViolations() {
        return this.violations.splice(0);
    }
}

/**
 * A virtual NSKnob: Tasmota with the driver of the display, no Berry and no Nextion. Every message must carry the crc
 * `^XXXX^` and is acknowledged with it (`renderCurrentPage` for a page, `ack` for everything else).
 */
class VirtualKnob extends VirtualNSPanel {
    constructor(opt) {
        super({ tftVersion: '0.0.9', ...opt });
        this.validator = new KnobValidator();
        /** messages without or with a wrong crc */
        this.crcErrors = [];
    }

    async sendStartup() {
        await this.send(`event,startup,1,${this.opt.model},${this.opt.tftVersion}`);
    }

    async onCustomSend(message) {
        const match = /^\^([0-9A-F]{4})\^([\s\S]*)$/.exec(message);
        const payload = match ? match[2] : message;
        const crc = panelFrameCrc(payload);
        if (!match || parseInt(match[1], 16) !== crc) {
            this.crcErrors.push(message);
        }
        this.record(payload);
        await this.publish('stat/RESULT', JSON.stringify({ CustomSend: 'Done' }));
        const card = payload.startsWith('pageType~') ? payload.split('~')[1] : undefined;
        if (card !== undefined) {
            this.currentCard = card;
        }
        const isPage = card !== undefined && /^(card|screensaver)/.test(card);
        await this.publish(
            'tele/RESULT',
            JSON.stringify({ CustomRecv: `event,${isPage ? 'renderCurrentPage' : 'ack'},${crc}` }),
        );
        if (card === 'pageStartup' && this.autoStartup) {
            await this.sendStartup();
        }
    }

    status0() {
        const status = super.status0();
        status.StatusFWR.Version = '16.1.0.1(nsknob)';
        return status;
    }
}

/** The browser twin: a web panel of the model `knob` */
class VirtualKnobWeb extends VirtualWebPanel {
    constructor(opt) {
        super(opt);
        this.validator = new KnobValidator();
    }
}

module.exports = { VirtualKnob, VirtualKnobWeb };
