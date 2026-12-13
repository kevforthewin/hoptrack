"""
Übungs-Animationen mit der Z-Anatomy-Figur rendern (Video-Loops für „Technik“).

Die Bewegungen stammen 1:1 aus der 3D-Figur der App (Skelett + Geräte, exportiert mit
src/three/export.dbg.test.ts). Die Z-Anatomy-Figur wird dazu
  1. ins Koordinatensystem der App gelegt und auf deren Körpermaße gebracht (Gliedmaßen-Längen,
     Rumpflänge, Schulterbreite), damit Hände und Füße genau an den Geräten liegen,
  2. an das Skelett gebunden: Gewichte von den passenden App-Muskeln bzw. der App-Haut übernommen,
  3. je Bild mit Dual-Quaternion-Skinning verformt und in Cycles gerendert,
  4. zu Video-Loops (WebM/VP9 + MP4/H.264) und einem Vorschaubild zusammengesetzt.

  # Bewegungen exportieren (Z-Gelenke aus scripts/anatomy/zjoints.py)
  EXPORT3D=<export-ordner> ZJOINTS=zjoints.json npx vitest run src/three/export.dbg.test.ts
  # rendern (fertige Übungen werden übersprungen; FORCE=1 rendert neu)
  python scripts/anatomy/animate.py Startup.blend <export-ordner> <ausgabe-ordner> [key1,key2,...]
  # danach: <ausgabe-ordner>/*.{webm,mp4,webp} nach public/technik/ kopieren

Umgebungsvariablen: SAMPLES (Standard 32), RES (Standard 720), CACHE (Ordner für Bindungs-Cache),
PREVIEW=1 (nur Start/Mitte/Ende als Kontaktbogen), DEBUG=1 (losgelöste Teile melden).
"""
import json
import math
import os
import re
import subprocess
import sys
import time

import bpy
import mathutils as M
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

sys.path.insert(0, os.path.dirname(__file__))
import figure  # noqa: E402

BLEND, EXP, OUT = sys.argv[1], sys.argv[2], os.path.abspath(sys.argv[3])
ONLY = sys.argv[4].split(',') if len(sys.argv) > 4 and sys.argv[4] else None
SAMPLES = int(os.environ.get('SAMPLES', '32'))
RES = int(os.environ.get('RES', '720'))
DEBUG = os.environ.get('DEBUG')
# PREVIEW=1: je Übung nur Start, Mitte, Ende als Kontaktbogen (schnelle Kontrolle aller Bewegungen)
PREVIEW = os.environ.get('PREVIEW')
CACHE = os.environ.get('CACHE', os.path.join(EXP, 'cache'))
os.makedirs(OUT, exist_ok=True)
os.makedirs(CACHE, exist_ok=True)

rig = json.load(open(f'{EXP}/rig.json'))
BONES = rig['bones']
BI = {n: i for i, n in enumerate(BONES)}
BIND = np.array(rig['bind'], np.float64).reshape(-1, 4, 4).transpose(0, 2, 1)  # three.js: spaltenweise
BIND_INV = np.linalg.inv(BIND)


def fromZ(p):
    p = np.asarray(p, np.float64)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


ZJ = {k: fromZ(v) for k, v in rig['zJoints'].items()}
MJ = {k: np.array(v, np.float64) for k, v in rig['mhJoints'].items()}

# ---------------------------------------------------------------- Figur
t0 = time.time()
objs = figure.prepare(BLEND)
print('Figur vorbereitet', len(objs), f'{time.time() - t0:.0f}s', flush=True)

