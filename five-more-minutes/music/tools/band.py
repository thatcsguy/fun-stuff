# The band: turns a compiled cue (scratch/build/<cue>.json) into one mono track per player, places the players in a small room, and adds them up.
# Sampled winds, brass, strings and drums come from VSCO 2 CE through hatchling/music/tools/library.json; everything else is calculated in synth.py.
# The sampler is that of tempo/music/tools/orch.py, with what a jazz band needs added: mutes and plungers, scoops, falls, shakes, growls, terminal vibrato, and a circle of time instead of a line.
import os, json, re, zlib
from paths import LIB, LIBRARY
import numpy as np, soundfile as sf
from functools import lru_cache
from fractions import Fraction
from scipy.signal import resample_poly, butter, sosfilt, lfilter, fftconvolve
from scipy.ndimage import uniform_filter1d
import synth
from synth import SR, res, bp, lp, hp

@lru_cache(None)
def library():
    lib = {}
    for o in json.load(open(LIBRARY)):
        if o.get('skip'): continue
        k = o['key']
        if k == 'harp.hit': o['midi'] -= 12
        if k.startswith('timp'): f = ([89.7, 121.8, 142.5, 168.9, 191.4] if k == 'timp.hit' else [92.5, 126.0, 140.5, 166.0, 191.0])[int(o['file'].split('/Timpani')[-1][0]) - 1]; o['midi'] = 69 + 12 * np.log2(f / 440); o['cents'] = 0
        c, t, sure = o.get('cents', 0), o.get('tune', 0), o.get('tconf', 0)
        if abs(t) > 85 and abs(c - t) < 15 and sure > 5: t = c
        o['pitch'] = o.get('midi', 60) + (t / 100 if sure > 1.2 else 0); r = re.search(r'_v(\d)', o['file']); o['v'] = int(r[1]) if r else 1; lib.setdefault(k, []).append(o)
    return lib
@lru_cache(500)
def raw(file): return sf.read(os.path.join(LIB, file), dtype='float32', always_2d=True)[0]
@lru_cache(None)
def zones(key):
    z = {}
    for o in library()[key]: z.setdefault(round(o.get('midi', 0), 2), {}).setdefault(o['v'], []).append(o)
    return z
def pick(key, m, alt, rr):
    """the layers, soft to loud, of the nearest recorded note (alt: the next nearest, for a second player)"""
    z = zones(key); ps = sorted(z, key=lambda p: abs(p - m + (.01 if p > m else 0))); p = ps[min(alt, len(ps) - 1)]
    if abs(p - m) > 5.5: p = ps[0]
    return [z[p][v][rr % len(z[p][v])] for v in sorted(z[p])]
@lru_cache(4000)
def pitched(file, on, cents, take):
    x = raw(file)[on:on + take].mean(1); f = Fraction((SR / 44100) / 2 ** (cents / 1200)).limit_denominator(700); return resample_poly(x, f.numerator, f.denominator).astype('f4')
def extend(x, a, b, need):
    """repeat x[a:b] with long crossfades, phases lined up, until it is long enough"""
    if len(x) >= need and b >= need: return x[:need]
    x = x[:b]; L = b - a; xf = int(min(.45 * SR, L * .3)); out = [x[:-xf]]; tail = x[-xf:]; n = len(x) - xf; k = 0; g = np.linspace(0, 1, xf).astype('f4')
    while n < need:
        k += 1; st = a + int((k * .381966 % 1) * L * .25); w = int(.012 * SR); s = x[max(0, st - w):st + w + 2048]
        if len(s) >= 2048 + w: st = max(0, st - w) + int(np.argmax(np.correlate(s, tail[:2048], 'valid')))
        seg = x[st:]; out += [tail * (1 - g) + seg[:xf] * g, seg[xf:-xf]]; tail = seg[-xf:]; n += len(seg) - xf
    out.append(tail); return np.concatenate(out)[:need]
