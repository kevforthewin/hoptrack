# Galan-Ecorche -> unsere Bindpose, Gewichte, Regionen, Sehnenanteil; schreibt public/galan/
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import paths
import sys, io, json, os, subprocess; sys.path.insert(0, '.')
import numpy as np, ours, g_common, glb
from PIL import Image
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
GAL = paths.WORK
OUT = sys.argv[1] if len(sys.argv) > 1 else paths.OUT
M, S = ours.skin(); MM, MS = ours.muscles(); P = g_common.parts()
REG = json.load(open(paths.HERE + 'regions.json')); RN = M['regions']
rot = np.load(GAL + 'rot.npy', allow_pickle=True).item()
J = M['joints']; JN = [j['name'] for j in J]; JI = {n: i for i, n in enumerate(JN)}; NB = len(J) + 2
src = open(paths.HERE + 'rig_transfer.py').read()
ns = dict(np=np, ours=ours, M=M, MM=MM, J=J, JN=JN, JI=JI, NB=NB, jp=lambda n: np.array(J[JI[n]]['pos'], float))
exec(src[src.index('def smooth'):src.index('Rw, Pw = fk(rot)')], ns)
Rw, Pw = ns['fk'](rot); BP = ns['BP']; pose = ns['pose']
msi, msw = ns['fix'](MS)
MUp = pose(MS['pos'], msi, msw, Rw, Pw); SKp = pose(S['pos'], S['si'], S['sw'], Rw, Pw)
# ---- Texturfarbe je (verschweißtem) Vertex
RAW, _ = glb.load(paths.GLB)
allp = np.concatenate([r['pos'] for r in RAW]); lo, hi = allp.min(0), allp.max(0); sc = 1.7711 / (hi[1] - lo[1])
for p, r in zip(P, RAW):
    v = (r['pos'] - [0, lo[1], 0]) * sc
    _, first = np.unique(np.round(v / 1e-5).astype(np.int64), axis=0, return_index=True)
    col = np.full((len(first), 3), 0.8)
    if 'color' in r['tex'] and r['uv'] is not None:
        im = np.asarray(Image.open(io.BytesIO(r['tex']['color'])).convert('RGB')) / 255.0; h, w = im.shape[:2]
        uv = r['uv'][first] % 1.0; col = im[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
    assert len(col) == len(p['pos']); p['col'] = col
# ---- Vereinfachen (Kopf, Hände, Füße stark; Muskeln nur leicht, Ränder fest)
meta = []; blob = bytearray()
for p in P:
    lab = REG[str(p['i'])]
    err = {'head': 0.0012, 'skin': 0.0008, 'tendon': 0.0005}.get(lab, float(os.environ.get('MERR', 0.0006)))
    meta.append(dict(v=len(p['pos']), t=len(p['idx']), po=len(blob), err=err, lock=lab not in ('head', 'skin')))
    blob += p['pos'].astype(np.float32).tobytes(); meta[-1]['io'] = len(blob); blob += p['idx'].astype(np.uint32).tobytes()
open(GAL + 's_in.json', 'w').write(json.dumps(meta)); open(GAL + 's_in.bin', 'wb').write(blob)
subprocess.run(['node', paths.HERE + 'simp.mjs', GAL + 's_in.json', GAL + 's_in.bin', GAL + 's_out.json', GAL + 's_out.bin'], check=True, cwd='.')
res = json.load(open(GAL + 's_out.json')); ob = open(GAL + 's_out.bin', 'rb').read(); off = 0
for p, r in zip(P, res):
    idx = np.frombuffer(ob, np.uint32, r['t'] * 3, off).reshape(-1, 3).astype(np.int64); off += r['t'] * 12
    used = np.unique(idx); remap = np.full(len(p['pos']), -1); remap[used] = np.arange(len(used))
    p['pos'] = p['pos'][used]; p['col'] = p['col'][used]; p['idx'] = remap[idx]
print('tris', sum(len(p['idx']) for p in P), 'verts', sum(len(p['pos']) for p in P))
D = np.concatenate([p['pos'] for p in P]); pid = np.concatenate([np.full(len(p['pos']), i) for i, p in enumerate(P)])
lab = np.array([REG[str(i)] for i in pid]); offs = np.cumsum([0] + [len(p['pos']) for p in P])
TRI = np.concatenate([p['idx'] + o for p, o in zip(P, offs[:-1])])
HANDS = os.environ.get('GALAN_HANDS') == '1'
TRI_OUT = np.concatenate([p['idx'] + o for p, o in zip(P, offs[:-1]) if p['i'] != 35 or HANDS])  # Hände: Galan (GALAN_HANDS=1) oder von der Hautfigur
E = np.vstack([TRI[:, [0, 1]], TRI[:, [1, 2]], TRI[:, [2, 0]]]); A = coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(D),) * 2); A = ((A + A.T) > 0).astype(np.float32).tocsr()
deg = np.asarray(A.sum(1)).ravel()
# ---- Regionen
region = np.array([RN.index(l) if l in RN else 0 for l in lab], np.uint8)
names = [p['name'] for p in MM['parts']]
dm = lab == 'DELT'
if dm.any():
    # Deltamuskel nach Lage um den Oberarm teilen: vorne / seitlich / hinten (Winkel in der Ebene quer zur Oberarmachse)
    for s_, sg in (('R', -1), ('L', 1)):
        m_ = dm & (D[:, 0] * sg > 0); sh = Pw[JI['shoulder' + s_]]; ax = Pw[JI['elbow' + s_]] - sh; ax /= np.linalg.norm(ax)
        v = D[m_] - D[m_].mean(0); v -= np.outer(v @ ax, ax)
        fwd = np.array([0, 0, 1.0]); fwd -= ax * (fwd @ ax); fwd /= np.linalg.norm(fwd); lat = np.cross(ax, fwd) * (1 if (np.cross(ax, fwd)[0] * sg > 0) else -1)
        ang = np.degrees(np.arctan2(v @ fwd, v @ lat))
        a1, a2 = np.percentile(ang, [36, 66])  # vorne ~34 %, seitlich ~30 %, hinten ~36 % der Fläche
        region[m_] = np.where(ang > a2, RN.index('frontDelt'), np.where(ang < a1, RN.index('rearDelt'), RN.index('sideDelt')))
        print('delt', s_, np.round([a1, a2], 1))
