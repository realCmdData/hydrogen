#!/bin/sh
# Runs every behaviour test against the current build, in Git Bash:
#   sh scripts/uitest/regress.sh
# Needs Python with Pillow, and Node 22 or later. Opens browser windows for
# about half an hour.
cd "$(dirname "$0")" || exit 1
EXT="$(cygpath -w "$PWD/ext")"
# The assistants must not resolve, so that no test question leaves the machine.
R="--host-resolver-rules=MAP *.test 127.0.0.1,MAP pagead2.googlesyndication.com 127.0.0.1,MAP claude.ai ~NOTFOUND,MAP chatgpt.com ~NOTFOUND"
port() { python -c "print(9300 + sum(map(ord,'$1')) % 500)"; }
start() { name=$1; prefs=$2; shift 2; out=$(python win.py start "$name" "$prefs" "$R" "--load-extension=$EXT" "$@") || exit 1; PID=$(echo "$out" | sed 's/pid=\([0-9]*\).*/\1/'); }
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
echo "== grouping rules"
start r12 '{}' about:blank; timeout 120 node grouprules.mjs "$(port r12)" || status=1; stop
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
echo "== separate login data"
LOGINS="$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest/r8"
S=--hydrogen-login-sweep-seconds=5
start r8 '{}' $S "http://shop.test:8765/links.html"; timeout 150 node logindata.mjs "$(port r8)" first "$PID" || status=1; stop
sleep 2; start r8 '{}' --keep $S --restore-last-session; sleep 4; timeout 120 node logindata.mjs "$(port r8)" kept "$PID" || status=1; stop
sleep 2; start r8 '{}' --keep $S --restore-last-session; sleep 4; timeout 60 node logindata.mjs "$(port r8)" unpinned || status=1; stop
sleep 2; python logindisk.py "$(cygpath -w "$LOGINS")" kept || status=1
start r8 '{}' --keep $S about:blank; timeout 60 node logindata.mjs "$(port r8)" closed || status=1; stop
sleep 2; python logindisk.py "$(cygpath -w "$LOGINS")" gone || status=1
echo "== command bar"
start r6 '{}' "http://idle.test:8765/idle" "http://shop.test:8765/links.html"; timeout 220 node commandbar.mjs "$(port r6)" "$PID" || status=1; stop
echo "== command bar motion"
for m in moves fades reopen; do
  M=--ui-slow-animations; [ $m = fades ] && M="$M --force-prefers-reduced-motion"
  start "m-$m" '{}' $M http://shop.test:8765/bg.html; timeout 60 python barmotion.py "$PID" $m || status=1; stop
done
echo "== pinned list, then after a restart"
SHOTS="$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest"
start r11 '{}' "http://shop.test:8765/links.html"; timeout 200 node pinlist.mjs "$(port r11)" "$PID" first "$(cygpath -w "$SHOTS")" || status=1; stop
sleep 2; start r11 '{}' --keep about:blank; sleep 5; timeout 90 node pinlist.mjs "$(port r11)" "$PID" again || status=1; stop
start r13 '{"vertical_tabs":{"collapsed_state":true}}' "http://shop.test:8765/links.html"; timeout 90 node pinlist.mjs "$(port r13)" "$PID" collapsed || status=1; stop
start r14 '{"helium":{"browser":{"layout":0,"zen_mode":false}}}' "http://shop.test:8765/links.html"; timeout 90 node pinlist.mjs "$(port r14)" "$PID" horizontal || status=1; stop
echo "== badges from the Badging API"
start r10 '{}' http://localhost:8765/badge.html; timeout 90 node webbadge.mjs "$(port r10)" "$PID" || status=1; stop
echo "== snap layouts on the maximize button"
start r9 '{}' about:blank; timeout 60 python snapflyout.py "$PID" || status=1; stop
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
echo "== accessibility: motion, transparency, contrast, right-to-left, names, Copy URL"
SHOTS="$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest"
a11y() { mode=$1; url=$2; shift 2; start "a-$mode" '{}' "$@" "$url"; timeout 90 python access.py "$PID" "$(port "a-$mode")" "$mode" "$(cygpath -w "$SHOTS")" || status=1; }
BG=http://shop.test:8765/bg.html
a11y reduced $BG --force-prefers-reduced-motion; stop
a11y glass $BG; stop
a11y opaque $BG --force-prefers-reduced-transparency; stop
a11y contrast $BG --force-high-contrast; stop
a11y rtl $BG --force-ui-direction=rtl; timeout 60 python snapflyout.py "$PID" || status=1; stop
a11y names http://shop.test:8765/links.html; stop
a11y toast http://shop.test:8765/links.html; stop
echo "== crash dumps"
DUMPS=$(find "$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest" -name '*.dmp' 2>/dev/null)
[ -n "$DUMPS" ] && { echo "$DUMPS"; status=1; }
echo "== Windows sign-ins"
python win.py signins || status=1
echo "exit status $status"
exit $status