def rise(y, win=.4):
    """seconds until a note speaks (half its early peak), so that notes are placed by ear and not by file start"""
    m = np.abs(y[:int(win * SR)]); m = m[:len(m) // 96 * 96].reshape(-1, 96).max(1); m = np.convolve(m, np.ones(5) / 5, 'same'); return int(np.argmax(m >= .5 * m.max())) * 96 / SR
def level(y, w=.045):
    """the loudest 45 ms, by which every note of every instrument is brought to its written dynamic"""
    k = int(w * SR); z = hp(y[:SR], 140, 1) ** 2; z = np.pad(z, (0, max(0, k - len(z)))); return float(np.sqrt(uniform_filter1d(z.astype(float), k, mode='constant').max())) + 1e-9
def warp(x, semis):
    """play x at a speed that changes: semis is the pitch shift in semitones for every output sample (cubic interpolation)"""
    pos = np.cumsum(2 ** (np.asarray(semis) / 12)); pos -= pos[0]; pos = pos[pos < len(x) - 3]; i = pos.astype(int); f = (pos - i).astype('f4'); a, b, c, d = x[np.maximum(i - 1, 0)], x[i], x[i + 1], x[i + 2]
    return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))

REL = dict(vln=.22, vla=.22, vc=.25, cb=.25, hn=.14, tpt=.09, tbn=.10, tba=.10, fl=.10, ob=.08, cl=.09, bn=.08, picc=.09, timp=.4)
VIB = dict(tpt=(.17, 5.6), tbn=(.15, 5.3), cl=(.11, 5.9), fl=(.10, 5.4), hn=(.06, 5), bn=(.08, 5.2), ob=(.05, 5.4), tba=(.05, 5))      # semitones, Hz: starts when a note has been held a while
FAM = dict(mtp='tpt', mtb='tbn', cl2='cl', bcl='cl', tpt2='tpt', tbn2='tbn', vln1='vln', vln2='vln', vcp='vc', cbp='cb', vlp='vln', vap='vc', hn2='hn', eup='tbn', fl2='fl', croon='vc')
PIZZ = {'vcp', 'cbp', 'vlp', 'vap'}; LAYERS = dict(vln1=3, vln2=3, vla=2, vc=2, croon=1, vlp=2, vap=2, vcp=1)
def plunger(x, amt):
    """a rubber plunger over the bell: amt 0 closed .. 1 open, one value for each sample"""
    c = 1.25 * res(x, 620, 1.6) + 1.0 * res(x, 1350, 2.6) + .30 * res(x, 2300, 3); c = lp(c, 3200); o = .72 * x + .8 * res(x, 1150, 1.6) + .5 * res(x, 1900, 2); return c * (1 - amt) * 1.1 + o * amt
def straight(x):
    """a metal straight mute: no bottom, a nasal peak"""
    y = hp(x, 480, 1); return .35 * y + 1.1 * res(y, 1500, 1.5) + .75 * res(y, 2500, 2.2) + .3 * hp(y, 3800, 1)
