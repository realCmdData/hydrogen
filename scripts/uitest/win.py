"""Launch Hydrogen on a throwaway profile and screenshot only its own window.

  python win.py start <name> <prefs-json> [url...]   -> prints pid and port
  python win.py shot <pid> <out.png> [--screen]      -> capture the window(s) of that profile
  python win.py list <pid>
  python win.py key <pid> <combo>                    -> e.g. ctrl+shift+c
  python win.py move <pid> <x> <y>                   -> mouse move, window-relative
  python win.py click <pid> <x> <y> [left|middle] [ctrl]
  python win.py pclick <pid> <x> <y> [right]    -> posted click, works while locked
  python win.py pmove <pid> <x> <y> [<x> <y>...] -> posted pointer moves (hover), 50 ms apart
  python win.py pdrag <pid> <x1> <y1> <x2> <y2> [shot.png] -> posted drag; the picture is taken
                                before letting go. The real pointer must stay off the window.
  python win.py ptype <pid> <text>              -> posted characters, newline is Enter
  python win.py pkey <pid> <combo>              -> posted shortcut, e.g. ctrl+t, alt+enter
  python win.py pkeytype <pid> <combo> <text>   -> a shortcut, then typing at once, 30 ms a key
  python win.py stop <pid>
  python win.py signins                       -> fails if a profile tried the Windows account

With HYDROGEN_LOWEND=1 in the environment, `start` runs the browser as on a low-end PC:
two logical processors sharing half of one core (a Windows job object's hard CPU cap,
which the browser's child processes inherit), no GPU, and Chromium's low-end device mode.
"""
import ctypes
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from ctypes import wintypes
from pathlib import Path

from PIL import Image, ImageGrab

ROOT = Path(__file__).resolve().parents[2]
CHROME = str(ROOT / 'build/src/out/Default/chrome.exe')
# Throwaway profiles, outside the repository.
PROFILES = Path(tempfile.gettempdir()) / 'hydrogen-uitest'
# On a new profile Chromium finds out whether the Windows account has a password
# by signing in to it with an empty one. Each of those is a failed sign-in, and
# ten in ten minutes lock the account (Windows' default), so profiles start with
# the answer already stored, as of a date that no password change is later than.
# It says "blank" so that a profile where the check ran after all shows.
NO_PASSWORD_CHECK = {'password_manager': {'os_password_blank': True,
                                          'os_password_last_changed': '99999999999999999'}}


def checked_password():
    """The profiles in which Chromium tried the Windows account."""
    return [state.parent.name for state in PROFILES.glob('*/Local State')
            if json.loads(state.read_text(encoding='utf-8')).get('password_manager', {}).get('os_password_blank') is False]

u = ctypes.windll.user32
g = ctypes.windll.gdi32
ctypes.windll.shcore.SetProcessDpiAwareness(2)


def windows(pid):
    found = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def cb(hwnd, _):
        owner = wintypes.DWORD()
        u.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        if owner.value == pid and u.IsWindowVisible(hwnd):
            r = wintypes.RECT()
            u.GetWindowRect(hwnd, ctypes.byref(r))
            if r.right - r.left > 1 and r.bottom - r.top > 1:
                title = ctypes.create_unicode_buffer(200)
                u.GetWindowTextW(hwnd, title, 200)
                found.append((hwnd, (r.left, r.top, r.right, r.bottom), title.value))
        return True

    u.EnumWindows(cb, 0)
    return sorted(found, key=lambda w: -(w[1][2] - w[1][0]) * (w[1][3] - w[1][1]))


