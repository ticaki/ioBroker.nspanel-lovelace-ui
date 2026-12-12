/**
 * A press of an indicator or the info icon of the screensaver (`buttonPress2`/`buttonPress3,<page>?<n>,button,<taps>`,
 * `bInfo,button,<taps>`) while a notification (Schlagzeile) is shown: the HMI clears it with every touch, so the press
 * takes it away like the tap of the background (`bExit`) - the action of the press still runs. Without a notification
 * nothing changes.
 */
import { expect } from 'chai';
import { Screensaver } from './screensaver';
import type { PageItem } from './pageItem';
import type * as Types from '../types/types';

const noop = (): void => undefined;

type Fixture = {
    saver: Screensaver;
    writes: string[];
    commands: string[];
    sent: string[];
    notifyItem: { dismissed: boolean };
};

/**
 * Screensaver with an indicator key (index 1), an indicator with a long press of its own (index 2), an indicator whose
 * long press opens a popup (index 3), the popup item (index 4) and a dismissible notification (index 5).
 *
 * @param notification true: the notification of index 5 is shown
 */
function setup(notification: boolean): Fixture {
    const writes: string[] = [];
    const commands: string[] = [];
    const sent: string[] = [];
    const item = (id: string, config: Record<string, unknown>, data: Record<string, unknown>, payload = ''): any => ({
        id,
        config,
        dataItems: { type: config.type, role: config.role, data },
        getPageItemPayload: async (): Promise<string> => Promise.resolve(payload),
        onCommand: async (action: string, value: string): Promise<boolean> => {
            commands.push(`${id}:${action}:${value}`);
            return Promise.resolve(true);
        },
        onCommandLongPress: async (): Promise<boolean> => {
            commands.push(`${id}:long`);
            return Promise.resolve(true);
        },
    });
    const notifyItem = {
        config: { role: 'isDismissiblePerEvent' },
        dismissed: false,
        getGlobalDismissibleID: (): string | null => null,
        setDismissiblePerEvent(): void {
            this.dismissed = true;
        },
    };
    const saver = Object.create(Screensaver.prototype) as Screensaver;
    Object.assign(saver, {
        pageItems: [
            undefined,
            item('0?1', { modeScr: 'indicator', type: 'button' }, { setValue1: { writeable: true } }),
            item('0?2', { modeScr: 'indicator', type: 'button' }, { longPress: { writeable: true } }),
            item('0?3', { modeScr: 'indicator', type: 'button', longPressPopup: 4 }, {}),
            item('0?4', { type: 'light', role: 'light' }, {}, 'light~0?4~ICON~65535~Licht~1'),
            notifyItem,
        ],
        unload: false,
        sleep: false,
        card: 'screensaver2',
        name: '#scr',
        id: '0',
        lastSent: new Map(),
        activeNotification: notification,
        activeNotifyId: notification ? '0?5' : '',
        notifyHidden: false,
        wakeTapRun: false,
        weatherDropped: false,
        colorsDropped: false,
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        adapter: { unload: false, setTimeout: (): number => 1, clearTimeout: noop },
        library: {
            writedp: async (id: string, val: unknown): Promise<void> => {
                writes.push(`${id}=${String(val)}`);
                return Promise.resolve();
            },
        },
        basePanel: {
            name: 'A0',
            lastCard: 'screensaver2',
            dim: { dayMode: true, standby: 20, nightStandby: 20 },
            panelSend: { addMessage: noop },
        },
        sendToPanel: (msg: string): void => {
            sent.push(msg);
        },
        // nothing is left to show after the notification is gone
        HandleNotification: async (): Promise<void> => Promise.resolve(),
    });
    return { saver, writes, commands, sent, notifyItem };
}

const press = (id: string, method: 'buttonPress2' | 'buttonPress3', opt = '1'): Types.IncomingEvent => ({
    type: 'event',
    method,
    page: 0,
    id,
    action: 'button',
    opt,
});

/**
 * @param saver the screensaver
 * @returns the state of the notification that a touch changes
 */
function notifyState(saver: Screensaver): Record<string, unknown> {
    const s: any = saver;
    return { activeNotifyId: s.activeNotifyId, notifyHidden: s.notifyHidden };
}

const ACTIVATE = 'panels.A0.cmd.screenSaver.activateNotification=false';