def sampled(part, m, dur, dyn, r, ev, rr, tl=0):
    fam = FAM.get(part, part); mk = ev.get('marks', ''); tr = 12 if part == 'bcl' else 0; tied = bool(ev.get('next')) and "'" not in mk; prev = ev.get('prev'); bow = fam in ('vln', 'vla', 'vc', 'cb')
    if part in PIZZ or ev.get('art') == 'pizz':
        ls = pick(f'{fam}.pizz', m, tl, rr); o = ls[int(round(np.clip((dyn - .25) / .5, 0, 1) * (len(ls) - 1)))]; x = pitched(o['file'], o['on'], int(round((m - o['pitch']) * 100 + r.normal(0, 2)) // 2 * 2), 44100 * 3).copy(); x = synth.release(x, max(dur * 1.15, .16), .10); return x, rise(x, .15)
    short = dur < .23 or "'" in mk and dur < .5; art = ev.get('art') or (('spic' if bow else 'stac') if short else 'sus')
    if f'{fam}.{art}' not in library(): art = 'sus'
    gate = dur * (.55 if "'" in mk else 1.0 if tied or '=' in mk else .90); gate = max(gate, .055); rel = REL[fam] * (.6 if short else 1)
    if art in ('spic', 'stac'):
        ls = pick(f'{fam}.{art}', m + tr, tl if bow else 0, rr); o = ls[int(round(np.clip((dyn - .3) / .5, 0, 1) * (len(ls) - 1)))]; x = pitched(o['file'], o['on'], int(round((m - o['pitch']) * 100 + r.normal(0, 3)) // 3 * 3), 44100 * 2).copy(); w = rise(x)
        k = max(0, int((w - .022) * SR)); x = synth.fadein(x[k:], .004); w = min(w, .022); x = synth.release(x, gate + w, max(rel, .035)); held = len(x)
    else:
        ls = pick(f'{fam}.{art}', m + tr, tl if bow else 0, rr); n = int((gate + rel * 3.2 + .12) * SR); pos = np.clip((dyn - .30) / .45, 0, 1) * (len(ls) - 1); x = np.zeros(n, 'f4'); slur = prev is not None and not bow; atk = ev.get('atk', .10 if fam == 'vln' else .09 if bow else .022 if slur else .03)
        for i, o in enumerate(ls):
            g = np.clip(1 - abs(pos - i), 0, 1)
            if g <= 0: continue
            sh = int(round((m - o['pitch']) * 100 + r.normal(0, 3 if bow else 1.5)) // 2 * 2); q = 2 ** (sh / 1200); skip = max(0, o['attack'] - atk) * .85; on = o['on'] + int(skip * 44100); take = int((n / SR + .2) * q * 44100) + 2000; avail = o['end'] - on
            if avail >= take: y = pitched(o['file'], on, sh, take)[:n]
            else: y = pitched(o['file'], on, sh, max(avail, 22050)); la = int(min((o['attack'] - skip + .35) / q * SR, len(y) * .4)); y = extend(y, la, len(y) - int(.02 * SR), n)
            y = np.pad(y, (0, max(0, n - len(y)))); x += y * np.float32(np.sin(g * np.pi / 2) / o['rms'])
        x = synth.fadein(x, atk); w = min(rise(x), .16)
        if not bow and dur > .3: t = np.arange(n) / SR; d = np.interp(t, [0, .05, .16, max(.17, gate * .55), max(.2, gate)], [1.12, 1.12, .92, 1.0, .86]); x = x * d.astype('f4')     # the front of the note leans, then it breathes
        x = synth.release(x, gate + w * .7, rel)
    # what the lips and the slide do
    n = len(x); t = np.arange(n) / SR; s = np.zeros(n); bent = False
    if '^' in mk: a = 3.0 if fam == 'tbn' else 1.6; g = min(.17 if fam == 'tbn' else .11, dur * .5); u = np.clip(t / g, 0, 1); s -= a * (1 - u * u * (3 - 2 * u)); bent = True
    elif prev is not None and not short and 0 < abs(prev - m) <= 9: a = np.clip(prev - m, -4, 4) * dict(tbn=.55, vc=.75, vln=.45, vla=.4, tpt=.25, cl=.3).get(fam, .15); g = dict(vc=.12, vln=.09, vla=.08, tbn=.08).get(fam, .035); g = min(g * (1.5 if part == 'croon' else 1), dur * .4); u = np.clip(t / g, 0, 1); s += a * (1 - u * u * (3 - 2 * u)); bent = True
    if '_' in mk: g = min(.22, dur * .55); k = max(0, gate - g * .6); u = np.clip((t - k) / g, 0, 1); s -= 5.0 * u ** 1.6; bent = True
    if '~' in mk: s += .55 * np.sin(2 * np.pi * 6.6 * t) * np.clip((t - .06) / .1, 0, 1); bent = True
    elif fam in VIB and dur > .34: d, f = VIB[fam]; s += d * np.sin(2 * np.pi * (f + r.uniform(-.3, .3)) * t + r.uniform(0, 6)) * np.clip((t - .16) / .22, 0, 1); bent = True
    if '%' in mk: f = 27 + r.uniform(-2, 2); q = np.sin(2 * np.pi * f * t + 1.5 * np.sin(2 * np.pi * 3.1 * t)); s += .16 * q; bent = True
    if bent: x = np.pad(x, (0, int(.03 * SR))); x = warp(x, np.pad(s, (0, len(x) - n)))
    if '%' in mk: q = q[:len(x)]; x = x[:len(q)]; x = x / (np.abs(x).max() + 1e-9); x = np.tanh(2.2 * x * (1 + .55 * q)) * .5
    if part == 'mtb' or (part == 'mtp' and ('+' in mk or 'o' in mk)):
        t = np.arange(len(x)) / SR; a = .08 if '+' in mk and 'o' not in mk else np.interp(t, [0, w + .03, w + min(.17, dur * .55), max(gate, w + .2)], [.0, .04, 1, .75]) if 'o' in mk else .45; x = plunger(x, a)
    elif part == 'mtp': x = straight(x)
    return x, w
PERC = {   # sampled drums: (loudest first: from which dynamic, takes, semitones)
 'bd': [(.72, ['bdrum_f_1', 'bdrum_f_2'], 4), (.45, ['bdrum_mp_1', 'bdrum_mp_2'], 4), (0, ['bdrum_pp_1', 'bdrum_pp_2'], 4)], 'bdb': [(.6, ['bdrum_ff_1', 'bdrum_fff_1', 'bdrum_fff_2'], 0), (0, ['bdrum_f_1', 'bdrum_f_2'], 0)],
 'tomh': [(.7, ['tenorH_ff_1', 'tenorH_ff_2', 'tenorH_ff_3', 'tenorH_ff_4'], -4), (.45, ['tenorH_f_1', 'tenorH_f_2', 'tenorH_f_3'], -4), (0, ['tenorH_mp_1', 'tenorH_mp_2'], -4)],
 'toml': [(.7, ['tenor_ff_1', 'tenor_ff_2', 'tenor_ff_3'], -8), (.45, ['tenor_mf_1', 'tenor_mf_2', 'tenor_mf_3', 'tenor_mf_4'], -8), (0, ['tenor_pp_1', 'tenor_pp_2', 'tenor_pp_3'], -8)],
 'tomf': [(.6, ['tenor_ff_1', 'tenor_ff_2', 'tenor_ff_3'], -13), (0, ['tenor_mf_1', 'tenor_mf_2', 'tenor_mf_3'], -13)],
 'crash': [(.75, ['crash_hit_fff_loose', 'crash_hit_fff_loose_2'], 1), (0, ['crash_hit_ff_loose'], 1)], 'cym': [(.6, ['cymbal-crash1_ff_rr1', 'cymbal-crash1_ff_rr2'], 0), (0, ['cymbal-crash1_mf_rr1', 'cymbal-crash1_mf_rr2'], 0)],
 'swell': [(0, ['susCymb1-cresc-Median_v1'], 0)], 'swells': [(0, ['susCymb1-cresc-Short_v1'], 0)], 'tri': [(0, ['Triangle6-Hit_v2_rr1', 'Triangle6-Hit_v2_rr2'], 0)], 'gong': [(0, ['gong_hit_mp'], 0)], 'chimes': [(0, ['windchimes_slowDesc1'], 0)], 'btree': [(0, ['BellTree_Stroke1_v1'], 0)]}
CUT = dict(bd=.35, bdb=.9, tomh=.45, toml=.6, tomf=.8, crash=1.9, cym=1.5, tri=1.2, gong=3)
@lru_cache(400)
def drum(name, take, soft): o = {k[5:]: v[0] for k, v in library().items() if k.startswith('perc.')}[name]; return pitched(o['file'], o['on'], take, int(44100 * soft))
def percussion(part, dyn, r, rr, dur, roll):
    if part in synth.KIT: return synth.KIT[part](dyn, r, dur, roll)
    for lim, names, tune in PERC[part]:
        if dyn >= lim: break
    x = drum(names[rr % len(names)], int(tune * 100 + r.integers(-1, 2) * 12), 6).copy()
    if part in ('swell', 'swells'): e = np.convolve(np.abs(x), np.ones(4800) / 4800, 'same'); w = int(np.argmax(e)); x = x[:w + int(.5 * SR)]; k = len(x) - w; x[w:] *= np.exp(-np.arange(k) / SR / .13); return x, w / SR
    c = CUT.get(part, 2.); x = x[:int(c * 2 * SR)]; t = np.arange(len(x)) / SR; x *= np.where(t < c * .4, 1, np.exp(-(t - c * .4) / (c * .28))); a = np.abs(x[:4800]); return x, int(np.argmax(a >= .6 * a.max())) / SR

# ---------------------------------------------------------------- the stage: where a player stands (-1 left .. 1 right), level dB, how much of the room, low cut, high cut
STAGE = {
 'pno': (-.32, -1, .7, 60, 11000), 'bjo': (.38, -1, .6, 170, 9500), 'uke': (.15, -2, .9, 130, 9000), 'tpt': (.12, 0, 1.0, 160, 11000), 'tpt2': (.22, -3, 1.0, 160, 10000), 'mtp': (.12, 0, .8, 300, 10000), 'tbn': (.30, -1, 1.0, 80, 9500), 'tbn2': (.42, -4, 1.0, 80, 9000), 'mtb': (.28, 0, .8, 160, 9000), 'eup': (.2, -2, 1.1, 80, 6500), 'tba': (.05, 0, .7, 45, 7000),
 'cl': (-.18, 0, 1.0, 140, 12000), 'cl2': (-.30, -2, 1.0, 130, 11000), 'bcl': (-.22, 0, .8, 60, 9000), 'fl': (-.10, -1, 1.1, 220, 12000), 'fl2': (-.2, -3, 1.1, 220, 12000), 'picc': (-.08, -4, 1.1, 400, 13000), 'ob': (.08, -2, 1.0, 200, 11000), 'bn': (.16, 0, .9, 70, 9500), 'hn': (-.4, -2, 1.4, 90, 8000), 'hn2': (-.45, -3, 1.4, 90, 8000),
 'vln1': (-.42, 0, 1.3, 180, 12000), 'vln2': (-.25, -2, 1.3, 180, 11000), 'vla': (.22, -2, 1.3, 120, 10000), 'vc': (.40, -1, 1.2, 65, 9500), 'croon': (.0, 1, 1.1, 75, 9500), 'cb': (.12, 0, .7, 38, 6000), 'cbp': (.08, -3.5, .55, 42, 6500), 'vcp': (.34, -1, .9, 60, 9000), 'vlp': (-.4, -1, 1.0, 180, 11000), 'vap': (.2, -2, 1.0, 120, 10000),
 'harp': (-.45, -2, 1.3, 60, 12000), 'cel': (-.2, -4, 1.3, 200, 13000), 'mbox': (.0, 0, 1.2, 250, 13000), 'org': (.0, -3, 1.2, 80, 9500), 'cal': (-.12, -1, 1.0, 180, 9500), 'tib': (.0, -2, 1.5, 80, 8500), 'thr': (.1, 0, 1.4, 200, 8000), 'xyl': (.3, -2, .9, 250, 13000), 'vib': (-.3, -1, 1.2, 160, 11000), 'glk': (-.15, -6, 1.2, 500, 14000), 'slw': (.05, -2, 1.0, 300, 10000), 'timp': (.0, -1, 1.2, 40, 8000),
 'bd': (0, 3, .6, 45, 5500), 'bdb': (0, 2, .9, 38, 6000), 'sn': (-.10, 1, .7, 130, 11000), 'br': (-.1, 1, .8, 200, 9500), 'rim': (-.1, 1, .7, 200, 10000), 'hh': (-.22, -3, .5, 1500, 13000), 'hho': (-.22, -3, .5, 1000, 12500), 'ride': (.25, -3, .7, 900, 12500), 'chk': (.2, -2, .8, 300, 12000), 'spl': (.24, -2, .9, 400, 12500), 'crash': (-.3, -1, 1.0, 180, 12500), 'cym': (.3, -1, 1.0, 250, 12500), 'swell': (0, -12, 1.1, 250, 12000), 'swells': (0, -10, 1.1, 250, 12000),
 'wb': (-.24, 3, .8, 250, 12000), 'wbl': (-.24, 3, .8, 200, 12000), 'clv': (.2, -1, .9, 400, 12000), 'wsh': (.26, 0, .5, 500, 10500), 'wtap': (.26, 0, .5, 300, 11000), 'cow': (.2, -3, .7, 250, 11000), 'whip': (.1, 0, 1.0, 300, 12000), 'clack': (0, 1, .8, 200, 11000), 'tomh': (.18, 0, .9, 80, 8000), 'toml': (.05, 1, .9, 60, 8000), 'tomf': (-.1, 2, .9, 45, 7000), 'tri': (.3, -6, 1.2, 1500, 14000), 'gong': (0, -4, 1.2, 50, 8000), 'chimes': (.3, -12, 1.2, 800, 13000), 'btree': (.3, -12, 1.2, 800, 13000), **{f'tb{i}': (-.1 + .05 * i, 3, .9, 180, 11000) for i in range(5)}}
FEEL = dict(cl=(.006, .007), tpt=(.004, .007), mtp=(.006, .007), tbn=(.010, .009), mtb=(.010, .009), tba=(-.004, .005), cbp=(-.004, .005), pno=(.0, .005), bjo=(.0, .004), croon=(.012, .009), thr=(.008, .008), org=(0, .003), cal=(0, .003), mbox=(0, .002))        # how late a player sits on the beat, and how much he varies, seconds
RANGE_DB = 24
def seed(*a): return zlib.crc32(repr(a).encode())
def amp(d): return 10 ** ((d - 1) * RANGE_DB / 20)
def smooth_walk(name, cue, beats): r = np.random.default_rng(seed('walk', name, cue)); k = max(4, int(beats / 6)); v = np.clip(r.normal(0, 1, k), -1.6, 1.6); v = np.append(v, v[0]); return lambda b: float(np.interp(b % beats, np.linspace(0, beats, k + 1), v))
def render_part(cue, part, events, N, T, beats, loop=True):
    """-> mono track of N samples; what rings on past the end comes back at the start when the cue is a loop"""
    y = np.zeros(N, 'f4'); late, var = FEEL.get(part, (.002, .005)); walk = smooth_walk(part, cue, beats)
    def put(x, t):
        i = int(round(t * SR))
        if loop:
            i %= N
            while len(x): k = min(len(x), N - i); y[i:i + k] += x[:k]; x = x[k:]; i = 0
        else:
            if i < 0: x = x[-i:]; i = 0
            k = min(len(x), N - i)
            if k > 0: y[i:i + k] += x[:k]
    for ev in events:
        r = np.random.default_rng(seed(cue, part, ev['id'])); t0 = T(ev['beat']); dur = T(ev['beat'] + ev['beats']) - t0; rr = ev['id']; dyn = float(np.clip(ev['dyn'] + r.normal(0, .022), .05, 1)); t0 += (late + .45 * var * walk(ev['beat']) + r.normal(0, var * .55)) * ev.get('loose', 1)
        if not ev['notes']:
            if part in ('glk',): continue
            x, w = percussion(part, dyn, r, rr, dur, 'r' in ev['marks']); x = x / level(x, .02) * .1 * amp(dyn); put(x.astype('f4'), t0 - w); continue
        ns = ev['notes']; roll = ev.get('roll', {'bjo': .0045, 'uke': .011, 'harp': .02, 'pno': .0025}.get(part, 0)); order = ns[::-1] if ev.get('up') else ns
        for j, m in enumerate(order):
            g = len(ns) ** -.45
            if part in synth.VOICES: x, w = synth.VOICES[part](m, dur * (.5 if "'" in ev['marks'] else 1 if ev.get('next') or '=' in ev['marks'] else .93), dyn, r, prev=ev.get('prev'), tied=bool(ev.get('next')), start=ev.get('start'))
            elif part in ('harp', 'glk', 'timp'):
                k = {'harp': 'harp.hit', 'glk': 'glock.hit', 'timp': 'timp.hit'}[part]; ls = pick(k, m, 0, rr); o = ls[int(round(np.clip((dyn - .25) / .55, 0, 1) * (len(ls) - 1)))]; x = pitched(o['file'], o['on'], int(round((m - o['pitch']) * 100)), 44100 * 4).copy(); w = rise(x, .1)
                x = synth.release(x, max(dur, .5 if part == 'harp' else .8), .35 if part != 'timp' else .2)
            else:
                L = LAYERS.get(part, 1)
                for l in range(L):
                    x, w = sampled(part, m, dur, dyn, r, ev, rr + l, l); x = x / level(x) * .1 * amp(dyn) * g * L ** -.6; put(x.astype('f4'), t0 - w + (r.normal(0, .008) if l else 0) + j * roll)
                continue
            put((x / level(x) * .1 * amp(dyn) * g).astype('f4'), t0 - w + j * roll)
    return y
@lru_cache(None)
def body(kind):
    """the wooden box of the piano, the skin of the banjo: a very short answer of the instrument itself"""
    r = np.random.default_rng(11 if kind == 'pno' else 12); t = np.arange(int(.12 * SR)) / SR; h = np.zeros(len(t)); lo, hi, n, d = (95, 3200, 60, .030) if kind == 'pno' else (260, 4200, 34, .012)
    for f in np.exp(r.uniform(np.log(lo), np.log(hi), n)): h += r.normal() * np.exp(-t / (d * (400 / f) ** .3)) * np.sin(2 * np.pi * f * t)
    return h / np.sqrt((h ** 2).sum())
def place(part, y):
    """-> dry stereo, send to the room"""
    pan, g, send, lo, hi = STAGE[part]
    if part in ('pno', 'bjo'): y = y + .45 * fftconvolve(y, body(part))[:len(y)]
    y = hp(lp(y, hi, 1), lo, 2) * 10 ** (g / 20); a = (np.clip(pan, -1, 1) * .8 + 1) * np.pi / 4; return np.stack([y * np.cos(a), y * np.sin(a)], 1).astype('f4') * 1.414, (y * send).astype('f4')
@lru_cache(None)
def room(rt, size, seed_=3):
    """a dance hall: some early reflections from side walls and ceiling, then a short warm tail"""
    r = np.random.default_rng(seed_); n = int((rt * 1.5 + .1) * SR); t = np.arange(n) / SR; out = np.zeros((n, 2)); w = r.standard_normal((n, 2)); c = r.standard_normal(n)
    for lo, hi, k, g in ((90, 250, .95, .5), (250, 600, 1.05, .9), (600, 1400, 1.0, 1), (1400, 3000, .85, .9), (3000, 6000, .6, .6), (6000, 11000, .38, .3)):
        for s in range(2): out[:, s] += bp(w[:, s] * .85 + c * .5, lo, hi, 2) * g * 10 ** (-3 * t / (rt * k))
    out *= (np.clip((t - .008 * size) / (.03 * size), 0, 1) ** 1.2)[:, None]; out /= np.sqrt((out ** 2).sum(0)); e = np.zeros((n, 2))
    for i in range(14):
        at = size * (.005 + .045 * (i / 13) ** 1.3 + r.uniform(0, .002)); p = r.uniform(-1, 1); k = int(at * SR); h = np.exp(-np.arange(30) / (2.5 + i * .7)); h /= h.sum(); e[k:k + 30, 0] += h * (1 - .7 * p) * .8 ** i * r.choice([1, -1]); e[k:k + 30, 1] += h * (1 + .7 * p) * .8 ** i * r.choice([1, -1])
    return out * .8 + e * 1.1
def around(x, h, loop=True):
    """convolution on a circle"""
    N = len(x)
    if not loop: return np.stack([fftconvolve(x, h[:, k])[:N] for k in (0, 1)], 1)
    from scipy.fft import rfft, irfft
    H = np.zeros((N, 2)); H[:min(N, len(h))] = h[:N]; X = rfft(x); return np.stack([irfft(X * rfft(H[:, k]), N) for k in (0, 1)], 1)