lm = lab == 'LATS'
# Unterer Rücken: Form des Rückenstreckers (zwei Säulen neben der Wirbelsäule, unten breit, nach oben schmal und rund auslaufend)
_x, _y = np.abs(D[lm, 0]), D[lm, 1]
_u = _x / np.interp(_y, [0.9, 1.0, 1.24], [0.075, 0.085, 0.045]) + np.clip((_y - 1.12) / 0.13, 0, None) ** 2
region[lm] = np.where(_u < 1, RN.index('lowerBack'), RN.index('lats'))
for _ in range(6):  # Mehrheitsfilter innerhalb der Teile (Deltamuskel/Latissimus-Grenzen glätten)
    oh = coo_matrix((np.ones(len(D)), (np.arange(len(D)), region)), shape=(len(D), len(RN))).tocsr()
    cnt = (A @ oh).toarray() + oh.toarray(); nr = cnt.argmax(1).astype(np.uint8)
    region = np.where(dm | lm, nr, region)
# ---- Sehnenanteil aus Texturfarbe (hell, wenig Sättigung = Sehne/Faszie)
col = np.concatenate([p['col'] for p in P]); mx, mn = col.max(1), col.min(1); sat = (mx - mn) / np.maximum(mx, 1e-3); lum = col @ [0.299, 0.587, 0.114]
ten = np.clip((0.42 - sat) / 0.2, 0, 1) * np.clip((lum - 0.42) / 0.2, 0, 1)
ten[np.isin(lab, ['tendon'])] = 1.0; ten[np.isin(lab, ['skin', 'head'])] = 0
for _ in range(2): ten = 0.5 * ten + 0.5 * (A @ ten) / np.maximum(deg, 1)
# Schambein/Leiste: die weißen Sehnenenden wirkten wie ein Fremdkörper – im Muskelton, nur leicht heller
_pub = (np.abs(D[:, 0]) < 0.05) & (D[:, 1] > 0.85) & (D[:, 1] < 0.935) & (D[:, 2] > 0.0)
ten[_pub] *= 0.3
print('regions', {RN[r]: int((region == r).sum()) for r in np.unique(region)})
# ---- Gewichte: k-NN aus geposten Muskeln + Haut, Kandidaten je Teilklasse
CP = np.vstack([MUp, SKp]); CI = np.vstack([msi, S['si']]); CW = np.vstack([msw, S['sw']]); cdom = CI[np.arange(len(CI)), CW.argmax(1)]
ARMB = {s: {JI[b + s] for b in ('shoulder', 'elbow', 'wrist', 'fingers')} | {len(J) + (0 if s == 'R' else 1)} for s in 'RL'}
LOWARM = {JI[b + s] for s in 'RL' for b in ('elbow', 'wrist', 'fingers')}
ALLARM = ARMB['R'] | ARMB['L']
W = np.zeros((len(D), NB))
def assign(mask, cmask, k=6):
    if not mask.any(): return
    idx = np.nonzero(cmask)[0]; d, kk = cKDTree(CP[idx]).query(D[mask], k=k); w = 1 / (d + 0.002) ** 2; w /= w.sum(1, keepdims=True)
    rows = np.nonzero(mask)[0]
    for c in range(k):
        s_ = idx[kk[:, c]]
        for q in range(4): np.add.at(W, (rows, CI[s_, q]), w[:, c] * CW[s_, q])
