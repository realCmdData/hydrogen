"""Checks the separate logins left in a stopped test profile.

  python logindisk.py <profile> kept|gone
"""
import json
import sqlite3
import sys
from pathlib import Path

profile = Path(sys.argv[1]) / 'Default'
listed = json.loads((profile / 'Preferences').read_text(encoding='utf-8')).get('hydrogen', {}).get('separate_logins', [])
cookies = 0
for db in profile.glob('Storage/ext/hydrogenlogin/*/Network/Cookies'):
    connection = sqlite3.connect(db)
    cookies += connection.execute('select count(*) from cookies').fetchone()[0]
    connection.close()
ok = bool(listed and cookies) if sys.argv[2] == 'kept' else not listed and not cookies
name = 'the login data is on disk' if sys.argv[2] == 'kept' else 'an unused login is deleted at the next start'
print(f"{'PASS' if ok else 'FAIL'}  {name}" + ('' if ok else f'  logins={listed} cookies={cookies}'))
sys.exit(not ok)
