"""HMI 6.4.0 (tRelease 6.3.0 -> 6.4.0): the icon of popupNotify3 (large icon) and of popupNotify (small icon in front
of the heading) can blink - a new last field of entityUpdateDetail is a second icon colour, with it the HMI alternates
both icon colours every 1000 ms. All models.

Usage (from the repository root):
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/notify3_icon_blink.py <in 6.3.0.HMI> HMI/nspanel-v6.4.0.HMI
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/notify3_icon_blink.py <in us-l 6.3.0.HMI> HMI/us-l/nspanel-us-l-v6.4.0.HMI
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/notify3_icon_blink.py <in us-p 6.3.0.HMI> HMI/us-p/nspanel-us-p-v6.4.0.HMI
Input: a 6.3.0 project of any model at the end of the 6.4.0 chain, i.e. the published 6.3.0 after power_value_tiles.py
and screensaver_standby_event.py; the output must not exist. This script is the last step of the chain: it also
raises pageStartup.tRelease 6.3.0 -> 6.4.0 (pattern card_device.py:patch_release; 6.4.0 is kept, so the release step
itself is idempotent). A second run stops at the objects it would add (not a no-op).

Finding (every model the same code):
  popupNotify3  tmSerial handles entityUpdateDetail~id~icon~iconColor~text~textColor~font~btnLeftIcon~btnLeftColor
                ~btnRightIcon~btnRightColor~timeout (fields 1..11) and sets tIcon.pco once from field 3.
  popupNotify   tmSerial handles entityUpdateDetail~id~heading~headingColor~b1~b1Color~b2~b2Color~b3~b3Color~text
                ~textColor~timeout~font~icon~iconColor (fields 1..15) and sets tIcon.pco once from field 15 (at the
                end of the branch); field 16 is read nowhere.
Both pages have only the timers tmSleep (timeout, sleepValue) and tmSerial. A notification that needs attention cannot
stand out more than with one colour.

Protocol: new optional field = second icon colour, decimal 565 like the icon colour - popupNotify3 field 12 (next to
field 3), popupNotify field 16 (next to field 15). Not empty -> tIcon.pco alternates every 1000 ms between the icon
colour and the second colour. Empty or missing (older adapter, no blinking) -> the timer is off, the icon stays in
the icon colour. An older TFT ignores the extra field.

Fix, per page:
  tmSerial, branch entityUpdateDetail  tmIconBlink.en=0 first (every update stops the blinking). Behind
                tIcon.pco=sys0 (icon colour): vaIconCol1.val=sys0, second colour not empty -> covx into vaIconCol2.val
                and tmIconBlink.en=1.
  tmSerial, branch pageType  tmIconBlink.en=0 at the start of the branch (a 'page' stops the timer anyway, the page
                starts with en=0).
  tmIconBlink   new timer (1000 ms, en=0, copy of tmSleep with own code): tIcon.pco vaIconCol1 <-> vaIconCol2. It does
                not touch sleepTimeout/sleepValue - the timeout of the notification (tmSleep) runs as before.
  b0/b1/b2(/b3) nothing: the adapter answers a press with a pageType / another page, the timer stops with the page.
New objects per page, appended as the last ones: vaIconCol1, vaIconCol2 (copies of vaOldSleepT: local number
variables, value 0, no code), tmIconBlink. RAM estimate (shrink_id_buffers.ram) printed before and after, about
+ 18 bytes per page; the script stops above the limit.
HMI/Readme.md documents the fields.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hmi import Hmi  # noqa: E402
from pagefile import Page, block  # noqa: E402
from shrink_id_buffers import RAM_GLOBAL, RAM_LIMIT, ram  # noqa: E402

# page: (field of the icon colour, new field of the second icon colour)
PAGES = {'popupNotify3': (3, 12), 'popupNotify': (15, 16)}
COL1, COL2, TIMER = 'vaIconCol1', 'vaIconCol2', 'tmIconBlink'
VAR_TEMPLATE, TIMER_TEMPLATE = 'vaOldSleepT', 'tmSleep'
VAR_TYPE, TIMER_TYPE = 52, 51
BLINK_TIME = 1000
OLD_RELEASE, NEW_RELEASE = '6.3.0', '6.4.0'  # pageStartup.tRelease

DETAIL_IF = 'if(tInstruction.txt=="entityUpdateDetail")'
PAGETYPE_IF = 'if(tInstruction.txt=="pageType")'
STOP = f'{TIMER}.en=0'


def color_lines(field):
    """the lines that set tIcon.pco from the icon colour field, stripped"""
    return [f'spstr strCommand.txt,tTmp.txt,"~",{field}', 'covx tTmp.txt,sys0,0,0', 'tIcon.pco=sys0']


def second_lines(first, second):
    """behind tIcon.pco=sys0: keep the first colour, a second one starts the timer"""
    return [
        f'{COL1}.val=sys0',
        f'// field {second}: second icon colour - with field {first} both alternate every {BLINK_TIME} ms ({TIMER}), '
        'empty: no blinking',
        f'spstr strCommand.txt,tTmp.txt,"~",{second}',
        'if(tTmp.txt!="")',
        '{',
        f'  covx tTmp.txt,{COL2}.val,0,0',
        f'  {TIMER}.en=1',
        '}',
    ]


def timer_code(first, second):
    return [
        f'// icon colour: field {first} <-> field {second} of entityUpdateDetail (notify3_icon_blink.py)',
        f'if(tIcon.pco=={COL1}.val)',
        '{',
        f'  tIcon.pco={COL2}.val',
        '}else',
        '{',
        f'  tIcon.pco={COL1}.val',
        '}',
    ]


def indent_of(line):
    return line[:len(line) - len(line.lstrip())]


def one(lines, pred, what, name):
    hits = [i for i, line in enumerate(lines) if pred(line)]
    if len(hits) != 1:
        raise SystemExit(f'{name}: {what} found {len(hits)} times')
    return hits[0]


def patch_serial(name, serial, first, second):
    lines = serial.code('timer')
    if any(TIMER in line for line in lines):
        raise SystemExit(f'{name}: tmSerial already knows {TIMER}')
    start = one(lines, lambda x: x.strip() == DETAIL_IF, 'entityUpdateDetail branch', name)
    if lines[start + 1].strip() != '{':
        raise SystemExit(f'{name}: entityUpdateDetail branch has no block')
    _, end = block(lines, start)
    if any(f'"~",{second}' in line for line in lines[start:end]):
        raise SystemExit(f'{name}: entityUpdateDetail already reads field {second}')
    stripped = [x.strip() for x in lines]
    want = color_lines(first)
    hits = [i for i in range(start, end) if stripped[i:i + len(want)] == want]
    if len(hits) != 1:
        raise SystemExit(f'{name}: icon colour (field {first}) found {len(hits)} times in entityUpdateDetail')
    at = hits[0]
    ind = indent_of(lines[at])
    if any(indent_of(lines[at + k]) != ind for k in range(len(want))):
        raise SystemExit(f'{name}: icon colour lines are not indented as expected')
    body_ind = indent_of(lines[start + 2])
    # from the end to the start
    lines[at + len(want):at + len(want)] = [ind + x for x in second_lines(first, second)]
    lines[start + 2:start + 2] = [body_ind + STOP]
    pt = one(lines, lambda x: x.strip() == PAGETYPE_IF, 'pageType branch', name)
    if lines[pt + 1].strip() != '{':
        raise SystemExit(f'{name}: pageType branch has no block')
    lines[pt + 2:pt + 2] = [indent_of(lines[pt + 2]) + STOP]
    serial.set_code('timer', lines)


def var_obj(template, name):
    if template.get('type') != VAR_TYPE or template.get('sta') != 0 or template.get('vscope') != 0:
        raise SystemExit(f'{VAR_TEMPLATE} is not a local number variable')
    if any(kind == 'code' for kind, _, _ in template.items):
        raise SystemExit(f'{VAR_TEMPLATE} has code')
    o = template.copy()
    o.set('objname', name)
    o.set('val', 0)
    return o


def timer_obj(template, first, second):
    if template.get('type') != TIMER_TYPE:
        raise SystemExit(f'{TIMER_TEMPLATE} is not a timer')
    o = template.copy()
    o.set('objname', TIMER)
    o.set('tim', BLINK_TIME)
    o.set('en', 0)
    o.set_code('timer', timer_code(first, second))
    return o


def patch_page(page, first, second):
    name = page.objs[0].name
    names = {o.name for o in page.objs}
    for new in (COL1, COL2, TIMER):
        if new in names:
            raise SystemExit(f'{name}: {new} exists')
        if len(new) > 14:
            raise SystemExit(f'{name}: {new} is too long')
    patch_serial(name, page.obj('tmSerial'), first, second)
    template = page.obj(VAR_TEMPLATE)
    page.objs += [var_obj(template, COL1), var_obj(template, COL2),
                  timer_obj(page.obj(TIMER_TEMPLATE), first, second)]


def patch_release(page):
    """pageStartup.tRelease OLD_RELEASE -> NEW_RELEASE; True if changed (NEW_RELEASE stays)"""
    o = page.obj('tRelease')
    txt = o.get('txt')
    if txt == NEW_RELEASE:
        return False
    if txt != OLD_RELEASE:
        raise SystemExit(f'tRelease is {txt!r}, expected {OLD_RELEASE} or {NEW_RELEASE}')
    if len(NEW_RELEASE.encode()) > o.get('txt_maxl'):
        raise SystemExit('tRelease too short')
    o.set('txt', NEW_RELEASE)
    return True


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
    for name, (first, second) in PAGES.items():
        section, page = sections[name]
        before = ram(page)
        patch_page(page, first, second)
        after = ram(page)
        out = page.bytes()
        Page(out)  # round trip of the result
        changes[section] = out
        total = RAM_GLOBAL + after
        print(f'{section:6} {name:13} field {second} + {TIMER} ({BLINK_TIME} ms); RAM (estimate) page {before} -> '
              f'{after}, with global {RAM_GLOBAL + before} -> {total} of {RAM_LIMIT}')
        if total > RAM_LIMIT:
            raise SystemExit(f'{name}: RAM {total} > {RAM_LIMIT}')
    section, page = sections['pageStartup']
    if patch_release(page):
        out = page.bytes()
        Page(out)
        changes[section] = out
        print(f'{section:6} pageStartup   tRelease {OLD_RELEASE} -> {NEW_RELEASE}')
    out = hmi.build(changes)
    Hmi(out).check()
    open(target, 'wb').write(out)
    print(f'{target}: {len(hmi.d)} -> {len(out)} bytes, {len(changes)} pages changed')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
