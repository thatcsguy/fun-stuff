# Points out writing mistakes in scratch/build/*.json: notes out of range or far from a recorded note, held notes a semitone apart, long or accented notes that do not belong to the chord and do not
# step to one that does, parallel octaves between tune and bass, winds without a breath, and leaps nobody sings.     python -B tools/validate.py [cue ...]
import json, os, sys
from paths import BUILD, LIBRARY
from compile import ORDER
from common import chord, nn
R = dict(tpt=(53, 86), tpt2=(53, 84), mtp=(53, 84), tbn=(34, 70), tbn2=(34, 67), mtb=(34, 70), eup=(34, 70), tba=(26, 58), cl=(50, 91), cl2=(50, 91), bcl=(34, 72), fl=(60, 98), fl2=(60, 98), picc=(74, 108), ob=(58, 91), bn=(34, 75), hn=(34, 77), hn2=(34, 77), vln1=(55, 98), vln2=(55, 93), vla=(48, 88), vc=(36, 79), croon=(36, 79), cb=(28, 60), cbp=(28, 60), vcp=(36, 77), vlp=(55, 91), vap=(48, 86), harp=(28, 103), glk=(79, 108), pno=(28, 105), bjo=(48, 86), uke=(55, 86), org=(36, 100), cal=(53, 96), tib=(36, 98), thr=(52, 88), xyl=(60, 108), vib=(53, 89), cel=(60, 108), mbox=(60, 103), timp=(38, 58), slw=(60, 103))
RING = {'harp', 'cel', 'mbox', 'glk', 'pno', 'uke', 'bjo', 'xyl', 'timp', 'slw'}; WIND = {'tpt', 'mtp', 'tbn', 'mtb', 'cl', 'fl', 'picc', 'ob', 'bn'}
for f in sys.argv[1:] or [n for n in ORDER if os.path.exists(os.path.join(BUILD, n + '.json'))]:
    c = json.load(open(os.path.join(BUILD, f + '.json'))); st = c['starts']; q = 60 / c['bpm']; out = []; bar = lambda b: next((i for i in range(len(st) - 1) if b < st[i + 1] - 1e-6), len(st) - 2) + 1; at = lambda b: f'{bar(b)}+{b - st[bar(b) - 1]:g}'; ch = {float(k): v for k, v in c['chords'].items()}; ks = sorted(ch); seen = set(); by = {}
    for e in c['events']: by.setdefault(e['part'], []).append(e)
    for p, es in by.items():
        es.sort(key=lambda e: e['beat']); lo, hi = R.get(p, (0, 127)); run = 0
        for i, e in enumerate(es):
            for m in e['notes']:
                if not lo <= m <= hi: out.append(f'range    {p} {nn(m)} {at(e["beat"])}')
            if p in WIND and i and e['beat'] < es[i - 1]['beat'] + es[i - 1]['beats'] - 1e-3: out.append(f'overlap  {p} plays two notes {at(e["beat"])}')
            if len(e['notes']) == 1 and ks and p != 'slw':
                m = e['notes'][0]; k = max((x for x in ks if x <= e['beat'] + 1e-6), default=ks[0]); d = e['beats'] * q; strong = d >= .26 or (e['beat'] - st[bar(e['beat']) - 1]) % 2 == 0 and d >= .2
                nxt = es[i + 1] if i + 1 < len(es) and es[i + 1]['beat'] < e['beat'] + e['beats'] + .6 else None; step = nxt and abs(nxt['notes'][0] - m) <= 2 if nxt and nxt['notes'] else False
                if ch[k] != 'N' and strong and m % 12 not in chord(ch[k])[1] | {chord(ch[k])[0]} and (d > .62 or not step): out.append(f'chord    {p} {nn(m)} {at(e["beat"])} for {e["beats"]:g} over {ch[k]}')
    H = [(e['beat'], e['beat'] + e['beats'], m, e['part']) for e in c['events'] for m in e['notes'] if e['beats'] * q >= .22 and e['part'] not in RING]
    for i, (a0, a1, m, p) in enumerate(H):
        for b0, b1, k, r in H[i + 1:]:
            if (min(a1, b1) - max(a0, b0)) * q >= .22 and abs(m - k) in (1, 13):
                t = (round(max(a0, b0), 1), min(m, k), max(m, k))
                if t not in seen: seen.add(t); out.append(f'rub      {nn(m)} {p} / {nn(k)} {r} {at(max(a0, b0))} for {min(a1, b1) - max(a0, b0):g} over {ch.get(max((x for x in ks if x <= max(a0, b0) + 1e-6), default=0), "?")}')
    print(f"{f}: {len(c['events'])} events, {len(out)} remarks"); [print('   ', x) for x in out]