# Kategorien nach Namen (Seite aus .l/.r)
ARM = re.compile(r'biceps brachii|brachialis|brachioradialis|triceps|anconeus|coracobrachialis|carpi|digitorum(?! (longus|brevis))|pollicis|palmaris|pronator|supinator|indicis|digiti minimi(?! of foot)|of hand|humerus|radius|ulna|carpal|metacarp|hand|palm|finger|thumb|thenar|wrist|forearm|antebrach|cubital|elbow|brachial region|arm\b|region of arm', re.I)
LEG = re.compile(r'femoris|vastus|sartorius|gracilis|adductor (longus|brevis|magnus|minimus)|semitend|semimemb|gastrocnemius|soleus|tibialis|fibularis|plantaris|popliteus|digitorum (longus|brevis)|hallucis|of foot|femur|patella|tibia|fibula|tarsal|talus|calcane|foot|plantar|sole|heel|toe|knee|leg\b|region of leg|thigh|ankle|malleol|crural|popliteal|sural', re.I)
FOOT = re.compile(r'foot|toe|plantar|plantae|hallucis|calcane|tarsal|talus|heel|sole\b|malleol', re.I)
GIRDLE = re.compile(r'deltoid|pectoralis|latissimus|teres|infraspinatus|supraspinatus|subscapularis|trapezius|rhomboid|levator scapulae|serratus anterior|subclavius|scapula|clavicle|deltoid region|axill', re.I)
HIP = re.compile(r'gluteus|tensor fasciae|iliacus|psoas|piriformis|obturator|gemellus|quadratus femoris|pectineus|hip bone|gluteal|inguinal', re.I)


def side_of(name):
    m = re.search(r'\.([lr])$', name)
    return {'l': 'L', 'r': 'R'}[m.group(1)] if m else None


def category(o):
    n = o.name
    if FOOT.search(n):
        return 'leg'
    if ARM.search(n):
        return 'arm'
    if LEG.search(n):
        return 'leg'
    if GIRDLE.search(n):
        return 'girdle'
    if HIP.search(n):
        return 'hip'
    return 'trunk'


# ---------------------------------------------------------------- Welt → App-Koordinaten
root = bpy.data.objects.new('hop_root', None)
bpy.context.scene.collection.objects.link(root)
root.rotation_euler = (math.pi / 2, 0, 0)  # App: y oben, Blick +z  →  Blender: z oben, Blick −y


def world_verts(o):
    me = o.data
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    Mw = np.array(o.matrix_world)
    return co.reshape(-1, 3).astype(np.float64) @ Mw[:3, :3].T + Mw[:3, 3]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- Proportionen angleichen
def interp_y(y, zs, ms):
    """stückweise lineare Höhen-Abbildung (außerhalb: verschieben)"""
    zs, ms = np.asarray(zs), np.asarray(ms)
    out = np.interp(y, zs, ms)
    out = np.where(y < zs[0], y + (ms[0] - zs[0]), out)
    return np.where(y > zs[-1], y + (ms[-1] - zs[-1]), out)


def mid(a, b):
    return (a + b) / 2


LEG_Z = [mid(ZJ['ankleR'], ZJ['ankleL'])[1], mid(ZJ['kneeR'], ZJ['kneeL'])[1], mid(ZJ['hipR'], ZJ['hipL'])[1]]
LEG_M = [mid(MJ['ankleR'], MJ['ankleL'])[1], mid(MJ['kneeR'], MJ['kneeL'])[1], mid(MJ['hipR'], MJ['hipL'])[1]]
TRUNK_Z = [LEG_Z[2], mid(ZJ['shoulderR'], ZJ['shoulderL'])[1]]
TRUNK_M = [LEG_M[2], mid(MJ['shoulderR'], MJ['shoulderL'])[1]]
DZ_HIP = mid(MJ['hipR'], MJ['hipL'])[2] - mid(ZJ['hipR'], ZJ['hipL'])[2]


def warp_trunk(v):
    """Rumpf/Kopf/Becken: Höhe stückweise, Tiefe verschoben, Schulterpartie seitlich auf App-Schulterbreite"""
    out = v.copy()
    out[:, 1] = interp_y(v[:, 1], LEG_Z + TRUNK_Z[1:], LEG_M + TRUNK_M[1:])
    out[:, 2] = v[:, 2] + DZ_HIP
    for S in ('R', 'L'):
        sgn = -1 if S == 'R' else 1
        d = MJ[f'shoulder{S}'] - (np.array([ZJ[f'shoulder{S}'][0], interp_y(np.array([ZJ[f'shoulder{S}'][1]]), LEG_Z + TRUNK_Z[1:], LEG_M + TRUNK_M[1:])[0], ZJ[f'shoulder{S}'][2] + DZ_HIP]))
        dist = np.linalg.norm(v - ZJ[f'shoulder{S}'], axis=1)
        w = (1 - smooth(0.05, 0.17, dist)) * (np.sign(v[:, 0]) == sgn)
        out += w[:, None] * d
    return out


