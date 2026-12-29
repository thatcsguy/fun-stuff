# Compiles the scores (score/<cue>.py, note text) into scratch/build/<cue>.json (events in beats) and score/midi/<cue>.mid. Grown from tempo/music/tools/compile.py.
#   python -B tools/compile.py [cue ...]
import os, sys, re, json, struct, importlib
from paths import ROOT, BUILD
PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
ORDER = ['title', 'start', 'midway', 'love', 'funhouse', 'bigtop', 'ghost', 'coaster', 'caught', 'best']
def midi(s):
    r = re.fullmatch(r'([A-G])(#|b)?(-?\d)', s)
    if not r: raise ValueError('bad note ' + s)
    return PC[r[1]] + {'#': 1, 'b': -1, None: 0}[r[2]] + 12 * (int(r[3]) + 1)
def points(d):
    if isinstance(d, (int, float)): return [[0, d], [1, d]]
    if isinstance(d, str): p = [float(v) for v in d.split('>')]; return [[i / max(1, len(p) - 1), v] for i, v in enumerate(p)] if len(p) > 1 else [[0, p[0]], [1, p[0]]]
    return d if isinstance(d[0], (list, tuple)) else [[i / (len(d) - 1), v] for i, v in enumerate(d)]
def interp(P, u):
    for (a, x), (b, y) in zip(P, P[1:]):
        if u <= b: return x + (y - x) * (u - a) / max(1e-9, b - a)
    return P[-1][1]
NOTE = re.compile(r"(\[[^\]]+\]|r|[A-G][#b]?-?\d)(?::([\d./]+))?([!'=^_~+o%]*)(?:@([\d.>]+))?([!'=^_~+o%]*)")
class Cue:
    def __init__(s, name, bpm, bars, bpb=4, **k):
        """bpm counts the beats of the notes; bpb: beats in a bar, one number or one per bar; s.st[i] is the beat on which bar i + 1 begins"""
        s.name, s.bpm, s.bars, s.meta, s.ev, s.n, s.ch, s.lead = name, bpm, bars, k, [], 0, {}, {}; s.len = [bpb] * bars if isinstance(bpb, (int, float)) else list(bpb); assert len(s.len) == bars; s.st = [0]
        for q in s.len: s.st.append(s.st[-1] + q)
    def p(s, part, bar, text, dyn=.6, at=0, tr=0, **o):
        """text: 'C5:1 [A4,C5]:.5@.7! r:1 |' = note, beats, dynamic (absolute), marks. dyn: a number or a curve 'a>b>c' over the whole phrase. bar counts from 1.
        marks: ! accent  ' staccato  = legato  ^ scooped into  _ falls off  ~ shake  + mute closed  o mute opens  % growl"""
        b = s.st[int(bar) - 1] + at; b0 = b; ld = 1.; new = []; prev = None
        for tok in text.split():
            if tok == '|':
                if min(abs(b - v) for v in s.st) > 1e-3: raise ValueError(f'{s.name} {part} bar {bar}: bar line at beat {b - b0:g} in "{text[:90]}"')
                continue
            r = NOTE.fullmatch(tok)
            if not r: raise ValueError(f'{s.name} {part} bar {bar}: token {tok}')
            n, d, m1, dy, mk = r.groups(); mk += m1
            if d: ld = eval(d) if '/' in d else float(d)
            if n != 'r':
                e = dict(part=part, beat=round(b, 5), beats=round(ld, 5), abs=float(dy) if dy else None, marks=mk, id=s.n, notes=sorted(midi(v) + tr for v in n.strip('[]').split(',')), **o); s.n += 1
                if prev is not None: e['prev'] = prev; new[-1]['next'] = 1
                prev = e['notes'][-1]; new.append(e)
            else: prev = None
            b += ld
        P = points(dyn); L = max(1e-6, b - b0)
        for e in new:
            v = e.pop('abs'); v = interp(P, (e['beat'] - b0) / L) if v is None else v; e['dyn'] = round(min(1, v + (.12 if '!' in e['marks'] else 0)), 3)
        s.ev += new; return s
    def tune(s, parts, bar, text, dyn=.7, **o):
        """the same line in several parts: 'tpt cl:12 tbn:-12*.8' (transposition in semitones, *dynamic)"""
        for q in parts.split():
            r = re.fullmatch(r'(\w+)(?::(-?\d+))?(?:\*([\d.]+))?', q); k = float(r[3] or 1); P = [[u, v * k] for u, v in points(dyn)]; s.p(r[1], bar, text, P, **{**o, 'tr': o.get('tr', 0) + int(r[2] or 0)})
        return s
    def grid(s, bar, bars, step, rows, dyn=.6, every=1, swell=None):
        """drums: rows = {'sn': 'x.o.X.o.'}; X accent, x normal, o soft, g ghost, r a roll as long as the r's go on. The pattern is repeated for `bars` bars (it may be longer than one bar)"""
        for part, pat in rows.items():
            pat = pat.replace(' ', '').replace('|', ''); a, z = s.st[bar - 1], s.st[bar - 1 + bars]; n = round((z - a) / step); i = 0
            while i < n:
                c = pat[i % len(pat)]; k = 1; b = a + i * step; w = dyn if swell is None else dyn + swell * i / n
                if c == 'r':
                    while i + k < n and pat[(i + k) % len(pat)] == 'r' and (i + k) % len(pat): k += 1
                v = {'X': w + .14, 'x': w, 'o': w - .16, 'g': w - .28, 'r': w - .06}.get(c)
                if v is not None: s.ev.append(dict(part=part, beat=round(b, 5), beats=round(step * k, 5), dyn=round(max(.05, min(1, v)), 3), marks='r' if c == 'r' else '', id=s.n, notes=[])); s.n += 1
                i += k
        return s
    def hit(s, part, bar, at=0, dyn=.8, beats=1, **o): s.ev.append(dict(part=part, beat=round(s.st[bar - 1] + at, 5), beats=beats, dyn=dyn, marks='', id=s.n, notes=[], **o)); s.n += 1; return s
    def gliss(s, part, bar, at, beats, a, b, dyn=.7, **o):
        s.ev.append(dict(part=part, beat=round(s.st[bar - 1] + at, 5), beats=beats, dyn=dyn, marks='', id=s.n, notes=[midi(b)], start=midi(a), **o)); s.n += 1; return s
