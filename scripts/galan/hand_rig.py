"""
Fingerskelett aus MakeHuman (CC0): Gelenkpositionen je Finger (3 Glieder, Daumen 3) in unserer Bindpose
und Fingergewichte je Vertex der MakeHuman-Haut. Grundlage für greifende Hände der Galan-Figur.
Aufruf: python3 hand_rig.py   (MakeHuman-Dateien in devscratch/mh, siehe scripts/build-human.py)
Ausgabe: $GALAN_WORK/hand_rig.json
"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import paths
import numpy as np, ours
MH = paths.ROOT + 'devscratch/mh/'
HEIGHT = 1.78
def load():
    V, F, group = [], [], None
    for line in open(MH + 'base.obj'):
        if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '): group = line.split()[1]
        elif line.startswith('f ') and group == 'body': F.append([int(x.split('/')[0]) - 1 for x in line.split()[1:]])
    V = np.array(V)
    T = {'caucasian-male-young': 1 / 3, 'african-male-young': 1 / 3, 'asian-male-young': 1 / 3,
         'universal-male-young-maxmuscle-averageweight': 0.7 * 0.8, 'universal-male-young-maxmuscle-minweight': 0.7 * 0.2,
         'universal-male-young-averagemuscle-minweight': 0.3 * 0.2}
    for t, w in T.items():
        for line in open(MH + t + '.target'):
            if line.startswith('#') or not line.strip(): continue
            i, x, y, z = line.split(); V[int(i)] += w * np.array([float(x), float(y), float(z)])
    return V, F
V, F = load()
skel = json.load(open(MH + 'default.mhskel')); W = json.load(open(MH + 'default_weights.mhw'))['weights']
J = {k: V[v].mean(0) for k, v in skel['joints'].items()}
used = sorted({i for f in F for i in f}); remap = {o: n for n, o in enumerate(used)}
P = V[used]; floor = P[:, 1].min()
M, S = ours.skin()
scale = (S['pos'][:, 1].max()) / (P[:, 1].max() - floor)  # an unsere Haut angleichen
to_m = lambda p: np.array([p[0] * scale, (p[1] - floor) * scale, p[2] * scale])
Pm = np.array([to_m(p) for p in P])
print('Abweichung zu human.bin (m):', np.abs(Pm - S['pos']).max() if len(Pm) == len(S['pos']) else ('Anzahl', len(Pm), len(S['pos'])))
out = {'joints': {}, 'weights': {}}
for s in 'RL':
    for f in range(1, 6):
        for k in range(1, 4):
            b = f'finger{f}-{k}.{s}'
            out['joints'][b] = {'head': to_m(J[b + '____head']).round(5).tolist(), 'tail': to_m(J[b + '____tail']).round(5).tolist()}
            wv = np.zeros(len(used))
            for vi, w in W.get(b, []):
                if vi in remap: wv[remap[vi]] = w
            nz = np.nonzero(wv)[0]
            out['weights'][b] = [[int(i), round(float(wv[i]), 4)] for i in nz]
json.dump(out, open(paths.WORK + 'hand_rig.json', 'w'))
print({b: len(v) for b, v in out['weights'].items() if b.endswith('.R')})
