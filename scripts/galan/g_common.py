import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import paths
import json, numpy as np, ours
G = paths.WORK
def parts(path=G + 'parts'):
    meta = json.load(open(path + '.json')); b = open(path + '.bin', 'rb').read(); P = []
    for m in meta:
        pos = np.frombuffer(b, np.float32, m['v'] * 3, m['po']).reshape(-1, 3).astype(np.float64)
        idx = np.frombuffer(b, np.uint32, m['t'] * 3, m['io']).reshape(-1, 3).astype(np.int64)
        P.append(dict(pos=pos, idx=idx, **{k: m[k] for k in ('i', 'mat')}))
    S = ours.skin()[1]['pos']; band = S[(S[:, 1] > 0.9) & (S[:, 1] < 1.0) & (np.abs(S[:, 0]) < 0.2)]; cz0 = (band[:, 2].max() + band[:, 2].min()) / 2
    allp = np.concatenate([p['pos'] for p in P]); band = allp[(allp[:, 1] > 0.9) & (allp[:, 1] < 1.0) & (np.abs(allp[:, 0]) < 0.2)]
    off = np.array([-band[:, 0].mean(), 0, cz0 - (band[:, 2].max() + band[:, 2].min()) / 2])
    for p in P: p['pos'] = p['pos'] + off
    return P