def low_end(process):
    """Puts a just-created, still suspended process in a job that throttles its CPU."""
    k = ctypes.windll.kernel32
    k.CreateJobObjectW.restype = wintypes.HANDLE
    job = k.CreateJobObjectW(None, None)

    class BASIC(ctypes.Structure):
        _fields_ = [('PerProcessUserTimeLimit', ctypes.c_int64), ('PerJobUserTimeLimit', ctypes.c_int64),
                    ('LimitFlags', wintypes.DWORD), ('MinimumWorkingSetSize', ctypes.c_size_t),
                    ('MaximumWorkingSetSize', ctypes.c_size_t), ('ActiveProcessLimit', wintypes.DWORD),
                    ('Affinity', ctypes.c_size_t), ('PriorityClass', wintypes.DWORD),
                    ('SchedulingClass', wintypes.DWORD)]

    class RATE(ctypes.Structure):
        _fields_ = [('ControlFlags', wintypes.DWORD), ('CpuRate', wintypes.DWORD)]

    # JOB_OBJECT_LIMIT_AFFINITY: the first two logical processors.
    basic = BASIC(LimitFlags=0x10, Affinity=0b11)
    # ENABLE | HARD_CAP; CpuRate is in 1/100 % of the whole machine: half of one processor.
    rate = RATE(ControlFlags=0x1 | 0x4, CpuRate=max(1, round(10000 * 0.5 / os.cpu_count())))
    handle = wintypes.HANDLE(int(process._handle))
    if not (job and k.SetInformationJobObject(wintypes.HANDLE(job), 2, ctypes.byref(basic), ctypes.sizeof(basic))
            and k.SetInformationJobObject(wintypes.HANDLE(job), 15, ctypes.byref(rate), ctypes.sizeof(rate))
            and k.AssignProcessToJobObject(wintypes.HANDLE(job), handle)):
        process.kill()
        sys.exit(f'could not throttle the browser (error {k.GetLastError()})')
    ctypes.windll.ntdll.NtResumeProcess(handle)
    return job


def front(hwnd):
    u.ShowWindow(hwnd, 5)
    # A synthetic ALT tap lets a background process take the foreground.
    u.keybd_event(0x12, 0, 0, 0)
    u.SetForegroundWindow(hwnd)
    u.keybd_event(0x12, 0, 2, 0)
    time.sleep(0.4)


def stack(hwnd, where):
    """-1 topmost, -2 no longer topmost; without activating."""
    u.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND] + [ctypes.c_int] * 4 + [wintypes.UINT]
    u.SetWindowPos(hwnd, wintypes.HWND(where), 0, 0, 0, 0, 0x0013)  # no size, move or activation


def hold(hwnd, codes):
    """Makes the keys or buttons `codes` count as held for the window's thread,
    until the returned function is called."""
    thread = u.GetWindowThreadProcessId(hwnd, None)
    me = ctypes.windll.kernel32.GetCurrentThreadId()
    u.AttachThreadInput(me, thread, True)
    before = (ctypes.c_ubyte * 256)()
    u.GetKeyboardState(before)
    state = (ctypes.c_ubyte * 256)(*before)
    for code in codes:
        state[code] = 0x80
    u.SetKeyboardState(state)

    def release():
        u.SetKeyboardState(before)
        u.AttachThreadInput(me, thread, False)

    return release


def print_window(hwnd, rect):
    w, h = rect[2] - rect[0], rect[3] - rect[1]
    src = u.GetWindowDC(hwnd)
    dc = g.CreateCompatibleDC(src)
    bmp = g.CreateCompatibleBitmap(src, w, h)
    g.SelectObject(dc, bmp)
    u.PrintWindow(hwnd, dc, 2)

    class BMI(ctypes.Structure):
        _fields_ = [('size', wintypes.DWORD), ('w', wintypes.LONG), ('h', wintypes.LONG),
                    ('planes', wintypes.WORD), ('bits', wintypes.WORD),
                    ('rest', wintypes.DWORD * 6)]

    bmi = BMI(40, w, -h, 1, 32)
    buf = ctypes.create_string_buffer(w * h * 4)
    g.GetDIBits(dc, bmp, 0, h, buf, ctypes.byref(bmi), 0)
    img = Image.frombuffer('RGB', (w, h), buf, 'raw', 'BGRX', 0, 1)
    g.DeleteObject(bmp)
    g.DeleteDC(dc)
    u.ReleaseDC(hwnd, src)
    return img


VK = {'ctrl': 0x11, 'shift': 0x10, 'alt': 0x12, 'enter': 0x0D, 'esc': 0x1B, 'tab': 0x09,
      'space': 0x20, 'back': 0x08, 'down': 0x28, 'up': 0x26, 'f6': 0x75, 'f12': 0x7B}


