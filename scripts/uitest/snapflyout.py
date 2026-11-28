"""The sidebar's maximize button: Windows is told it's one, which brings the
Windows 11 snap layouts, and it still maximizes and restores on click.

  python snapflyout.py <pid>
"""
import ctypes
import sys
import time
from ctypes import wintypes

sys.argv, pid = sys.argv[:1], int(sys.argv[1])
exec(open(__file__.replace('snapflyout.py', 'win.py'), encoding='utf-8').read().replace('\nmain()\n', '\n'))

HTCLIENT, HTCAPTION, HTMAXBUTTON = 1, 2, 9
u.SendMessageW.restype = wintypes.LPARAM
failures = 0


def check(name, ok, detail=''):
    global failures
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ('' if ok else f'  {detail}'))
    failures += not ok


def packed(x, y):
    return (y & 0xFFFF) << 16 | (x & 0xFFFF)


def hit(hwnd, x, y):
    return u.SendMessageW(hwnd, 0x0084, 0, packed(x, y))


def maximize_area():
    """The screen points at the top of the sidebar that Windows takes for the
    button. The sidebar is on the left, or on the right in right-to-left layouts.
    A revealed toolbar has caption buttons of its own at the other end."""
    hwnd, rect, _ = windows(pid)[0]
    for columns in (range(rect[0], rect[0] + 260, 3), range(rect[2] - 260, rect[2], 3)):
        points = [(x, y) for y in range(rect[1], rect[1] + 120, 3)
                  for x in columns if hit(hwnd, x, y) == HTMAXBUTTON]
        if points:
            break
    return hwnd, points


def click(hwnd, x, y):
    screen = packed(x, y)
    point = wintypes.POINT(x, y)
    u.ScreenToClient(hwnd, ctypes.byref(point))
    u.PostMessageW(hwnd, 0x00A0, HTMAXBUTTON, screen)  # WM_NCMOUSEMOVE
    time.sleep(0.3)
    # The browser checks that the button is held, as its thread sees it.
    thread = u.GetWindowThreadProcessId(hwnd, None)
    me = ctypes.windll.kernel32.GetCurrentThreadId()
    u.AttachThreadInput(me, thread, True)
    before = (ctypes.c_ubyte * 256)()
    u.GetKeyboardState(before)
    held = (ctypes.c_ubyte * 256)(*before)
    held[0x01] = 0x80
    u.SetKeyboardState(held)
    u.PostMessageW(hwnd, 0x00A1, HTMAXBUTTON, screen)  # WM_NCLBUTTONDOWN
    time.sleep(0.3)
    u.SetKeyboardState(before)
    u.AttachThreadInput(me, thread, False)
    u.PostMessageW(hwnd, 0x0202, 0, packed(point.x, point.y))  # WM_LBUTTONUP
    time.sleep(1.5)


for expected in (True, False):
    hwnd, points = maximize_area()
    check('the maximize button answers as one', len(points) > 20, len(points))
    if not points:
        break
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    x, y = (min(xs) + max(xs)) // 2, (min(ys) + max(ys)) // 2
    width = max(xs) - min(xs)
    check('only that button does', len(points) >= (width // 3 + 1) * ((max(ys) - min(ys)) // 3 + 1) * 0.9 and width < 90, (min(xs), max(xs), min(ys), max(ys)))
    check('minimize and close beside it stay ordinary buttons',
          hit(hwnd, min(xs) - 12, y) == HTCLIENT and hit(hwnd, max(xs) + 12, y) == HTCLIENT,
          (hit(hwnd, min(xs) - 12, y), hit(hwnd, max(xs) + 12, y)))
    click(hwnd, x, y)
    check('clicking it maximizes' if expected else 'and restores',
          bool(u.IsZoomed(hwnd)) == expected, u.IsZoomed(hwnd))
    if bool(u.IsZoomed(hwnd)) != expected:
        break

sys.exit(failures > 0)
