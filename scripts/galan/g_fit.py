import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import paths
import sys; sys.path.insert(0, '.')
import numpy as np, ours, g_common
from scipy.spatial import cKDTree
M, S = ours.skin(); P = g_common.parts()
JN = [j['name'] for j in M['joints']]; JI = {n: i for i, n in enumerate(JN)}
dom = S['si'][np.arange(len(S['si'])), S['sw'].argmax(1)]
D = np.concatenate([p['pos'] for p in P]); pid = np.concatenate([np.full(len(p['pos']), i) for i, p in enumerate(P)])
HAND = 35
def kabsch(A, B):
    H = A.T @ B; U, _, Vt = np.linalg.svd(H); d = np.sign(np.linalg.det(Vt.T @ U.T))
    return Vt.T @ np.diag([1, 1, d]) @ U.T
rot = {}
def solve(bone, targets, iters=12, maxd=0.08):
    tree = cKDTree(targets); b = JI[bone]; sel = dom == b
    for _ in range(iters):
        Rw, Pw = ours.fk(M, rot); V = ours.pose(M, S['pos'], S['si'], S['sw'], rot)[sel]
        dist, k = tree.query(V); ok = dist < maxd
        if ok.sum() < 10: break
        dR = kabsch(V[ok] - Pw[b], targets[k[ok]] - Pw[b])
        par = M['joints'][b]['parent']; Rp = Rw[JI[par]] if par else np.eye(3)
        rot[bone] = Rp.T @ dR @ Rw[b]
    V = ours.pose(M, S['pos'], S['si'], S['sw'], rot)[sel]
    return float(np.median(tree.query(V)[0]))
for side, sg in (('R', -1), ('L', 1)):
    sd = D[:, 0] * sg > 0
    arm = D[sd & (np.abs(D[:, 0]) > 0.2) & (D[:, 1] > 0.86) & (pid != HAND)]
    hand = D[sd & (pid == HAND)]
    rot['shoulder' + side] = ours.rotmat([0, 0, 1], sg * np.deg2rad(25))
    for it in range(3):
        e1 = solve('shoulder' + side, arm, maxd=0.1); e2 = solve('elbow' + side, arm, maxd=0.1)
        e3 = solve('wrist' + side, hand, maxd=0.08); e4 = solve('fingers' + side, hand, maxd=0.08)
    print(side, 'arm err', round(e1, 4), round(e2, 4), round(e3, 4), round(e4, 4))
    legs = D[(D[:, 1] < 0.85) & sd & (np.abs(D[:, 0]) < 0.3)]
    for it in range(2):
        h = solve('hip' + side, legs, maxd=0.06); k = solve('knee' + side, legs, maxd=0.06); a = solve('ankle' + side, legs, maxd=0.05)
    print(side, 'leg err', round(h, 4), round(k, 4), round(a, 4))
np.save(paths.WORK + 'rot.npy', rot, allow_pickle=True)
for k, v in rot.items(): print(k, round(np.degrees(np.arccos(np.clip((np.trace(v) - 1) / 2, -1, 1))), 1))
# Symmetrie erzwingen: rechte Seite = Mittel aus rechts und gespiegelter linker Seite, links = Spiegelbild
from scipy.spatial.transform import Rotation as Rot
Sx = np.diag([-1.0, 1, 1])
for b in ['shoulder', 'elbow', 'wrist', 'fingers', 'hip', 'knee', 'ankle']:
    a = Rot.from_matrix(rot[b + 'R']); c = Rot.from_matrix(Sx @ rot[b + 'L'] @ Sx)
    m = Rot.from_quat(np.vstack([a.as_quat(), c.as_quat() * np.sign(a.as_quat() @ c.as_quat())])).mean().as_matrix()
    rot[b + 'R'] = m; rot[b + 'L'] = Sx @ m @ Sx
np.save(paths.WORK + 'rot.npy', rot, allow_pickle=True)
for side in 'RL':
    sd = D[:, 0] * (-1 if side == 'R' else 1) > 0; tree = cKDTree(D[sd])
    V = ours.pose(M, S['pos'], S['si'], S['sw'], rot)
    for b in ['shoulder', 'elbow', 'wrist', 'hip', 'knee']:
        print('sym', side, b, round(float(np.median(tree.query(V[dom == JI[b + side]])[0])), 4))
# ---- Drehung um die Längsachse festlegen: Bizeps (Oberarm) und Brachioradialis (Unterarm) zeigen wie in unserer Anatomie
MM, MS = ours.muscles(); names = [p['name'] for p in MM['parts']]
def twist_fix(side, sg):
    for bone, child, ours_names, gal_part in (('shoulder', 'elbow', ('biceps brachii (short head)', 'biceps brachii (long head)'), 60), ('elbow', 'wrist', ('brachioradialis',), 50)):
        for it in range(3):
            Rw, Pw = ours.fk(M, rot); a = Pw[JI[child + side]] - Pw[JI[bone + side]]; L = np.linalg.norm(a); a /= L
            MUp = ours.pose(M, MS['pos'], MS['si'], MS['sw'], rot)
            om = np.isin(MS['part'], [names.index(n) for n in ours_names]) & (MUp[:, 0] * sg > 0)
            gp = P[gal_part]['pos']; gm = gp[:, 0] * sg > 0
            def perp(pts):
                v = pts - Pw[JI[bone + side]]; t = v @ a; v = v[(t > 0.15 * L) & (t < 0.85 * L)]; v -= np.outer(v @ a, a); c = v.mean(0); return c / np.linalg.norm(c)
            o, g = perp(MUp[om]), perp(gp[gm])
            ang = np.arctan2(a @ np.cross(o, g), o @ g)
            par = M['joints'][JI[bone + side]]['parent']; Rp = Rw[JI[par]]
            rot[bone + side] = Rp.T @ ours.rotmat(a, ang) @ Rw[JI[bone + side]]
            print('twist', bone + side, round(np.degrees(ang), 1))
def refit(side, sg):
    sd = D[:, 0] * sg > 0
    arm = D[sd & (np.abs(D[:, 0]) > 0.2) & (D[:, 1] > 0.86) & (pid != HAND)]; hand = D[sd & (pid == HAND)]
    for it in range(3):
        e2 = solve('elbow' + side, arm, maxd=0.1); e3 = solve('wrist' + side, hand, maxd=0.08); e4 = solve('fingers' + side, hand, maxd=0.08)
    print('refit', side, round(e2, 4), round(e3, 4), round(e4, 4))
# nur Oberarm korrigieren, dann Unterarm/Hand neu an die Oberfläche anpassen; Unterarm-Drehung nur prüfen
_tf = twist_fix
def twist_fix(side, sg):
    import types
    global rot
    keep = {k: v.copy() for k, v in rot.items()}
    _tf(side, sg)
    for b in ('elbow', 'wrist', 'fingers'): rot[b + side] = keep[b + side]
twist_fix('R', -1); refit('R', -1)
Sx = np.diag([-1.0, 1, 1])
for b in ['shoulder', 'elbow', 'wrist', 'fingers']: rot[b + 'L'] = Sx @ rot[b + 'R'] @ Sx
np.save(paths.WORK + 'rot.npy', rot, allow_pickle=True)
Rw, Pw = ours.fk(M, rot); V = ours.pose(M, S['pos'], S['si'], S['sw'], rot); tree = cKDTree(D[D[:, 0] < 0])
for b in ['shoulder', 'elbow', 'wrist']: print('err after twist', b, round(float(np.median(tree.query(V[dom == JI[b + 'R']])[0])), 4))
