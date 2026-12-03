"""
Rebuilds the self-hosted font subsets in packages/core/styles/fonts/ (WBS 4.1.1, FR-87, D-004).

Developer tool only: CI and the build never run it, and nothing it uses ships. It needs Python 3
with fontTools and brotli, ideally in a throwaway virtual environment:

    python -m venv .fonts-venv
    .fonts-venv/Scripts/python -m pip install "fonttools[woff]==4.*"     (bin/python elsewhere)
    .fonts-venv/Scripts/python scripts/subset-fonts.py <download-dir>

It downloads the OFL sources from the google/fonts repository at a pinned commit, checks each
file's SHA-256, pins the variable axes the design uses (design-system.md §2) and keeps only the
characters below. `packages/core/test/fonts.test.ts` checks the result's coverage.
"""
import hashlib
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

COMMIT = 'ea38d571f5afd617cab890d5e86377c75ced3e99'  # google/fonts, 2026-12-03
BASE = f'https://raw.githubusercontent.com/google/fonts/{COMMIT}/ofl/'

# Latin, Latin-1, typographic punctuation, arrows and a few symbols. The Atkinson fonts have
# no arrows (U+2190-2193): those characters fall back to a system font in UI text.
UNICODES = (
    '20-7E,A0-FF,2013-2014,2018-201A,201C-201E,2022,2026,2032-2033,2039-203A,20AC,'
    '2190-2193,2212,2713'
)

# (source path, SHA-256, axis limits, output name)
FONTS = [
    (
        'sourceserif4/SourceSerif4[opsz,wght].ttf',
        '97b2d4da6e3cb494b5a1e66ae176914d852ccabef49e0c02c0df25f3e39aca0b',
        {'opsz': 16, 'wght': (400, 600)},
        'source-serif-4-roman.woff2',
    ),
    (
        'sourceserif4/SourceSerif4-Italic[opsz,wght].ttf',
        '15fbc7e4679489a501998c3669272637a6646388ef7e4bd77eebb5bf967a1f42',
        {'opsz': 16, 'wght': 400},
        'source-serif-4-italic.woff2',
    ),
    (
        'atkinsonhyperlegiblenext/AtkinsonHyperlegibleNext[wght].ttf',
        '5a455d1cfa099b601ab70751bb9673e8fe1854dc4500c80e1a220d0d75e31745',
        {'wght': (400, 700)},
        'atkinson-hyperlegible-next.woff2',
    ),
    (
        'atkinsonhyperlegiblemono/AtkinsonHyperlegibleMono[wght].ttf',
        '5ce8b1698d1ded7dff2178c1a3ad159470085a58ea239e8b2cb88f4fb4a6f646',
        {'wght': (400, 700)},
        'atkinson-hyperlegible-mono.woff2',
    ),
]

OUT = Path(__file__).resolve().parent.parent / 'packages' / 'core' / 'styles' / 'fonts'


def fetch(path: str, sha: str, cache: Path) -> Path:
    target = cache / Path(path).name
    if not target.exists():
        url = BASE + urllib.parse.quote(path)
        with urllib.request.urlopen(url) as response:  # noqa: S310 (fixed https URL)
            target.write_bytes(response.read())
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    if digest != sha:
        sys.exit(f'{target.name}: SHA-256 {digest} does not match the pinned {sha}')
    return target


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    cache = Path(sys.argv[1])
    cache.mkdir(parents=True, exist_ok=True)
    options = subset.Options()
    options.flavor = 'woff2'
    # fontTools' default features (kerning, ligatures, marks, fractions…) plus figures for tables
    # and code (tabular, lining, old-style, slashed zero), true superscripts and subscripts, and
    # case-sensitive forms. Alternates and small caps are dropped to save space.
    options.layout_features += ['tnum', 'pnum', 'lnum', 'onum', 'zero', 'sups', 'subs', 'sinf', 'case', 'ordn']
    options.hinting = False
    options.name_IDs = ['*']
    options.notdef_outline = True
    for path, sha, limits, name in FONTS:
        # Subset first, then pin the axes: the other order trips fontTools on `gvar`.
        font = TTFont(fetch(path, sha, cache))
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=subset.parse_unicodes(UNICODES))
        subsetter.subset(font)
        font = instancer.instantiateVariableFont(font, limits)
        font.flavor = 'woff2'
        font.recalcTimestamp = False  # keep the source's `head` dates: the same input gives the same bytes
        font.save(OUT / name)
        print(f'{name}: {(OUT / name).stat().st_size / 1024:.1f} KB')


if __name__ == '__main__':
    main()
