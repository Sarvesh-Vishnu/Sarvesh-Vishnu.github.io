#!/usr/bin/env python3
"""Photographs for the home page (design.md §14.39).

Put original photographs in photos/ at the root of the site and run:

    python3 scripts/photos.py

For every picture it writes two web copies into assets/photos/ (800px and 1600px on the
long edge), turned the right way up and with all camera data removed, including where the
picture was taken. It then writes the Photographs section into index.html between the
<!-- photos --> markers. With no pictures in photos/ the section is removed from the page.

Words: photos/captions.json holds a caption (place and year) and a description for each
picture. The script adds an empty entry for every new file; fill them in and run it again.
Pictures appear in file-name order, so a number at the front sets the order.

Needs Pillow (python3 -m pip install pillow). HEIC files from a phone are converted with
macOS's own `sips`.
"""
import html
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    sys.exit('Pillow is not installed. Run: python3 -m pip install pillow')

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'photos'
OUT = ROOT / 'assets' / 'photos'
PAGE = ROOT / 'index.html'
WORDS = SRC / 'captions.json'
SIZES = (800, 1600)                     # long edge, in pixels
KINDS = {'.jpg', '.jpeg', '.png', '.tif', '.tiff', '.webp', '.heic', '.heif'}
MOST = 8                                # the grid is designed for five to eight

SECTION = '''
    <section class="section photos" id="photographs" aria-labelledby="photos-title">
      <header class="section-head reveal">
        <p class="eyebrow">Photographs</p>
        <h2 id="photos-title" class="section-title">Things I stopped for.</h2>
        <p class="section-note">My own photographs and one pixel drawing, printed here as cyanotypes, the process blueprints were made with. Point at one, or tap it, to see it as it was shot.</p>
      </header>
      <div class="photo-grid">{figures}
      </div>
    </section>
'''
FIGURE = '''
        <figure class="photo reveal" style="--ar: {ar}">
          <button type="button" class="photo-frame" aria-pressed="false" aria-label="{label}">
            <img src="assets/photos/{slug}-{small}.jpg" srcset="assets/photos/{slug}-{small}.jpg {sw}w, assets/photos/{slug}-{large}.jpg {lw}w" sizes="(min-width: 1024px) 40vw, 92vw" width="{sw}" height="{sh}" alt="" loading="lazy" decoding="async" />
          </button>{caption}
        </figure>'''


def slug_of(path):
    return re.sub(r'[^a-z0-9]+', '-', path.stem.lower()).strip('-') or 'photo'


def open_picture(path):
    """The picture as RGB, upright. HEIC goes through sips first."""
    if path.suffix.lower() in ('.heic', '.heif'):
        with tempfile.TemporaryDirectory() as tmp:
            jpg = Path(tmp) / 'p.jpg'
            subprocess.run(['sips', '-s', 'format', 'jpeg', str(path), '--out', str(jpg)], check=True, capture_output=True)
            im = Image.open(jpg)
            im.load()
    else:
        im = Image.open(path)
        im.load()
    return ImageOps.exif_transpose(im).convert('RGB')


def main():
    SRC.mkdir(exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    pictures = sorted(p for p in SRC.iterdir() if p.suffix.lower() in KINDS and not p.name.startswith('.'))
    words = json.loads(WORDS.read_text()) if WORDS.exists() else {}
    notes, figures, keep = [], [], set()

    for path in pictures:
        entry = words.setdefault(path.name, {'caption': '', 'alt': ''})
        im = open_picture(path)
        slug = slug_of(path)
        made = {}
        for edge in SIZES:
            copy = im.copy()
            copy.thumbnail((edge, edge), Image.LANCZOS)
            name = f'{slug}-{edge}.jpg'
            # a fresh save carries no EXIF: no camera, no date, no place
            copy.save(OUT / name, 'JPEG', quality=82, optimize=True, progressive=True)
            keep.add(name)
            made[edge] = copy.size
        (sw, sh), (lw, _) = made[SIZES[0]], made[SIZES[1]]
        caption, alt = entry.get('caption', '').strip(), entry.get('alt', '').strip()
        if not caption:
            notes.append(f'{path.name}: no caption (place and year)')
        if not alt:
            notes.append(f'{path.name}: no description for readers who cannot see it')
        said = alt or caption or 'Photograph'
        figures.append(FIGURE.format(
            ar=round(sw / sh, 4), slug=slug, small=SIZES[0], large=SIZES[1], sw=sw, sh=sh, lw=lw,
            label=html.escape(f'{said}. Show in colour.', quote=True),
            caption=f'\n          <figcaption>{html.escape(caption)}</figcaption>' if caption else ''))

    for old in OUT.glob('*.jpg'):                        # copies of pictures that are no longer in photos/
        if old.name not in keep:
            old.unlink()

    page = PAGE.read_text()
    mark = re.compile(r'(<!-- photos -->)[\s\S]*?(<!-- /photos -->)')
    if not mark.search(page):
        sys.exit('index.html has no <!-- photos --> markers')
    body = SECTION.format(figures=''.join(figures)) + '    ' if figures else ''
    PAGE.write_text(mark.sub(lambda m: m.group(1) + body + m.group(2), page))
    if pictures:
        WORDS.write_text(json.dumps(words, indent=2, ensure_ascii=False) + '\n')

    print(f'{len(pictures)} photograph{"" if len(pictures) == 1 else "s"} on the page' if pictures else 'no photographs: the section is off the page')
    if len(pictures) > MOST:
        notes.append(f'{len(pictures)} pictures: the grid is designed for five to {MOST}; fewer and stronger reads better')
    for n in notes:
        print('  note:', n)


if __name__ == '__main__':
    main()
