# Where things are. The sample library, its measurements and the Python packages belong to the Hatchling score (hatchling/music) and are only read, never written.
import os, sys
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
HATCHLING = os.path.abspath(os.path.join(ROOT, '..', '..', 'hatchling', 'music'))
LIB = os.path.join(HATCHLING, 'vendor', 'VSCO-2-CE'); LIBRARY = os.path.join(HATCHLING, 'tools', 'library.json')
SCRATCH = os.path.join(ROOT, 'scratch'); BUILD = os.path.join(SCRATCH, 'build'); WAV = os.path.join(SCRATCH, 'wav'); IMG = os.path.join(SCRATCH, 'img')
OUT = os.path.join(ROOT, '..', 'assets', 'music'); SFX = os.path.join(ROOT, '..', 'assets', 'sfx')
for p in (os.path.join(ROOT, 'score'), HERE, os.path.join(HATCHLING, 'pylib')):
    if p not in sys.path: sys.path.insert(0, p)
for p in (BUILD, WAV, IMG, OUT, SFX): os.makedirs(p, exist_ok=True)
