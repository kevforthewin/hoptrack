# Galan: Teile laden, auf 1.7711 m skalieren, Positionen verschweißen, als Rohdaten für den Simplifier schreiben
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import paths
import sys, json, numpy as np; sys.path.insert(0, '.')
import glb
P, J = glb.load(paths.GLB)
allp = np.concatenate([p['pos'] for p in P]); lo, hi = allp.min(0), allp.max(0)
sc = 1.7711 / (hi[1] - lo[1]); print('parts', len(P), 'scale', sc)
out = []; blob = bytearray()
for i, p in enumerate(P):
    v = (p['pos'] - [0, lo[1], 0]) * sc
    q = np.round(v / 1e-5).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    pos = v[first].astype(np.float32); idx = inv.ravel()[p['idx']].astype(np.uint32).reshape(-1, 3)
    idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])].ravel()
    out.append(dict(i=i, mat=p['mat'], v=len(pos), t=len(idx) // 3, po=len(blob), c=pos.mean(0).round(3).tolist(), lo=pos.min(0).round(3).tolist(), hi=pos.max(0).round(3).tolist()))
    blob += pos.tobytes(); out[-1]['io'] = len(blob); blob += idx.tobytes()
open(paths.WORK + 'parts.bin', 'wb').write(blob); json.dump(out, open(paths.WORK + 'parts.json', 'w'))
for o in out: print(o['i'], o['mat'], o['v'], o['t'], o['c'], o['lo'], o['hi'])
