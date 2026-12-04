"""HMI 6.3.0 -> 6.3.1 (provisional): screensaver2 and screensaver5 skip the slots of `weatherUpdate` the adapter marks as
unchanged - a short message, and the unchanged items are not drawn again.

Usage (from the repository root):
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/weather_partial_update.py HMI/nspanel-v6.3.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/weather_partial_update.py HMI/us-l/nspanel-us-l-v6.3.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/weather_partial_update.py HMI/us-p/nspanel-us-p-v6.3.0.HMI <out.HMI>
Input: a 6.3.0 project (EU, us-l or us-p), the output must not exist.

Finding: with few changing items (e.g. one indicator, a rotation of a single place) every update sent the whole
`weatherUpdate` (up to 15 slots of 6 fields) and the HMI assigned every text and colour again - every assignment redraws
its object.

Change, per page (screensaver2: 15 slots, mask field 91; screensaver5: 12 slots, mask field 73 - all models):
  tmSerial 'timer', weatherUpdate branch: every slot block (the lines that read the fields 6k+1..6k+6 of slot k,
  type~entn~icon~color~name~value) is wrapped in
        spstr strCommand.txt,tTmp.txt,"~",<6k+1>
        if(tTmp.txt!="-")
        {
          <the block as before>
        }
  The type field (first field of a slot) was not read by the HMI so far; the adapter always sends it empty. `-` there
  means "unchanged since the last weatherUpdate": the slot keeps its texts, colours and its entn. The long press mask
  behind the last slot is read as before (always sent). The branch is still skipped while a notification is shown.
  The adapter sends the marker only to TFT 6.3.1+ (SCREENSAVER_PARTIAL_UPDATE_MIN_VERSION in
  src/lib/pages/screensaver.ts) and only when the display acknowledged the previous weatherUpdate itself and nothing
  happened since that may have reset the page - everything else is sent complete as before.
pageStartup.tRelease 6.3.0 -> 6.3.1, so the adapter recognises the TFT (adapt with the real release number).

No new objects, no RAM change (only code: one spstr + one if per slot).
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hmi import Hmi  # noqa: E402
from pagefile import Page, block  # noqa: E402

# page -> (number of slots, field of the long press mask behind the last slot)
PAGES = {'screensaver2': (15, 91), 'screensaver5': (12, 73)}
SLOT = 6
MARKER = '-'
OLD_RELEASE, NEW_RELEASE = '6.3.0', '6.3.1'
WEATHER_IF = re.compile(r'if\(tInstruction\.txt=="weatherUpdate"(&&.*)?\)')
FIELD = re.compile(r'spstr strCommand\.txt,\w+(?:\.\w+)?\.txt,"~",(\d+)$')


def slot_blocks(lines, a, b, mask):
    """splits the body of the weatherUpdate branch into blocks per slot; returns [(slot, start, end)] and the end of
    the slot part (the mask lines behind it stay)"""
    blocks = []
    cur = None
    depth = 0
    start = a + 2  # behind 'if(...)' and '{'
    end = b - 1     # the closing '}'
    i = start
    stop = end
    while i < end:
        s = lines[i].strip()
        m = FIELD.search(s)
        if m and int(m.group(1)) >= mask:
            # the long press mask: from its comment line on nothing belongs to a slot any more
            stop = i
            while stop > start and lines[stop - 1].strip().startswith('//'):
                stop -= 1
            break
        if m and depth == 0:
            slot = (int(m.group(1)) - 1) // SLOT
            if cur is None or slot != cur[0]:
                first = i
                # comment lines directly in front belong to the new block
                while first > (cur[1] if cur else start) and lines[first - 1].strip().startswith('//'):
                    first -= 1
                if cur:
                    blocks.append((cur[0], cur[1], first))
                cur = (slot, first)
        elif m:
            raise SystemExit(f'slot field read inside a nested block: {s}')
        depth += s.count('{') - s.count('}')
        i += 1
    if depth != 0:
        raise SystemExit('unbalanced braces in the weatherUpdate branch')
    if cur:
        blocks.append((cur[0], cur[1], stop))
    return blocks, stop


def patch_page(page):
    name = page.objs[0].name
    slots, mask = PAGES[name]
    serial = page.obj('tmSerial')
    lines = serial.code('timer')
    starts = [i for i, line in enumerate(lines) if WEATHER_IF.fullmatch(line.strip())]
    if len(starts) != 1:
        raise SystemExit(f'{name}.tmSerial: weatherUpdate branch found {len(starts)} times')
    a, b = block(lines, starts[0])
    if lines[a + 1].strip() != '{' or lines[b - 1].strip() != '}':
        raise SystemExit(f'{name}.tmSerial: weatherUpdate branch has no {{ }} body')
    if any(f'!="{MARKER}"' in line for line in lines[a:b]):
        raise SystemExit(f'{name}.tmSerial: weatherUpdate already skips unchanged slots')
    blocks, stop = slot_blocks(lines, a, b, mask)
    if [s for s, _, _ in blocks] != list(range(slots)):
        raise SystemExit(f'{name}.tmSerial: slot blocks {[s for s, _, _ in blocks]}, expected 0..{slots - 1}')
    if slots * SLOT + 1 != mask:
        raise SystemExit(f'{name}: {slots} slots do not end in front of mask field {mask}')
    if not any(FIELD.search(line.strip()) and int(FIELD.search(line.strip()).group(1)) == mask for line in lines[stop:b]):
        raise SystemExit(f'{name}.tmSerial: mask field {mask} not read behind the slots')
    for slot, s, e in blocks:
        fields = {int(m.group(1)) for line in lines[s:e] for m in [FIELD.search(line.strip())] if m}
        if not fields or min(fields) < slot * SLOT + 1 or max(fields) > slot * SLOT + SLOT:
            raise SystemExit(f'{name}: block of slot {slot} reads fields {sorted(fields)}')
        if slot * SLOT + 1 in fields:
            raise SystemExit(f'{name}: slot {slot} reads its type field already')

    body = lines[a + 2:stop]
    ind = lines[a + 2][:len(lines[a + 2]) - len(lines[a + 2].lstrip())]
    new = [ind + f'// type field "{MARKER}": the slot is unchanged since the last weatherUpdate, keep it '
                 '(weather_partial_update.py)']
    for slot, s, e in blocks:
        new += [
            ind + f'spstr strCommand.txt,tTmp.txt,"~",{slot * SLOT + 1}',
            ind + f'if(tTmp.txt!="{MARKER}")',
            ind + '{',
            *['  ' + line for line in lines[s:e]],
            ind + '}',
        ]
    if len(body) != sum(e - s for _, s, e in blocks):
        raise SystemExit(f'{name}: lines outside of the slot blocks')
    lines[a + 2:stop] = new
    serial.set_code('timer', lines)
    return slots, mask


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
        section, page = sections[name]
        count = len(page.objs)
        slots, mask = patch_page(page)
        if len(page.objs) != count:
            raise SystemExit(f'{name}: objects changed')
        out = page.bytes()
        Page(out)  # round trip of the result
        changes[section] = out
        print(f'{section:6} {name:13} {slots} slots wrapped, mask field {mask} unchanged; no new objects (RAM unchanged)')
    section, page = sections['pageStartup']
    o = page.obj('tRelease')
    if o.get('txt') != OLD_RELEASE:
        raise SystemExit(f'tRelease is {o.get("txt")!r}, expected {OLD_RELEASE}')
    if len(NEW_RELEASE.encode()) > o.get('txt_maxl'):
        raise SystemExit('tRelease too short')
    o.set('txt', NEW_RELEASE)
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
