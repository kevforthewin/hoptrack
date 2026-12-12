"""
HopTrack-Figur aus dem Z-Anatomy-Modell (CC BY-SA 4.0, basiert auf BodyParts3D, © DBCLS).

Bereitet die Figur in Blender vor: Muskeln (ohne Faszien/Sehnenscheiden/Gesicht), Haut für Kopf,
Hände und Füße, Knochen als Lückenfüller, Augen, kurze Haare; Muskeln etwas voller (+8 mm).
Jeder Muskel bekommt eine HopTrack-Muskelgruppe (gleiche Namen wie MUSCLE_ORDER in planVolume.ts).

Aufruf nur über andere Skripte (musclemap.py, animate.py); braucht das Python-Modul `bpy`
(pip install bpy) und die Datei Startup.blend aus Z-Anatomy.zip
(https://github.com/Z-Anatomy/Models-of-human-anatomy).
"""
import math
import re

import bpy
import mathutils as M
import numpy as np

# Reihenfolge = Index in der Label-Karte (1..15), muss zu MUSCLE_ORDER passen
GROUPS = [
    ('Brust', r'pectoralis (major|minor)'),
    ('Schultern', r'^(clavicular|acromial) part of deltoid'),
    ('Hintere Schulter', r'^scapular spinal part of deltoid|^infraspinatus|^teres minor'),
    # Achtung: In Z-Anatomy sind „ascending“/„descending part of trapezius“ vertauscht benannt –
    # „Ascending part“ liegt oben am Nacken (z 1,42–1,58 m), „Descending part“ am mittleren Rücken.
    ('Rücken', r'^latissimus dorsi|^teres major|^rhomboid|^(transverse|descending) part of trapezius'),
    ('Nacken', r'^ascending part of trapezius|^levator scapulae'),
    ('Bizeps', r'head of biceps brachii|^brachialis muscle'),
    ('Trizeps', r'triceps brachii|^anconeus'),
    ('Bauch', r'^rectus abdominis|abdominal oblique|^pyramidalis|^transversus abdominis'),
    ('Unterer Rücken', r'^(iliocostalis (lumborum|thoracis)|longissimus thoracis|spinalis thoracis|multifidus (lumborum|thoracis)|quadratus lumborum)'),
    ('Quadrizeps', r'^rectus femoris|^vastus '),
    ('Beinbeuger', r'biceps femoris|^semitendinosus|^semimembranosus'),
    ('Gesäß', r'^gluteus maximus'),
    ('Adduktoren', r'adductor (longus|brevis|magnus|minimus)|^gracilis|^pectineus'),
    ('Abduktoren', r'^gluteus (medius|minimus)|^tensor fasciae latae'),
    ('Waden', r'gastrocnemius|^soleus'),
]
GROUP_RX = [(name, re.compile(rx, re.I)) for name, rx in GROUPS]

SKIP = re.compile(r'fascia|bursa|sheath|aponeuros|septum|retinacul|ligament|tendon|\.j$|diaphragm|intercostal|sphincter|tongue|larynx|pharyn|arytenoid|ocular|palat|oesoph|perine|pelvic floor|levator ani|coccyg', re.I)
SKIN_PARTS = re.compile(r'hand|palm|digit|finger|thumb|thenar|foot|plantar|sole|heel|toe|hallux|calcane|malleol', re.I)
NECK = re.compile(r'neck|triangle|nuchal|cervical|clavic|sternocleido|suprasternal', re.I)
EAR = re.compile(r'auric|helix|tragus|concha|lobule|scapha|ear', re.I)
SCALP = ('Frontal region', 'Parietal region', 'Occipital region', 'Temporal region')

GREY = (0.62, 0.62, 0.62)
HAIR = (0.13, 0.12, 0.12)


def group_of(name: str):
    base = name.strip('()')
    for i, (g, rx) in enumerate(GROUP_RX):
        if rx.search(base):
            return i + 1, g
    return 0, None


