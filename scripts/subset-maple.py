"""Generate the Chinese UI subset from official MapleMono-CN-Regular.ttf.

Usage: python scripts/subset-maple.py /path/to/MapleMono-CN-Regular.ttf
Requires fonttools[woff]. Re-run after adding Chinese UI copy.
"""
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
text = ''.join(p.read_text() for p in (root / 'src').rglob('*') if p.suffix in {'.vue', '.js'})
chars = {ord(c) for c in text if ord(c) > 127}
options = subset.Options()
options.flavor = 'woff2'
font = TTFont(sys.argv[1])
subsetter = subset.Subsetter(options=options)
subsetter.populate(unicodes=chars)
subsetter.subset(font)
font.flavor = 'woff2'
output = root / 'src/assets/fonts/MapleMono-CN-UI.woff2'
font.save(output)
print(f'{output.name}: {output.stat().st_size} bytes, {len(chars)} requested characters')