SHOULDER = {'DELT', 'rearDelt', 'chest', 'LATS', 'lats', 'traps'} | set()
ARMPART = {'forearm', 'biceps', 'triceps'}
isSer = np.isin(pid, [66, 69])
for s in 'RL':
    sd = (D[:, 0] < 0) if s == 'R' else (D[:, 0] >= 0); cs = (CP[:, 0] < 0) if s == 'R' else (CP[:, 0] >= 0)
    assign(sd & (lab == 'skin') & (D[:, 1] > 0.5), cs & np.isin(cdom, list(ARMB[s])))
    assign(sd & (lab == 'forearm'), cs & np.isin(cdom, list(ARMB[s] - {JI['fingers' + s]})))
    assign(sd & np.isin(lab, ['biceps', 'triceps']), cs & (np.isin(cdom, list(ARMB[s] - {JI['wrist' + s], JI['fingers' + s]})) | (cdom == JI['clavicle' + s])))
    assign(sd & (np.isin(lab, list(SHOULDER)) | isSer), ~np.isin(cdom, list(LOWARM)))
    rest = sd & ~np.isin(lab, list(SHOULDER | ARMPART)) & ~isSer & ~((lab == 'skin') & (D[:, 1] > 0.5))
    # Sehnen/übrige Teile am Arm (z. B. Unterarmsehnen, Retinakula) folgen dem Arm: Entscheidung über den nächsten Hautpunkt
    skdom = S['si'][np.arange(len(S['si'])), S['sw'].argmax(1)]
    _, kk = cKDTree(SKp).query(D[rest]); onArm = np.zeros(len(D), bool); onArm[np.nonzero(rest)[0]] = np.isin(skdom[kk], list(ARMB[s]))
    assign(rest & onArm, cs & (np.isin(cdom, list(ARMB[s])) | (cdom == JI['clavicle' + s])))
    assign(rest & ~onArm, ~np.isin(cdom, list(ALLARM)))
# glätten (je Teil, da Kanten nur innerhalb eines Teils)
for _ in range(4): W = 0.5 * W + 0.5 * (A @ W) / np.maximum(deg, 1)[:, None]
# räumlich über Teilgrenzen glätten: übereinanderliegende Muskeln bekommen dieselben Gewichte und bewegen sich gemeinsam
SR = float(os.environ.get('SR', 0.025))
if SR > 0:
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    pairs = cKDTree(D).query_pairs(SR, output_type='ndarray')
    dd = np.linalg.norm(D[pairs[:, 0]] - D[pairs[:, 1]], axis=1); gw = np.exp(-(dd / (SR * 0.5)) ** 2)
    G = coo_matrix((np.r_[gw, gw], (np.r_[pairs[:, 0], pairs[:, 1]], np.r_[pairs[:, 1], pairs[:, 0]])), shape=(len(D),) * 2).tocsr()
    gs = np.asarray(G.sum(1)).ravel()
    for _ in range(int(os.environ.get('SIT', 2))): W = (W + G @ W) / (1 + gs)[:, None]
    print('spatial pairs', len(pairs))
