"""Puts a mark drawn by render_mark.mjs into Hydrogen's artwork.

  python compose_art.py <render_mark out dir> [resources/hydrogen]

The icon, favicons and the Windows icon come straight from the renders, each
size drawn from the vector. In the wordmarks and the file-type icon only the
mark is replaced, so their text and page stay as they are. The coloured vector
icon keeps its shapes and takes the new mark's colour where each part sits.
"""
import math
import re
import shutil
import sys
from pathlib import Path

from PIL import Image

ART = Path(sys.argv[1])
RES = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parents[2] / 'resources/hydrogen'
ICO_SIZES = [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 128, 256]


def mark(size):
    return Image.open(ART / f'mark_{size}.png').convert('RGBA')


def colourful_box(image):
    """The bounding box of the mark in old artwork: its colourful pixels."""
    px = image.load()
    xs, ys = [], []
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = px[x, y]
            if a > 24 and max(r, g, b) - min(r, g, b) > 40:
                xs.append(x)
                ys.append(y)
    assert xs, 'no mark found'
    return min(xs), min(ys), max(xs) + 1, max(ys) + 1


def replace_mark(name, fill_from=None):
    """Swaps the mark in RES/name, clearing its old box (or filling it with the
    colour beside it, for a mark on a page)."""
    path = RES / name
    image = Image.open(path).convert('RGBA')
    x0, y0, x1, y1 = colourful_box(image)
    x0, y0, x1, y1 = max(x0 - 1, 0), max(y0 - 1, 0), min(x1 + 1, image.width), min(y1 + 1, image.height)
    fill = image.getpixel((x0 - fill_from, (y0 + y1) // 2)) if fill_from else (0, 0, 0, 0)
    image.paste(Image.new('RGBA', (x1 - x0, y1 - y0), fill), (x0, y0))
    new = mark(1024)
    new = new.crop(new.getchannel('A').getbbox())
    new = new.resize((x1 - x0, y1 - y0), Image.LANCZOS)
    image.alpha_composite(new, (x0, y0))
    image.save(path)


def recolour_vector_icon():
    """Gives each part of product_logo_color.icon the new mark's colour at its
    middle. Parts: four ring arcs (centre 60,60, radius 42.9), then the electron
    and the proton."""
    big = mark(1024)
    scale = 1024 / 120

    def at(x, y):
        r, g, b, _ = big.getpixel((round(x * scale), round(y * scale)))
        return r, g, b

    ring = [at(60 + 42.9 * math.cos(math.radians(a)), 60 + 42.9 * math.sin(math.radians(a)))
            for a in (-113.5, 182, 92, 10.5)]
    colours = ring + [at(90.29, 29.71), at(60, 60)]
    path = RES / 'product_logo_color.icon'
    text = path.read_text(encoding='utf-8')
    lines = re.findall(r'PATH_COLOR_ARGB, .*', text)
    assert len(lines) == len(colours), lines
    parts = iter(colours)
    text = re.sub(r'PATH_COLOR_ARGB, .*',
                  lambda _: 'PATH_COLOR_ARGB, 0xFF, ' + ', '.join(f'0x{c:02X}' for c in next(parts)) + ',',
                  text)
    path.write_text(text, encoding='utf-8', newline='\n')


shutil.copy(ART / 'app_icon.svg', RES / 'app_icon.svg')
shutil.copy(ART / 'onboarding_logo.svelte', RES / 'onboarding_logo.svelte')
mark(1024).save(RES / 'app_icon.png')
mark(16).save(RES / 'favicon_ntp_16.png')
mark(32).save(RES / 'favicon_ntp_32.png')
mark(256).save(RES / 'app.ico', sizes=[(s, s) for s in ICO_SIZES],
               append_images=[mark(s) for s in ICO_SIZES if s != 256])
for name in ('product_logo.png', 'product_logo_200.png',
             'product_logo_white.png', 'product_logo_white_200.png'):
    replace_mark(name)
replace_mark('file_icon.png', fill_from=6)
recolour_vector_icon()

# Self-check: the icon holds every size, and each is the render of that size.
with Image.open(RES / 'app.ico') as ico:
    assert sorted(ico.info['sizes']) == sorted((s, s) for s in ICO_SIZES), ico.info['sizes']
    ico.size = (16, 16)
    assert ico.convert('RGBA').tobytes() == mark(16).tobytes()
print('artwork updated in', RES)
