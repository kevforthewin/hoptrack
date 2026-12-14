import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import paths
import json, numpy as np
R = paths.ASSETS
def _sec(buf, spec):
    off = 0; out = {}
    for name, dt, cnt in spec:
        nb = np.dtype(dt).itemsize * cnt
        out[name] = np.frombuffer(buf, dt, cnt, off).copy(); off += nb + ((4 - nb % 4) % 4)
    return out
def skin():
    M = json.load(open(R + 'human.json')); n, t = M['vertices'], M['triangles']
    b = open(R + 'human.bin', 'rb').read()
    s = _sec(b, [('pos', np.float32, n*3), ('index', np.uint16, t*3), ('si', np.uint8, n*4), ('sw', np.uint8, n*4), ('region', np.uint8, n), ('strength', np.uint8, n), ('edge', np.uint8, n), ('fiber', np.int16, n*2)])
    s['pos'] = s['pos'].reshape(-1, 3).astype(np.float64); s['si'] = s['si'].reshape(-1, 4); s['sw'] = s['sw'].reshape(-1, 4) / 255.0
    s['index'] = s['index'].reshape(-1, 3)
    return M, s
def muscles():
    MM = json.load(open(R + 'muscles.json')); n, t = MM['vertices'], MM['triangles']
    b = open(R + 'muscles.bin', 'rb').read()
    s = _sec(b, [('pos', np.float32, n*3), ('index', np.uint16, t*3), ('si', np.uint8, n*4), ('sw', np.uint8, n*4), ('region', np.uint8, n), ('part', np.uint8, n), ('tendon', np.uint8, n), ('fiber', np.int16, n*2), ('cover', np.uint8, MM['skinVertices'])])
    s['pos'] = s['pos'].reshape(-1, 3).astype(np.float64); s['si'] = s['si'].reshape(-1, 4); s['sw'] = s['sw'].reshape(-1, 4) / 255.0
    return MM, s
def rotmat(axis, ang):
    a = np.asarray(axis, float); a = a / np.linalg.norm(a); x, y, z = a; c, s = np.cos(ang), np.sin(ang); C = 1 - c
    return np.array([[c+x*x*C, x*y*C-z*s, x*z*C+y*s], [y*x*C+z*s, c+y*y*C, y*z*C-x*s], [z*x*C-y*s, z*y*C+x*s, c+z*z*C]])
def fk(M, rot):
    """rot: name -> 3x3 lokale Rotation (Bindpose ohne Rotation). Rückgabe: Weltrotation und gepostete Gelenkposition je Gelenk"""
    J = M['joints']; idx = {j['name']: i for i, j in enumerate(J)}
    Rw = [None] * len(J); Pw = [None] * len(J)
    for i, j in enumerate(J):
        r = rot.get(j['name'], np.eye(3)); p = np.array(j['pos'], float)
        if j['parent'] is None: Rw[i] = r; Pw[i] = p
        else:
            k = idx[j['parent']]; Rw[i] = Rw[k] @ r; Pw[i] = Pw[k] + Rw[k] @ (p - np.array(J[k]['pos'], float))
    return Rw, Pw
def pose(M, pos, si, sw, rot):
    Rw, Pw = fk(M, rot); J = M['joints']
    out = np.zeros_like(pos)
    for b in range(len(J)):
        m = (si == b) * sw
        w = m.sum(1)
        if not w.any(): continue
        q = (pos - np.array(J[b]['pos'])) @ Rw[b].T + Pw[b]
        out += w[:, None] * q
    return out
