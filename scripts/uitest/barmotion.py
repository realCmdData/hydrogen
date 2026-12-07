"""The command bar's fade and scale, from captures of the window while it opens
and closes. The first opening in a window is the one tested: it once appeared in
one step. The browser needs --ui-slow-animations and a page whose colour differs
from the box.

  python barmotion.py <pid> moves|fades|reopen|lite

lite: a browser started with HYDROGEN_LOWEND=1, where the bar arrives and
leaves in one step (hydrogen/motion.h).
"""
import subprocess
import sys
import time
from pathlib import Path

from PIL import ImageChops

here = Path(__file__).parent
pid, mode = int(sys.argv[1]), sys.argv[2]
exec((here / 'win.py').read_text(encoding='utf-8').replace('\nmain()\n', '\n'))

failures = 0


def check(name, ok, detail=''):
    global failures
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ('' if ok else f'  {detail}'))
    failures += not ok


hwnd, rect, _ = windows(pid)[0]


def capture(keys, seconds=1.8):
    """Captures while the shortcuts are posted, each a number of seconds in."""
    frames, sent, start = [], [], time.perf_counter()
    while (now := time.perf_counter() - start) < seconds:
        if keys and now >= keys[0][0]:
            combo = keys.pop(0)[1]
            sent.append(subprocess.Popen([sys.executable, str(here / 'win.py'), 'pkey', str(pid), combo],
                                         stdout=subprocess.DEVNULL))
        frames.append(print_window(hwnd, rect))
    for process in sent:
        process.wait()
    time.sleep(0.6)
    return frames


def measure(frames, closed, opened):
    """(how strongly the box shows, its left edge) for each frame, taken on a row
    inside the box below its text."""
    # The box itself, not the faint shadow and blur around it.
    strong = ImageChops.difference(closed, opened).convert('L').point(lambda v: 255 if v > 40 else 0)
    left, top = strong.getbbox()[:2]
    y = top + 62

    def differs(image, x):
        return sum(abs(a - b) for a, b in zip(image.getpixel((left + x, y)), closed.getpixel((left + x, y))))

    full = differs(opened, 120)
    found = []
    for image in frames:
        there = differs(image, 120)
        edge = next((x for x in range(60) if differs(image, x) > 0.6 * there), None) if there > 6 else None
        found.append((there / full, edge))
    return found


time.sleep(2)
closed = print_window(hwnd, rect)

if mode == 'reopen':
    capture([(0, 'ctrl+t')])
    opened = print_window(hwnd, rect)
    frames = capture([(0, 'esc'), (0.25, 'ctrl+t')], 2.2)
    seen = [s for s, _ in measure(frames, closed, opened)]
    lowest = min(seen)
    check('a bar that is fading out comes back from where it is', 0.1 < lowest < 0.95 and seen[-1] > 0.98,
          (round(lowest, 2), round(seen[-1], 2)))
    sys.exit(bool(failures))

if mode == 'lite':
    for name, combo in (('first opening', 'ctrl+t'), ('closing', 'esc')):
        frames = capture([(0, combo)])
        after = print_window(hwnd, rect)
        if combo == 'ctrl+t':
            opened = after
        seen = measure(frames, closed, opened)
        between = sorted({round(s, 2) for s, _ in seen if 0.08 < s < 0.92})
        check(f'{name}: on a slow PC the box comes in one step', len(between) <= 1, between)
    sys.exit(bool(failures))

for name, combo in (('first opening', 'ctrl+t'), ('closing', 'esc')):
    frames = capture([(0, combo)])
    after = print_window(hwnd, rect)
    if combo == 'ctrl+t':
        opened = after
    seen = measure(frames, closed, opened)
    between = sorted({round(s, 2) for s, _ in seen if 0.08 < s < 0.92})
    check(f'{name}: the box fades in steps', len(between) >= 4, between)
    edges = [e for s, e in seen if e is not None and s > 0.08]
    moved = max(edges) - min(edges) if edges else None
    if mode == 'moves':
        check(f'{name}: the box scales', moved is not None and moved >= 5, moved)
    else:
        check(f'{name}: with reduced motion the box stays put', moved is not None and moved <= 1, moved)

sys.exit(bool(failures))
