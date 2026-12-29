# When does each player really sound against the written beat? Attack energy of each stem, lined up with its notes: median lag in ms and how much it scatters.   python -B tools/lag.py cue
import sys, os, json
from paths import BUILD, WAV
import numpy as np
from render import timing
SR = 12000
for n in sys.argv[1:]:
    c = json.load(open(os.path.join(BUILD, n + '.json'))); T, base = timing(c); S = np.load(os.path.join(WAV, n + '.stems.npz')); out = []
    for p in S.files:
        x = S[p].astype(float); w = 24; e = np.sqrt((x[:len(x) // w * w].reshape(-1, w) ** 2).mean(1)); e = np.convolve(e, np.ones(4) / 4, 'same'); L = []; hz = SR / w
        for ev in c['events']:
            if ev['part'] != p or ev.get('prev') is not None and p not in ('pno', 'bjo'): continue
            t = T(ev['beat']) * hz; a, b = int(t - .05 * hz), int(t + .11 * hz)
            if a < 0 or b >= len(e): continue
            s = e[a:b]; k = int(np.argmax(np.diff(s))); L.append((k - .05 * hz) / hz * 1000)
        if L: out.append(f'{p} {np.median(L):+.0f}±{np.percentile(np.abs(np.array(L) - np.median(L)), 68):.0f}')
    print(n, '|', '  '.join(out))
