"""PNG-Ordner von render-muskeln.cjs → public/muskeln/<key>.webp (Standbild) und <key>-welle.webp (30 Bilder nebeneinander)"""
import glob, os, re, sys
from PIL import Image

src = sys.argv[1]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'muskeln')
os.makedirs(dst, exist_ok=True)
S, W = 256, 216
total = 0
for f in sorted(glob.glob(os.path.join(src, '*.png'))):
    key = os.path.basename(f)[:-4]
    if re.search(r'_\d\d$', key):
        continue
    out = [os.path.join(dst, key + '.webp')]
    Image.open(f).convert('RGB').resize((S, S), Image.LANCZOS).save(out[0], 'WEBP', quality=86, method=6)
    frames = sorted(glob.glob(os.path.join(src, key + '_??.png')))
    if frames:
        strip = Image.new('RGB', (W * len(frames), W))
        for i, g in enumerate(frames):
            strip.paste(Image.open(g).convert('RGB').resize((W, W), Image.LANCZOS), (i * W, 0))
        out.append(os.path.join(dst, key + '-welle.webp'))
        strip.save(out[1], 'WEBP', quality=76, method=6)
    total += sum(os.path.getsize(o) for o in out)
print('gesamt', total // 1024, 'kB')