def _zr(o):
    v = [o.matrix_world @ M.Vector(c) for c in o.bound_box]
    return min(p.z for p in v), max(p.z for p in v), sum(p.x for p in v) / 8, sum(p.z for p in v) / 8


def _world(o):
    me = o.data
    n = len(me.vertices)
    co = np.empty(n * 3, np.float32)
    me.vertices.foreach_get('co', co)
    Mw = np.array(o.matrix_world)
    return co.reshape(-1, 3) @ Mw[:3, :3].T + Mw[:3, 3], Mw


def _set_world(o, w, Mw):
    co = (w - Mw[:3, 3]) @ np.linalg.inv(Mw[:3, :3]).T
    o.data.vertices.foreach_set('co', co.astype(np.float32).ravel())
    o.data.update()


def material(name, col, rough=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    return m


def inflate(o, amount, iterations=15):
    """Muskel entlang geglätteter Normalen aufpolstern (Faserstruktur bleibt, keine Risse)."""
    me = o.data
    if me.users > 1:
        o.data = me = me.copy()
    n = len(me.vertices)
    if n < 3:
        return
    w, Mw = _world(o)
    nr = np.empty(n * 3, np.float32)
    me.vertex_normals.foreach_get('vector', nr)
    nr = nr.reshape(-1, 3) @ np.linalg.inv(Mw[:3, :3])  # Normalen: inverse-transponiert
    ed = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', ed)
    ed = ed.reshape(-1, 2)
    for _ in range(iterations):
        acc = nr.copy()
        np.add.at(acc, ed[:, 0], nr[ed[:, 1]])
        np.add.at(acc, ed[:, 1], nr[ed[:, 0]])
        nr = acc / np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-9)
    if (nr * (w - w.mean(0))).sum() < 0:
        nr = -nr
    k = amount * (0.4 if w[:, 2].mean() > 1.40 else 1.0)  # Hals weniger, sonst wirkt er zerfranst
    w = w + nr * k
    if np.isfinite(w).all():
        _set_world(o, w, Mw)


def prepare(blend_path, inflate_m=0.008):
    bpy.ops.wm.open_mainfile(filepath=blend_path)
    cols = bpy.data.collections
    mus = {o.name for o in cols['4: Muscular system'].all_objects if o.type == 'MESH' and not SKIP.search(o.name)}
    mus -= {o.name for o in cols['Cranial part of muscular system'].all_objects}
    regions = [o for o in cols['9: Regions of human body'].all_objects if o.type == 'MESH' and not o.name.endswith('.j')]
    region_names = {o.name for o in regions}
    skin = set()
    for o in regions:
        zmin, _, _, _ = _zr(o)
        if NECK.search(o.name):
            continue
        if zmin > 1.42 or SKIN_PARTS.search(o.name):
            skin.add(o.name)
    skin.discard('Hairs of head')
    for o in bpy.data.objects:
        if o.type == 'MESH' and re.match(r'(Sclera|Cornea|Iris)\b', o.name):
            skin.add(o.name)
    bones = set()
    for o in cols['1: Skeletal system'].all_objects:
        if o.type != 'MESH' or o.name.endswith('.j'):
            continue
        zmin, zmax, cx, cz = _zr(o)
        if zmin > 0.08 and zmax < 1.50 and not (abs(cx) > 0.17 and cz < 0.97):
            bones.add(o.name)

    for c in cols:
        c.hide_render = False

    def walk(lc):
        lc.exclude = False
        lc.hide_viewport = False
        for ch in lc.children:
            walk(ch)

    walk(bpy.context.view_layer.layer_collection)
    grey = material('hop_grey', GREY)
    keep = []
    for o in bpy.data.objects:
        if o.type != 'MESH' or not (o.name in mus or o.name in skin or o.name in bones):
            continue
        if o.name.endswith('.g'):
            continue
        for s in o.material_slots:
            s.link = 'OBJECT'
            s.material = grey
        o.active_material = grey
        o['hop_kind'] = 'muscle' if o.name in mus else 'bone' if o.name in bones else 'skin'
        gi, _ = group_of(o.name) if o.name in mus else (0, None)
        o['hop_group'] = gi
        o['hop_region'] = o.name in region_names
        keep.append(o)
    ks = set(keep)
    bpy.data.batch_remove([o for o in bpy.data.objects if o not in ks])
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    for o in keep:
        o.hide_render = False
        o.hide_set(False)
    for o in keep:
        if o['hop_kind'] == 'muscle' and inflate_m > 0:
            inflate(o, inflate_m)
    hair(keep)
    return keep


