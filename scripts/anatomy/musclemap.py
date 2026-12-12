"""
Muskelkarte für HopTrack rendern: Grundbild (grau, schattiert) und Label-Karte je Ansicht (vorne/hinten).
Die App färbt daraus beliebige Muskelgruppen ein (src/components/MuscleMap.tsx).

  python scripts/anatomy/musclemap.py /pfad/zu/Startup.blend [ausgabe-ordner]

Label-Karte: Rotkanal = Gruppenindex × 16 (1..15 in der Reihenfolge von figure.GROUPS), 0 = keine Gruppe.
"""
import json
import math
import os
import sys

import bpy
import mathutils as M

sys.path.insert(0, os.path.dirname(__file__))
import figure  # noqa: E402

W, H = 480, 1200


def main():
    blend = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'anatomy')
    tmp = os.environ.get('TMPDIR_ANATOMY', '/tmp/anatomy')
    os.makedirs(out, exist_ok=True)
    os.makedirs(tmp, exist_ok=True)
    objs = figure.prepare(blend)
    sc = bpy.context.scene
    figure.studio(sc, samples=int(os.environ.get('SAMPLES', '96')))
    mn, mx = figure.bbox(objs)
    ctr = (mn + mx) / 2
    h = mx.z - mn.z
    cam = bpy.data.cameras.new('hop_cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = h * 1.04
    co = bpy.data.objects.new('hop_cam', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = W, H
    views = {'front': (M.Vector((0, -1, 0)), 0), 'back': (M.Vector((0, 1, 0)), 180)}

    # 1) Grundbild
    for side, (d, yaw) in views.items():
        co.location = ctr + d * 3
        co.rotation_euler = (math.radians(90), 0, math.radians(yaw))
        sc.render.filepath = f'{tmp}/{side}.png'
        bpy.ops.render.render(write_still=True)

    # 2) Label-Karte: flache Emission, kein Anti-Aliasing, keine Farbumrechnung
    mats = {}
    for gi in range(0, len(figure.GROUPS) + 1):
        m = bpy.data.materials.new(f'hop_label{gi}')
        m.use_nodes = True
        nt = m.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = (gi * 16 / 255, 0, 0, 1)
        o_ = nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(em.outputs[0], o_.inputs[0])
        mats[gi] = m
    low_back = [i for i, (g, _) in enumerate(figure.GROUPS) if g == 'Unterer Rücken'][0] + 1
    for o in objs:
        m = mats[int(o.get('hop_group', 0))]
        o.data.materials.clear()
        o.data.materials.append(m)
        for s in o.material_slots:
            s.link = 'DATA'
        # Lendenbereich: Der Rückenstrecker liegt unter der Lendenfaszie des Latissimus – sichtbar ist
        # die Faszie, also färben wir dort „Unterer Rücken“.
        if o.name.startswith('Latissimus dorsi'):
            o.data.materials.append(mats[low_back])
            Mw = o.matrix_world
            for p in o.data.polygons:
                c = Mw @ p.center
                if c.z < 1.13 and 0.008 < abs(c.x) < 0.030 + 0.035 * min(1.0, max(0.0, (c.z - 0.93) / 0.12)):
                    p.material_index = 1
    for l in [o for o in sc.objects if o.type == 'LIGHT']:
        l.hide_render = True
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    sc.cycles.samples = 1
    sc.cycles.use_denoising = False
    sc.cycles.filter_width = 0.01
    sc.view_settings.view_transform = 'Raw'
    sc.render.dither_intensity = 0
    for side, (d, yaw) in views.items():
        co.location = ctr + d * 3
        co.rotation_euler = (math.radians(90), 0, math.radians(yaw))
        sc.render.filepath = f'{tmp}/{side}-labels.png'
        bpy.ops.render.render(write_still=True)

    with open(f'{tmp}/meta.json', 'w') as f:
        json.dump({'groups': [g for g, _ in figure.GROUPS], 'width': W, 'height': H}, f, ensure_ascii=False)


main()
