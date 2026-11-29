"""Renames Helium to Hydrogen in UI strings, after Helium's own name substitution.

Takes name_substitution.py's arguments. Run it as its own process: it replaces that
script's rules, and its worker processes pick them up by importing this file.
"""

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'helium-chromium' / 'utils'))

import name_substitution  # pylint: disable=wrong-import-position
import name_substitution_utils as util  # pylint: disable=wrong-import-position

# Case-sensitive. Browser pages are hydrogen:// (content::kHeliumUIScheme).
util.REPLACEMENT_REGEXES[:] = [(re.compile(r'\bHelium\b'), 'Hydrogen'),
                               (re.compile(r'\bhelium://'), 'hydrogen://')]

_replace_grit_tree = util.replace_grit_tree


def _replace_without_new_header(text):
    """Doesn't add an XML declaration: helium_onboarding's script expects the root first."""
    replaced, fp_map = _replace_grit_tree(text)
    if not text.startswith('<?xml'):
        replaced = replaced.split('\n', 1)[1]
    return replaced, fp_map


util.replace_grit_tree = _replace_without_new_header

assert util.replace_text("Helium's helium://flags")[0] == "Hydrogen's hydrogen://flags"


def main():
    """CLI entrypoint"""
    args = name_substitution.parse_args()
    if args.sub:
        if args.backup_path is not None and args.backup_path.exists():
            raise FileExistsError(f'{args.backup_path} already exists')
        name_substitution.do_substitution(args.t, args.backup_path, args.workers, args.dry_run)
    else:
        name_substitution.do_unsubstitution(args.t, args.backup_path)


if __name__ == '__main__':
    main()
