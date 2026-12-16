import { expect } from 'chai';
import { DoublePressDetector, type PressTimers } from './double-press';

/** Fake timers: time only moves on with `advance`. */
class FakeTimers implements PressTimers<number> {
    now = 0;
    private next = 1;
    private readonly timers = new Map<number, { at: number; callback: () => void }>();

    setTimeout = (callback: () => void, ms: number): number => {
        const handle = this.next++;
        this.timers.set(handle, { at: this.now + ms, callback });
        return handle;
    };

    clearTimeout = (handle: number): void => {
        this.timers.delete(handle);
    };

    get pending(): number {
        return this.timers.size;
    }

    advance(ms: number): void {
        this.now += ms;
        for (const [handle, timer] of [...this.timers]) {
            if (timer.at <= this.now) {
                this.timers.delete(handle);
                timer.callback();
            }
        }
    }
}

describe('lib/controller - DoublePressDetector', () => {
    let timers: FakeTimers;
    let timeouts: string[];
    let detector: DoublePressDetector<string, number>;

    beforeEach(() => {
        timers = new FakeTimers();
        timeouts = [];
        detector = new DoublePressDetector<string, number>(timers, key => timeouts.push(key));
    });

    it('reports a press at once as single without a double press configured', () => {
        expect(detector.press('left', false)).to.equal('single');
        expect(detector.press('left', false)).to.equal('single');
        expect(timers.pending).to.equal(0);
        expect(timeouts).to.deep.equal([]);
    });

    it('reports a single press after 500 ms when no second press follows', () => {
        expect(detector.press('left', true)).to.equal(null);
        timers.advance(499);
        expect(timeouts).to.deep.equal([]);
        timers.advance(1);
        expect(timeouts).to.deep.equal(['left']);
        expect(timers.pending).to.equal(0);
    });

    it('reports only the double press for two presses within 500 ms', () => {
        expect(detector.press('left', true)).to.equal(null);
        timers.advance(300);
        expect(detector.press('left', true)).to.equal('double');
        timers.advance(1000);
        expect(timeouts).to.deep.equal([]);
    });

    it('starts a new detection with the third press', () => {
        detector.press('left', true);
        expect(detector.press('left', true)).to.equal('double');
        expect(detector.press('left', true)).to.equal(null);
        timers.advance(500);
        expect(timeouts).to.deep.equal(['left']);
    });

    it('treats a press after the window as a new first press', () => {
        detector.press('left', true);
        timers.advance(600);
        expect(detector.press('left', true)).to.equal(null);
        timers.advance(500);
        expect(timeouts).to.deep.equal(['left', 'left']);
    });

    it('keeps the keys apart', () => {
        detector.press('left', true);
        expect(detector.press('right', true)).to.equal(null);
        expect(detector.press('left:shared', true)).to.equal(null);
        timers.advance(500);
        expect(timeouts).to.have.members(['left', 'right', 'left:shared']);
    });

    it('drops waiting presses on clear', () => {
        detector.press('left', true);
        detector.press('right', true);
        detector.clear();
        timers.advance(1000);
        expect(timeouts).to.deep.equal([]);
        expect(timers.pending).to.equal(0);
    });
});