def limb(v, a, b, c, ma, mb, mc):
    """Glied entlang zweier Segmente (a→b, b→c) auf die App-Gelenke ma, mb, mc strecken;
    oberhalb von a bzw. unterhalb von c nur verschieben"""
    out = np.empty_like(v)
    s1, s2 = b - a, c - b
    t1 = np.clip(((v - a) @ s1) / (s1 @ s1), 0, 1)
    t2 = ((v - b) @ s2) / (s2 @ s2)
    upper = t2 < 0
    t2 = np.clip(t2, 0, 1)
    o1 = v - a - np.outer(t1, s1) + ma + np.outer(t1, mb - ma)
    o2 = v - b - np.outer(t2, s2) + mb + np.outer(t2, mc - mb)
    out[:] = np.where(upper[:, None], o1, o2)
    return out


def warp_leg(v, S):
    """Bein: Hüfte, Knie, Sprunggelenk in Höhe und Tiefe genau auf die App-Gelenke (seitlich egal für die Beugung)"""
    yz = lambda p: np.array([0, p[1], p[2]])  # noqa: E731
    return limb(v, yz(ZJ[f'hip{S}']), yz(ZJ[f'knee{S}']), yz(ZJ[f'ankle{S}']), yz(MJ[f'hip{S}']), yz(MJ[f'knee{S}']), yz(MJ[f'ankle{S}']))


def warp_arm(v, S):
    """Arm entlang Oberarm/Unterarm strecken; Hand und Schulterkappe verschieben"""
    return limb(v, ZJ[f'shoulder{S}'], ZJ[f'elbow{S}'], ZJ[f'wrist{S}'], MJ[f'shoulder{S}'], MJ[f'elbow{S}'], MJ[f'wrist{S}'])


cats = {}
for o in objs:
    c = category(o)
    if c == 'trunk' and fromZ(world_verts(o))[:, 1].mean() < LEG_Z[2] - 0.12:
        c = 'leg'  # namenlose Bein-/Fußteile (z. B. Quadratus plantae) nach Lage zuordnen
    cats[o.name] = (c, side_of(o.name))

t0 = time.time()
GREY_MAT = bpy.data.materials['hop_grey']
REST = {}
for o in objs:
    v = fromZ(world_verts(o))
    cat, S = cats[o.name]
    if S is None:
        S = 'R' if v[:, 0].mean() < 0 else 'L'
    if cat == 'arm':
        w = warp_arm(v, S)
    elif cat == 'leg':
        w = warp_leg(v, S)
    else:
        w = warp_trunk(v)
    REST[o.name] = w
    if o.name.startswith('Latissimus dorsi'):
        # Lendenbereich wie in der Muskelkarte: Der Rückenstrecker liegt unter der Lendenfaszie des Latissimus –
        # sichtbar ist die Faszie, dort zeigen wir „Unterer Rücken“ (zweites Material)
        while len(o.data.materials) < 2:
            o.data.materials.append(GREY_MAT)
        Mw = o.matrix_world
        for poly in o.data.polygons:
            c = Mw @ poly.center
            poly.material_index = int(c.z < 1.13 and 0.008 < abs(c.x) < 0.030 + 0.035 * min(1.0, max(0.0, (c.z - 0.93) / 0.12)))
    o.matrix_world = M.Matrix()
    o.parent = root
print('Proportionen angeglichen', f'{time.time() - t0:.0f}s', flush=True)

# ---------------------------------------------------------------- Gewichte übernehmen
raw = open(f'{EXP}/skin.bin', 'rb').read()
off = 0


def take(dtype, n):
    global off
    a = np.frombuffer(raw, dtype, n, off)
    off += a.nbytes
    return a


src = {}
for m in rig['meshes']:
    n = m['vertices']
    p = take(np.float32, n * 3).reshape(-1, 3).astype(np.float64)
    ix = take(np.uint8, n * 4).reshape(-1, 4).astype(np.int64)
    wt = take(np.float32, n * 4).reshape(-1, 4).astype(np.float64)
    part = take(np.uint8, n) if m['kind'] == 'muscle' else None
    src[m['kind']] = (p, ix, wt, part)

