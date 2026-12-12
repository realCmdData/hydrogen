# Copyright 2025 The Helium Authors
# You can use, redistribute, and/or modify this source code under
# the terms of the GPL-3.0 license that can be found in the LICENSE file.

# Copyright (c) 2019 The ungoogled-chromium Authors. All rights reserved.
# Use of this source code is governed by a BSD-style license that can be
# found in the LICENSE file.
"""Configuring and compiling the prepared source tree."""

import json
import os
import shutil
import sys
from pathlib import Path

from _common import ENCODING

from . import HELIUM_REPO, OUT_DIR, ROOT_DIR, SOURCE_TREE, remoteexec
from .toolchain import run_build_process

# Finish all release targets before signing. Siso can replace signed outputs
# if it is invoked again to build their dependents (the mini installer).
RELEASE_TARGETS = ('chrome', 'chromedriver', 'setup', 'mini_installer')

# Public half of Hydrogen's update key. The private half signs releases
# (scripts/appcast.mjs) and is kept outside the repository.
HYDROGEN_ED_KEY = 'oi1yEMePMjAbVyCUuTjrqcZGaZhDVvUSg1xLNeLNwqE='

# The Tasks tile's Google OAuth client, as {"client_id", "client_secret"}. Kept
# outside the repository (GitHub refuses it); the built browser contains it.
GOOGLE_OAUTH = Path.home() / '.hydrogen/google_oauth.json'


def google_args():
    """The GN arguments for Google Tasks, none without the file."""
    if not GOOGLE_OAUTH.is_file():
        print(f'No {GOOGLE_OAUTH}: building without Google Tasks', file=sys.stderr)
        return ''
    client = json.loads(GOOGLE_OAUTH.read_text(encoding=ENCODING))
    return ''.join(f'hydrogen_google_{key}={json.dumps(client[key])}\n'
                   for key in ('client_id', 'client_secret'))


def args(arm, dev):
    """Return the contents of args.gn for this build."""
    gn_flags = (HELIUM_REPO / 'flags.gn').read_text(encoding=ENCODING)
    gn_flags += '\n'

    windows_flags = (ROOT_DIR / 'flags.windows.gn').read_text(encoding=ENCODING)
    if arm:
        windows_flags = windows_flags.replace('x64', 'arm64')
    if dev:
        # Precompiled headers fail with this clang ("missing 'export module'
        # declaration"). Official builds turn them off too.
        windows_flags += '\nchrome_pgo_phase=0\nenable_precompiled_headers=false\n'

    if remoteexec.enabled():
        windows_flags += 'use_remoteexec = true\n'
        # Precompiled modules are not portable across Windows/Linux hosts.
        windows_flags += 'use_clang_modules = false\n'
    elif shutil.which('sccache'):
        windows_flags += 'cc_wrapper = "sccache"\n'

    gn_flags += windows_flags
    if dev:
        gn_flags += 'is_component_build=true\n'
    else:
        gn_flags += 'is_official_build=true\n'

    winsparkle_ed_key = os.environ.get('WINSPARKLE_ED_KEY', HYDROGEN_ED_KEY)
    authenticode_org = os.environ.get('WINSPARKLE_AUTHENTICODE_ORG', '')
    if winsparkle_ed_key:
        gn_flags += 'enable_winsparkle=true\n'
        gn_flags += f'winsparkle_ed_key="{winsparkle_ed_key}"\n'
        # Without it, unsigned installers are accepted on the EdDSA signature alone.
        gn_flags += f'winsparkle_authenticode_org="{authenticode_org}"\n'

    return gn_flags + google_args()


def write_args(arm, dev):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / 'args.gn').write_text(args(arm, dev), encoding=ENCODING)


def gen(*extra_args):
    run_build_process('buildtools\\win\\gn.exe', 'gen', 'out\\Default', '--fail-on-unused-args',
                      *extra_args, cwd=SOURCE_TREE)


def autoninja(targets, jobs=None, timeout=None):
    os.environ.setdefault('SISO_PATH', str(SOURCE_TREE / 'third_party/siso/cipd/siso.exe'))

    command = [sys.executable, 'third_party\\depot_tools\\autoninja.py']
    if jobs is not None:
        command += ['-j', jobs]
    command += ['-C', 'out\\Default', *targets]

    run_build_process(*command, cwd=SOURCE_TREE, timeout=timeout)