CUES = {}
def cue(*a, **k): c = Cue(*a, **k); CUES[c.name] = c; return c
def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))
GM = dict(pno=3, bjo=105, uke=24, tpt=56, mtp=59, tbn=57, mtb=57, tba=58, cl=71, cl2=71, bcl=71, fl=73, picc=72, ob=68, bn=70, hn=60, vln1=48, vln2=48, vla=48, vc=42, cb=32, harp=46, cel=8, mbox=10, org=19, cal=82, tib=16, thr=85, xyl=13, vib=11, glk=9, slw=78, timp=47)
DR = dict(bd=36, sn=38, br=40, rim=37, hh=42, chk=49, crash=49, spl=55, wb=76, wbl=77, tmb=77, wsh=73, cow=56, tomh=48, toml=45, tri=81, whip=39, clack=75, cym=59)
def smf(c):
    trk = [b'\x00\xff\x51\x03' + struct.pack('>I', int(6e7 / c.bpm))[1:] + b'\x00\xff\x2f\x00']
    for i, nm in enumerate(sorted({e['part'] for e in c.ev})):
        ch = 9 if nm not in GM else [x for x in range(16) if x != 9][i % 15]; m = []
        for e in c.ev:
            if e['part'] != nm: continue
            for k in e['notes'] or [DR.get(nm, 55)]: m += [(round(e['beat'] * 480), 1, k, int(20 + 105 * min(1, e['dyn']))), (round((e['beat'] + e['beats']) * 480) - 1, 0, k, 0)]
        m.sort(); o = b'\x00\xff\x03' + vlq(len(nm)) + nm.encode() + b'\x00' + bytes([0xC0 | ch, GM.get(nm, 0)]); t = 0
        for tm, on, k, v in m: o += vlq(max(0, tm - t)) + bytes([(0x90 if on else 0x80) | ch, k, v]); t = max(t, tm)
        trk.append(o + b'\x00\xff\x2f\x00')
    return b'MThd' + struct.pack('>IHHH', 6, 1, len(trk), 480) + b''.join(b'MTrk' + struct.pack('>I', len(t)) + t for t in trk)
def build(names=None):
    C = sys.modules['compile'].CUES; mid = os.path.join(ROOT, 'score', 'midi'); os.makedirs(mid, exist_ok=True)
    for n in names or ORDER:
        if not os.path.exists(os.path.join(ROOT, 'score', n + '.py')): print('no score', n); continue
        importlib.import_module(n); c = C[n]; tot = c.st[-1]
        for e in c.ev:
            if not c.meta.get('once') and e['beat'] >= tot: raise ValueError(f"{n}: {e['part']} starts past the end")
        json.dump(dict(name=n, bpm=c.bpm, bars=c.bars, starts=c.st, chords=c.ch, lead=c.lead, **c.meta, events=c.ev), open(os.path.join(BUILD, n + '.json'), 'w'), separators=(',', ':')); open(os.path.join(mid, n + '.mid'), 'wb').write(smf(c))
    return C
if __name__ == '__main__':
    sys.modules['compile'] = sys.modules['__main__']; C = build(sys.argv[1:])
    for n, c in C.items(): print(f"{n}: {len(c.ev)} events, {c.bars} bars, {c.st[-1] * 60 / c.bpm:.2f} s, parts {' '.join(sorted({e['part'] for e in c.ev}))}")