PART = [p['name'] for p in rig['muscleParts']]
PART_RX = [
    (r'clavicular head of pectoralis', ['pectoralis major (clavicular)']),
    (r'sternocostal head of pectoralis', ['pectoralis major (sternocostal)']),
    (r'abdominal part of pectoralis', ['pectoralis major (abdominal)']),
    (r'clavicular part of deltoid', ['deltoid (anterior)']),
    (r'acromial part of deltoid', ['deltoid (lateral)']),
    (r'spinal part of deltoid', ['deltoid (posterior)']),
    # Z-Anatomy „Ascending part“ = oberer Trapezius (siehe figure.py)
    (r'^ascending part of trapezius', ['trapezius (descending)']),
    (r'^descending part of trapezius', ['trapezius (ascending)']),
    (r'^transverse part of trapezius', ['trapezius (transverse)']),
    (r'^rhomboid', ['rhomboid major']),
    (r'^latissimus', ['latissimus dorsi']),
    (r'^teres major', ['teres major']),
    (r'^infraspinatus|^teres minor', ['infraspinatus']),
    (r'^rectus abdominis|^pyramidalis', ['rectus abdominis']),
    (r'abdominal oblique|transversus abdominis', ['external oblique']),
    (r'^serratus anterior', ['serratus anterior']),
    (r'^sternocleidomastoid', ['sternocleidomastoid']),
    (r'^(iliocostalis|longissimus thoracis|spinalis thoracis|multifidus (lumborum|thoracis)|quadratus lumborum)', ['iliocostalis lumborum', 'longissimus thoracis']),
    (r'short head of biceps brachii', ['biceps brachii (short head)']),
    (r'long head of biceps brachii', ['biceps brachii (long head)']),
    (r'^brachialis', ['brachialis']),
    (r'medial head of triceps', ['triceps (medial head)']),
    (r'lateral head of triceps|^anconeus', ['triceps (lateral head)']),
    (r'long head of triceps', ['triceps (long head)']),
    (r'^brachioradialis', ['brachioradialis']),
    (r'extensor carpi radialis longus', ['extensor carpi radialis longus']),
    (r'extensor carpi radialis brevis', ['extensor carpi radialis brevis']),
    (r'^extensor digitorum\.', ['extensor digitorum']),
    (r'extensor carpi ulnaris', ['extensor carpi ulnaris']),
    (r'^flexor carpi radialis', ['flexor carpi radialis']),
    (r'^palmaris longus', ['palmaris longus']),
    (r'humeral head of flexor carpi ulnaris', ['flexor carpi ulnaris (humeral)']),
    (r'ulnar head of flexor carpi ulnaris', ['flexor carpi ulnaris (ulnar)']),
    (r'superficial head of pronator teres', ['pronator teres (humeral)']),
    (r'deep head of pronator teres', ['pronator teres (ulnar)']),
    (r'^gluteus maximus', ['gluteus maximus']),
    (r'^gluteus (medius|minimus)', ['gluteus medius']),
    (r'^tensor fasciae', ['tensor fasciae latae']),
    (r'^rectus femoris', ['rectus femoris']),
    (r'^vastus lateralis', ['vastus lateralis']),
    (r'^vastus medialis', ['vastus medialis']),
    (r'^vastus intermedius', ['vastus lateralis', 'vastus medialis']),
    (r'^sartorius', ['sartorius']),
    (r'^adductor (longus|brevis)', ['adductor longus']),
    (r'adductor (magnus|minimus)', ['adductor magnus']),
    (r'^gracilis', ['gracilis']),
    (r'^pectineus', ['pectineus']),
    (r'long head of biceps femoris', ['biceps femoris (long head)']),
    (r'short head of biceps femoris', ['biceps femoris (short head)']),
    (r'^semitendinosus', ['semitendinosus']),
    (r'^semimembranosus', ['semimembranosus']),
    (r'medial head of gastrocnemius', ['gastrocnemius (medial)']),
    (r'lateral head of gastrocnemius', ['gastrocnemius (lateral)']),
    (r'^soleus', ['soleus']),
    (r'^tibialis anterior', ['tibialis anterior']),
    (r'^fibularis', ['fibularis longus']),
    (r'^extensor (digitorum|hallucis) longus', ['extensor digitorum longus']),
]
PART_RX = [(re.compile(rx, re.I), [PART.index(n) for n in names]) for rx, names in PART_RX]

