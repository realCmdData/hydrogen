"""The command bar and the sidebar under accessibility settings, forced with
Chromium's switches, so that Windows' own settings stay as they are.

  python access.py <pid> <port> <mode> <screenshot-folder>

mode: reduced | glass | opaque | contrast | rtl | names | toast

Whether the bar only fades with reduced motion can't be told from captures: on
this PC they showed no frames between closed and open, in either setting.
"""
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

here = Path(__file__).parent
pid, port, mode, folder = int(sys.argv[1]), sys.argv[2], sys.argv[3], Path(sys.argv[4])
exec((here / 'win.py').read_text(encoding='utf-8').replace('\nmain()\n', '\n'))

failures = 0


def check(name, ok, detail=''):
    global failures
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ('' if ok else f'  {detail}'))
    failures += not ok


def win(*args):
    return subprocess.run([sys.executable, str(here / 'win.py'), *args], capture_output=True, text=True).stdout


def ps(script, name):
    return subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
                           str(here / script), str(pid), name], capture_output=True, text=True).stdout.strip()


def controls(name):
    """(x, y, width, height) in window pixels, name and class of each control."""
    left, top = windows(pid)[0][1][:2]
    found = []
    for line in ps('controls.ps1', name).splitlines():
        if '|' in line:
            rect, label, kind = line.split('|')
            x, y, w, h = map(int, rect.split())
            found.append(((x - left, y - top, w, h), label, kind))
    return found


def pages():
    with urllib.request.urlopen(f'http://127.0.0.1:{port}/json/list') as reply:
        return [t for t in json.load(reply) if t['type'] == 'page']


def shot(name=None):
    hwnd, rect, _ = windows(pid)[0]
    image = print_window(hwnd, rect)
    if name:
        image.save(folder / f'{name}.png')
    return image


def post(combo):
    win('pkey', str(pid), combo)


def field():
    found = [c for c in controls('Command bar')]
    return found[0][0] if found else None


time.sleep(2)

if mode in ('glass', 'opaque'):
    post('ctrl+t')
    time.sleep(1.5)
    box = field()
    check('the bar opens', box is not None)
    if box:
        image = shot(f'bar-{mode}')
        pixel = image.getpixel((box[0] + box[2] - 20, box[1] - 4))
        solid = pixel in ((0x17, 0x1D, 0x2A), (0xF8, 0xFA, 0xFC))
        if mode == 'glass':
            check('normally the page shows through the box', not solid, pixel)
        else:
            check('without transparency the box is solid', solid, pixel)

elif mode in ('reduced', 'contrast', 'rtl'):
    before = len(pages())
    post('ctrl+t')
    time.sleep(1.5)
    check('the bar opens', field() is not None)
    win('ptype', str(pid), 'duplicate')
    time.sleep(1)
    shot(f'bar-{mode}')
    post('down')
    post('enter')
    time.sleep(2)
    check('and runs a command', len(pages()) == before + 1, [p['url'] for p in pages()])
    shot(f'window-{mode}')
    if mode == 'rtl':
        image = shot()
        buttons = [c for c in controls('Close') if 'WindowButton' in c[2]]
        check('the sidebar and its window buttons are on the right', buttons and buttons[0][0][0] > image.width / 2, buttons)

elif mode == 'names':
    wanted = {'Minimize': 'WindowButton', 'Maximize': 'WindowButton', 'Close': 'WindowButton',
              'Back': 'ImageButton', 'Forward': 'ImageButton', 'Reload': 'ImageButton', 'shop.test': 'UrlPill'}
    for name, kind in wanted.items():
        found = [c for c in controls(name) if kind in c[2]]
        check(f'the sidebar header names "{name}"', len(found) > 0, controls(name))
    post('ctrl+t')
    time.sleep(1.5)
    check('the field is "Command bar"', field() is not None)
    win('ptype', str(pid), 'duplicate')
    time.sleep(1)
    rows = [c for c in controls('Duplicate') if 'Row' in c[2]]
    check('a result row is named after its result', len(rows) > 0, controls('Duplicate'))

elif mode == 'toast':
    kept = subprocess.run(['powershell', '-NoProfile', '-STA', '-Command',
                           "Add-Type -AssemblyName System.Windows.Forms; $d = [Windows.Forms.Clipboard]::GetDataObject(); "
                           "$f = @($d.GetFormats($false)); if ($f.Count -and ($f | Where-Object { $_ -notmatch 'Text|String|Locale|OEM' })) { exit 2 }; "
                           "[Console]::OutputEncoding = [Text.Encoding]::UTF8; [Console]::Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([Windows.Forms.Clipboard]::GetText())))"],
                          capture_output=True, text=True)
    if kept.returncode:
        print('SKIP  the clipboard holds more than text; not overwriting it')
    else:
        try:
            post('ctrl+shift+c')
            time.sleep(0.5)
            shown = ps('findname.ps1', 'Link copied')
            shot('toast')
            check('Ctrl+Shift+C shows the "Link copied" toast', shown == 'shown', shown)
            copied = subprocess.run(['powershell', '-NoProfile', '-Command', 'Get-Clipboard'], capture_output=True, text=True).stdout.strip()
            check('and the address is on the clipboard', copied.startswith('http://shop.test:8765/'), copied[:40])
        finally:
            subprocess.run(['powershell', '-NoProfile', '-STA', '-Command',
                            "Add-Type -AssemblyName System.Windows.Forms; $t = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + kept.stdout.strip() + "')); "
                            "if ($t) { [Windows.Forms.Clipboard]::SetText($t) } else { [Windows.Forms.Clipboard]::Clear() }"], capture_output=True)

sys.exit(failures > 0)
