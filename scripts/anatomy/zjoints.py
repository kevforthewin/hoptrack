"""
Gelenkmittelpunkte der Z-Anatomy-Figur aus den Knochen schätzen (Blender-Koordinaten, z oben, Blick nach −y).
Ausgabe: JSON {name: [x, y, z]} – Grundlage, um die Figur auf das Skelett der App-Figur (MakeHuman) zu setzen.

  python scripts/anatomy/zjoints.py Startup.blend zjoints.json
"""
import json
import sys

import bpy
import numpy as np

bpy.ops.wm.open_mainfile(filepath=sys.argv[1])


def verts(name):
    o = bpy.data.objects[name]
    me = o.data
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    Mw = np.array(o.matrix_world)
    return co.reshape(-1, 3) @ Mw[:3, :3].T + Mw[:3, 3]


out = {}
for S, s in (('R', 'r'), ('L', 'l')):
    hu = verts(f'Humerus.{s}')
    top = hu[hu[:, 2] > hu[:, 2].max() - 0.035]
    # Oberarmkopf liegt medial: die innere Hälfte der obersten Punkte
    med = top[np.abs(top[:, 0]) <= np.median(np.abs(top[:, 0]))]
    out[f'shoulder{S}'] = med.mean(0)
    out[f'elbow{S}'] = hu[hu[:, 2] < hu[:, 2].min() + 0.02].mean(0)
    ra = verts(f'Radius.{s}')
    ul = verts(f'Ulna.{s}')
    out[f'wrist{S}'] = np.vstack([ra[ra[:, 2] < ra[:, 2].min() + 0.012], ul[ul[:, 2] < ul[:, 2].min() + 0.012]]).mean(0)
    mc = verts(f'Third metacarpal bone.{s}')
    out[f'palm{S}'] = mc.mean(0)
    out[f'knuckle{S}'] = mc[mc[:, 2] < mc[:, 2].min() + 0.01].mean(0)
    fe = verts(f'Femur.{s}')
    top = fe[fe[:, 2] > fe[:, 2].max() - 0.05]
    head = top[np.abs(top[:, 0]) <= np.percentile(np.abs(top[:, 0]), 35)]
    out[f'hip{S}'] = head.mean(0)
    out[f'knee{S}'] = fe[fe[:, 2] < fe[:, 2].min() + 0.02].mean(0)
    out[f'ankle{S}'] = verts(f'Talus.{s}').mean(0)
    cl = verts(f'Clavicle.{s}')
    out[f'clavicle{S}'] = cl[np.abs(cl[:, 0]) < np.abs(cl[:, 0]).min() + 0.01].mean(0)
sac = verts('Sacrum')
out['sacrum'] = sac.mean(0)
out['manubrium'] = verts('Manubrium of sternum').mean(0)
at = verts('Atlas (C1)')
out['atlas'] = at.mean(0)
head = verts('Occipital bone')
out['headTop'] = [0.0, float(head[:, 1].mean()), 1.745]
json.dump({k: [round(float(x), 5) for x in v] for k, v in out.items()}, open(sys.argv[2], 'w'), indent=1)
print(json.dumps({k: [round(float(x), 3) for x in v] for k, v in out.items()}))