# Haut-Vertices nach Hauptknochen gruppieren
sp, six, swt, _ = src['skin']
dom = six[np.arange(len(six)), swt.argmax(1)]
GROUP_BONES = {
    'trunk': [BI[n] for n in ('pelvis', 'spine', 'chest', 'neck', 'head', 'clavicleR', 'clavicleL')],
    'armR': [BI[n] for n in ('shoulderR', 'elbowR', 'wristR', 'fingersR', 'deltR')],
    'armL': [BI[n] for n in ('shoulderL', 'elbowL', 'wristL', 'fingersL', 'deltL')],
    'legR': [BI[n] for n in ('hipR', 'kneeR', 'ankleR')],
    'legL': [BI[n] for n in ('hipL', 'kneeL', 'ankleL')],
}
SKIN_SETS = {
    'arm': lambda S: ['arm' + S],
    'leg': lambda S: ['leg' + S],
    'girdle': lambda S: ['trunk', 'arm' + S],
    'hip': lambda S: ['trunk', 'leg' + S],
    'trunk': lambda S: ['trunk'],
}
trees = {}


def tree_for(key, pts, ix, wt):
    if key not in trees:
        trees[key] = (cKDTree(pts), ix, wt)
    return trees[key]


def source_for(o):
    cat, S = cats[o.name]
    base = o.name.strip('()')
    if S is None:
        S = 'R' if REST[o.name][:, 0].mean() < 0 else 'L'
    if o['hop_kind'] == 'muscle':
        for rx, ids in PART_RX:
            if rx.search(base):
                mp, mix, mwt, mpart = src['muscle']
                sel = np.isin(mpart, ids) & ((mp[:, 0] < 0) == (S == 'R'))
                if sel.sum() > 20:
                    return tree_for(f'm{ids}{S}', mp[sel], mix[sel], mwt[sel])
    names = SKIN_SETS[cat](S)
    sel = np.isin(dom, sum((GROUP_BONES[g] for g in names), []))
    return tree_for(f's{names}', sp[sel], six[sel], swt[sel])


def bind(o, k=6):
    """Gewichte der k nächsten App-Punkte, mit inverser Distanz gemischt, beste 4 Knochen behalten"""
    t, ix, wt = source_for(o)
    v = REST[o.name]
    d, j = t.query(v, k)
    f = 1.0 / (d + 0.004) ** 2
    f /= f.sum(1, keepdims=True)
    acc = np.zeros((len(v), len(BONES)), np.float32)
    rows = np.repeat(np.arange(len(v)), k * 4)
    np.add.at(acc, (rows, ix[j].reshape(-1)), (f[:, :, None] * wt[j]).reshape(-1))
    top = np.argsort(-acc, 1)[:, :4]
    w = np.take_along_axis(acc, top, 1)
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    return top.astype(np.int16), w.astype(np.float32)


cache_file = f'{CACHE}/bind.npz'
if os.path.exists(cache_file):
    c = np.load(cache_file, allow_pickle=True)
    BIX, BW = c['ix'].item(), c['w'].item()
else:
    t0 = time.time()
    BIX, BW = {}, {}
    for i, o in enumerate(objs):
        BIX[o.name], BW[o.name] = bind(o)
        if i % 100 == 0:
            print('binde', i, len(objs), f'{time.time() - t0:.0f}s', flush=True)
    np.savez(cache_file, ix=np.array(BIX, dtype=object), w=np.array(BW, dtype=object))
    print('gebunden', f'{time.time() - t0:.0f}s', flush=True)


