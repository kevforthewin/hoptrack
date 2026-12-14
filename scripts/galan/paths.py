# Pfade für die Galan-Pipeline (über Umgebungsvariablen anpassbar)
import os
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ROOT = os.path.abspath(HERE + '../..') + '/'
GLB = os.environ.get('GALAN_GLB', ROOT + 'devscratch/galan.glb')  # Quelle: sketchfab.com/3d-models/ecorche-ca36d43dec034fff905c118d571bb21d (nicht im Repo)
WORK = os.environ.get('GALAN_WORK', ROOT + 'devscratch/gal') + '/'
OUT = ROOT + 'public/galan/'
ASSETS = ROOT + 'src/assets/'