describe('lib/pages/screensaver - a press of an indicator takes the notification away', () => {
    it('the tap of the background (bExit) as reference: notification dismissed and noted as cleared', async () => {
        const f = setup(true);
        // what the panel does with bExit,1 (onScreensaverTouch): timer tap (notes the touch), then the dismiss
        expect(await f.saver.onTimerTap('bExit', '1')).to.equal(false);
        await f.saver.onScreensaverTap();
        expect(f.notifyItem.dismissed).to.equal(true);
        expect(notifyState(f.saver)).to.deep.equal({ activeNotifyId: '', notifyHidden: true });
    });

    it('tap on a key: notification dismissed like with bExit, the command runs', async () => {
        const f = setup(true);
        expect(await f.saver.onIndicatorTap(press('1', 'buttonPress2'))).to.equal(true);
        expect(f.notifyItem.dismissed).to.equal(true);
        expect(notifyState(f.saver)).to.deep.equal({ activeNotifyId: '', notifyHidden: true });
        expect(f.writes).to.deep.equal(['panels.A0.buttons.indicator-1=true', ACTIVATE]);
        expect(f.commands).to.deep.equal(['0?1:button:1']);
    });

    it('long press with one of its own: notification dismissed, the long press runs', async () => {
        const f = setup(true);
        expect(await f.saver.onIndicatorLongPress(press('2', 'buttonPress3'))).to.equal(true);
        expect(f.notifyItem.dismissed).to.equal(true);
        expect(notifyState(f.saver)).to.deep.equal({ activeNotifyId: '', notifyHidden: true });
        expect(f.writes).to.deep.equal(['panels.A0.buttons.indicatorLong-2=true', ACTIVATE]);
        expect(f.commands).to.deep.equal(['0?2:long']);
    });

    it('long press that opens a popup: notification dismissed before the popup opens', async () => {
        const f = setup(true);
        expect(await f.saver.onIndicatorLongPress(press('3', 'buttonPress3'))).to.equal(true);
        expect(f.notifyItem.dismissed).to.equal(true);
        expect(f.writes).to.deep.equal(['panels.A0.buttons.indicatorLong-3=true', ACTIVATE]);
        expect(f.sent).to.deep.equal(['pageType~popupLight~Licht~0?4~ICON']);
    });

    it('long press that only triggers the state: notification dismissed, nothing else', async () => {
        const f = setup(true);
        (f.saver.pageItems![2] as PageItem).config = {
            modeScr: 'indicator',
            type: 'button',
            longPressTrigger: true,
        } as any;
        expect(await f.saver.onIndicatorLongPress(press('2', 'buttonPress3'))).to.equal(true);
        expect(f.notifyItem.dismissed).to.equal(true);
        expect(f.writes).to.deep.equal(['panels.A0.buttons.indicatorLong-2=true', ACTIVATE]);
        expect(f.commands).to.deep.equal([]);
    });

    it('an older TFT without taps (button event of the page): notification dismissed, the command runs', async () => {
        const f = setup(true);
        await f.saver.onButtonEvent(press('1', 'buttonPress2', ''));
        expect(f.notifyItem.dismissed).to.equal(true);
        expect(f.commands).to.deep.equal(['0?1:button:']);
    });

    it('without a notification nothing changes: no state, no dismiss, the actions run', async () => {
        const f = setup(false);
        expect(await f.saver.onIndicatorTap(press('1', 'buttonPress2'))).to.equal(true);
        expect(await f.saver.onIndicatorLongPress(press('2', 'buttonPress3'))).to.equal(true);
        expect(f.notifyItem.dismissed).to.equal(false);
        expect(notifyState(f.saver)).to.deep.equal({ activeNotifyId: '', notifyHidden: false });
        expect(f.writes).to.deep.equal([
            'panels.A0.buttons.indicator-1=true',
            'panels.A0.buttons.indicatorLong-2=true',
        ]);
        expect(f.commands).to.deep.equal(['0?1:button:1', '0?2:long']);
    });

    it('standby brightness 0: the first press only wakes, the second one takes the notification away', async () => {
        const f = setup(true);
        Object.assign((f.saver as any).basePanel.dim, { standby: 0 });
        expect(f.saver.onIndicatorWakeTap('1')).to.equal(true);
        expect(f.notifyItem.dismissed).to.equal(false);
        expect(f.saver.onIndicatorWakeTap('2')).to.equal(false);
        expect(await f.saver.onIndicatorTap(press('1', 'buttonPress2', '2'))).to.equal(true);
        expect(f.notifyItem.dismissed).to.equal(true);
        expect(notifyState(f.saver)).to.deep.equal({ activeNotifyId: '', notifyHidden: true });
    });
});
