'use strict';

const { VirtualNSPanel } = require('./virtual-nspanel');
const { VirtualWebPanel } = require('./virtual-webpanel');
const { panelFrameCrc } = require('../../../build/lib/tools/crc16');

const {
    KNOB_ALARM_FIELD_COUNT,
    KNOB_CFG_FIELD_COUNT,
    KNOB_LIST_FIELD_COUNT,
    KNOB_LIST_KIND_FIELD,
    KNOB_LIST_MAX_ENTRIES,
    KNOB_LIST_POSITION_FIELD,
    KNOB_PAGE_LIST_ENTRY_FIELDS,
    KNOB_PAGE_LIST_FIRST_FIELD,
    KNOB_PAGE_LIST_MAX_ENTRIES,
    KNOB_PAGE_TYPE_POSITION_FIELD,
    KNOB_SELECT_ACTIVE_FIELD,
    KNOB_SELECT_FIELD_COUNT,
    KNOB_SELECT_FIELDS,
    KNOB_SELECT_POSITION_FIELD,
    KNOB_SELECT_SEPARATOR,
    isKnobListCard,
    parseKnobListPart,
    parseKnobListPosition,
    parseKnobPageListPart,
    parseKnobPageTypePosition,
} = require('../../../build/lib/types/knob');

/** largest payload in bytes */
const MAX_BYTES = 1017;
/** fields of an `entityUpd` of a grid */
const GRID_FIELDS = 134;

/**
 * Structure check of the payloads for the model `knob` (instead of payload-validator.js, which describes the pages of
 * an eu panel): size of one message and number of fields (src/lib/types/knob.ts). A knob with the analog clock gets
 * `weatherUpdate` with 96 fields, every other one with 86. A list card (`cardEntities`, `cardSchedule`) comes in parts
 * of 136 fields with the position `<first>?<total>` and the kind of the list, the selection popup in parts of 8 fields.
 * `cardAlarm` has 32 fields. The page list (`pageList`) has a head of 5 fields and entries of 5 fields, at most 96 of them; the `pageType` of a card
 * names an entry of the list sent last (`<generation>?<position>`) or nothing.
 */
class KnobValidator {
    constructor() {
        this.card = '';
        /** knobCfg field 7: the knob draws the analog clock, its weatherUpdate has 96 fields */
        this.analog = false;
        /** the page list sent last: its generation and the number of its entries */
        this.pageList = undefined;
        this.violations = [];
    }

    /**
     * @param {string} payload CustomSend payload
     * @param {number} index number of the payload
     */
    check(payload, index) {
        const problems = [];
        const all = payload.split('~');
        const [cmd, first] = all;
        const fields = all.length - 1;
        const bytes = Buffer.byteLength(payload, 'utf8');
        if (bytes > MAX_BYTES) {
            problems.push(`${bytes} bytes`);
        }
        if (cmd === 'pageType') {
            this.card = first;
            problems.push(...this.pageTypeProblems(all));
        }
        if (cmd === 'pageList') {
            problems.push(...this.pageListProblems(all));
        }
        if (cmd === 'knobCfg') {
            this.analog = all[7] === '1';
        }
        const isList = cmd === 'entityUpd' && isKnobListCard(this.card);
        const expected = isList
            ? KNOB_LIST_FIELD_COUNT
            : cmd === 'entityUpd' && this.card === 'cardGrid'
              ? GRID_FIELDS
              : cmd === 'entityUpd' && this.card === 'cardThermo2'
                ? 116
                : cmd === 'entityUpd' && this.card === 'cardAlarm'
                  ? KNOB_ALARM_FIELD_COUNT
                  : cmd === 'weatherUpdate'
                  ? this.analog
                      ? 96
                      : 86
                  : cmd === 'knobCfg'
                    ? KNOB_CFG_FIELD_COUNT
                    : cmd === 'entityUpdateDetail2'
                      ? KNOB_SELECT_FIELD_COUNT
                      : fields;
        if (fields !== expected) {
            problems.push(`${fields} fields instead of ${expected}`);
        } else if (isList) {
            problems.push(...listProblems(all));
        } else if (cmd === 'entityUpdateDetail2') {
            problems.push(...selectProblems(all));
        }
        if (problems.length) {
            this.violations.push({ index, payload, problems });
        }
    }

    /**
     * Field 2 of the `pageType` of a card: nothing, or an entry of the level of the page list sent last.
     *
     * @param {string[]} f the message split at `~`
     * @returns {string[]} problems
     */
    pageTypeProblems(f) {
        const field = f[KNOB_PAGE_TYPE_POSITION_FIELD];
        if (!String(f[1]).startsWith('card') || field === undefined || field === '') {
            return [];
        }
        const at = parseKnobPageTypePosition(field);
        if (!at || f.length !== KNOB_PAGE_TYPE_POSITION_FIELD + 1) {
            return [`pageType field ${KNOB_PAGE_TYPE_POSITION_FIELD} ${JSON.stringify(field)}`];
        }
        const list = this.pageList;
        if (!list || list.generation !== at.generation || at.position >= list.level) {
            return [`pageType names entry ${field}, the list sent last is ${JSON.stringify(list)}`];
        }
        return [];
    }

