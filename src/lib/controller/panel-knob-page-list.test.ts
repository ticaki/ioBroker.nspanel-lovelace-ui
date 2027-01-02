/**
 * The events of the page list of a knob (interface document 4.11): Panel.HandleIncomingMessage hands `pageGo` and
 * `pageList` to the navigation, with the fields as the knob sent them.
 */
import { expect } from 'chai';
import { Panel } from './panel';

/**
 * @returns a panel whose navigation records what reaches it, and a function that sends an event
 */
function scene(): { send: (event: string) => Promise<unknown[]> } {
    const calls: unknown[] = [];
    const noop = (): void => undefined;
    const log = { silly: noop, debug: noop, info: noop, warn: noop, error: noop };
    const panel = Object.create(Panel.prototype) as Panel;
    const page = { card: 'cardGrid' };
    Object.assign(panel, {
        name: 'A0',
        _isOnline: true,
        screenSaver: {},
        _activePage: page,
        info: { nspanel: { model: 'knob' } },
        log,
        adapter: { config: { debugLogMqtt: false } },
        navigation: {
            onPageGo: async (go: unknown): Promise<void> => {
                calls.push(go);
                return Promise.resolve();
            },
            resendPageList: (): number => calls.push('list'),
        },
    });
    return {
        send: async (text: string): Promise<unknown[]> => {
            const event = panel['convertToEvent'](`{"CustomRecv":"event,${text}"}`);
            expect(event, text).to.not.equal(null);
            if (event) {
                await panel.HandleIncomingMessage(event);
            }
            return calls.splice(0);
        },
    };
}

describe('lib/controller/panel - events of the page list of a knob', () => {
    it('pageGo: generation and entry, a third field of an older knob does not count', async () => {
        const s = scene();
        expect(await s.send('pageGo,7,4')).to.deep.equal([{ generation: 7, position: 4 }]);
        expect(await s.send('pageGo,10,95,r1')).to.deep.equal([{ generation: 10, position: 95 }]);
    });

    it('pageGo with fields that are no numbers reaches the navigation as invalid: it sends the list again', async () => {
        const s = scene();
        expect(await s.send('pageGo,x,4')).to.deep.equal([undefined]);
        expect(await s.send('pageGo,7')).to.deep.equal([undefined]);
    });

    it('pageList: the list goes out again, whatever generation the knob names', async () => {
        const s = scene();
        expect(await s.send('pageList,7')).to.deep.equal(['list']);
        expect(await s.send('pageList,0')).to.deep.equal(['list']);
    });
});
