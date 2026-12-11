"""HMI 6.4.0 (in place, tRelease stays): the font of the page heading tHeading can be switched by the message - a
heading that ends in '¬<font id>' is shown in that font, without the suffix.

Usage (from the repository root):
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/heading_font_suffix.py HMI/nspanel-v6.4.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/heading_font_suffix.py HMI/us-l/nspanel-us-l-v6.4.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/heading_font_suffix.py HMI/us-p/nspanel-us-p-v6.4.0.HMI <out.HMI>
Input: the 6.4.0 project of any model (the pages are found by their objects, not by the file name or a page list).
The output must not exist. Idempotent: run on its own output it changes nothing (the block behind the heading is
recognised by its first line and must be exactly the expected one, txt_maxl 42 is kept); the output is then
byte-identical to the input, because hmi.build gets no changes.

Why: the heading of a card page has one fixed font per page and model (EU mostly font 2 = 32 px text without icons;
icons exist only in fonts 1, 3, 4). The icon fields already know the suffix '¬<font id>' (cardGrid bEntity<N>,
cardEntities, ...); the heading gets the same.

Message: unchanged, the heading field keeps its position - entityUpd field 1 on every card page with tHeading,
entityUpdateDetail field 2 on popupNotify. New is only the optional end of the text:
  entityUpd~Wohnzimmer ¬1~...      heading 'Wohnzimmer ' in font 1 (icons possible)
  entityUpd~Wohnzimmer~...         heading in the page's own font (as before)
'¬' is U+00AC (2 bytes in UTF-8), followed by exactly one digit (font id 0..9, the last character of the text). A
heading without the suffix (older adapter, the script NSPanelTs) shows exactly as before: the font is set back to the
page default in front of every evaluation, so a suffix does not stick to the next heading.

Code, directly behind every line that sets tHeading.txt from the message (one per page in 6.4.0:
'spstr strCommand.txt,tHeading.txt,"~",<field>' in tmSerial), with the default font read from the tHeading attribute of
this page in this file (e.g. EU cardGrid 2, EU cardGrid2 1, us-l cardPower 1):
  // heading font: text ending in ¬<font id> switches tHeading to that font, otherwise the page font (heading_font_suffix.py)
  tHeading.font=<default>
  strlen tHeading.txt,sys0
  if(sys0>=2)
  {
    substr tHeading.txt,tTmp.txt,sys0-2,1
    if(tTmp.txt=="¬")
    {
      substr tHeading.txt,tTmp.txt,sys0-1,1
      covx tTmp.txt,sys1,0,0
      tHeading.font=sys1
      substr tHeading.txt,tHeading.txt,0,sys0-2
    }
  }
The character arithmetic is the one of the bEntity code (strlen/substr count characters); the only addition is the
guard sys0>=2, so an empty or one-character heading never reaches substr with a negative start.
Helpers: sys0/sys1 (global) and tTmp (exists on every such page). The script checks per page that behind the inserted
block, up to the end of the tmSerial 'timer' code, tTmp, sys0 and sys1 are written before they are read again (in
6.4.0 the next line reading them is always a spstr/covx/strlen/assignment into them) - otherwise it stops.
tHeading.txt_maxl 40 -> 42 (also 43 -> 42, the first version of this script used 43): 39 bytes of text plus 3 bytes
suffix ('¬1'). The buffer of a text object costs ceil((txt_maxl+2)/4)*4 (text/button 4k-2, measured in editor 1.68.2:
40 and 42 = 44 bytes, 43 = 48), so the page RAM does not change. power_value_tiles.ram (used for the printed page
estimate) counts every buffer with the variable formula ceil((txt_maxl+1)/4)*4; the script therefore checks the buffer
of tHeading itself with the text formula: it must be the one of txt_maxl 40 (44 bytes), otherwise it stops.
Other writers of tHeading.txt are checked: cardAlarm sets tHeading.txt="" (no suffix possible, font already reset);
any other non-comment write, also from another page (<page>.tHeading.txt=...), stops the script.

Check in the editor (maintainer): every page with tHeading compiles; page RAM as before. On the panel: a heading with
'¬1' and an icon character shows the icon in font 1 without the suffix; the next heading without suffix is back in the
page font; an empty heading and a one-character heading still work (cardAlarm hides an empty heading).
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hmi import Hmi  # noqa: E402
from pagefile import Page  # noqa: E402
from power_value_tiles import RAM_GLOBAL, RAM_LIMIT, ram  # noqa: E402

HEADING = 'tHeading'
TMP = 'tTmp'
OLD_MAXL = 40
NEW_MAXL = 42
FIRST_MAXL = 43  # first version of this script, cost 4 bytes more
MARK = '// heading font: text ending in ¬<font id> switches tHeading to that font, otherwise the page font ' \
       '(heading_font_suffix.py)'
SET_FROM_MESSAGE = re.compile(r'spstr strCommand\.txt,tHeading\.txt,"~",(\d+)')
OTHER_WRITE = re.compile(r'(\btHeading\.txt\s*=(?!=))|(,\s*tHeading\.txt\s*,)')
FOREIGN_WRITE = re.compile(r'\w+\.tHeading\.txt\s*=(?!=)')
ALLOWED_OTHER = ('tHeading.txt=""',)
HELPERS = ('tTmp', 'sys0', 'sys1')


def text_buffer(maxl):
    """RAM of the buffer of a text/button object (4k-2), not of a string variable (4k-1)"""
    return -(-(maxl + 2) // 4) * 4


def block_lines(font, ind):
    return [ind + x for x in (
        MARK,
        f'{HEADING}.font={font}',
        f'strlen {HEADING}.txt,sys0',
        'if(sys0>=2)',
        '{',
        f'  substr {HEADING}.txt,{TMP}.txt,sys0-2,1',
        f'  if({TMP}.txt=="¬")',
        '  {',
        f'    substr {HEADING}.txt,{TMP}.txt,sys0-1,1',
        f'    covx {TMP}.txt,sys1,0,0',
        f'    {HEADING}.font=sys1',
        f'    substr {HEADING}.txt,{HEADING}.txt,0,sys0-2',
        '  }',
        '}',
    )]


def indent_of(line):
    return line[:len(line) - len(line.lstrip())]


def code_part(line):
    return line.split('//')[0] if '"' not in line else line


def written_before_read(lines, start, var):
    """True if var is assigned (spstr/substr/covx/strlen/btlen target or 'var=') before it is read, from start on"""
    target = var + '.txt' if var == TMP else var
    for i in range(start, len(lines)):
        s = code_part(lines[i]).strip()
        if not re.search(r'\b' + re.escape(target) + r'\b', s):
            continue
        m = re.match(r'(spstr|substr|covx|strlen|btlen)\s+(.*)$', s)
        if m:
            args = [a.strip() for a in m.group(2).split(',')]
            dest = {'spstr': 1, 'substr': 1, 'covx': 1, 'strlen': 1, 'btlen': 1}[m.group(1)]
            if args[dest] == target and target not in ','.join(args[:dest] + args[dest + 1:]):
                return True
            return False
        if re.match(re.escape(target) + r'\s*=(?!=)', s) and target not in s.split('=', 1)[1]:
            return True
        return False
    return True  # never used again


def patch_page(page, section):
    """returns (list of (line index, field), default font, inserted, maxl before) or None without tHeading"""
    name = page.objs[0].name
    heads = [o for o in page.objs if o.name == HEADING]
    if not heads:
        return None
    if len(heads) != 1:
        raise SystemExit(f'{name}: {len(heads)} objects {HEADING}')
    head = heads[0]
    if head.get('type') != 116:
        raise SystemExit(f'{name}.{HEADING}: not a text (type {head.get("type")})')
    if sum(o.name == TMP for o in page.objs) != 1:
        raise SystemExit(f'{name}: no single {TMP}')
    if page.obj(TMP).get('txt_maxl') < 2:
        raise SystemExit(f'{name}.{TMP}: txt_maxl {page.obj(TMP).get("txt_maxl")} < 2')
    font = head.get('font')
    maxl = head.get('txt_maxl')
    if maxl not in (OLD_MAXL, FIRST_MAXL, NEW_MAXL):
        raise SystemExit(f'{name}.{HEADING}: txt_maxl {maxl}, expected {OLD_MAXL}, {FIRST_MAXL} or {NEW_MAXL}')
    head.set('txt_maxl', NEW_MAXL)

    # every write of tHeading.txt in the page must be known
    sites = []
    for o in page.objs:
        for kind, event, lines in o.items:
            if kind != 'code':
                continue
            for i, line in enumerate(lines):
                s = code_part(line).strip()
                if not s or s.startswith('//'):
                    continue
                if SET_FROM_MESSAGE.fullmatch(s):
                    if (o.name, event) != ('tmSerial', 'timer'):
                        raise SystemExit(f'{name}.{o.name}.{event}: heading from the message outside tmSerial')
                    sites.append(i)
                    continue
                if s == f'substr {HEADING}.txt,{HEADING}.txt,0,sys0-2':
                    continue  # own block (second run)
                if OTHER_WRITE.search(s) and s not in ALLOWED_OTHER:
                    raise SystemExit(f'{name}.{o.name}.{event}: unknown write of {HEADING}.txt: {s!r}')
    if not sites:
        raise SystemExit(f'{name}: {HEADING} exists but is never set from the message')

    serial = page.obj('tmSerial')
    lines = serial.code('timer')
    inserted = 0
    fields = []
    for i in reversed(sites):
        fields.append(int(SET_FROM_MESSAGE.fullmatch(lines[i].strip()).group(1)))
        want = block_lines(font, indent_of(lines[i]))
        have = lines[i + 1:i + 1 + len(want)]
        if have and have[0].strip() == MARK:
            if have != want:
                raise SystemExit(f'{name}: block behind line {i} differs from the expected one: {have!r}')
            continue
        lines[i + 1:i + 1] = want
        inserted += 1
        end = i + 1 + len(want)
        for var in HELPERS:
            if not written_before_read(lines, end, var):
                raise SystemExit(f'{name}.tmSerial: {var} is read behind the heading block before it is written')
    serial.set_code('timer', lines)
    return sorted(fields), font, inserted, maxl, sites


def main(source, target):
    if os.path.exists(target):
        raise SystemExit(f'{target} exists')
    hmi = Hmi(open(source, 'rb').read())
    hmi.check()
    pages = []
    for section, data in hmi.files.items():
        if section.endswith('.pa'):
            pages.append((section, Page(data)))
    # no page may write the heading of another page
    for section, page in pages:
        for o in page.objs:
            for kind, event, lines in o.items:
                if kind == 'code':
                    for line in lines:
                        if FOREIGN_WRITE.search(code_part(line).split('//')[0]):
                            raise SystemExit(f'{page.objs[0].name}.{o.name}.{event}: writes a foreign heading: {line!r}')
    changes = {}
    count = 0
    for section, page in sorted(pages, key=lambda x: x[1].objs[0].name):
        name = page.objs[0].name
        before_bytes = page.bytes()
        before = ram(page)
        result = patch_page(page, section)
        if result is None:
            continue
        count += 1
        fields, font, inserted, maxl, sites = result
        after = ram(page)
        out = page.bytes()
        Page(out)  # round trip of the result
        state = 'unchanged' if out == before_bytes else f'{inserted} block(s) inserted'
        print(f'{section:6} {name:13} font {font}, field(s) {fields}, line(s) {sites}, txt_maxl {maxl} -> {NEW_MAXL}, '
              f'{state}; RAM (estimate) page {before} -> {after}, with global {RAM_GLOBAL + after} of {RAM_LIMIT}')
        if after != before:
            raise SystemExit(f'{name}: RAM estimate changed {before} -> {after}')
        buf_before, buf_after = text_buffer(maxl), text_buffer(NEW_MAXL)
        print(f'{"":6} {name:13} {HEADING} buffer (text formula) {buf_before} -> {buf_after}, '
              f'original txt_maxl {OLD_MAXL} = {text_buffer(OLD_MAXL)}')
        if buf_after != text_buffer(OLD_MAXL):
            raise SystemExit(f'{name}: {HEADING} buffer {buf_after} != {text_buffer(OLD_MAXL)} of txt_maxl {OLD_MAXL}')
        if RAM_GLOBAL + after > RAM_LIMIT:
            raise SystemExit(f'{name}: RAM {RAM_GLOBAL + after} > {RAM_LIMIT}')
        if out != before_bytes:
            changes[section] = out
    if not count:
        raise SystemExit(f'no page with {HEADING}')
    out = hmi.build(changes) if changes else bytes(hmi.d)
    Hmi(out).check()
    open(target, 'wb').write(out)
    print(f'{target}: {len(hmi.d)} -> {len(out)} bytes, {count} pages with {HEADING}, {len(changes)} changed; '
          f'pageStartup.tRelease unchanged')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
