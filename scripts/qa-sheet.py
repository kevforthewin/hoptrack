"""Setzt die Bilder von qa-sheet.cjs je Übung zu einem Bogen zusammen: links die Gesamtansicht, rechts 3 Phasen × 4 Winkel."""
import sys, glob, os
from PIL import Image, ImageDraw
d = sys.argv[1]
S = 420
for id in sorted({os.path.basename(f).split('__')[0] for f in glob.glob(f'{d}/*__full.png')}):
    m = Image.new('RGB', (S * 5, S * 3), (20, 20, 22)); dr = ImageDraw.Draw(m)
    m.paste(Image.open(f'{d}/{id}__full.png').convert('RGB'), (0, S))
    dr.text((8, 8), id, fill='white')
    for r, k in enumerate(['0', '0.5', '1']):
        for c, az in enumerate([0, 90, 180, 270]):
            m.paste(Image.open(f'{d}/{id}__k{k}-a{az}.png').convert('RGB'), (S * (c + 1), S * r))
            dr.text((S * (c + 1) + 6, S * r + 6), f'Phase {k} · {az}°', fill='white')
    m.save(f'{d}/{id}.jpg', quality=82)
    print(id)
