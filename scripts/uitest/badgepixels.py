"""Prints how many pixels near the top of the sidebar have the badge colour.

  python badgepixels.py <screenshot>
"""
import sys

from PIL import Image

image = Image.open(sys.argv[1]).convert('RGB').crop((0, 0, 320, 320))
data = image.tobytes()
print(sum(all(abs(data[i + c] - v) <= 12 for c, v in enumerate((0xB4, 0x3D, 0x66))) for i in range(0, len(data), 3)))
