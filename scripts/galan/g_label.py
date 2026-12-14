import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import paths
import sys, io, json; sys.path.insert(0, '.')
import numpy as np, ours, g_common, glb
from PIL import Image
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
exec(open(paths.HERE + 'rig_transfer.py').read().split('rot = np.load')[0].split("M, S = ours.skin()")[0])
M, S = ours.skin(); MM, MS = ours.muscles(); P = g_common.parts()
rot = np.load(paths.WORK + 'rot.npy', allow_pickle=True).item()
J = M['joints']; JN = [j['name'] for j in J]; JI = {n: i for i, n in enumerate(JN)}
src = open(paths.HERE + 'rig_transfer.py').read()
# fix/fk/pose aus transfer.py übernehmen
ns = dict(np=np, ours=ours, M=M, MM=MM, J=J, JN=JN, JI=JI, NB=len(J) + 2, jp=lambda n: np.array(J[JI[n]]['pos'], float))
code = src[src.index('def smooth'):src.index('Rw, Pw = fk(rot)')]
exec(code, ns)
Rw, Pw = ns['fk'](rot); msi, msw = ns['fix'](MS)
MUp = ns['pose'](MS['pos'], msi, msw, Rw, Pw); SKp = ns['pose'](S['pos'], S['si'], S['sw'], Rw, Pw)
depth, _ = cKDTree(SKp).query(MUp); tr = cKDTree(MUp)
names = [p['name'] for p in MM['parts']]
# Texturfarben je Teil (Originaldatei, gleiche Reihenfolge)
RAW, _ = glb.load(paths.GLB)
rows = []
for i, p in enumerate(P):
    v, t = p['pos'], p['idx']; n = len(v)
    g = coo_matrix((np.ones(len(t) * 3), (t.ravel(), np.roll(t, 1, 1).ravel())), shape=(n, n))
    nc, lab = connected_components(g, directed=False)
    # mittlere Texturfarbe des Teils
    r = RAW[i]; col = None
    if 'color' in r['tex'] and r['uv'] is not None:
        im = np.asarray(Image.open(io.BytesIO(r['tex']['color'])).convert('RGB').resize((256, 256))) / 255.0
        uv = np.clip(r['uv'], 0, 0.9999); col = im[(uv[:, 1] * 256).astype(int), (uv[:, 0] * 256).astype(int)].mean(0)
    p['lab'] = lab
    for c in range(nc):
        m = lab == c; cnt = m.sum()
        if cnt < 30: continue
        d, k = tr.query(v[m], k=16, distance_upper_bound=0.05); ok = np.isfinite(d); kk = np.where(ok, k, 0)
        cost = np.where(ok, d + 0.6 * depth[kk], np.inf); best = cost.argmin(1); bk = kk[np.arange(cnt), best]; bok = ok[np.arange(cnt), best]
        votes = np.bincount(MS['part'][bk[bok]], minlength=len(names)); tot = max(bok.sum(), 1)
        top = np.argsort(-votes)[:3]
        cen = v[m].mean(0)
        rows.append(dict(i=i, c=int(c), n=int(cnt), side='R' if cen[0] < -0.02 else 'L' if cen[0] > 0.02 else 'M', cen=cen.round(3).tolist(),
                         col=None if col is None else (col * 255).round().astype(int).tolist(), cov=round(bok.mean(), 2),
                         top=[(names[x], round(votes[x] / tot, 2)) for x in top if votes[x]]))
json.dump(rows, open(paths.WORK + 'labels.json', 'w'))
for r in rows: print(r['i'], r['c'], r['side'], r['n'], r['cen'], r['col'], r['cov'], r['top'])
