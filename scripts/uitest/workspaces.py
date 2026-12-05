"""Workspaces at the bottom of the sidebar, each with its emoji (orbit.patch).

  python workspaces.py

Starts its own browser. Checks that the row sits at the very bottom of the window,
below the new tab button; that a new workspace gets the first emoji no other has and
shows; that switching back works; and that the emoji is kept in the preferences.
"""
import json
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent
sys.stdout.reconfigure(encoding='utf-8')
failed = False


def check(ok, what):
    global failed
    print(('PASS  ' if ok else 'FAIL  ') + what)
    failed |= not ok


def uia(pid, action, name):
    return subprocess.run(['powershell', '-NoProfile', '-File', str(HERE / 'workspaces.ps1'), str(pid), action, name],
                          capture_output=True, text=True).stdout.strip()


def place(pid, name):
    out = uia(pid, 'place', name)
    if '|' not in out:
        return None, None
    item, window = (list(map(float, part.split())) for part in out.split('|'))
    return item, window


# Home made before workspaces had emoji, and a second one with an emoji and a page of its own.
# shortcut: a new workspace opens the New Tab page, after which UI Automation finds no
# control of the window at all (also with a plain new tab); so the new one is checked in
# the preferences, and switching on a workspace with a page.
prefs = {'hydrogen': {'workspaces': [{'id': '', 'name': 'Home'},
                                     {'id': 'w2', 'name': 'Work', 'emoji': '💼',
                                      'tabs': [{'url': 'about:blank#work', 'title': 'Work', 'active': True}]}],
                      'workspace': {'current': ''}}}
out = subprocess.run([sys.executable, 'win.py', 'start', 'ws', json.dumps(prefs), 'about:blank'],
                     cwd=HERE, capture_output=True, text=True).stdout
pid = int(out.split('pid=')[1].split()[0])
try:
    add, window = place(pid, 'New workspace')
    new_tab, _ = place(pid, 'New Tab')
    check(add is not None, 'the new workspace button shows')
    if add:
        bottom_gap = (window[1] + window[3]) - (add[1] + add[3])
        check(bottom_gap < 40, f'the workspaces sit at the bottom of the window ({bottom_gap:.0f} px above its edge)')
        check(new_tab is None or add[1] > new_tab[1] + new_tab[3] + 100,
              'the workspaces are below the new tab button, with the free space between')
    check(place(pid, 'Home, showing')[0] is not None, 'Home is the showing workspace')
    uia(pid, 'invoke', 'Switch to Work')
    time.sleep(2)
    check(place(pid, 'Work, showing')[0] is not None, 'switching to Work')
    uia(pid, 'invoke', 'Switch to Home')
    time.sleep(2)
    check(place(pid, 'Home, showing')[0] is not None, 'switching back to Home')
    uia(pid, 'invoke', 'New workspace')
    time.sleep(3)
finally:
    subprocess.run([sys.executable, 'win.py', 'stop', str(pid)], cwd=HERE, capture_output=True)

import tempfile  # noqa: E402
saved = json.loads((Path(tempfile.gettempdir()) / 'hydrogen-uitest/ws/Default/Preferences').read_text(encoding='utf-8'))
spaces = saved['hydrogen']['workspaces']
emoji = {s.get('name'): s.get('emoji') for s in spaces}
new = next((s for s in spaces if s.get('name') == 'Space 3'), {})
check(new.get('id') and saved['hydrogen']['workspace']['current'] == new['id'], 'a new workspace is made and shows')
# 🏠 is Home's without being stored, 💼 is Work's: the first one free is 🎨.
check(emoji.get('Space 3') == '🎨', f"the new workspace got the first free emoji ({emoji.get('Space 3')})")
check(emoji.get('Work') == '💼', 'an emoji that was set stays')
sys.exit(1 if failed else 0)
