#!/bin/sh
# Runs chosen sections of regress.sh, in Git Bash:
#   sh scripts/uitest/some.sh "== frame palettes" "== pinned tabs"
# A section runs from its echo line to the next one.
cd "$(dirname "$0")" || exit 1
here="$PWD"
{
  sed -n '1,/^sleep 1$/p' regress.sh |
    sed -e "s|^cd .*|cd \"$here\" \|\| exit 1|" -e 's/^rm -rf .*hydrogen-uitest.*$//'
  for name in "$@"; do
    awk -v want="echo \"$name\"" '
      /^echo "== / { on = ($0 == want) }
      on' regress.sh
  done
  echo 'exit $status'
} > "${TMPDIR:-/tmp}/hydrogen-some.sh"
sh "${TMPDIR:-/tmp}/hydrogen-some.sh"