def main():
    cmd = sys.argv[1]
    if cmd == 'signins':
        tried = checked_password()
        print(f'FAIL  Chromium tried the Windows password in {tried}' if tried
              else 'PASS  no test profile tried the Windows password')
        sys.exit(bool(tried))
    if cmd == 'start':
        name, prefs, urls = sys.argv[2], json.loads(sys.argv[3]), sys.argv[4:]
        profile = PROFILES / name
        if checked_password():
            sys.exit(f'STOP: Chromium tried the Windows password in {checked_password()}. '
                     'See NO_PASSWORD_CHECK in win.py before running more tests.')
        if profile.exists() and '--keep' not in urls:
            shutil.rmtree(profile)
        urls = [x for x in urls if x != '--keep']
        default = profile / 'Default'
        if not default.exists():
            default.mkdir(parents=True)
            base = {'helium': {'completed_onboarding': True, 'services': {'enabled': False}},
                    'browser': {'has_seen_welcome_page': True, 'check_default_browser': False}}

            def merge(a, b):
                for k, v in b.items():
                    if isinstance(v, dict) and isinstance(a.get(k), dict):
                        merge(a[k], v)
                    else:
                        a[k] = v

            merge(base, prefs)
            (default / 'Preferences').write_text(json.dumps(base))
            (profile / 'First Run').write_text('')
            (profile / 'Local State').write_text(json.dumps(NO_PASSWORD_CHECK))
        port = 9300 + (sum(map(ord, name)) % 500)
        lowend = os.environ.get('HYDROGEN_LOWEND') == '1'
        extra = ['--disable-gpu', '--enable-low-end-device-mode'] if lowend else []
        # DETACHED_PROCESS, and CREATE_SUSPENDED until it is in the throttling job.
        p = subprocess.Popen([CHROME, f'--user-data-dir={profile}',
                              f'--remote-debugging-port={port}', '--no-default-browser-check', '--test-type',
                              '--disable-features=CalculateNativeWinOcclusion',
                              '--window-position=80,60', '--window-size=1500,950', *extra, *urls],
                             creationflags=0x00000008 | (0x4 if lowend else 0), stdout=subprocess.DEVNULL,
                             stderr=subprocess.DEVNULL)
        if lowend:
            # The job closes with this script; the processes in it stay throttled.
            low_end(p)
        for _ in range(60 * (4 if lowend else 1)):
            time.sleep(1)
            if windows(p.pid):
                break
        time.sleep(4)
        print(f'pid={p.pid} port={port} windows={len(windows(p.pid))}')
        return

    pid = int(sys.argv[2])
    ws = windows(pid)
    if cmd == 'stop':
        for hwnd, _, _ in ws:
            u.PostMessageW(hwnd, 0x0010, 0, 0)
        time.sleep(4)
        subprocess.run(['taskkill', '/PID', str(pid), '/T', '/F'], capture_output=True)
        print('stopped')
        return
    if not ws:
        sys.exit('no windows for that pid')
    hwnd, rect, _ = ws[0]
    if cmd == 'list':
        for w in ws:
            print(w[1], w[2])
    elif cmd == 'pclick':
        pt = wintypes.POINT(rect[0] + int(sys.argv[3]), rect[1] + int(sys.argv[4]))
        u.ScreenToClient(hwnd, ctypes.byref(pt))
        lp = (pt.y << 16) | (pt.x & 0xFFFF)
        u.PostMessageW(hwnd, 0x0200, 0, lp)
        time.sleep(0.2)
        down, up, held = (0x0204, 0x0205, 2) if 'right' in sys.argv[5:] else (0x0201, 0x0202, 1)
        u.PostMessageW(hwnd, down, held, lp)
        time.sleep(0.1)
        u.PostMessageW(hwnd, up, 0, lp)
        time.sleep(0.6)
        print('ok')
    elif cmd == 'pmove':
        # Several points are visited 50 ms apart.
        for x, y in zip(sys.argv[3::2], sys.argv[4::2]):
            pt = wintypes.POINT(rect[0] + int(x), rect[1] + int(y))
            u.ScreenToClient(hwnd, ctypes.byref(pt))
            u.PostMessageW(hwnd, 0x0200, 0, (pt.y << 16) | (pt.x & 0xFFFF))
            time.sleep(0.05)
        time.sleep(0.2)
        print('ok')
    elif cmd == 'pdrag':
        x1, y1, x2, y2 = map(int, sys.argv[3:7])

        def at(x, y):
            pt = wintypes.POINT(rect[0] + x, rect[1] + y)
            u.ScreenToClient(hwnd, ctypes.byref(pt))
            return (pt.y << 16) | (pt.x & 0xFFFF)

        # A drag looks up the window under the pointer, so the window has to be on
        # top for as long as it lasts. It doesn't take the focus.
        stack(hwnd, -1)
        # The browser only starts a drag while the button counts as held, which it
        # reads from the keyboard state of the window's thread.
        release = hold(hwnd, [0x01])
        u.PostMessageW(hwnd, 0x0200, 0, at(x1, y1))
        time.sleep(0.2)
        u.PostMessageW(hwnd, 0x0201, 1, at(x1, y1))
        for step in range(1, 31):
            time.sleep(0.04)
            u.PostMessageW(hwnd, 0x0200, 1, at(x1 + (x2 - x1) * step // 30, y1 + (y2 - y1) * step // 30))
        time.sleep(0.8)
        if len(sys.argv) > 7:
            print_window(hwnd, rect).save(sys.argv[7])
        release()
        u.PostMessageW(hwnd, 0x0202, 0, at(x2, y2))
        time.sleep(0.6)
        stack(hwnd, -2)
        print('ok')
    elif cmd in ('pkey', 'pkeytype'):
        names = sys.argv[3].split('+')
        codes = [VK.get(k, ord(k.upper()) if len(k) == 1 else None) for k in names]
        held, key = codes[:-1], codes[-1]
        # Shortcuts read the modifiers from the keyboard state of the window's thread.
        release = hold(hwnd, held)
        alt = 0x12 in held
        lp = 1 | (u.MapVirtualKeyW(key, 0) << 16) | (1 << 29 if alt else 0)
        u.PostMessageW(hwnd, 0x0104 if alt else 0x0100, key, lp)
        time.sleep(0.15)
        u.PostMessageW(hwnd, 0x0105 if alt else 0x0101, key, lp | 0xC0000000)
        if cmd == 'pkeytype':
            time.sleep(0.03)
            release()
            for ch in sys.argv[4]:
                if ch == chr(10):
                    u.PostMessageW(hwnd, 0x0100, 0x0D, 0x001C0001)
                    u.PostMessageW(hwnd, 0x0101, 0x0D, 0xC01C0001)
                else:
                    u.PostMessageW(hwnd, 0x0102, ord(ch), 1)
                time.sleep(0.03)
            time.sleep(0.6)
            print('ok')
            return
        time.sleep(0.35)
        release()
        time.sleep(0.4)
        print('ok')
    elif cmd == 'ptype':
        for ch in sys.argv[3]:
            if ch == chr(10):
                u.PostMessageW(hwnd, 0x0100, 0x0D, 0x001C0001)
                u.PostMessageW(hwnd, 0x0101, 0x0D, 0xC01C0001)
            else:
                u.PostMessageW(hwnd, 0x0102, ord(ch), 1)
            time.sleep(0.12)
        time.sleep(0.6)
        print('ok')
    elif cmd == 'shot':
        if '--screen' in sys.argv:
            front(hwnd)
            if u.GetForegroundWindow() not in [w[0] for w in ws]:
                sys.exit('window is not in the foreground; refusing to capture the screen')
            img = ImageGrab.grab(bbox=rect, all_screens=True)
        else:
            img = print_window(hwnd, rect)
        img.save(sys.argv[3])
        print(sys.argv[3], img.size)
    elif cmd in ('key', 'move', 'click'):
        front(hwnd)
        if u.GetForegroundWindow() not in [w[0] for w in ws]:
            sys.exit('window is not in the foreground; refusing to send input')
        if cmd == 'key':
            keys = [VK.get(k, ord(k.upper()) if len(k) == 1 else None)
                    for k in sys.argv[3].split('+')]
            for k in keys:
                u.keybd_event(k, 0, 0, 0)
            for k in reversed(keys):
                u.keybd_event(k, 0, 2, 0)
        else:
            x, y = rect[0] + int(sys.argv[3]), rect[1] + int(sys.argv[4])
            u.SetCursorPos(x - 3, y)
            time.sleep(0.05)
            u.SetCursorPos(x, y)
            u.mouse_event(1, 0, 0, 0, 0)
            if cmd == 'click':
                time.sleep(0.15)
                ctrl = 'ctrl' in sys.argv[5:]
                down, up = (0x20, 0x40) if 'middle' in sys.argv[5:] else (2, 4)
                if ctrl:
                    u.keybd_event(0x11, 0, 0, 0)
                u.mouse_event(down, 0, 0, 0, 0)
                u.mouse_event(up, 0, 0, 0, 0)
                if ctrl:
                    u.keybd_event(0x11, 0, 2, 0)
        time.sleep(0.5)
        print('ok')


main()
