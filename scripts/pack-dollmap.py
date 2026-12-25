"""Muskelkarte aus den Bildern von render-musclemap.cjs packen: Grundbild → WebP, Label-Karte → Graustufen-PNG
(Wert = Gruppenindex × 16, höchstens 250). Ein Pixel gehört zu der Gruppe, deren Bild ihn am stärksten orange färbt."""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
meta = json.load(open(f'{src}/meta.json'))
n = len(meta['groups'])
for side in ('front', 'back'):
    base_img = Image.open(f'{src}/{side}.png').convert('RGBA')
    base = np.asarray(base_img).astype(np.int16)
    best = np.zeros(base.shape[:2], np.int16)
    idx = np.zeros(base.shape[:2], np.uint8)
    for g in range(1, n + 1):
        im = np.asarray(Image.open(f'{src}/{side}-g{g}.png').convert('RGBA')).astype(np.int16)
        # Orange: Rot steigt, Blau fällt gegenüber dem Grundbild
        score = (im[..., 0] - base[..., 0]) + (base[..., 2] - im[..., 2])
        hit = (score > 60) & (score > best) & (base[..., 3] > 127)
        best[hit] = score[hit]
        idx[hit] = g
    base_img.save(f'{out}/{side}.webp', 'WEBP', quality=88, method=6)
    # Streupixel (Überlappung zweier Bereiche an den Rändern) mit einem Mehrheitsfilter glätten
    lab = Image.fromarray(idx, 'L').filter(ImageFilter.ModeFilter(7))
    idx = np.where(base[..., 3] > 127, np.asarray(lab), 0).astype(np.uint8)
    Image.fromarray(np.minimum(idx.astype(np.uint16) * 16, 250).astype(np.uint8), 'L').save(f'{out}/{side}-labels.png', optimize=True)
    print(side, 'Pixel je Gruppe', np.bincount(idx.ravel(), minlength=n + 1)[1:].tolist())
json.dump(meta, open(f'{out}/meta.json', 'w'), ensure_ascii=False)
print('ok', [(f, os.path.getsize(f'{out}/{f}')) for f in sorted(os.listdir(out))])
