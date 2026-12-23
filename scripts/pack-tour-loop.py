"""PNG-Ordner von render-tour-loop.cjs → public/tour/press-loop.webp (hin und zurück, Endpunkte kurz gehalten)"""
import glob, os, sys
from PIL import Image

half = [Image.open(f).convert('RGB').resize((320, 320), Image.LANCZOS) for f in sorted(glob.glob(os.path.join(sys.argv[1], '*.png')))]
frames = half + half[-2:0:-1]
hold = {0: 450, len(half) - 1: 300}
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tour', 'press-loop.webp')
frames[0].save(dst, 'WEBP', save_all=True, append_images=frames[1:], duration=[hold.get(i, 85) for i in range(len(frames))], loop=0, quality=60, method=6)
print('Bilder', len(frames), os.path.getsize(dst) // 1024, 'kB')
