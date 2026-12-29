# Can the tune be picked out? For every note of the leading part: is one of its first six partials among the strongest peaks of the finished mix between 450 and 4000 Hz while it sounds?
#   python -B tools/heard.py [cue ...]      per section: share of the notes that own the strongest peak / one of the three strongest
import sys, os, json
from paths import BUILD, WAV
import numpy as np
from render import timing, LEAD, SR
from compile import ORDER
for n in sys.argv[1:] or ORDER:
    c = json.load(open(os.path.join(BUILD, n + '.json'))); T, base = timing(c); x = np.load(os.path.join(WAV, n + '.npy')).mean(1).astype(float); off = 0 if c.get('once') else LEAD; L = {int(k): v.split() for k, v in c['lead'].items()}; st = c['starts']; res = {}
    for e in c['events']:
        b = next(i for i in range(len(st) - 1) if e['beat'] < st[i + 1]) + 1; ks = [k for k in L if k <= b]
        if not ks or e['part'] not in L[max(ks)] or not e['notes'] or e['part'] == 'slw': continue
        t = T(e['beat']) + off + .02; d = max(.07, min(.28, T(e['beat'] + e['beats']) - T(e['beat']) - .02)); v = x[int(t * SR):int((t + d) * SR)]; Z = np.abs(np.fft.rfft(v * np.hanning(len(v)), 1 << 15)); f = np.fft.rfftfreq(1 << 15, 1 / SR); m = (f > 450) & (f < 4000); z = Z[m]; g = f[m]; pk = np.nonzero((z[1:-1] > z[:-2]) & (z[1:-1] >= z[2:]))[0] + 1; pk = pk[np.argsort(-z[pk])][:3]; f0 = 440 * 2 ** ((e['notes'][-1] - 69) / 12); w = max(.022, 5 / (d * 1000)); hit = [any(abs(g[p] / (f0 * k) - 1) < w for k in range(1, 7)) for p in pk]; res.setdefault((max(ks), e['part']), []).append((hit[0], any(hit)))
    print(n, ' '.join(f'{k}:{p} {100 * np.mean([a for a, _ in v]):.0f}/{100 * np.mean([b for _, b in v]):.0f}' for (k, p), v in sorted(res.items())))
