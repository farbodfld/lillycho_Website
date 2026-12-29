"""
Cuts one webfont down to what the shop shows: Persian letters and digits, plain
Latin, and the punctuation around them. Called by scripts/fonts.mjs.

    python scripts/fonts.py <source> <target> <weight or from:to>

A character that is missing falls back to the system font, so a name typed in
the panel is always readable.
"""
import sys
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

source, target, weight = sys.argv[1:]
RANGES = [
    (0x20, 0x7E), (0xA0, 0xA0), (0xA9, 0xA9), (0xAB, 0xAB), (0xB7, 0xB7), (0xBB, 0xBB), (0xD7, 0xD7),
    # Arabic letters and marks, then the four Persian ones and both sets of digits.
    (0x60C, 0x60C), (0x61B, 0x61B), (0x61F, 0x61F), (0x621, 0x63A), (0x640, 0x655), (0x660, 0x66C), (0x670, 0x671),
    (0x67E, 0x67E), (0x686, 0x686), (0x698, 0x698), (0x6A9, 0x6A9), (0x6AF, 0x6AF), (0x6C0, 0x6C0), (0x6CC, 0x6CC),
    (0x6D4, 0x6D5), (0x6F0, 0x6F9),
    # Half-space and direction marks, dashes, quotes, bullet, ellipsis, arrows, minus.
    (0x200C, 0x200F), (0x2010, 0x2015), (0x2018, 0x201A), (0x201C, 0x201E), (0x2022, 0x2022), (0x2026, 0x2026),
    (0x2039, 0x203A), (0x2066, 0x2069), (0x2190, 0x2193), (0x2212, 0x2212), (0xFDFC, 0xFDFC),
]

font = TTFont(source)

options = Options()
options.flavor = 'woff2'
options.hinting = False
# ss01 is switched on in globals.css; the rest is what joins the letters.
options.layout_features = ['init', 'medi', 'fina', 'isol', 'rlig', 'liga', 'calt', 'ccmp', 'locl', 'rvrn', 'mark', 'mkmk', 'kern', 'ss01']
subsetter = Subsetter(options)
subsetter.populate(unicodes=[code for first, last in RANGES for code in range(first, last + 1)])
subsetter.subset(font)

low, _, high = weight.partition(':')
font = instancer.instantiateVariableFont(font, {'wght': (float(low), float(high)) if high else float(low)})
font.flavor = 'woff2'
font.save(target)
