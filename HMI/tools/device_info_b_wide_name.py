"""HMI 6.4.1 (EU, us-l, us-p; tRelease 6.4.0 -> 6.4.1): cardDevice1 'control', stage 1 (status grid with 1-3
columns, set B of the info rows): wider name, narrower value.

Usage (from the repository root):
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/device_info_b_wide_name.py <in.HMI> <out.HMI>
Input: a 6.4.0 project of any model (or the output of this script, 6.4.1 - the script is idempotent). The output
must not exist. The model is read from the project (card_device.detect_model).

What and why. In set B the two info rows right of three grid columns were icon (x 247, w 36), name tEntityB<k>
(x 285, w 43) and the value of the wide set A, tValue<k> (x 330, w 110, up to 440). 43 px held hardly a word of the
name while the value had more room than most values need. Now (EU; us-l = the same 15 px to the right):
  value  w 110 -> 66 (40 % less), the right edge stays (440): x 374
  name   x 285 stays, w 43 -> 87 (up to 372): the gap of 2 px between name and value stays as it was
x/w cannot be changed at runtime, so set B gets values of its own: tValueB1/2, copies of tValue1/2 (attributes,
font 0, right aligned, txt_maxl 31 - the parser copies tValue<k> into it, no byte is lost) at the new box, inserted
behind tEntityB1/2. tValue1/2 belong to set A only now.
  tmSerial    entityUpd: stage 1 copies tValue<k> into tValueB<k> (as stage 2 does for tValueC<k>), hides tValue<k>
              before it shows set B (tValue<k> lies under the new name and value - first hide, then show, as in
              the other stages); stage 0, stage 2 and 'type 0 / stage 3' hide tValueB<k> as well.
  load        vis tValueB<k>,0 behind vis tEntityB<k>,0; the colour loop over b[] (bco/pco) is extended to the last
              text/button (the new objects move the ids behind them by one or two).
  touch       tValueB<k> forwards down/up to bEntityB<k> (click ..,1 / ..,0, like tValueC<k> to bEntityC<k>): press
              feedback, long press and its blinking stay those of the icon of set B. tValue<k> forwards to
              bEntity<k> only (before: in stage 1 to bEntityB<k>; it is no longer visible in stage 1).
  tEntityB<k> txt_maxl 15 -> 18: 87 px of font 0 take up to 17 characters (narrowest ASCII glyphs 5 px: 'i', 'l',
              '.', ' '), so 15 bytes could cut a name that still fits. 18 = 4k-2 costs the same RAM as 15 (text
              buffer ceil((maxl+2)/4)*4 = 20 bytes for both).
us-p has no set B (card_device.py): only tRelease changes there.

RAM (estimate of card_device.ram, global 436): cardDevice1 EU/us-l page 2609 -> 2695, with global 3045 -> 3131 of
3584 (+86: 2 objects of 7 + 2 x 32 buffer; the estimate counts tEntityB 15 -> 18 as +4 each with the variable
formula, the text formula gives 20 bytes for both). Real effect about +78; EU measured before: 3216 with global ->
about 3294-3302 expected. us-p unchanged. The script prints the estimate before and after and stops above the
limit.

card_device.py builds 6.3.0 from 6.2.0 and rejects tRelease 6.4.1, so it cannot undo this by accident; its LAYOUTS
still describe set B of 6.3.0 (doc/ideas/device-details/device-page-geometry.json has the 6.4.1 boxes).
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from card_device import RAM_GLOBAL, RAM_LIMIT, detect_model, ram, ungroup  # noqa: E402
from hmi import Hmi  # noqa: E402
from pagefile import Page, find  # noqa: E402

OLD_RELEASE, NEW_RELEASE = '6.4.0', '6.4.1'
PAGE = 'cardDevice1'
VALUE_SHARE = 0.6  # the value of set B keeps 60 % of its width
OLD_VALUE_W = 110
OLD_NAME_W = 43
NAME_LEN_OLD, NAME_LEN = 15, 18
LOOP = re.compile(r'for\(sys0=0;sys0<(\d+);sys0\+\+\)')


def patch_release(page):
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


def indent(line):
    return line[:len(line) - len(line.lstrip())]


def stage_block(lines, k, stage):
    """(start, end) of the body lines of 'if(vStage.val==<stage>)' inside the slot k part of entityUpd"""
    head = next(n for n, x in enumerate(lines) if x.strip().startswith(f'// slot {k}: info'))
    i = next(n for n in range(head, len(lines)) if lines[n].strip() == f'if(vStage.val=={stage})')
    if lines[i + 1].strip() != '{':
        raise SystemExit(f'slot {k} stage {stage}: unexpected code')
    depth, n = 0, i + 1
    while True:
        s = lines[n].strip()
        depth += s.count('{') - s.count('}')
        if depth == 0:
            return i + 2, n
        n += 1


def ensure(body, line, after=None, before=None):
    """put line (with the indent of the block) into body once: behind the line 'after' or in front of 'before'"""
    if line in [x.strip() for x in body]:
        return
    stripped = [x.strip() for x in body]
    if after is not None:
        at = stripped.index(after) + 1
    else:
        at = stripped.index(before)
    body.insert(at, indent(body[0]) + line)


def patch_serial(page, k):
    serial = page.obj('tmSerial')
    lines = serial.code('timer')
    vb, v, eb = f'tValueB{k}', f'tValue{k}', f'tEntityB{k}'

    # type 0 / stage 3: everything off
    i = find(lines, f'if(type{k}.val==0||vStage.val>=3)')
    a = i + 2
    b = next(n for n in range(a, len(lines)) if lines[n].strip() == '}')
    body = lines[a:b]
    ensure(body, f'vis {vb},0', after=f'vis {eb},0')
    lines[a:b] = body

    # stage 0: set B off (in front of showing set A)
    a, b = stage_block(lines, k, 0)
    body = lines[a:b]
    ensure(body, f'vis {vb},0', after=f'vis {eb},0')
    lines[a:b] = body

    # stage 1: copy the value, hide tValue before showing set B, show tValueB instead of tValue
    a, b = stage_block(lines, k, 1)
    body = lines[a:b]
    stripped = [x.strip() for x in body]
    if f'vis {v},1' in stripped:
        body[stripped.index(f'vis {v},1')] = indent(body[0]) + f'vis {vb},1'
    ensure(body, f'{vb}.txt={v}.txt', after=f'{eb}.txt=tEntity{k}.txt')
    ensure(body, f'vis {v},0', after=f'vis tEntity{k},0')
    want = [f'bEntityB{k}.txt=bEntity{k}.txt', f'bEntityB{k}.font=bEntity{k}.font', f'bEntityB{k}.pco=bEntity{k}.pco',
            f'{eb}.txt=tEntity{k}.txt', f'{vb}.txt={v}.txt', f'vis bEntity{k},0', f'vis tEntity{k},0', f'vis {v},0',
            f'vis bEntityC{k},0', f'vis tValueC{k},0', f'vis bEntityB{k},1', f'vis {eb},1', f'vis {vb},1']
    if [x.strip() for x in body] != want:
        raise SystemExit(f'tmSerial slot {k} stage 1: unexpected code {[x.strip() for x in body]}')
    lines[a:b] = body

    # stage 2: set B off
    a, b = stage_block(lines, k, 2)
    body = lines[a:b]
    ensure(body, f'vis {vb},0', after=f'vis {eb},0')
    lines[a:b] = body
    serial.set_code('timer', lines)


def patch_load(page):
    load = page.objs[0].code('load')
    for k in (1, 2):
        stripped = [x.strip() for x in load]
        if f'vis tValueB{k},0' not in stripped:
            at = stripped.index(f'vis tEntityB{k},0')
            load.insert(at + 1, indent(load[at]) + f'vis tValueB{k},0')
    loops = [n for n, x in enumerate(load) if LOOP.fullmatch(x.strip())]
    if len(loops) != 1:
        raise SystemExit(f'{PAGE}.load: {len(loops)} loops over b[]')
    last = max(n for n, o in enumerate(page.objs) if o.get('type') in (98, 116, 53)) + 1
    before = int(LOOP.fullmatch(load[loops[0]].strip()).group(1))
    load[loops[0]] = re.sub(r'<\d+;', f'<{last};', load[loops[0]])
    page.objs[0].set_code('load', load)
    return before, last


def patch_page(page):
    """set B of both info rows; returns a list of what was done"""
    names = [o.name for o in page.objs]
    notes = []
    for k in (1, 2):
        name, value, icon = page.obj(f'tEntityB{k}'), page.obj(f'tValue{k}'), page.obj(f'bEntityB{k}')
        right = value.get('x') + value.get('w')
        value_w = round(OLD_VALUE_W * VALUE_SHARE)
        if f'tValueB{k}' in names:
            vb = page.obj(f'tValueB{k}')
            gap = vb.get('x') - (name.get('x') + name.get('w'))
        else:
            if (name.get('w'), value.get('w')) != (OLD_NAME_W, OLD_VALUE_W):
                raise SystemExit(f'{PAGE} row {k}: name w {name.get("w")} / value w {value.get("w")}, expected '
                                 f'{OLD_NAME_W} / {OLD_VALUE_W}')
            gap = value.get('x') - (name.get('x') + name.get('w'))
            vb = ungroup(value.copy())
            vb.set('objname', f'tValueB{k}')
            vb.set('txt', '')
            vb.geometry(right - value_w, value.get('y'), value_w, value.get('h'))
            vb.set_code('down', [f'click bEntityB{k},1'])
            vb.set_code('up', [f'click bEntityB{k},0'])
            page.objs.insert(page.objs.index(name) + 1, vb)
            names = [o.name for o in page.objs]
            name_w = vb.get('x') - gap - name.get('x')
            notes.append(f'row {k}: name {name.get("x")}/{name.get("w")} -> {name.get("x")}/{name_w}, value '
                         f'{value.get("x")}/{value.get("w")} -> tValueB{k} {vb.get("x")}/{value_w} (gap {gap} px, '
                         f'right edge {right})')
            name.geometry(name.get('x'), name.get('y'), name_w, name.get('h'))
        if (vb.get('x') + vb.get('w'), vb.get('w'), vb.get('y'), vb.get('h')) != (
                right, value_w, value.get('y'), value.get('h')):
            raise SystemExit(f'{PAGE}: tValueB{k} has an unexpected box')
        if vb.get('x') - (name.get('x') + name.get('w')) != gap or gap < 0:
            raise SystemExit(f'{PAGE}: gap between tEntityB{k} and tValueB{k}')
        if icon.get('x') + icon.get('w') > name.get('x'):
            raise SystemExit(f'{PAGE}: bEntityB{k} overlaps tEntityB{k}')
        maxl = name.get('txt_maxl')
        if maxl not in (NAME_LEN_OLD, NAME_LEN):
            raise SystemExit(f'{PAGE}.tEntityB{k}: txt_maxl {maxl}')
        name.set('txt_maxl', NAME_LEN)
        if maxl != NAME_LEN:
            notes.append(f'tEntityB{k} txt_maxl {maxl} -> {NAME_LEN} (text buffer 20 bytes both)')
        # tValue<k> is set A only now
        value.set_code('down', [f'click bEntity{k},1'])
        value.set_code('up', [f'click bEntity{k},0'])
        patch_serial(page, k)
    loop = patch_load(page)
    notes.append(f'load loop over b[]: sys0<{loop[0]} -> sys0<{loop[1]}')
    # every object the code names exists, the new values are used where expected
    code = '\n'.join(x for o in page.objs for it in o.items if it[0] == 'code' for x in it[2])
    for k in (1, 2):
        for want in (f'tValueB{k}.txt=tValue{k}.txt', f'vis tValueB{k},1', f'vis tValueB{k},0'):
            if want not in code:
                raise SystemExit(f'{PAGE}: {want} missing')
        if f'click bEntityB{k}' in '\n'.join(page.obj(f'tValue{k}').code('down')):
            raise SystemExit(f'{PAGE}.tValue{k} still forwards to set B')
    return notes


def main(source, target):
    if os.path.exists(target):
        raise SystemExit(f'{target} exists')
    hmi = Hmi(open(source, 'rb').read())
    hmi.check()
    pages = {}
    for section, data in hmi.files.items():
        if section.endswith('.pa'):
            page = Page(data)
            pages[page.objs[0].name] = (section, page)
    model = detect_model({n: p for n, (_, p) in pages.items()})
    changes = {}
    section, startup = pages['pageStartup']
    if patch_release(startup):
        changes[section] = startup.bytes()
        print(f'{model}: pageStartup tRelease {OLD_RELEASE} -> {NEW_RELEASE}')
    else:
        print(f'{model}: pageStartup tRelease {NEW_RELEASE}')
    section, page = pages[PAGE]
    has_b = any(o.name == 'tEntityB1' for o in page.objs)
    before_bytes = page.bytes()
    before = ram(page)
    if has_b:
        notes = patch_page(page)
        for n in notes:
            print(f'{model}: {PAGE} {n}')
    elif model != 'us-p':
        raise SystemExit(f'{model}: {PAGE} has no set B')
    else:
        print(f'{model}: {PAGE} has no set B - only tRelease')
    after = ram(page)
    out_page = page.bytes()
    Page(out_page)  # round trip
    print(f'{model}: {PAGE} RAM (estimate) page {before} -> {after}, with global {RAM_GLOBAL + before} -> '
          f'{RAM_GLOBAL + after} of {RAM_LIMIT}')
    if RAM_GLOBAL + after > RAM_LIMIT:
        raise SystemExit(f'{PAGE}: RAM {RAM_GLOBAL + after} > {RAM_LIMIT}')
    if out_page != before_bytes:
        changes[section] = out_page
    out = hmi.build(changes) if changes else bytes(hmi.d)
    check = Hmi(out)
    check.check()
    for sec, data in check.files.items():
        if sec.endswith('.pa'):
            Page(data)
    open(target, 'wb').write(out)
    print(f'{target}: {len(hmi.d)} -> {len(out)} bytes, {len(changes)} section(s) changed')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
