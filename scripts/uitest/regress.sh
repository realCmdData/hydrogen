#!/bin/sh
# Runs every behaviour test against the current build, in Git Bash:
#   sh scripts/uitest/regress.sh
# Needs Python with Pillow, and Node 22 or later. Opens browser windows for
# about half an hour.
cd "$(dirname "$0")" || exit 1
EXT="$(cygpath -w "$PWD/ext")"
# The assistants must not resolve, so that no test question leaves the machine.
R="--host-resolver-rules=MAP *.test 127.0.0.1,MAP pagead2.googlesyndication.com 127.0.0.1,MAP claude.ai ~NOTFOUND,MAP chatgpt.com ~NOTFOUND,MAP gemini.google.com ~NOTFOUND,MAP copilot.microsoft.com ~NOTFOUND,MAP www.perplexity.ai ~NOTFOUND,MAP grok.com ~NOTFOUND,MAP chat.mistral.ai ~NOTFOUND,MAP chat.deepseek.com ~NOTFOUND"
port() { python -c "print(9300 + sum(map(ord,'$1')) % 500)"; }
start() { name=$1; prefs=$2; shift 2; out=$(python win.py start "$name" "$prefs" "$R" "--load-extension=$EXT" "$@") || exit 1; PID=$(echo "$out" | sed 's/pid=\([0-9]*\).*/\1/'); }
stop() { python win.py stop "$PID" >/dev/null; sleep 1; }
rm -rf "$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest"
status=0
python testsite.py 8765 8766 >/dev/null 2>&1 &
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
echo "== restoring after a crash, without asking"
start crash '{}' "http://shop.test:8765/links.html" "http://shop.test:8765/theme.html"; sleep 10; taskkill //PID "$PID" //T //F >/dev/null; sleep 2
start crash '{}' --keep; timeout 60 node crashrestore.mjs "$(port crash)" || status=1; stop
echo "== auto-close"
start r3 '{}' --hydrogen-auto-close-seconds=40 --autoplay-policy=no-user-gesture-required "http://shop.test:8765/theme.html"; timeout 160 node autoclose.mjs "$(port r3)" || status=1; stop
start r13 '{}' about:blank; timeout 100 node autogroup.mjs "$(port r13)" "$PID" first || status=1; stop
sleep 2; start r13 '{}' --keep --hydrogen-auto-close-seconds=10 about:blank; timeout 60 node autogroup.mjs "$(port r13)" "$PID" again || status=1; stop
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
echo "== separate login data in Settings"
start r15 '{}' --hydrogen-separate-login=http://shop.test:8765/switch "http://shop.test:8765/links.html"; timeout 220 node loginsettings.mjs "$(port r15)" "$PID" || status=1; stop
echo "== separate login data in site information"
start r17 '{}' --hydrogen-separate-login=http://shop.test:8765/switch about:blank; timeout 150 node siteinfo.mjs "$(port r17)" "$PID" || status=1; stop
echo "== separate logins in saved tab groups, then after restarts"
G=--hydrogen-login-sweep-seconds=600
start r16 '{}' $G --hydrogen-separate-login=http://app.test:8765/switch about:blank; timeout 150 node logingroups.mjs "$(port r16)" "$PID" first || status=1; stop
sleep 2; start r16 '{}' --keep $G --restore-last-session; sleep 4; timeout 60 node logingroups.mjs "$(port r16)" "$PID" restored || status=1; stop
sleep 2; start r16 '{}' --keep $G about:blank; sleep 4; timeout 60 node logingroups.mjs "$(port r16)" "$PID" restarted || status=1; stop
sleep 2; start r16 '{}' --keep --hydrogen-login-sweep-seconds=5 about:blank; sleep 12; timeout 60 node logingroups.mjs "$(port r16)" "$PID" deleted || status=1; stop
echo "== command bar"
start r6 '{}' "http://idle.test:8765/idle" "http://shop.test:8765/links.html"; timeout 220 node commandbar.mjs "$(port r6)" "$PID" || status=1; stop
echo "== new tab page"
# The profile asks for zen mode, which Hydrogen doesn't have.
start r19 '{"helium":{"browser":{"zen_mode":true}}}' "http://shop.test:8765/links.html"; timeout 150 node newtab.mjs "$(port r19)" "$PID" || status=1; stop
start r22 '{"hydrogen":{"commandbar":{"ctrl_t_ntp":true}}}' "http://shop.test:8765/links.html"; timeout 60 node fasttype.mjs "$(port r22)" "$PID" || status=1; stop
start r23 '{}' "http://shop.test:8765/links.html"; timeout 90 node tiles.mjs "$(port r23)" "$PID" || status=1; stop
start r33 '{"custom_links":{"initialized":true,"list":[{"title":"Shop","url":"http://shop.test:8765/links.html"},{"title":"Idle","url":"http://idle.test:8765/idle"},{"title":"App","url":"http://app.test:8765/login.html"}]}}' about:blank; timeout 90 node orbit.mjs "$(port r33)" "$PID" || status=1; stop
echo "== home screen and assistants"
start r20 '{"hydrogen":{"home":{"summaries":"00:00 claude, daily news"}}}' "--hydrogen-assistant-url=http://claude.test:8765/assistant?q={searchTerms}"; timeout 150 node home.mjs "$(port r20)" "$PID" || status=1; stop
echo "== assistants beside Essentials of the same domain, cards per assistant, picture-in-picture in Essentials"
start r24 '{"hydrogen":{"home":{"summaries":"23:59 claude+gemini, daily news"}}}' --ignore-certificate-errors --autoplay-policy=no-user-gesture-required "--hydrogen-assistant-url=http://ai.shop.test:8765/assistant?q={searchTerms}" "http://mail.shop.test:8765/inbox"; timeout 150 node lumen.mjs "$(port r24)" "$PID" || status=1; stop
echo "== home screen arrangement, backgrounds and Settings"
PICS="$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest/pics"
mkdir -p "$PICS"
python -c "
from PIL import Image
Image.new('RGB', (1200, 800), (40, 70, 120)).save(r'$PICS/a.jpg')
Image.new('RGB', (3200, 1800), (200, 120, 40)).save(r'$PICS/b.png')
open(r'$PICS/notes.txt', 'w').write('not a picture')"
start r25 "$(python homeprefs.py)" chrome://newtab/; timeout 90 node canvas.mjs "$(port r25)" "$PID" || status=1; stop
start r26 "$(python homeprefs.py 4 "$(cygpath -w "$PICS")")" chrome://newtab/; timeout 60 node backdrop.mjs "$(port r26)" "$PID" folder || status=1; stop
start r27 "$(python homeprefs.py 3 "$(cygpath -w "$PICS")")" --ignore-certificate-errors chrome://newtab/; timeout 60 node backdrop.mjs "$(port r27)" "$PID" web || status=1; stop
start r28 "$(python homeprefs.py)" about:blank; timeout 60 node settingsui.mjs "$(port r28)" "$PID" || status=1; stop
echo "== shortcuts and search box on the New Tab page"
start s1 '{"custom_links":{"initialized":true,"list":[{"url":"http://s1.test/","title":"Site 1","isMostVisited":false},{"url":"http://s2.test/","title":"Site 2","isMostVisited":false},{"url":"http://s3.test/","title":"Site 3","isMostVisited":false},{"url":"http://s4.test/","title":"Site 4","isMostVisited":false},{"url":"http://s5.test/","title":"Site 5","isMostVisited":false},{"url":"http://s6.test/","title":"Site 6","isMostVisited":false},{"url":"http://s7.test/","title":"Site 7","isMostVisited":false},{"url":"http://s8.test/","title":"Site 8","isMostVisited":false},{"url":"http://s9.test/","title":"Site 9","isMostVisited":false},{"url":"http://s10.test/","title":"Site 10","isMostVisited":false}]}}' chrome://newtab/; sleep 4; timeout 90 node settle.mjs "$(port s1)" "$PID" || status=1; stop
echo "== folder sync between two profiles"
SYNC="$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest/drive"
mkdir -p "$SYNC"
start r29 '{"hydrogen":{"workspaces":[{"id":"","name":"Home"},{"id":"w2","name":"Work","tabs":[{"url":"http://news.test:8765/landed.html?work","title":"Work"}]}],"workspace":{"current":""}}}' "http://shop.test:8765/links.html"; timeout 90 node foldersync.mjs "$(port r29)" "$PID" "$(cygpath -w "$SYNC")" first || status=1; stop
start r30 '{}' about:blank; timeout 90 node foldersync.mjs "$(port r30)" "$PID" "$(cygpath -w "$SYNC")" second || status=1; stop
echo "== security key panel"
start r31 '{}' --hydrogen-mock-oath=demo "http://github.test:8765/idle"; timeout 90 node keypanel.mjs "$(port r31)" "$PID" demo || status=1; stop
start r32 '{}' --hydrogen-mock-oath=locked about:blank; timeout 90 node keypanel.mjs "$(port r32)" "$PID" locked || status=1; stop
echo "== command bar motion"
for m in moves fades reopen; do
  M=--ui-slow-animations; [ $m = fades ] && M="$M --force-prefers-reduced-motion"
  start "m-$m" '{}' $M http://shop.test:8765/bg.html; timeout 60 python barmotion.py "$PID" $m || status=1; stop
