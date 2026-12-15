#!/usr/bin/env python3
"""
Fingerskelett für greifende Hände: je Hand Daumen + 4 Finger mit je 3 Gliedern (MakeHuman default.mhskel, CC0)
und die zugehörigen Gewichte der Hand-Vertices der Haut (default_weights.mhw). Schreibt src/assets/hands.json.
Bisher bog sich jede Hand nur als Ganzes im Fingergrundgelenk („Paddel“); jetzt beugt jedes Glied für sich.
Aufruf: python3 scripts/build-hands.py <ordner-mit-makehuman-dateien>   (wie scripts/build-human.py)
"""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'galan'))
import ours
D = sys.argv[1] + '/'
TARGETS = {'caucasian-male-young': 1 / 3, 'african-male-young': 1 / 3, 'asian-male-young': 1 / 3,
           'universal-male-young-maxmuscle-averageweight': 0.7 * 0.8, 'universal-male-young-maxmuscle-minweight': 0.7 * 0.2,
           'universal-male-young-averagemuscle-minweight': 0.3 * 0.2}
V, F, group = [], [], None
for line in open(D + 'base.obj'):
    if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '): group = line.split()[1]
    elif line.startswith('f ') and group == 'body': F.append([int(x.split('/')[0]) - 1 for x in line.split()[1:]])
V = np.array(V)
for t, w in TARGETS.items():
    for line in open(D + t + '.target'):
        if line.startswith('#') or not line.strip(): continue
        i, x, y, z = line.split(); V[int(i)] += w * np.array([float(x), float(y), float(z)])
skel = json.load(open(D + 'default.mhskel')); MW = json.load(open(D + 'default_weights.mhw'))['weights']
JP = {k: V[v].mean(0) for k, v in skel['joints'].items()}
used = sorted({i for f in F for i in f}); remap = {o: n for n, o in enumerate(used)}
M, S = ours.skin()
floor = V[used][:, 1].min(); scale = S['pos'][:, 1].max() / (V[used][:, 1].max() - floor)
to_m = lambda p: np.array([p[0] * scale, (p[1] - floor) * scale, p[2] * scale])
assert np.abs(np.array([to_m(p) for p in V[used]]) - S['pos']).max() < 1e-5, 'MakeHuman-Mesh passt nicht zu human.bin'
JN = [j['name'] for j in M['joints']] + ['deltR', 'deltL']
J = {j['name']: np.array(j['pos']) for j in M['joints']}
names = list(JN); bones = []
for s in 'RL':
    # Handfläche: in diese Richtung bewegen sich die Fingerspitzen beim Beugen (wie bisher das Gelenk „fingers“)
    ka = np.array(M[f'knuckleAxis{s}']) * (1 if s == 'R' else -1)
    tip = np.array(M[f'tip{s}']); r = tip - J[f'fingers{s}']; palm = np.cross(ka, r); palm /= np.linalg.norm(palm)
    for f in range(1, 6):
        for k in range(1, 4):
            b = f'finger{f}-{k}.{s}'
            head, tail = to_m(JP[b + '____head']), to_m(JP[b + '____tail'])
            d = tail - head; axis = np.cross(d, palm); axis /= np.linalg.norm(axis)
            if f == 1 and k == 1:
                # Daumensattelgelenk: Opposition – Drehung um die Längsachse der Hand bringt den Daumen vor die Handfläche
                hand = r / np.linalg.norm(r); tt = to_m(JP[f'finger1-3.{s}____tail']) - head
                axis = hand if np.dot(np.cross(hand, tt), palm) > 0 else -hand
            nm = f'f{f}{k}{s}'
            bones.append({'name': nm, 'parent': f'wrist{s}' if k == 1 else f'f{f}{k - 1}{s}', 'pos': head.round(5).tolist(), 'axis': axis.round(5).tolist(), 'finger': f, 'k': k})
            names.append(nm)
# Gewichte: Fingeranteil aus MakeHuman, der Rest wie bisher (ohne das Gelenk „fingers“, das jetzt nur noch den Griffpunkt trägt)
mh = {}
for s in 'RL':
    for f in range(1, 6):
        for k in range(1, 4):
            for vi, w in MW.get(f'finger{f}-{k}.{s}', []):
                if vi in remap: mh.setdefault(remap[vi], {})[names.index(f'f{f}{k}{s}')] = w
verts = []
for v, fw in sorted(mh.items()):
    total = sum(fw.values())
    if total < 0.02: continue
    old = {}
    for i, w in zip(S['si'][v], S['sw'][v]):
        if w > 0 and not JN[i].startswith('fingers'): old[i] = old.get(i, 0) + w
    so = sum(old.values()) or 1
    allw = {i: w / so * max(0.0, 1 - total) for i, w in old.items()}
    for i, w in fw.items(): allw[i] = allw.get(i, 0) + w
    top = sorted(allw.items(), key=lambda t: -t[1])[:4]; sw = sum(w for _, w in top)
    q = [int(round(w / sw * 255)) for _, w in top]; q[0] += 255 - sum(q)
    row = [v]
    for (i, _), w in zip(top + [(0, 0)] * (4 - len(top)), q + [0] * (4 - len(q))): row += [int(i), int(w)]
    verts.append(row)
json.dump({'source': 'MakeHuman default.mhskel / default_weights.mhw (CC0) – Fingerglieder', 'names': names[len(JN):], 'bones': bones, 'verts': verts},
          open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/assets/hands.json'), 'w'), separators=(',', ':'))
print('Knochen', len(bones), 'Vertices', len(verts))