def deform(mats):
    """Dual-Quaternion-Skinning für alle Objekte (behält das Volumen an Knie, Ellenbogen, Schulter besser als
    lineares Mischen). mats: Knochen-Weltmatrizen (n×4×4) des Bildes."""
    S = np.einsum('bij,bjk->bik', mats, BIND_INV)
    U, _, Vt = np.linalg.svd(S[:, :3, :3])  # reine Drehung (Rundungsfehler/Skalierung entfernen)
    Rm = U @ Vt
    xyzw = Rotation.from_matrix(Rm).as_quat()
    q0 = np.concatenate([xyzw[:, 3:], xyzw[:, :3]], 1)  # w, x, y, z
    t = S[:, :3, 3]
    # dualer Teil: 0.5 · (0, t) · q0
    tw, tv = np.zeros(len(t)), t
    qe = 0.5 * np.concatenate([(-np.einsum('bi,bi->b', tv, q0[:, 1:]))[:, None], tw[:, None] * q0[:, 1:] + q0[:, :1] * tv + np.cross(tv, q0[:, 1:])], 1)
    if DEBUG:
        # App-Haut im selben Bild (lineares Skinning reicht zum Vergleich): Teile weit davon entfernt sind losgelöst
        global dbg_tree
        posed = sum(swt[:, c, None] * (np.einsum('nij,nj->ni', S[six[:, c], :3, :3], sp) + S[six[:, c], :3, 3]) for c in range(4))
        dbg_tree = cKDTree(posed)
    for o in objs:
        v = REST[o.name]
        ix, w = BIX[o.name], BW[o.name]
        ref = q0[ix[:, 0]]
        r = np.zeros((len(v), 4))
        e = np.zeros((len(v), 4))
        for c in range(4):
            qa = q0[ix[:, c]]
            sg = np.sign(np.einsum('ni,ni->n', qa, ref))
            sg[sg == 0] = 1
            f = (w[:, c] * sg)[:, None]
            r += f * qa
            e += f * qe[ix[:, c]]
        n = np.linalg.norm(r, axis=1, keepdims=True)
        r /= n
        e /= n
        rw, rv, ew, ev = r[:, :1], r[:, 1:], e[:, :1], e[:, 1:]
        cr = np.cross(rv, v)
        out = v + 2 * rw * cr + 2 * np.cross(rv, cr)
        out += 2 * (rw * ev - ew * rv + np.cross(rv, ev))
        o.data.vertices.foreach_set('co', out.astype(np.float32).ravel())
        o.data.update()
        if DEBUG:
            d, _ = dbg_tree.query(out.mean(0))
            if d > 0.08:
                print('AUSREISSER', o.name, cats[o.name], f'{d:.2f}', flush=True)


# ---------------------------------------------------------------- Szene
sc = bpy.context.scene
figure.studio(sc, samples=SAMPLES)
sc.render.film_transparent = False
# schneller rendern: wenige Lichtsprünge reichen für matte Muskeln, Rest erledigt der Denoiser
cy = sc.cycles
cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces, cy.volume_bounces, cy.transparent_max_bounces = 4, 2, 1, 0, 0, 4
cy.caustics_reflective = cy.caustics_refractive = False
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.03
cy.denoiser = 'OPENIMAGEDENOISE'
w = sc.world.node_tree.nodes['Background']
w.inputs[0].default_value = (0.006, 0.006, 0.007, 1)
w.inputs[1].default_value = 1.0
sc.render.resolution_x = sc.render.resolution_y = RES
sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'None'
# Licht für die Bewegung: Hauptlicht schräg vorne-oben, Kante von hinten, Boden mit weichem Schatten
for l in [o for o in sc.objects if o.type == 'LIGHT']:
    bpy.data.objects.remove(l)


def sun(name, rot, energy, color=(1, 1, 1), angle=0.35):
    L = bpy.data.lights.new(name, 'SUN')
    L.energy = energy
    L.angle = angle
    L.color = color
    o = bpy.data.objects.new(name, L)
    sc.collection.objects.link(o)
    o.rotation_euler = [math.radians(a) for a in rot]
    return o


sun('key', (40, 0, 35), 3.2)
sun('rim', (60, 0, 200), 2.0, (0.75, 0.82, 1.0))
sun('fill', (75, 0, -60), 0.8, (1.0, 0.93, 0.86))

floor_mat = figure.material('hop_floor', (0.025, 0.025, 0.028), 0.9)
bpy.ops.mesh.primitive_circle_add(vertices=96, radius=2.4, fill_type='NGON', location=(0, 0, 0))
floor = bpy.context.active_object
floor.data.materials.append(floor_mat)