done
export HYDROGEN_LOWEND=1
start m-lite '{}' --ui-slow-animations http://shop.test:8765/bg.html; timeout 90 python barmotion.py "$PID" lite || status=1; stop
unset HYDROGEN_LOWEND
echo "== pinned list, then after a restart"
SHOTS="$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest"
start r11 '{}' "http://shop.test:8765/links.html"; timeout 200 node pinlist.mjs "$(port r11)" "$PID" first "$(cygpath -w "$SHOTS")" || status=1; stop
sleep 2; start r11 '{}' --keep about:blank; sleep 5; timeout 90 node pinlist.mjs "$(port r11)" "$PID" again || status=1; stop
start r13 '{"vertical_tabs":{"collapsed_state":true}}' "http://shop.test:8765/links.html"; timeout 90 node pinlist.mjs "$(port r13)" "$PID" collapsed || status=1; stop
start r14 '{"helium":{"browser":{"layout":0,"zen_mode":false}}}' "http://shop.test:8765/links.html"; timeout 90 node pinlist.mjs "$(port r14)" "$PID" horizontal || status=1; stop
echo "== badges from the Badging API"
start r10 '{}' http://localhost:8765/badge.html; timeout 90 node webbadge.mjs "$(port r10)" "$PID" || status=1; stop
B=http://localhost:8765/badge.html
start r18 '{}' "--hydrogen-separate-login=$B?separate" "$B?normal"; timeout 90 node webbadge.mjs "$(port r18)" "$PID" logins || status=1; stop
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
echo "== home screen fixes"
IMG=$(python -c "import base64,io;from PIL import Image;b=io.BytesIO();Image.new('RGB',(32,32),(200,30,30)).save(b,'JPEG');print('data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode())")
start r21 "{\"hydrogen\":{\"home\":{\"clock\":1,\"background\":2,\"background_image\":\"$IMG\"}}}" chrome://newtab/; timeout 60 node polish.mjs "$(port r21)" || status=1; stop
BG=http://shop.test:8765/bg.html
a11y reduced $BG --force-prefers-reduced-motion; stop
a11y glass $BG; stop
a11y opaque $BG --force-prefers-reduced-transparency; stop
a11y contrast $BG --force-high-contrast; stop
a11y rtl $BG --force-ui-direction=rtl; stop
a11y names http://shop.test:8765/links.html; stop
a11y toast http://shop.test:8765/links.html; stop
echo "== workspaces at the bottom, with emoji"
timeout 120 python workspaces.py || status=1
start tether '{"hydrogen":{"workspaces":[{"id":"","name":"Home"},{"id":"w2","name":"Work","tabs":[{"url":"http://news.test:8765/landed.html?w1","title":"W1","active":true,"group":{"id":"gw","title":"Research","color":4}},{"url":"http://news.test:8765/landed.html?w2","title":"W2","group":{"id":"gw","title":"Research","color":4}}]}],"workspace":{"current":""}}}' about:blank; timeout 120 node tether.mjs "$(port tether)" "$PID" || status=1; stop
echo "== start-up, memory, tab switch and idle CPU"
timeout 400 node bench.mjs || status=1
echo "== crash dumps"
DUMPS=$(find "$(python -c 'import tempfile;print(tempfile.gettempdir())')/hydrogen-uitest" -name '*.dmp' 2>/dev/null)
[ -n "$DUMPS" ] && { echo "$DUMPS"; status=1; }
echo "== Windows sign-ins"
python win.py signins || status=1
echo "exit status $status"
exit $status
