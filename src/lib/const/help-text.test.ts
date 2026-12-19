import { expect } from 'chai';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { HELP_COMMANDS, SENDTO_HELP_COMMAND, buildHelpAnswer } from './help-text';
import { SENDTO_GET_STATE_USAGES_COMMAND } from '../types/stateUsages';
import { SENDTO_GET_MQTT_ACCESS_COMMAND } from '../classes/mqtt-access';

/** the constants used as case labels in the message switch of main.ts */
const caseConstants: Record<string, string> = {
    SENDTO_HELP_COMMAND,
    SENDTO_GET_STATE_USAGES_COMMAND,
    SENDTO_GET_MQTT_ACCESS_COMMAND,
};

/**
 * The commands main.ts handles in onMessage: `case 'x':` and `case CONSTANT:` of the constants above.
 *
 * @returns the commands
 */
function handledCommands(): Set<string> {
    const source = fs.readFileSync(path.join(__dirname, '..', '..', 'main.ts'), 'utf-8');
    const handled = new Set<string>();
    for (const m of source.matchAll(/case\s+(?:'([^']+)'|([A-Z_]+))\s*:/g)) {
        if (m[1]) {
            handled.add(m[1]);
        } else if (m[2] && caseConstants[m[2]]) {
            handled.add(caseConstants[m[2]]);
        }
    }
    return handled;
}

describe('lib/const/help-text', () => {
    it('answers with a text and the commands', () => {
        const answer = buildHelpAnswer();
        expect(answer.help).to.be.a('string').that.is.not.empty;
        expect(answer.commands).to.be.an('array').that.is.not.empty;
        expect(answer.commands?.map(c => c.command)).to.include(SENDTO_HELP_COMMAND);
    });

    it('main.ts handles every described command', () => {
        const handled = handledCommands();
        for (const { command } of HELP_COMMANDS) {
            expect(handled.has(command), command).to.equal(true);
        }
    });

    it('describes every command in the text', () => {
        const { help } = buildHelpAnswer();
        for (const { command } of HELP_COMMANDS) {
            expect(help, command).to.match(new RegExp(`(^|\\n)${command} - `));
        }
    });

    it('marks only the reading commands as not writing', () => {
        const readOnly = HELP_COMMANDS.filter(c => !c.write).map(c => c.command);
        expect(readOnly).to.have.members([SENDTO_HELP_COMMAND, SENDTO_GET_STATE_USAGES_COMMAND]);
    });

    it('describes the hardware button events with the double press', () => {
        const { help } = buildHelpAnswer();
        expect(help).to.contain('buttons.leftDouble / buttons.rightDouble');
        expect(help).to.contain("change: 'ne'");
    });

    it('marks ScriptConfig and ScriptConfigGlobal clearly as deprecated', () => {
        const { help } = buildHelpAnswer();
        for (const command of ['ScriptConfig', 'ScriptConfigGlobal']) {
            const line = help.split('\n').find(l => l.startsWith(`${command} - `));
            expect(line, command).to.be.a('string');
            expect(line?.toLowerCase(), command).to.contain('deprecated');
        }
        expect(help.indexOf('DEPRECATED / LEGACY')).to.be.lessThan(help.indexOf('ScriptConfig - '));
        expect(help).to.contain('must NOT use these messages to configure');
        expect(help).to.contain('Take script over into admin');
    });

    it('returns a fresh command list each time', () => {
        const first = buildHelpAnswer();
        first.commands?.push({ command: 'x', write: true });
        expect(buildHelpAnswer().commands).to.have.length(HELP_COMMANDS.length);
    });
});