# ---- Schulter/Achsel: stärker räumlich glätten (größerer Radius) – bei Armen über Kopf durchstoßen sich sonst
# Delta-, Brust-, Lat- und Rotatorenmuskeln gegenseitig (Splitter in der Achsel)
SR2 = float(os.environ.get('SR2', 0.045))
if SR2 > 0:
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    zone = np.zeros(len(D), bool)
    for s in 'RL': zone |= np.linalg.norm(D - Pw[JI['shoulder' + s]], axis=1) < 0.16
    zone &= lab != 'skin'
    zi = np.nonzero(zone)[0]
    pr = cKDTree(D[zi]).query_pairs(SR2, output_type='ndarray')
    dd = np.linalg.norm(D[zi[pr[:, 0]]] - D[zi[pr[:, 1]]], axis=1); gw = np.exp(-(dd / (SR2 * 0.5)) ** 2)
    G2 = coo_matrix((np.r_[gw, gw], (np.r_[pr[:, 0], pr[:, 1]], np.r_[pr[:, 1], pr[:, 0]])), shape=(len(zi),) * 2).tocsr()
    gs2 = np.asarray(G2.sum(1)).ravel()
    Wz = W[zi]
    for _ in range(int(os.environ.get('SIT2', 3))): Wz = (Wz + G2 @ Wz) / (1 + gs2)[:, None]
    # weicher Übergang am Rand der Zone
    fz = np.clip((0.16 - np.min([np.linalg.norm(D[zi] - Pw[JI['shoulder' + s]], axis=1) for s in 'RL'], axis=0)) / 0.04, 0, 1)[:, None]
    W[zi] = fz * Wz + (1 - fz) * W[zi]
    print('Schulter-Paare', len(pr))
# ---- Arme: Gewichte nur aus der Lage entlang des Arms (gemittelt über Hautscheiben). Alle Schichten an derselben
# Stelle bewegen sich gleich – keine Splitter zwischen Muskeln und Sehnen, wenn Ellenbogen oder Handgelenk beugen.
if os.environ.get('ARMSLICE', '1') == '1':
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    SKW = np.zeros((len(SKp), NB))
    for q in range(4): np.add.at(SKW, (np.arange(len(SKp)), S['si'][:, q]), S['sw'][:, q])
    skdom = S['si'][np.arange(len(S['si'])), S['sw'].argmax(1)]
    beyond = np.zeros(len(D), bool)
    for s in 'RL':
        sd = (D[:, 0] < 0) if s == 'R' else (D[:, 0] >= 0); ss = (SKp[:, 0] < 0) if s == 'R' else (SKp[:, 0] >= 0)
        segs = [('shoulder', 'elbow', 0.4, 1.0), ('elbow', 'wrist', 0.0, 1.06)]
        geo = []
        for a, b_, lo_t, hi_t in segs:
            pa, pb = Pw[JI[a + s]], Pw[JI[b_ + s]]; L = np.linalg.norm(pb - pa); ax = (pb - pa) / L
            def tr(P, pa=pa, ax=ax, L=L):
                v = P - pa; t = v @ ax; return t / L, np.linalg.norm(v - np.outer(t, ax), axis=1)
            geo.append((tr, lo_t, hi_t))
        (tu, ru), (tf, rf) = geo[0][0](D), geo[1][0](D)
        armlab = np.isin(lab, ['forearm', 'biceps', 'triceps', 'tendon']) | (np.isin(W.argmax(1), list(ARMB[s])) & ~np.isin(lab, list(SHOULDER)) & ~isSer)
        onF = sd & armlab & (rf < 0.075) & (tf > 0.0) & (tf < 1.06) & ((rf < ru) | (tu > 1.0))
        onU = sd & armlab & ~onF & (ru < 0.08) & (tu > 0.4) & (tu < 1.0)
        for (tr, lo_t, hi_t), m in zip(geo, [onU, onF]):
            ts, rs = tr(SKp); ok = ss & (rs < 0.09) & np.isin(skdom, list(ARMB[s] | {JI['clavicle' + s]})) & (ts > lo_t - 0.1) & (ts < hi_t + 0.1)
            nb = 160; bins = np.linspace(lo_t - 0.1, hi_t + 0.1, nb + 1); bi = np.clip(np.digitize(ts[ok], bins) - 1, 0, nb - 1)
            prof = np.zeros((nb, NB)); cnt = np.zeros(nb)
            np.add.at(prof, bi, SKW[ok]); np.add.at(cnt, bi, 1)
            # leere Scheiben auffüllen, dann leicht glätten
            have = cnt > 0; prof[have] /= cnt[have, None]
            for k in range(NB): prof[~have, k] = np.interp(np.nonzero(~have)[0], np.nonzero(have)[0], prof[have, k])
            for _ in range(3): prof[1:-1] = 0.25 * prof[:-2] + 0.5 * prof[1:-1] + 0.25 * prof[2:]
            tg, _ = tr(D[m]); gi = np.clip(np.digitize(tg, bins) - 1, 0, nb - 1)
            W[m] = prof[gi]
        beyond |= sd & armlab & (lab != 'skin') & (tf > 1.03) & (rf < 0.07)
    print('Arm-Scheiben: über das Handgelenk hinaus entfernt', int(beyond.sum()))
