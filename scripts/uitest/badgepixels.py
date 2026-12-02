"""Prints how many pixels near the top of the sidebar have the badge colour.

  python badgepixels.py <screenshot> [left right]
"""
import sys

from PIL import Image

left, right = map(int, sys.argv[2:4]) if len(sys.argv) > 2 else (0, 320)
image = Image.open(sys.argv[1]).convert('RGB').crop((left, 0, right, 320))
data = image.tobytes()
print(sum(all(abs(data[i + c] - v) <= 12 for c, v in enumerate((0xB4, 0x3D, 0x66))) for i in range(0, len(data), 3)))