PRIMARY = figure.material('hop_primary', (1.0, 0.13, 0.03), 0.5)
SECONDARY = figure.material('hop_secondary', (0.08, 0.16, 1.0), 0.5)
GREY = bpy.data.materials['hop_grey']
HL_RX = {
    'chest': r'pectoralis major',
    'lats': r'^latissimus|^teres major|^rhomboid|^(transverse|descending) part of trapezius',
    'quads': r'^rectus femoris|^vastus',
    'biceps': r'head of biceps brachii|^brachialis',
    'glutes': r'^gluteus maximus',
    'triceps': r'triceps|^anconeus',
    'frontDelt': r'clavicular part of deltoid',
    'sideDelt': r'acromial part of deltoid',
    'rearDelt': r'spinal part of deltoid|^infraspinatus|^teres minor',
    'hamstrings': r'biceps femoris|^semitend|^semimemb',
    'calves': r'gastrocnemius|^soleus',
    'abs': r'^rectus abdominis|abdominal oblique|^pyramidalis',
    'lowerBack': r'^(iliocostalis|longissimus thoracis|spinalis thoracis|multifidus)',
    'forearm': r'brachioradialis|carpi|^extensor digitorum\.|palmaris|pronator|superficialis',
    'traps': r'^ascending part of trapezius|^levator scapulae',
    'abductors': r'^gluteus (medius|minimus)|^tensor fasciae',
    'adductors': r'adductor (longus|brevis|magnus|minimus)|^gracilis|^pectineus',
}


def set_roles(primary, secondary):
    p = [re.compile(HL_RX[h], re.I) for h in primary if h in HL_RX]
    s = [re.compile(HL_RX[h], re.I) for h in secondary if h in HL_RX]
    for o in objs:
        if o['hop_kind'] != 'muscle':
            continue
        n = o.name.strip('()')
        m = PRIMARY if any(r.search(n) for r in p) else SECONDARY if any(r.search(n) for r in s) else GREY
        for slot in o.material_slots:
            slot.link = 'DATA'
            slot.material = m
        if n.startswith('Latissimus dorsi') and len(o.material_slots) > 1:
            o.material_slots[1].material = PRIMARY if 'lowerBack' in primary else SECONDARY if 'lowerBack' in secondary and m is GREY else m


cam_data = bpy.data.cameras.new('hop_cam')
cam_data.sensor_fit = 'VERTICAL'
cam_data.angle_y = math.radians(32)
cam = bpy.data.objects.new('hop_cam', cam_data)
sc.collection.objects.link(cam)
sc.camera = cam
target = bpy.data.objects.new('hop_target', None)
sc.collection.objects.link(target)
tc = cam.constraints.new('TRACK_TO')
tc.target = target
tc.track_axis = 'TRACK_NEGATIVE_Z'
tc.up_axis = 'UP_Y'

ROOT_M = np.array(M.Matrix.Rotation(math.pi / 2, 4, 'X'))


def to_blender(p):
    return tuple(ROOT_M[:3, :3] @ np.asarray(p, np.float64))