    /**
     * A part of the page list: a valid head, whole entries, no more than 96 and a position within them.
     *
     * @param {string[]} f the message split at `~`
     * @returns {string[]} problems
     */
    pageListProblems(f) {
        const part = parseKnobPageListPart(f.slice(1));
        if (!part) {
            return ['invalid head of the page list'];
        }
        const problems = [];
        if ((f.length - KNOB_PAGE_LIST_FIRST_FIELD) % KNOB_PAGE_LIST_ENTRY_FIELDS !== 0) {
            problems.push('a part of an entry');
        }
        if (part.total > KNOB_PAGE_LIST_MAX_ENTRIES || part.dropped > 0) {
            problems.push(`${part.total} entries, more than ${KNOB_PAGE_LIST_MAX_ENTRIES}`);
        }
        if (part.entries.length === 0 || part.first + part.entries.length > part.total) {
            problems.push(`${part.entries.length} entries from ${part.first} on of ${part.total}`);
        }
        if (part.level > part.total || part.position > part.total) {
            problems.push(`level ${part.level}, position ${part.position} of ${part.total}`);
        }
        for (const [k, entry] of part.entries.entries()) {
            const extra = part.first + k >= part.level;
            if (extra && (entry.left || entry.right)) {
                problems.push(`extra entry ${part.first + k} with a target`);
            }
            for (const side of [entry.left, entry.right]) {
                for (const target of side ? [side.first, side.second] : []) {
                    if (target && target.entry !== undefined && target.entry >= part.total) {
                        problems.push(`entry ${part.first + k}: target ${target.entry} of ${part.total}`);
                    }
                }
            }
        }
        this.pageList = { generation: part.generation, total: part.total, level: part.level };
        return problems;
    }

    /** @returns {{ index: number, payload: string, problems: string[] }[]} violations since the last call */
    takeViolations() {
        return this.violations.splice(0);
    }
}

/**
 * `<first>?<total>` of a part that carries `count` entries.
 *
 * @param {string} field the field
 * @param {number} count entries of the part
 * @param {string} what name of the field
 * @returns {{ problems: string[], total: number }} what is wrong with it, and the length of the whole list
 */
function positionProblems(field, count, what) {
    const position = parseKnobListPosition(field);
    if (!position) {
        return { problems: [`${what} ${JSON.stringify(field)} is no <first>?<total>`], total: 0 };
    }
    const problems = [];
    const { first, total } = position;
    if (total > KNOB_LIST_MAX_ENTRIES) {
        problems.push(`${what}: ${total} entries, more than ${KNOB_LIST_MAX_ENTRIES}`);
    }
    if (total === 0 ? first !== 0 || count !== 0 : count === 0 || first + count > total) {
        problems.push(`${what} ${field} with ${count} entries`);
    }
    return { problems, total };
}

/**
 * A part of a list card: the places filled from the front without a gap, the position fits them, a known kind.
 *
 * @param {string[]} f the message split at `~`
 * @returns {string[]} problems
 */
function listProblems(f) {
    const problems = [];
    const types = Array.from({ length: 20 }, (_, k) => f[14 + 6 * k]);
    const count = types.findIndex(type => type === '');
    const used = count < 0 ? types.length : count;
    if (types.slice(used).some(type => type !== '')) {
        problems.push('a gap in front of an entry');
    }
    if (!/^\d+$/.test(f[KNOB_LIST_POSITION_FIELD - 1])) {
        problems.push(`mask ${JSON.stringify(f[KNOB_LIST_POSITION_FIELD - 1])}`);
    }
    problems.push(...positionProblems(f[KNOB_LIST_POSITION_FIELD], used, `field ${KNOB_LIST_POSITION_FIELD}`).problems);
    if (!['0', '1'].includes(f[KNOB_LIST_KIND_FIELD])) {
        problems.push(`field ${KNOB_LIST_KIND_FIELD} (kind) ${JSON.stringify(f[KNOB_LIST_KIND_FIELD])}`);
    }
    const part = parseKnobListPart(f);
    if (!part.valid || part.dropped) {
        problems.push('the firmware would drop entries of this part');
    }
    return problems;
}

/**
 * A part of the selection popup: every entry on one line, the active entry a number of the whole list.
 *
 * @param {string[]} f the message split at `~`
 * @returns {string[]} problems
 */
function selectProblems(f) {
    const problems = [];
    if (/[\r\n]/.test(f.join('~'))) {
        problems.push('a line break');
    }
    if (f[KNOB_SELECT_FIELDS.id] === '' || f[KNOB_SELECT_FIELDS.reserved] !== '') {
        problems.push('id or the empty field behind it');
    }
    if (!/^\d+$/.test(f[KNOB_SELECT_FIELDS.color])) {
        problems.push(`color ${JSON.stringify(f[KNOB_SELECT_FIELDS.color])}`);
    }
    const entries = f[KNOB_SELECT_FIELDS.entries] === '' ? [] : f[KNOB_SELECT_FIELDS.entries].split(KNOB_SELECT_SEPARATOR);
    if (entries.some(entry => entry === '')) {
        problems.push('an empty entry');
    }
    const what = `field ${KNOB_SELECT_POSITION_FIELD}`;
    const position = positionProblems(f[KNOB_SELECT_POSITION_FIELD], entries.length, what);
    problems.push(...position.problems);
    const active = f[KNOB_SELECT_ACTIVE_FIELD];
    if (active !== '' && !(/^\d+$/.test(active) && Number(active) < position.total)) {
        problems.push(`field ${KNOB_SELECT_ACTIVE_FIELD} (active entry) ${JSON.stringify(active)}`);
    }
    return problems;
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