top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True)
# ---- zurück in die Bindpose
Am = np.zeros((len(D), 3, 3)); t = np.zeros((len(D), 3))
for c in range(4):
    b = top[:, c]; w = tw[:, c]; Rb = np.stack(Rw)[b]; Pb = np.stack(Pw)[b]; Bb = np.stack(BP)[b]
    Am += w[:, None, None] * Rb; t += w[:, None] * (Pb - np.einsum('nij,nj->ni', Rb, Bb))
Bind = np.linalg.solve(Am, (D - t)[:, :, None])[:, :, 0]
# Normalen in Bindpose (glatt je Teil)
fn = np.cross(Bind[TRI[:, 1]] - Bind[TRI[:, 0]], Bind[TRI[:, 2]] - Bind[TRI[:, 0]]); N = np.zeros_like(Bind)
for c in range(3): np.add.at(N, TRI[:, c], fn)
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
# ---- Export
os.makedirs(OUT, exist_ok=True)
swq = np.round(tw * 255).astype(np.int64); swq[:, 0] += 255 - swq.sum(1)
blob = b''; secs = {}
def add(name, arr):
    global blob
    a = arr.tobytes(); secs[name] = [len(blob), len(a)]; blob += a + b'\0' * ((4 - len(a) % 4) % 4)
add('pos', Bind.astype(np.float32)); add('nor', np.clip(np.round(N * 127), -127, 127).astype(np.int8)); add('si', top.astype(np.uint8)); add('sw', swq.astype(np.uint8))
add('region', region.astype(np.uint8)); add('tendon', np.round(ten * 255).astype(np.uint8)); add('tenHl', np.round(np.where(region == RN.index('lowerBack'), 0, ten) * 255).astype(np.uint8)); add('skin', np.isin(lab, ['skin', 'head']).astype(np.uint8)); add('index', (TRI_OUT[~beyond[TRI_OUT].any(1)] if 'beyond' in globals() else TRI_OUT).astype(np.uint32).ravel())
open(OUT + 'galan.bin', 'wb').write(blob)
json.dump(dict(vertices=len(D), triangles=len(TRI), sections=secs, hands=HANDS, credit='„Ecorche“ von Galan (sketchfab.com/Galan), CC BY 4.0'), open(OUT + 'galan.json', 'w'))
np.savez(GAL + 'build.npz', D=D, Bind=Bind, pid=pid, region=region, ten=ten, top=top, tw=tw, TRI=TRI)
print('bin MB', round(len(blob) / 1e6, 2), 'gz MB', round(len(__import__('gzip').compress(blob, 6)) / 1e6, 2))