def hair(objs, hairline=0.040, thick=0.003):
    """Kurzhaarschnitt: Kopfhaut oberhalb eines weichen Haaransatzes dunkel einfärben und leicht anheben."""
    scalp = [o for o in objs if o.name.rsplit('.', 1)[0] in SCALP]
    pts = [o.matrix_world @ M.Vector(c) for o in scalp for c in o.bound_box]
    ymin, ymax = min(p.y for p in pts), max(p.y for p in pts)
    zmax = max(p.z for p in pts)
    depth = ymax - ymin
    hc = np.array([(min(p.x for p in pts) + max(p.x for p in pts)) / 2, (ymin + ymax) / 2, zmax - 0.11])
    hm = material('hop_hair', GREY)
    nt = hm.node_tree
    bsdf = nt.nodes['Principled BSDF']
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 900
    nz.inputs['Detail'].default_value = 4
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Distance'].default_value = 0.0008
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])
    at = nt.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'hm'
    mx = nt.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.inputs[6].default_value = (*GREY, 1)
    mx.inputs[7].default_value = (*HAIR, 1)
    nt.links.new(at.outputs['Fac'], mx.inputs['Factor'])
    nt.links.new(mx.outputs[2], bsdf.inputs['Base Color'])
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = 0.6
    nt.links.new(at.outputs['Fac'], mul.inputs[0])
    nt.links.new(mul.outputs[0], bp.inputs['Strength'])
    for o in objs:
        if o['hop_kind'] != 'skin' or not o['hop_region'] or EAR.search(o.name) or _zr(o)[0] < 1.45:
            continue
        if o.data.users > 1:
            o.data = o.data.copy()
        w, Mw = _world(o)
        t = np.clip((w[:, 1] - ymin) / depth, 0, 1)
        lim = zmax - hairline - 0.085 * np.sin(t * math.pi / 2) ** 1.5
        W = 0.006
        x = np.clip((w[:, 2] - (lim - W)) / (2 * W), 0, 1)
        m = x * x * (3 - 2 * x)
        if m.max() <= 0:
            continue
        d = w - hc
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        _set_world(o, w + d * (thick * m)[:, None], Mw)
        ca = o.data.color_attributes.new('hm', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', np.repeat(m, 4).astype(np.float32))
        for s in o.material_slots:
            s.material = hm
        o.active_material = hm
        o['hop_hair'] = True


def studio(scene, samples=64):
    """Licht und Renderer wie in den Freigabe-Bildern."""
    w = bpy.data.worlds.new('hop_world')
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.35, 0.35, 0.35, 1)
    bg.inputs[1].default_value = 0.6
    lights = []
    for i, (ang, e) in enumerate([((50, 0, 30), 3), ((60, 0, -140), 1.5), ((-20, 0, 180), 2)]):
        l = bpy.data.lights.new(f'hop_sun{i}', 'SUN')
        l.energy = e
        l.angle = 0.3
        lo = bpy.data.objects.new(f'hop_sun{i}', l)
        scene.collection.objects.link(lo)
        lo.rotation_euler = [math.radians(a) for a in ang]
        lights.append(lo)
    scene.render.use_freestyle = False
    scene.render.use_compositing = False
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    return lights


def bbox(objs):
    mn = M.Vector((1e9,) * 3)
    mx = -mn
    for o in objs:
        for c in o.bound_box:
            p = o.matrix_world @ M.Vector(c)
            mn = M.Vector(map(min, mn, p))
            mx = M.Vector(map(max, mx, p))
    return mn, mx
