import json, struct, numpy as np
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def quat_mat(q):
    x, y, z, w = q
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
def node_mat(n):
    if 'matrix' in n: return np.array(n['matrix'], dtype=float).reshape(4, 4).T
    M = np.eye(4)
    R = quat_mat(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1]))
    M[:3, :3] = R; M[:3, 3] = n.get('translation', [0, 0, 0]); return M
def load(path):
    b = open(path, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+jl])
    bl = struct.unpack('<I', b[20+jl:24+jl])[0]; bin_ = b[28+jl:28+jl+bl]
    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        dt = CT[a['componentType']]; nc = NC[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = bv.get('byteStride', 0); isz = np.dtype(dt).itemsize * nc
        if stride and stride != isz:
            raw = np.frombuffer(bin_, np.uint8, a['count'] * stride, off).reshape(-1, stride)[:, :isz].copy()
            arr = raw.view(dt).reshape(a['count'], nc)
        else:
            arr = np.frombuffer(bin_, dt, a['count'] * nc, off).reshape(a['count'], nc).copy()
        if a.get('normalized'):
            arr = arr.astype(np.float32) / np.iinfo(dt).max
        return arr
    def img(i):
        im = j['images'][i]; bv = j['bufferViews'][im['bufferView']]
        return bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0)+bv['byteLength']]
    # Welt-Matrizen
    world = {}
    def walk(ni, P):
        n = j['nodes'][ni]; W = P @ node_mat(n); world[ni] = W
        for c in n.get('children', []): walk(c, W)
    for s in j['scenes'][j.get('scene', 0)]['nodes']: walk(s, np.eye(4))
    parts = []
    for ni, n in enumerate(j['nodes']):
        if 'mesh' not in n: continue
        W = world[ni]
        for p in j['meshes'][n['mesh']]['primitives']:
            at = p['attributes']
            pos = acc(at['POSITION']).astype(np.float64); nor = acc(at['NORMAL']).astype(np.float64) if 'NORMAL' in at else None
            pos = pos @ W[:3, :3].T + W[:3, 3]
            if nor is not None:
                N = np.linalg.inv(W[:3, :3]).T; nor = nor @ N.T; nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-12
            uv = acc(at['TEXCOORD_0']) if 'TEXCOORD_0' in at else None
            idx = acc(p['indices']).ravel().astype(np.int64)
            mat = j['materials'][p.get('material', 0)]
            tex = {}
            pbr = mat.get('pbrMetallicRoughness', {})
            if 'baseColorTexture' in pbr: tex['color'] = img(j['textures'][pbr['baseColorTexture']['index']]['source'])
            if 'normalTexture' in mat: tex['normal'] = img(j['textures'][mat['normalTexture']['index']]['source'])
            parts.append(dict(name=n.get('name'), pos=pos, nor=nor, uv=uv, idx=idx, tex=tex, mat=mat.get('name')))
    return parts, j