def hexcol(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def build_gear(data):
    made = []
    for i, g in enumerate(data['gear']):
        me = bpy.data.meshes.new(f'gear{i}')
        pos = np.array(g['position'], np.float32).reshape(-1, 3)
        if g['index']:
            faces = np.array(g['index'], np.int64).reshape(-1, 3)
        else:
            faces = np.arange(len(pos)).reshape(-1, 3)
        me.from_pydata(pos.tolist(), [], faces.tolist())
        me.validate()
        for poly in me.polygons:
            poly.use_smooth = g['name'] in ('CylinderGeometry', 'TorusGeometry', 'SphereGeometry', 'CapsuleGeometry', 'LatheGeometry')
        mat = figure.material(f'gearmat{i}', hexcol(g['color']), g['roughness'])
        bsdf = mat.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Metallic'].default_value = g['metalness']
        if g['opacity'] < 1:
            bsdf.inputs['Alpha'].default_value = g['opacity']
        me.materials.append(mat)
        ob = bpy.data.objects.new(f'gear{i}', me)
        sc.collection.objects.link(ob)
        ob.parent = root
        made.append(ob)
    lines = []
    for i, _ in enumerate(data['frames'][0]['lines']):
        cu = bpy.data.curves.new(f'line{i}', 'CURVE')
        cu.dimensions = '3D'
        cu.bevel_depth = 0.0035
        cu.bevel_resolution = 2
        sp_ = cu.splines.new('POLY')
        ob = bpy.data.objects.new(f'line{i}', cu)
        ob.data.materials.append(figure.material(f'linemat{i}', (0.45, 0.45, 0.48), 0.4))
        sc.collection.objects.link(ob)
        ob.parent = root
        lines.append((ob, sp_))
    return made, lines


def mat4(a):
    return np.array(a, np.float64).reshape(4, 4).T


# Übungen, deren Zielmuskeln hinten liegen (Gesäß, Beinbeuger, unterer Rücken, Waden): Blick schräg von hinten
CAM_AZ = {'deadlift': 135, 'rdl': 130, 'db-rdl': 130, 'back-extension': 125, 'calf-raise': 140, 'ext-rotation': 215,
          'high-row': 150, 'row-machine': 150, 'row-cable': 140, 'crunch': 90, 'seated-dip': 145,
          'leg-curl-seated': 100, 'adductor': 0, 'abductor': 0}


def render_key(key):
    data = json.load(open(f'{EXP}/{key}.json'))
    set_roles(data['highlight'], data['secondary'])
    gear, lines = build_gear(data)
    camd = data['camera']
    pos, tgt = np.array(camd['position']), np.array(camd['target'])
    if key in CAM_AZ:
        # Kamera um die Hochachse drehen (gleicher Abstand und Höhe)
        d = pos - tgt
        r = math.hypot(d[0], d[2])
        a = math.radians(CAM_AZ[key])
        pos = tgt + np.array([math.sin(a) * r, d[1], math.cos(a) * r])
    cam.location = to_blender(pos)
    target.location = to_blender(camd['target'])
    frames_dir = f'{OUT}/{key}_frames'
    os.makedirs(frames_dir, exist_ok=True)
    t0 = time.time()
    order = list(range(len(data['frames'])))
    if PREVIEW:
        ks = [f['k'] for f in data['frames']]
        order = [ks.index(min(ks)), min(order, key=lambda i: abs(ks[i] - 0.5)), ks.index(max(ks))]
    for fi in order:
        fr = data['frames'][fi]
        mats = np.stack([mat4(m) for m in fr['bones']])
        deform(mats)
        for ob, m in zip(gear, fr['gear']):
            ob.hide_render = m is None
            if m is not None:
                ob.matrix_parent_inverse = M.Matrix()
                ob.matrix_basis = M.Matrix(mat4(m).tolist())
        for (ob, spl), pts in zip(lines, fr['lines']):
            p = np.array(pts).reshape(-1, 3)
            if len(spl.points) != len(p):
                spl.points.add(len(p) - len(spl.points))
            for j, q in enumerate(p):
                spl.points[j].co = (*q, 1)
        sc.render.filepath = f'{frames_dir}/{fi:03d}.png'
        bpy.ops.render.render(write_still=True)
    print(key, 'gerendert', len(order), f'{time.time() - t0:.0f}s', flush=True)
    if PREVIEW:
        ins = sum((['-i', f'{frames_dir}/{i:03d}.png'] for i in order), [])
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *ins, '-filter_complex', f"hstack=3,drawtext=text='{key}':x=8:y=8:fontsize=20:fontcolor=white", f'{OUT}/{key}_preview.jpg'], check=True)
        for ob in gear + [ob for ob, _ in lines]:
            bpy.data.objects.remove(ob)
        return
    # Video: Bildfolge nach Zeitleiste (Haltepunkte = gleiche Bilder)
    lst = f'{frames_dir}/list.txt'
    with open(lst, 'w') as f:
        for idx in data['timeline']:
            f.write(f"file '{frames_dir}/{idx:03d}.png'\nduration {1 / data['fps']:.6f}\n")
        f.write(f"file '{frames_dir}/{data['timeline'][-1]:03d}.png'\n")
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-r', str(data['fps']), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-preset', 'slow', '-movflags', '+faststart', '-an', f'{OUT}/{key}.mp4'], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-r', str(data['fps']), '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '33', '-row-mt', '1', '-pix_fmt', 'yuv420p', '-an', f'{OUT}/{key}.webm'], check=True)
    # Vorschaubild: Endstellung (größte Bewegung)
    end = max(range(len(data['frames'])), key=lambda i: data['frames'][i]['k']) if not data['loop'] else 0
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{frames_dir}/{end:03d}.png', '-vf', 'scale=256:256', f'{OUT}/{key}.webp'], check=True)
    for ob in gear + [ob for ob, _ in lines]:
        bpy.data.objects.remove(ob)


keys = ONLY or rig['keys']
for key in keys:
    if not os.path.exists(f'{EXP}/{key}.json'):
        print('fehlt', key)
        continue
    if not PREVIEW and os.path.exists(f'{OUT}/{key}.webp') and not os.environ.get('FORCE'):
        continue  # schon fertig (Lauf kann unterbrochen und fortgesetzt werden)
    render_key(key)
print('fertig')
