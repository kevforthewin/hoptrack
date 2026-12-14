# Muskelfigur „Ecorche“ (Galan) → `public/galan/`

Quelle: „Ecorche“ von Galan, https://sketchfab.com/3d-models/ecorche-ca36d43dec034fff905c118d571bb21d – CC BY 4.0.
Für HopTrack verändert: vereinfacht, an das Skelett der App angepasst (Bindpose, Gewichte), Muskelgruppen zugeordnet.
Die Quelldatei ist nicht im Repo (Download bei Sketchfab als glTF, danach als `devscratch/galan.glb` ablegen).

Benötigt: Python 3 mit numpy, scipy, pillow; Node (meshoptimizer ist devDependency).

```sh
cd scripts/galan
python3 g_extract.py   # Teile aus der glb lesen, auf 1,77 m skalieren → $GALAN_WORK/parts.*
python3 g_fit.py       # unser Skelett in die Figur einpassen (ICP, symmetrisch) → rot.npy
python3 g_label.py     # Vorschläge für Muskelgruppen je Teil (BodyParts3D) → labels.json
# regions.json: endgültige Zuordnung Teil → Muskelgruppe, von Hand geprüft
python3 g_build.py     # Bindpose, Gewichte, Regionen, Sehnenanteil, Vereinfachung → public/galan/galan.bin + .json (~10 min)
cd ../.. && node scripts/galan/pack.mjs public/galan && rm public/galan/galan.bin
```

`pack.mjs` kodiert mit meshopt (Vertex-Format v0, das der Decoder von three.js lesen kann).
Arbeitsordner: `GALAN_WORK` (Standard `devscratch/gal`), Quelldatei: `GALAN_GLB`.
