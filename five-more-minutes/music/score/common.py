# What the arrangements share: the tune, the spelling of chords, voice leading, and the ways a rhythm section keeps time.
import re, itertools
from functools import lru_cache
from compile import cue, midi, PC
NN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
def nn(m): return NN[m % 12] + str(m // 12 - 1)
KIND = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), 'o': (0, 3, 6), 'o7': (0, 3, 6, 9), 'm7b5': (0, 3, 6, 10), 'm6': (0, 3, 7, 9), '6': (0, 4, 7, 9), '7sus4': (0, 5, 7, 10), '7b9': (0, 4, 7, 10, 1),
        '7#9': (0, 4, 7, 10, 3), '9': (0, 4, 7, 10, 2), 'm9': (0, 3, 7, 10, 2), '13': (0, 4, 10, 9), '7#5': (0, 4, 8, 10), '+': (0, 4, 8), '5': (0, 7), 'add9': (0, 4, 7, 2), '69': (0, 4, 7, 9, 2), 'maj9': (0, 4, 7, 11, 2), 'mmaj7': (0, 3, 7, 11), '7b5': (0, 4, 6, 10), 'N': ()}
@lru_cache(None)
def chord(s):
    """'F#o7/A' -> bass, set of notes, root, third (pitch classes)"""
    a, _, b = s.partition('/'); r = re.fullmatch(r'([A-G])(#|b)?(.*)', a); pc = lambda l, x: (PC[l] + {'#': 1, 'b': -1}.get(x, 0)) % 12; root = pc(r[1], r[2]); k = [(root + i) % 12 for i in KIND[r[3]]]; q = re.fullmatch(r'([A-G])(#|b)?', b) if b else None
    return (pc(q[1], q[2]) if q else root), frozenset(k), root, k[1] if len(k) > 1 else root
def prog(c, bar, text):
    """the harmony, bar by bar: 'F | D7 | G7 C7 | F'. Two chords share a bar evenly, or 'C:4 Db7:3'"""
    for i, t in enumerate(x for x in text.split('|') if x.strip()):
        a, L = c.st[bar - 1 + i], c.len[bar - 1 + i]; q = t.split(); b = 0
        for s in q: n, _, d = s.partition(':'); d = float(d) if d else L / len(q); c.ch[round(a + b, 4)] = n; b += d
        assert abs(b - L) < 1e-6, (c.name, bar + i, t)
def at(c, beat): k = max((x for x in c.ch if x <= beat + 1e-6), default=None); return c.ch[k]
def spans(c, a, b):
    """[(beat, beats, chord)] for bars a..b"""
    lo, hi = c.st[a - 1], c.st[b]; ks = sorted(k for k in c.ch if lo - 1e-6 <= k < hi - 1e-6); return [(k, (ks[i + 1] if i + 1 < len(ks) else hi) - k, c.ch[k]) for i, k in enumerate(ks)]
