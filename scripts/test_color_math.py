#!/usr/bin/env python3
# Copyright 2026 The Hydrogen Authors
# You can use, redistribute, and/or modify this source code under
# the terms of the GPL-3.0 license that can be found in the LICENSE file.
"""Builds and runs the colour maths check with the source tree's own clang."""

import subprocess
import sys
import tempfile
from pathlib import Path

SOURCE = Path(__file__).resolve().parent.parent / 'build/src'

with tempfile.TemporaryDirectory() as out:
    exe = Path(out) / 'color_math_test.exe'
    code = SOURCE / 'chrome/browser/hydrogen'
    subprocess.run([SOURCE / 'third_party/llvm-build/Release+Asserts/bin/clang-cl.exe',
                    '/std:c++20', '/EHsc', '/nologo', f'/I{SOURCE}', f'/Fe{exe}',
                    code / 'color_math.cc', code / 'color_math_test.cc'],
                   cwd=out, check=True)
    sys.exit(subprocess.run([exe]).returncode)
