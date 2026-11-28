#!/bin/sh
# Runs every behaviour test against the current build, in Git Bash:
#   sh scripts/uitest/regress.sh
# Needs Python with Pillow, and Node 22 or later. Opens browser windows for
# about fifteen minutes.
cd "$(dirname "$0")" || exit 1
EXT="$(cygpath -w "$PWD/ext")"
# The assistants must not resolve, so that no test question leaves the machine.
R="--host-resolver-rules=MAP *.test 127.0.0.1,MAP pagead2.googlesyndication.com 127.0.0.1,MAP claude.ai ~NOTFOUND,MAP chatgpt.com ~NOTFOUND"
port() { python -c "print(9300 + sum(map(ord,'$1')) % 500)"; }
start() { name=$1; prefs=$2; shift 2; out=$(python win.py start "$name" "$prefs" "$R" "--load-extension=$EXT" "$@"); PID=$(echo "$out" | sed 's/pid=\([0-9]*\).*/\1/'); }
stop() { python win.py stop "$PID" >/dev/null; sleep 1; }
rm -rf "$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest"
status=0
python testsite.py 8765 >/dev/null 2>&1 &
SITE=$!
trap 'kill $SITE 2>/dev/null' EXIT
sleep 1

echo "== pinned tabs"
start r1 '{}' about:blank; timeout 150 node essentials.mjs "$(port r1)" || status=1; stop
echo "== grouping, then after a restart"
start r2 '{}' about:blank; timeout 90 node group.mjs "$(port r2)" || status=1; sleep 12; stop
sleep 2; start r2 "{}" --keep --restore-last-session; sleep 8; timeout 60 node restoregroup.mjs "$(port r2)" || status=1; stop
echo "== auto-close"
start r3 '{}' --hydrogen-auto-close-seconds=40 --autoplay-policy=no-user-gesture-required "http://shop.test:8765/theme.html"; timeout 160 node autoclose.mjs "$(port r3)" || status=1; stop
echo "== separate login"
L=--hydrogen-separate-login=http://app.test:8765/login.html
start r4 '{}' $L about:blank; sleep 8; timeout 120 node partition.mjs "$(port r4)" || status=1; stop
sleep 2; start r4 '{}' --keep $L about:blank; sleep 8; timeout 60 node partition.mjs "$(port r4)" again || status=1; stop
echo "== Essential with its own login, then after restarts"
start r5 '{}' "http://shop.test:8765/links.html"; timeout 260 node logins.mjs "$(port r5)" first "$PID" || status=1; stop
sleep 2; start r5 '{}' --keep --restore-last-session; sleep 8; timeout 60 node logins.mjs "$(port r5)" restored || status=1; stop
sleep 2; start r5 '{}' --keep about:blank; sleep 8; timeout 60 node logins.mjs "$(port r5)" fresh || status=1; stop
echo "== command bar"
start r6 '{}' "http://idle.test:8765/idle" "http://shop.test:8765/links.html"; timeout 220 node commandbar.mjs "$(port r6)" "$PID" || status=1; stop
echo "== frame palettes"
TMPW="$(python -c 'import tempfile;print(tempfile.gettempdir())')"
mkdir -p "$TMPW/hydrogen-uitest"
STRIPES="$TMPW/hydrogen-uitest/stripes.png"
python -c "
from PIL import Image, ImageDraw
i = Image.new('RGB', (300, 300), (220, 30, 30)); d = ImageDraw.Draw(i)
d.rectangle((0, 100, 299, 199), fill=(20, 160, 60)); d.rectangle((0, 200, 299, 299), fill=(30, 60, 220))
i.save(r'$STRIPES')"
start r7 '{}' "--hydrogen-wallpaper=$(cygpath -w "$STRIPES")" about:blank; timeout 90 node palettes.mjs "$(port r7)" "$PID" "$(cygpath -w "$STRIPES")" "$TMPW/hydrogen-uitest" || status=1; stop
echo "== crash dumps"
DUMPS=$(find "$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest" -name '*.dmp' 2>/dev/null)
[ -n "$DUMPS" ] && { echo "$DUMPS"; status=1; }
echo "exit status $status"
exit $status