def near(pc, m, lo=0, hi=127): v = [x for x in range(max(lo, m - 7), min(hi, m + 7) + 1) if x % 12 == pc % 12]; return min(v, key=lambda x: abs(x - m)) if v else near(pc, (lo + hi) // 2)
def voices(chords, lo, hi, n, top=None):
    """n parts between two notes through a row of chords, every voice moving as little as it can: third and seventh always there, no parallel octaves, no close seconds at the bottom"""
    lo, hi = midi(lo), midi(hi); T = []
    for i, s in enumerate(chords):
        b, k, root, third = chord(s); kinds = KIND[re.fullmatch(r'([A-G])(#|b)?(.*)', s.partition('/')[0])[3]]; sev = {(root + x) % 12 for x in kinds if x in (9, 10, 11)} if len(kinds) > 3 else set(); o = []
        for w in range(5):          # if the range is too tight for this chord, open it a semitone at a time
            ns = [m for m in range(lo - w, hi + w + 1) if m % 12 in k]
            for v in itertools.combinations(ns, n):
                q = [m % 12 for m in v]; g = [y - x for x, y in zip(v, v[1:])]
                if third not in q or (n > 2 and sev and not sev & set(q)) or max(g or [0]) > 11 or min(g or [9]) < 2 or (g and g[0] < 3): continue
                if top and top[i] and v[-1] != midi(top[i]): continue
                o.append((v, 1.2 * (n - len(set(q))) + .6 * (min(g or [9]) < 3) + 1.5 * (sum(x == third for x in q) > 1) + .05 * abs(sum(v) / n - (lo + hi) / 2)))
            if o: break
        if not o: raise ValueError(f'no voicing for {s}')
        T.append(o)
    best = {v: (q, [v]) for v, q in T[0]}
    for o in T[1:]:
        nx = {}
        for v, q in o:
            def step(u):
                m = sum(abs(x - y) for x, y in zip(u, v)) * .5 + .05 * max(abs(x - y) for x, y in zip(u, v)) ** 2
                for i in range(n):
                    for j in range(i + 1, n):
                        if u[i] != v[i] and (v[j] - v[i]) % 12 == 0 and (u[j] - u[i]) % 12 == 0: m += 6
                return m
            u = min(best, key=lambda u: best[u][0] + step(u)); nx[v] = (best[u][0] + step(u) + q, best[u][1] + [v])
        best = nx
    return min(best.values(), key=lambda t: t[0])[1]
def comp(c, part, a, b, pats, lo, hi, n, dyn=.55, ln=.45, top=None, **o):
    """chords in a rhythm. pats: one pattern or a list (one a bar, in turn): '. x . X' quarter, '.x.xx.x.' eighth, ...: the bar is divided evenly; X accent, x normal, o soft, - holds the last one"""
    S = spans(c, a, b); V = voices([s for _, _, s in S], lo, hi, n); pats = [pats] if isinstance(pats, str) else pats
    for i, br in enumerate(range(a, b + 1)):
        p = pats[i % len(pats)].replace(' ', ''); L = c.len[br - 1]; st = L / len(p)
        for j, ch in enumerate(p):
            if ch in '.-': continue
            h = 1
            while j + h < len(p) and p[j + h] == '-': h += 1
            t = c.st[br - 1] + j * st; k = max(q for q in range(len(S)) if S[q][0] <= t + 1e-6)
            if j + 1 < len(p) and p[j + 1] == '-':          # an anticipation held into the next chord takes that chord
                k2 = max(q for q in range(len(S)) if S[q][0] <= t + st + 1e-6); k = k2
            v = V[k]; d = dyn(br) if callable(dyn) else dyn; c.ev.append(dict(part=part, beat=round(t, 5), beats=round((h * st if h > 1 else min(st, ln)), 5), notes=list(v), dyn=round(max(.1, min(1, d + {'X': .1, 'x': 0, 'o': -.12}[ch])), 3), marks='', id=c.n, **o)); c.n += 1
def bassline(c, part, a, b, style='two', lo='E1', hi='D3', dyn=.7, own=None, ln=.8, **o):
    """two: root and fifth on 1 and 3; four: a walk; one: roots only. own = {bar: 'text'} writes a bar out by hand"""
    lo, hi = midi(lo), midi(hi); own = own or {}; prev = near(chord(at(c, c.st[a - 1]))[0], (lo + hi) // 2 - 3, lo, hi); dv = lambda br: dyn(br) if callable(dyn) else dyn
    for br in range(a, b + 1):
        if br in own:
            c.p(part, br, own[br], dv(br), **o); ns = [e for e in c.ev if e['part'] == part and e['beat'] >= c.st[br - 1]]; prev = ns[-1]['notes'][0] if ns else prev; continue
        L = c.len[br - 1]; s0 = c.st[br - 1]
        for j in range(int(L)):
            t = s0 + j; s = at(c, t); bs, k, root, third = chord(s); new = t in c.ch or round(t, 4) in c.ch; half = j % 2 == 0
            if style != 'four' and not half: continue
            if style == 'one' and j and not new: continue
            if new or j == 0: m = near(bs, prev if abs(prev - (lo + hi) / 2) < 8 else (lo + hi) // 2, lo, hi)
            elif style == 'two': fifth = next((x for x in k if (x - root) % 12 in (6, 7, 8)), root); m = near(fifth if bs == root else root, prev - 2, lo, hi); m = m if m != prev else near(root, prev + 5, lo, hi)
            else:
                nt = t + 1; nb = chord(at(c, nt if nt < c.st[-1] else 0))[0]; ch_next = (round(nt, 4) in c.ch or nt >= c.st[br]) and nb != bs
                if ch_next: tgt = near(nb, prev, lo, hi); m = tgt + (1 if prev > tgt else -1) if abs(prev - tgt) != 1 else near((bs + 7) % 12, prev, lo, hi)
                else: up = 1 if (br + j) % 4 < 2 else -1; cand = [x for x in range(lo, hi + 1) if x % 12 in k and x != prev and (x - prev) * up > 0] or [x for x in range(lo, hi + 1) if x % 12 in k and x != prev]; m = min(cand, key=lambda x: abs(x - prev))
            c.ev.append(dict(part=part, beat=round(t, 5), beats=ln if style != 'one' else ln, notes=[int(np_clip(m, lo, hi))], dyn=round(dv(br) + (.05 if j == 0 else -.02), 3), marks='', id=c.n, **o)); c.n += 1; prev = m
def np_clip(m, lo, hi):
    while m < lo: m += 12
    while m > hi: m -= 12
    return m
def stride(c, a, b, dyn=.55, lo='F#3', hi='G4', n=3, own=None, part='pno', oct=True):
    """the left hand of a stride pianist: a bass octave on 1 and 3, a chord on 2 and 4"""
    own = own or {}; S = spans(c, a, b); V = voices([s for _, _, s in S], lo, hi, n); prev = 41
    for br in range(a, b + 1):
        if br in own:
            if own[br]: c.p(part, br, own[br], dyn)
            continue
        for j in range(int(c.len[br - 1])):
            t = c.st[br - 1] + j; k = max(q for q in range(len(S)) if S[q][0] <= t + 1e-6); bs, pcs, root, _ = chord(S[k][2])
            if j % 2 == 0: new = abs(S[k][0] - t) < 1e-6 or j == 0; fifth = next((x for x in pcs if (x - root) % 12 in (6, 7, 8)), root); m = near(bs if new else (fifth if bs == root else root), 40 if new else prev - 3, 33, 48); prev = m; ns = [m, m + 12] if oct and m < 44 else [m]; d = dyn + (.06 if j == 0 else 0); L = .7
            else: ns = list(V[k]); d = dyn - .04; L = .42
            c.ev.append(dict(part=part, beat=round(t, 5), beats=L, notes=ns, dyn=round(d, 3), marks='', id=c.n)); c.n += 1
def hold(c, parts, a, b, lo, hi, dyn=.5, **o):
    """long notes, one part to a voice, equal notes tied over"""
    S = spans(c, a, b); V = voices([s for _, _, s in S], lo, hi, len(parts))
    for j, p in enumerate(parts):
        i = 0
        while i < len(S):
            k = i + 1
            while k < len(S) and V[k][j] == V[i][j] and k - i < 2: k += 1
            L = sum(S[q][1] for q in range(i, k)); d = dyn(S[i][0]) if callable(dyn) else dyn; c.ev.append(dict(part=p, beat=S[i][0], beats=round(L - .02, 4), notes=[V[i][j]], dyn=d, marks='=', id=c.n, **({'prev': V[i - 1][j]} if i else {}), **o)); c.n += 1; i = k
# ---------------------------------------------------------------- THE TUNE, in F, eight bars of four. "Five more min-utes!" is bar 1; the second time he asks for more (the leap is wider), the third time as at first, the fourth for more still
TUNE = {1: 'C5:1 A4:1 D5:.5 C5:1.5', 2: 'C5:1 A4:1 F#5:.5 D5:1.5', 3: 'D5:1 B4:.5 D5:1 B4:.5 D5:1', 4: 'E5:1 C5:.5 E5:1 G5:1.5', 5: 'C5:1 A4:1 D5:.5 C5:1.5', 6: 'C5:1 A4:1 F#5:.5 A5:1.5', 7: 'G5:1 F5:.5 D5:.5 E5:1 C5:.5 D5:.5', 8: 'F5:1.5 C5:.5 F5:1 r:1'}
CHANGES = 'F | D7 | G7 | C7 | F | D7 | G7 C7 | F'
def move(text, semis):
    """write a line in another key"""
    return re.sub(r'(?<![\w#@])([A-G][#b]?\d)', lambda m: nn(midi(m[1]) + semis), text)
def tune_text(semis=0, bars=range(1, 9), k=1.0):
    """bars of the tune in another key; k = .5 makes every note half as long"""
    t = ' | '.join(TUNE[b] for b in bars); t = move(t, semis); return t if k == 1 else re.sub(r':([\d.]+)', lambda m: f':{float(m[1]) * k:g}', t)
def block(c, parts, bar, text, dyn=.7, gap=2, **o):
    """a section in close harmony: the first part has the line, each next one the nearest chord note at least `gap` semitones under the one above. parts: 'tpt tpt2 tbn' or one part that plays them all, 'tib*3'"""
    one, _, k = parts.partition('*'); names = parts.split(); n = int(k) if k else len(names); tmp = len(c.ev); c.p(names[0] if not k else one, bar, text, dyn, **o); new = c.ev[tmp:]
    low = [None] * n
    for e in new:
        m = e['notes'][0]; pcs = chord(at(c, e['beat'] + 1e-4))[1] or {m % 12}; v = [m]
        for j in range(1, n):
            x = v[-1] - gap
            while x % 12 not in pcs: x -= 1
            v.append(x)
        if k: e['notes'] = sorted(v)
        else:
            for j in range(1, n):
                q = dict(e); q.update(part=names[j], notes=[v[j]], id=c.n, dyn=round(e['dyn'] - .05 * j, 3)); c.n += 1
                if 'prev' in q and low[j] is not None: q['prev'] = low[j]
                low[j] = v[j]; c.ev.append(q)
def arp(c, part, a, b, shapes, lo, hi, step=1, dyn=.5, ln=1.6, **o):
    """broken chords. shapes: strings of figures, one a bar in turn; figure 0 is the bass note, 1.. the chord notes from the bottom up, . a rest"""
    lo, hi = midi(lo), midi(hi); shapes = [shapes] if isinstance(shapes, str) else shapes; S = spans(c, a, b)
    for i, br in enumerate(range(a, b + 1)):
        sh = shapes[i % len(shapes)]
        for j, ch in enumerate(sh):
            if ch == '.': continue
            t = c.st[br - 1] + j * step; s = [q for q in S if q[0] <= t + 1e-6][-1][2]; bs, pcs, root, _ = chord(s); base = near(bs, lo + 5, lo, lo + 12); up = [x for x in range(base + 3, hi + 1) if x % 12 in pcs]; m = base if ch == '0' else up[min(int(ch, 36) - 1, len(up) - 1)]
            c.ev.append(dict(part=part, beat=round(t, 5), beats=step * ln, notes=[m], dyn=round((dyn(br) if callable(dyn) else dyn) + (.06 if j == 0 else 0), 3), marks='', id=c.n, **o)); c.n += 1
