# Gemeinsame Rig-Funktionen (fix/fk/pose/BP) – wird von g_build.py und g_label.py ausschnittweise ausgeführt
import numpy as np, ours
M, S = ours.skin()
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
# --- fixShoulderWeights (Port aus human3d.ts) ---
def fix(ms):
    si = ms['si'].astype(np.int64).copy(); sw = (ms['sw'] * 255).round().astype(np.int64)
    pos = ms['pos']; part = ms['part']; names = [p['name'] for p in MM['parts']]
    delt = {i for i, n in enumerate(names) if n.startswith('deltoid')}
    NO_ARM = {'trapezius (descending)', 'trapezius (transverse)', 'trapezius (ascending)', 'rhomboid major', 'serratus anterior', 'sternocleidomastoid', 'longissimus thoracis', 'iliocostalis lumborum', 'external oblique', 'rectus abdominis'}
    noArm = {i for i, n in enumerate(names) if n in NO_ARM}
    iHalf = {'R': len(J), 'L': len(J) + 1}
    for s in 'RL':
        sh, el = jp('shoulder' + s), jp('elbow' + s); ax = el - sh; ln = np.linalg.norm(ax)
        for v in np.nonzero(np.isin(part, list(delt)))[0]:
            x = pos[v, 0]
            if (s == 'R') != (x < 0): continue
            t = (pos[v] - sh) @ ax / ln; medial = (sh[0] - x) * (-1 if s == 'R' else 1)
            wA = smooth(0.02, 0.09, t); wC = (1 - wA) * smooth(0.035, 0.08, medial)
            a = round(255 * wA); c = round(255 * wC)
            si[v] = [JI['shoulder' + s], JI['clavicle' + s], iHalf[s], 0]; sw[v] = [a, c, 255 - a - c, 0]
    armOf = {JI[b + s]: JI['clavicle' + s] for s in 'RL' for b in ('shoulder', 'elbow', 'wrist', 'fingers')}
    clavs = {JI['clavicleR'], JI['clavicleL']}; chest = JI['chest']
    for v in np.nonzero(np.isin(part, list(noArm)))[0]:
        for c in range(4):
            cl = armOf.get(si[v, c])
            if cl is None or sw[v, c] == 0: continue
            same = [d for d in range(4) if d != c and si[v, d] == cl and sw[v, d] > 0]
            if same: sw[v, same[0]] += sw[v, c]; sw[v, c] = 0
            else: si[v, c] = cl
        keep = smooth(0.07, 0.17, abs(pos[v, 0]))
        for c in range(4):
            if si[v, c] not in clavs or sw[v, c] == 0: continue
            moved = round(sw[v, c] * (1 - keep))
            if not moved: continue
            sw[v, c] -= moved
            tg = [d for d in range(4) if si[v, d] == chest and sw[v, d] > 0] or [d for d in range(4) if sw[v, d] == 0]
            if not tg: sw[v, c] += moved
            else: si[v, tg[0]] = chest; sw[v, tg[0]] += moved
    return si, sw / 255.0
def fk(rot):
    Rw, Pw = ours.fk(M, rot); Rw = list(Rw); Pw = list(Pw)
    for s in 'RL':
        r = rot.get('shoulder' + s, np.eye(3)); w, v = np.linalg.eigh(np.eye(3))  # dummy
        # halbe Drehung: über Achse/Winkel
        ang = np.arccos(np.clip((np.trace(r) - 1) / 2, -1, 1))
        if ang < 1e-6: h = np.eye(3)
        else:
            ax = np.array([r[2, 1] - r[1, 2], r[0, 2] - r[2, 0], r[1, 0] - r[0, 1]]) / (2 * np.sin(ang)); h = ours.rotmat(ax, ang / 2)
        c = JI['clavicle' + s]; Rw.append(Rw[c] @ h); Pw.append(Pw[JI['shoulder' + s]])
    return Rw, Pw
BP = [jp(n) for n in JN] + [jp('shoulderR'), jp('shoulderL')]
def pose(pos, si, sw, Rw, Pw):
    out = np.zeros_like(pos)
    for b in range(NB):
        w = ((si == b) * sw).sum(1)
        if w.any(): out += w[:, None] * ((pos - BP[b]) @ Rw[b].T + Pw[b])
    return out
Rw, Pw = fk(rot)
