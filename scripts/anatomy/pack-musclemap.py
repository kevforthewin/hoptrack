"""Gerenderte Muskelkarte verkleinern/komprimieren: Grundbild → WebP, Label-Karte → Index-PNG (Rotkanal/16)."""
import json
import os
import sys

from PIL import Image

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
for side in ('front', 'back'):
    base = Image.open(f'{src}/{side}.png').convert('RGBA')
    base.save(f'{out}/{side}.webp', 'WEBP', quality=88, method=6)
    lab = Image.open(f'{src}/{side}-labels.png').convert('RGBA')
    r, _, _, a = lab.split()
    # Index = round(R/16), Hintergrund 0
    idx = Image.eval(r, lambda v: min(15, (v + 8) // 16))
    idx = Image.composite(idx, Image.new('L', idx.size, 0), a.point(lambda v: 255 if v > 127 else 0))
    # als Graustufen-PNG mit Wert = Index * 16 (lesbar, gut komprimierbar)
    idx.point(lambda v: v * 16).save(f'{out}/{side}-labels.png', optimize=True)
meta = json.load(open(f'{src}/meta.json'))
json.dump(meta, open(f'{out}/meta.json', 'w'), ensure_ascii=False)
print('ok', [(f, os.path.getsize(f'{out}/{f}')) for f in os.listdir(out)])
