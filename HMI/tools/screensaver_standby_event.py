"""HMI 6.3.0 (tRelease stays): the screensavers report when they reach their standby brightness.

Usage (from the repository root):
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/screensaver_standby_event.py HMI/nspanel-v6.3.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/screensaver_standby_event.py HMI/us-l/nspanel-us-l-v6.3.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/screensaver_standby_event.py HMI/us-p/nspanel-us-p-v6.3.0.HMI <out.HMI>
Input: a 6.3.0 project of any model (after power_value_tiles.py; the screensaver pages are the same in every file of
the chain). The output must not exist. A second run stops at the first page that already sends the event.

Finding: every card page reports its standby transition (event,sleepReached,<page> in tmSleep), popups close
themselves - only the screensavers dim silently: tmSleep sets dim=dimValue without a word, <page>.load ends with
dim=dimValue (a screensaver starts dark) and the dimmode branch of tmSerial sets dim=dimValue at once. The adapter
guesses the state from the tap counter (Screensaver.standbyDark / onExitTap).

Message, three places per screensaver (screensaver, screensaver2, screensaver3, screensaver5; screensaver4 of EU is
unused by the adapter and left alone):
  event,standby,<page>,1,<dimValue>
<page> is the real page name as with sleepReached, 1 = standby reached, the last field the standby brightness the page
just applied (0 = display off). The adapter parses it with convertToEvent as it is (method standby, id <page>,
action '1', opt '<brightness>') - no new field format. Waking needs no own event: every waking touch sends
event,buttonPress2,screensaver,bExit,<taps> anyway.
  tmSleep 'timer'   behind vaTap.val=0 (the timer transition after a touch). The existing guard dimValue!=dim is
                    false right after dim=dimValue, so this is exactly one frame per transition, no marker needed.
  <page> 'load'     behind the last dim=dimValue (the page starts in standby brightness).
  tmSerial 'timer'  branch dimmode, behind dim=dimValue (the adapter changed the brightness while the screensaver
                    is shown).
The frame is the one of every other event (55 BB, length, payload, CRC16; SEND of screensaver5.py), tSend is emptied
afterwards (tc0 'up' of screensaver/screensaver3 sends tSend unconditionally). Longest text
'event,standby,screensaver5,1,100' = 32 characters, tSend.txt_maxl is 47 / 50.
No new objects, no new variables: page RAM unchanged (printed anyway). pageStartup.tRelease stays 6.3.0.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hmi import Hmi  # noqa: E402
from indicator_long_press_release import RAM_GLOBAL, RAM_LIMIT, ram  # noqa: E402
from pagefile import Page, block  # noqa: E402
from screensaver5 import CLEAR_SEND, SEND  # noqa: E402

PAGES = ('screensaver', 'screensaver2', 'screensaver3', 'screensaver5')
EVENT = 'standby'
DIMMODE_IF = 'if(tInstruction.txt=="dimmode")'
DIM_STANDBY = 'dim=dimValue'


def old_sleep():
    """tmSleep 'timer' of every screensaver (6.0.x .. 6.3.0), stripped"""
    return ['if(sleepTimeout!=0&&dimValue!=dim)', '{', 'sleepValue+=1', 'if(sleepTimeout<=sleepValue)', '{',
            'sleepValue=0', 'dim=dimValue', 'vaTap.val=0', '}', '}']


def send_lines(page_name, ind):
    """the message with the standby brightness, framed and sent, tSend emptied"""
    return [ind + x for x in (
        f'// standby reached: event,{EVENT},{page_name},1,<standby brightness> for the adapter',
        'covx dimValue,tTmp.txt,0,0',
        f'tSend.txt="event,{EVENT},{page_name},1,"+tTmp.txt',
        *SEND,
        CLEAR_SEND,
    )]


def indent_of(line):
    return line[:len(line) - len(line.lstrip())]


def patch_page(page):
    name = page.objs[0].name
    for o in page.objs:
        for kind, _, lines in o.items:
            if kind == 'code' and any(f'event,{EVENT},' in line for line in lines):
                raise SystemExit(f'{name}.{o.name}: already sends event,{EVENT}')
    for need in ('tmSleep', 'tmSerial', 'tSend', 'tTmp', 'vaTap'):
        if sum(o.name == need for o in page.objs) != 1:
            raise SystemExit(f'{name}: object {need} missing')
    longest = len(f'event,{EVENT},{name},1,100')
    if page.obj('tSend').get('txt_maxl') < longest:
        raise SystemExit(f'{name}: tSend.txt_maxl {page.obj("tSend").get("txt_maxl")} < {longest}')

    # 1) tmSleep: behind vaTap.val=0
    sleep = page.obj('tmSleep')
    lines = sleep.code('timer')
    if [x.strip() for x in lines] != old_sleep():
        raise SystemExit(f'{name}.tmSleep: timer is not the known code: {lines!r}')
    at = [i for i, x in enumerate(lines) if x.strip() == 'vaTap.val=0'][0] + 1
    lines[at:at] = send_lines(name, indent_of(lines[at - 1]))
    sleep.set_code('timer', lines)

    # 2) load: behind the last dim=dimValue
    card = page.obj(name)
    load = card.code('load')
    hits = [i for i, x in enumerate(load) if x.strip() == DIM_STANDBY]
    if not hits:
        raise SystemExit(f'{name}.load: no {DIM_STANDBY}')
    at = hits[-1] + 1
    if any('dim=' in x.split('//')[0] for x in load[at:]):
        raise SystemExit(f'{name}.load: dim is written again behind the last {DIM_STANDBY}')
    load[at:at] = send_lines(name, indent_of(load[at - 1]))
    card.set_code('load', load)

    # 3) tmSerial, branch dimmode: behind dim=dimValue
    serial = page.obj('tmSerial')
    code = serial.code('timer')
    starts = [i for i, x in enumerate(code) if x.strip() == DIMMODE_IF]
    if len(starts) != 1:
        raise SystemExit(f'{name}.tmSerial: dimmode branch found {len(starts)} times')
    a, b = block(code, starts[0])
    hits = [i for i in range(a, b) if code[i].strip() == DIM_STANDBY]
    if len(hits) != 1:
        raise SystemExit(f'{name}.tmSerial: {DIM_STANDBY} found {len(hits)} times in the dimmode branch')
    at = hits[0] + 1
    code[at:at] = send_lines(name, indent_of(code[at - 1]))
    serial.set_code('timer', code)
    return len(send_lines(name, ''))


def main(source, target):
    if os.path.exists(target):
        raise SystemExit(f'{target} exists')
    hmi = Hmi(open(source, 'rb').read())
    hmi.check()
    sections = {}
    for section, data in hmi.files.items():
        if section.endswith('.pa'):
            page = Page(data)
            sections[page.objs[0].name] = (section, page)
    changes = {}
    for name in PAGES:
        if name not in sections:
            print(f'{name}: not in this project, skipped')
            continue
        section, page = sections[name]
        before = ram(page)
        added = patch_page(page)
        after = ram(page)
        out = page.bytes()
        Page(out)  # round trip of the result
        changes[section] = out
        print(f'{section:6} {name:13} event,{EVENT} at tmSleep, load and dimmode ({added} lines each); '
              f'RAM (estimate) page {before} -> {after}, with global {RAM_GLOBAL + after} of {RAM_LIMIT}')
        if RAM_GLOBAL + after > RAM_LIMIT:
            raise SystemExit(f'{name}: RAM {RAM_GLOBAL + after} > {RAM_LIMIT}')
    if not changes:
        raise SystemExit('no screensaver page found')
    out = hmi.build(changes)
    Hmi(out).check()
    open(target, 'wb').write(out)
    print(f'{target}: {len(hmi.d)} -> {len(out)} bytes, {len(changes)} pages changed; pageStartup.tRelease unchanged')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
