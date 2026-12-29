# The effects table: every sound effect of the game, made from the instruments in synth.py and band.py and a few blocks of noise, laid end to end in one file (sfx.mp3, sfx.ogg) with sfx.json to find them.
#   python -B tools/sfx.py
import sys, os, json
from paths import SFX, IMG, WAV
import numpy as np, soundfile as sf, synth, band, master as M
from synth import SR, T, bp, lp, hp, res, wind, hz, env, fadein
from scipy.ndimage import uniform_filter1d
R = lambda k: np.random.default_rng(k)
def Z(s): return np.zeros(int(s * SR))
def add(y, x, at=0., g=1.):
    i = int(at * SR); k = min(len(x), len(y) - i)
    if k > 0: y[i:i + k] += x[:k] * g
    return y
def unit(x): return x / (np.abs(x).max() + 1e-9)
def noise(s, r): return r.standard_normal(int(s * SR))
def sweep(x, f, q=2.5):
    """a resonance that moves: f(t in 0..1) in Hz. Done in short overlapping pieces"""
    h = 480; w = np.hanning(2 * h); y = np.zeros(len(x) + 4 * h); x = np.pad(x, (0, 4 * h)); n = (len(y) - 2 * h) // h
    for i in range(n): k = i * h; pre = max(0, k - 960); y[k:k + 2 * h] += res(x[pre:k + 2 * h], float(f(min(1, i / max(1, n - 5)))), q)[k - pre:] * w
    return y[:-4 * h]
def shape(n, pts): return np.interp(np.arange(n) / SR, [p[0] for p in pts], [p[1] for p in pts])
def thud(f, d, r, click=.25): t = T(d * 6); y = np.sin(2 * np.pi * np.cumsum(f * (1 + .7 * np.exp(-t / .012))) / SR) * np.exp(-t / d); return fadein(y + click * bp(noise(d * 6, r)[:len(t)], 300, 2500, 1) * np.exp(-t / .006), .001)
def tone(f, d, r, parts=((1, 1),), a=.005, rel=.04, nz=0): n = int((d + rel * 3) * SR); f = np.full(n, float(f)) if np.isscalar(f) else np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(f)), f); return wind(f, n, r, parts, nz) * env(n, int(d * SR), a, rel)
def play(part, m, dur, dyn, r, marks='', **k): ev = dict(marks=marks, notes=[m], **k); return unit(band.sampled(part, m, dur, dyn, r, ev, int(r.integers(9)))[0].astype(float))
def V(v, m, dur, dyn, r, **k): return unit(synth.VOICES[v](m, dur, dyn, r, **k)[0].astype(float))
def P(part, dyn, r, dur=.1, roll=False): return unit(band.percussion(part, dyn, r, int(r.integers(9)), dur, roll)[0].astype(float))
def boing(f0, d, r, depth=.45, rate=17):
    """a flat spring let go: the pitch flaps, slower and smaller"""
    t = T(d); fl = np.cumsum(rate * (1 - .45 * t / d)) / SR; f = f0 * (1 + depth * np.exp(-t / (d * .4)) * np.sin(2 * np.pi * fl)) * (1 + .35 * t / d); ph = 2 * np.pi * np.cumsum(f) / SR; return fadein((np.sin(ph) + .55 * np.sin(2.76 * ph) + .3 * np.sin(5.4 * ph) + .2 * np.sin(8.9 * ph)) * np.exp(-t / (d * .32)), .001)
def horn(f, d, r):
    """a rubber bulb and a brass reed"""
    n = int((d + .1) * SR); t = np.arange(n) / SR; ff = f * (1 + .05 * np.minimum(1, t / .04) - .10 * np.clip((t - d * .7) / (d * .4), 0, 1)); y = wind(ff, n, r, [(k, 1 / k ** .35) for k in range(1, 22)]); y = res(y, 900, 2) + .8 * res(y, 1700, 3) + .4 * res(y, 3100, 3) + .12 * y; return y * env(n, int(d * SR), .012, .03) * (1 + .15 * np.sin(2 * np.pi * 34 * t))
def vowel(f, F, n, r, breath=.05): y = wind(f, n, r, [(k, 1 / k ** .9) for k in range(1, 30)], breath); return sum(g * res(y, a, q) for a, g, q in F)

S = {}
def fx(name, x, gain, vary=.03, most=3): S.setdefault(name, dict(gain=gain, vary=vary, max=most, x=[]))['x'].append(x)
for i in range(4):          # soft shoe on boards: heel and sole, one board higher than the next
    r = R(i); y = Z(.16); add(y, thud([118, 131, 124, 138][i], .020, r, .3)); add(y, bp(noise(.05, r), 500, 2800, 1) * np.exp(-T(.05) / .011), .004, .30); add(y, np.sin(2 * np.pi * [262, 291, 277, 305][i] * T(.08)) * np.exp(-T(.08) / .018), .001, .4); add(y, bp(noise(.05, r), 900, 3600, 1) * np.hanning(2400), .035, .07); fx('step', y, .34, .05, 3)
for i in range(3): r = R(10 + i); x = noise(.24, r); a, b = [(500, 1700), (600, 1500), (450, 1900)][i]; fx('lane', sweep(x, lambda u: a + (b - a) * np.sin(np.pi * u * .8), 1.6) * np.sin(np.pi * np.linspace(0, 1, len(x)) ** .7) ** 1.5, .34, .06, 2)
for i, (a, b) in enumerate(((72, 82), (74, 85))): r = R(20 + i); y = Z(.28); add(y, V('slw', b, .17, .7, r, start=a)); add(y, bp(noise(.1, r), 700, 3000, 1) * np.hanning(4800), 0, .12); fx('jump', y, .42, .04, 2)
for i in range(2): r = R(30 + i); y = Z(.26); add(y, thud(96 + 9 * i, .034, r, .4)); add(y, thud(118 + 9 * i, .028, r, .4), .026, .7); add(y, P('wbl', .5, r), .003, .22); add(y, bp(noise(.12, r), 600, 2600, 1) * np.exp(-T(.12) / .03), .01, .18); fx('land', y, .5, .05, 2)
for i in range(2):          # a ball of boy: cloth, and four soft knocks that fall in pitch
    r = R(40 + i); y = Z(.46); add(y, sweep(noise(.42, r), lambda u: 900 - 350 * u + 250 * np.sin(u * 25), 1.4) * np.sin(np.pi * np.linspace(0, 1, int(.42 * SR))) ** .7, 0, .5)
    for k, at in enumerate((.02, .12, .215, .305)): add(y, thud([205, 180, 160, 140][k] * (1 + .06 * i), .022, r, .2), at, .75); add(y, P(f'tb{3 - k}', .4, r), at, .32)
    fx('roll', y, .46, .04, 2)
for i in range(2): r = R(50 + i); y = Z(.17); add(y, synth.bar(1568 * (1 + .002 * i), ((1, 1, 1), (2.0, .14, .6), (2.76, .16, .35), (5.4, .05, .12)), .15, r)); add(y, bp(noise(.03, r), 2200, 6500, 1) * np.exp(-T(.03) / .0045), 0, .13); add(y, bp(noise(.03, r), 1500, 4500, 1) * np.exp(-T(.03) / .004), .014, .07); fx('ticket', y, .30, 0, 4)
for i in range(2):          # trip: two boards, a sole that skids, a duck of surprise
    r = R(60 + i); y = Z(.52); add(y, P('wb', .8, r), 0, .6); add(y, P('wbl', .8, r), .055, .7); add(y, thud(110, .03, r), .06, .8); n = int(.2 * SR); add(y, sweep(noise(.2, r), lambda u: 1900 - 900 * u, 5) * np.linspace(1, 0, n) ** 1.3, .05, .5); f = np.array([[330, 480, 430, 300], [360, 520, 400, 270]][i]); d = tone(f, .17, r, [(k, 1 / k ** .5) for k in range(1, 14)], .008, .03); add(y, res(d, 1050, 3) + .6 * res(d, 2300, 4), .13, 1.1); fx('stumble', unit(y), .62, .04, 2)
for i in range(2):          # everything falls off the shelf
    r = R(70 + i); y = Z(1.25); add(y, P('bdb', .8, r), 0, .9); add(y, P('chk', .9, r), .004, .6); add(y, P('cow', .9, r), .05, .4); add(y, thud(80, .06, r), 0, .7)
    at = .11
    for k in range(9): add(y, P(['wb', 'wbl', 'tb2', 'rim', 'tb4', 'cow', 'wb', 'tb0', 'wbl'][(k * (1 + i) + i) % 9], .7, r), at, .62 * .87 ** k); at += r.uniform(.045, .085)
    add(y, P('tomh', .6, r), .2, .4); add(y, boing(240 + 40 * i, .5, r), .3, .30); add(y, P('spl', .6, r), .62 + .05 * i, .16); fx('crash', unit(y), .8, .03, 1)
r = R(80); y = Z(.95); add(y, V('slw', 79, .34, .7, r, start=62), 0, .6); add(y, sweep(noise(.4, r), lambda u: 500 + 1500 * u, 1.5) * np.sin(np.pi * np.linspace(0, 1, int(.4 * SR))), 0, .5); add(y, thud(120, .05, r), .37, .9); add(y, bp(noise(.2, r), 400, 1800, 1) * np.exp(-T(.2) / .05), .37, .3); d = tone([420, 560, 330], .2, r, [(k, 1 / k ** .5) for k in range(1, 12)], .01, .05); add(y, res(d, 800, 3) + .5 * res(d, 1500, 4), .42, .8); fx('scoop', unit(y), .7, 0, 1)
r = R(90); d = .85; t = T(d); f = 330 * 2 ** (t / d * 1.5) * (1 + .05 * np.sin(2 * np.pi * 9 * t)); y = Z(1.1); add(y, wind(f, len(t), r, ((1, 1), (2, .5), (3, .35), (4, .2), (5, .12))) * (1 + .5 * np.sin(2 * np.pi * np.cumsum(7 + 9 * t) / SR)) * env(len(t), int(.75 * SR), .03, .05), 0, .7); [add(y, V('xyl', m, .1, .7, r), .62 + .07 * k, .5) for k, m in enumerate((77, 81, 84, 89))]; fx('magnet', unit(y), .56, 0, 1)
r = R(100); y = Z(1.05); add(y, bp(noise(.35, r), 500, 5000, 1) * shape(int(.35 * SR), ((0, 0), (.05, 1), (.35, 0))), 0, .16); [add(y, V('cel', m, .3, .7, r), .035 + .055 * k, .5 + .04 * k) for k, m in enumerate((72, 76, 79, 81, 84, 88, 91, 96))]; add(y, V('slw', 91, .3, .6, r, start=79), .08, .22); fx('candy', unit(y), .56, 0, 1)
r = R(110); y = Z(1.1)          # rubber: three squeaky puffs, each higher, and away
for k in range(3): f = np.array([420, 760, 620]) * 1.26 ** k; d = tone(f, .11, r, [(j, 1 / j ** .8) for j in range(1, 9)], .012, .03, .06); add(y, res(d, 1500, 2) + .5 * d, .02 + .17 * k, .55)
add(y, V('slw', 91, .5, .7, r, start=74), .5, .5); add(y, sweep(noise(.5, r), lambda u: 700 + 1600 * u, 1.5) * np.hanning(int(.5 * SR)), .5, .25); fx('balloons', unit(y), .56, 0, 1)
r = R(120); y = Z(.8); add(y, horn(311, .13, r), 0, .8); add(y, horn(233, .26, r), .17, .9); add(y, thud(150, .04, r), .46, .9); add(y, boing(330, .28, r, .3, 24), .465, .35); fx('bumper', unit(y), .6, 0, 1)
r = R(130); y = Z(1.0); add(y, thud(105, .06, r, .5), 0, 1); add(y, boing(260, .6, r, .5, 15), .012, .6); add(y, horn(262, .09, r), .03, .6); add(y, P('chk', .8, r), 0, .4); [add(y, P(p, .6, r), .2 + .07 * k, .4 * .8 ** k) for k, p in enumerate(('wbl', 'wb', 'tb1', 'wb'))]; fx('bumperhit', unit(y), .74, 0, 1)
r = R(140); y = Z(.95); [add(y, V('xyl', m, .2, .8, r), at, g) for m, at, g in ((79, 0, .6), (91, .002, .5), (84, .13, .7), (96, .132, .55))]; add(y, synth.bar(2093, ((1, 1, 1), (2.76, .3, .4), (5.4, .1, .2)), .8, r), .13, .4); add(y, P('hho', .6, r), .13, .1); fx('double', unit(y), .54, 0, 1)
r = R(150); y = Z(.65); add(y, V('slw', 60, .42, .7, r, start=77), 0, .7); [add(y, P(f'tb{k}', .5, r), .43 + (2 - k) * .06, .35) for k in (2, 1, 0)]; fx('powerdown', unit(y), .5, 0, 1)
r = R(160); y = Z(1.9); x = noise(1.0, r); add(y, sweep(x, lambda u: 350 + 2600 * u ** 2, 1.4) * np.linspace(0, 1, len(x)) ** 2.2 * np.where(np.arange(len(x)) > len(x) - 1500, np.linspace(1, 0, len(x)).clip(0, 1) * 20, 1).clip(0, 1), 0, .8); add(y, P('crash', .8, r), .93, .7); add(y, P('bdb', .85, r), .945, .8); add(y, V('xyl', 89, .2, .7, r), .95, .15); y *= shape(len(y), ((0, 1), (1.2, 1), (1.9, 0))); fx('gate', unit(y), .74, 0, 1)
r = R(170); y = Z(.75)          # the attendant's pea whistle, two blasts
for at, d in ((0, .13), (.19, .40)): n = int((d + .06) * SR); t = np.arange(n) / SR; pea = np.sin(2 * np.pi * 31 * t + 1.2 * np.sin(2 * np.pi * 5 * t)); f = 2350 * (1 + .035 * pea); add(y, (wind(f, n, r, ((1, 1), (2, .12))) + .6 * wind(f * 1.13, n, r, ((1, 1),)) + .5 * bp(noise(d + .1, r)[:n], 1800, 5000, 1)) * (.65 + .35 * pea) * env(n, int(d * SR), .01, .02), at)
fx('whistle', unit(y), .36, .03, 1)
r = R(180); y = Z(1.5); add(y, thud(90, .05, r, .6)); add(y, P('wbl', .9, r), .003, .6); t = T(.42); add(y, wind(420 * 2 ** (t / .42 * 1.75), len(t), r, ((1, 1), (2, .3), (3, .2))) * env(len(t), int(.38 * SR), .02, .02) * (.6 + .4 * np.sign(np.sin(2 * np.pi * 26 * t))), .07, .28); add(y, synth.bar(1245, ((1, 1, 1), (2.0, .5, .7), (2.76, .45, .5), (5.4, .2, .25), (8.9, .1, .12)), 1.1, r, mallet=.5), .50, .8); fx('hammer', unit(y), .62, 0, 1)
r = R(190); y = Z(.72); add(y, boing(300, .3, r, .5, 26), 0, .55); add(y, thud(130, .04, r, 1.2), .12, 1); add(y, P('whip', .7, r), .118, .35); add(y, boing(190, .45, r, .35, 13), .16, .35); fx('glove', unit(y), .64, .04, 1)
r = R(200); d = 1.0; n = int(d * SR); t = np.arange(n) / SR; f = shape(n, ((0, 250), (.12, 470), (.45, 430), (1.0, 270))) * (1 + .03 * np.sin(2 * np.pi * 6.5 * t)); y = vowel(f, ((390, 1, 4), (820, .55, 5), (2400, .12, 5)), n, r, .14) * shape(n, ((0, 0), (.03, .5), (.12, 1), (.6, .8), (1.0, 0))); y += .4 * vowel(f * 1.5, ((390, 1, 4), (820, .55, 5)), n, r, .1) * shape(n, ((0, 0), (.15, 1), (1, 0))); add(y, thud(150, .02, r), 0, 2 * np.abs(y).max() * .25); fx('ghost', unit(y), .62, .05, 2)
r = R(210); y = Z(1.0); add(y, thud(120, .05, r, .6), 0, .6); x = noise(.7, r); add(y, (bp(x, 500, 5500, 1) * shape(len(x), ((0, 0), (.02, 1), (.09, .55), (.2, .45), (.7, 0)))), .01, .3)
for k in range(24): a = .05 + .75 * r.random() ** 1.4; ff = r.uniform(500, 1700); q = T(.06); add(y, np.sin(2 * np.pi * np.cumsum(ff * (1 + q * r.uniform(4, 12))) / SR) * np.exp(-q / .013) * np.clip(q / .001, 0, 1), a, r.uniform(.12, .5) * (1 - a))
fx('splash', unit(y), .56, .05, 2)
for i in range(2): r = R(220 + i); y = Z(.16); add(y, unit(synth.clack(.7, r)[0])); fx('clack', y, .42, .03, 3)
r = R(230); d = 1.5; x = noise(d, r); n = len(x); t = np.arange(n) / SR; near = np.exp(-((t - .62) / .24) ** 2); dop = 1.35 - .6 / (1 + np.exp(-(t - .62) / .06)); y = (sweep(x, lambda u: 900 * (1.3 - .7 / (1 + np.exp(-(u * d - .62) / .08))), 1.2) * .8 + lp(noise(d, r), 260) * 2.2) * (near + .12 * np.sin(np.pi * t / d))
y = unit(y) * .8 + .25 * unit(wind(150 * dop, n, r, [(k, 1 / k ** .6) for k in range(1, 18)]) * near)
for k in range(15): a = .06 + k * .092; add(y, P('clack', .6, r), a, .5 * float(np.exp(-((a - .62) / .26) ** 2)))
fx('rush', unit(y) * shape(n, ((0, 0), (.1, 1), (1.3, 1), (1.5, 0))), .7, .04, 2)
r = R(240); y = Z(1.5); add(y, P('bdb', .95, r), 0, 1); add(y, thud(62, .12, r, .8), 0, 1); add(y, lp(noise(.7, r), 900) * np.exp(-T(.7) / .12), .002, 1.2); add(y, bp(noise(.1, r), 800, 6000, 1) * np.exp(-T(.1) / .012), 0, .5); add(y, V('slw', 67, .8, .6, r, start=91), .24, .22); fx('cannon', unit(np.tanh(1.6 * y)), .8, 0, 1)
r = R(250); d = .75; x = noise(d, r); y = lp(sweep(x, lambda u: 260 + 700 * np.sin(np.pi * u) ** 1.5, .9), 3500) * np.sin(np.pi * np.linspace(0, 1, len(x)) ** .55) ** 1.4; g = r.poisson(.0025, len(y)) * r.uniform(-1, 1, len(y)); y = unit(y) + .5 * bp(g, 1200, 7000, 1) * np.sin(np.pi * np.linspace(0, 1, len(x))); fx('hoop', unit(y), .6, .04, 2)
r = R(260); d = 1.6; n = int(d * SR); t = np.arange(n) / SR; y = np.zeros(n)          # two dozen small voices, each its own "yay", and hands
for k in range(26):
    a = r.uniform(0, .22); m = int(r.uniform(.6, 1.15) * SR); f0 = r.uniform(230, 520); u = np.arange(m) / m; f = f0 * (1 + .35 * np.sin(np.pi * u ** .6)) * (1 + .02 * np.sin(2 * np.pi * r.uniform(4, 7) * np.arange(m) / SR)); s = r.uniform(.9, 1.2); mix = np.clip(u * 2.2, 0, 1); v = vowel(f, ((330 * s, 1, 4), (2200 * s, .6, 6)), m, r, .1) * (1 - mix) + vowel(f, ((620 * s, 1, 4), (1750 * s, .8, 6), (2700 * s, .3, 6)), m, r, .1) * mix; add(y, unit(v) * np.sin(np.pi * u ** .6) ** .8, a, r.uniform(.3, 1))
c = np.zeros(n)
for k in range(75): a = r.uniform(.12, 1.45); q = T(.03); add(c, bp(noise(.03, r), 900, 4200, 1) * np.exp(-q / .004), a, r.uniform(.2, .8) * (1 - .5 * a))
fx('cheer', unit(unit(y) + .4 * unit(c)) * shape(n, ((0, .3), (.1, 1), (.9, .9), (1.6, 0))), .56, .05, 1)
r = R(270); y = Z(1.9); t = T(.55); add(y, wind(700 * 2 ** (t / .55 * 1.3) * (1 + .012 * np.sin(2 * np.pi * 22 * t)), len(t), r, ((1, 1), (2, .2)), .2) * env(len(t), int(.5 * SR), .05, .02), 0, .28); add(y, thud(85, .09, r, 1), .6, 1); add(y, bp(noise(.5, r), 300, 4000, 1) * np.exp(-T(.5) / .07), .6, .5)
for k in range(70): a = .66 + 1.1 * r.random() ** 1.3; q = T(.02); add(y, bp(noise(.02, r), 2000, 9000, 1) * np.exp(-q / .0015), a, r.uniform(.1, .5) * (1.9 - a))
fx('firework', unit(y), .6, .05, 3)
r = R(280); y = Z(.09); add(y, P('wb', .4, r), 0, .8); fx('ui', y, .32, 0, 2)
def speech(part, notes, r, tail=.1):
    y = Z(sum(d for _, d, *_ in notes) + tail); at = 0
    for m, d, mk, dy in notes:
        if m: x = play(part, m, d * .92, dy, r, mk); add(y, x, at, .5 + .6 * dy)
        at += d
    return unit(y)
fx('dad', speech('mtb', ((53, .17, 'o', .6), (50, .15, 'o', .55), (57, .30, 'o^%', .85), (52, .16, 'o', .6), (48, .34, 'o_', .7)), R(290)), .60, .02, 1); fx('dad', speech('mtb', ((55, .13, 'o', .6), (55, .13, 'o', .6), (60, .34, 'o^', .85), (None, .06, '', 0), (53, .42, 'o_%', .75)), R(291)), .60, .02, 1)
fx('mum', speech('mtp', ((69, .13, 'o', .6), (72, .13, 'o', .65), (77, .32, 'o^', .85), (74, .13, 'o', .6), (70, .30, 'o_', .7)), R(292)), .54, .02, 1); fx('mum', speech('mtp', ((74, .24, 'o^', .8), (None, .04, '', 0), (70, .12, 'o', .6), (72, .12, 'o', .6), (75, .12, 'o', .65), (69, .34, 'o_~', .75)), R(293)), .54, .02, 1)
r = R(300); y = Z(1.0)          # out, in, out, in: parents who no longer run every Sunday
for k, at in enumerate((0, .24, .48, .72)): d = .2; x = noise(d, r); F = ((650, 1, 3), (1500, .7, 4), (2700, .35, 4)) if k % 2 == 0 else ((900, .7, 3), (2100, 1, 4), (3600, .5, 4)); add(y, sum(g * res(x, a, q) for a, g, q in F) * np.sin(np.pi * np.linspace(0, 1, len(x)) ** (.6 if k % 2 == 0 else 1.2)) ** 1.3, at, 1 if k % 2 == 0 else .55)
fx('pant', unit(y), .34, .06, 1)

def loud(x): k = M.kweight(np.pad(x, (0, SR // 5))[:, None])[:, 0] ** 2; return 10 * np.log10(uniform_filter1d(k, int(.08 * SR), mode='constant').max() + 1e-12)
if __name__ == '__main__':
    out = [np.zeros(int(.1 * SR))]; out[0][int(.05 * SR):int(.05 * SR) + 24] = .8; at = .1; J = {}; rows = []          # the click at 0.05 s tells the game how much silence a decoder has put in front
    for n, o in S.items():
        sl = []
        for x in o['x']:
            x = hp(x, 55); e = np.convolve(np.abs(x), np.ones(240) / 240, 'same'); last = int(np.nonzero(e > e.max() * .004)[0][-1]) + 240; x = x[:last]; f = min(len(x) // 4, 960); x[-f:] *= np.linspace(1, 0, f); x[:16] *= np.linspace(0, 1, 16)
            x = x * 10 ** ((-15 - loud(x)) / 20); pk = np.abs(x).max()
            if pk > .82: x = np.tanh(x / pk * 1.3) / np.tanh(1.3) * .82 if pk < 1.6 else np.tanh(x / .82) * .82
            sl.append([round(at, 4), round(len(x) / SR, 4)]); rows.append((n, len(sl), len(x) / SR, loud(x), 20 * np.log10(np.abs(x).max()))); pad = np.zeros(int(np.ceil((len(x) / SR + .09) * 100) / 100 * SR) - len(x)); out += [x, pad]; at = round(at + (len(x) + len(pad)) / SR, 6)
        J[n] = dict(gain=o['gain'], vary=o['vary'], max=o['max'], slices=sl)
    y = np.concatenate(out + [np.zeros(int(.2 * SR))]); np.save(os.path.join(WAV, 'sfx.npy'), y.astype('f4'))
    for e, f, s, kw in (('mp3', 'MP3', 'MPEG_LAYER_III', dict(bitrate_mode='AVERAGE', compression_level=.78)), ('ogg', 'OGG', 'OPUS', dict(compression_level=.86))):
        with sf.SoundFile(os.path.join(SFX, 'sfx.' + e), 'w', SR, 1, format=f, subtype=s, **kw) as h:
            for i in range(0, len(y), 8192): h.write(y[i:i + 8192].astype('f4'))
    json.dump(dict(file='sfx.mp3', opus='sfx.ogg', sync=.05, length=round(len(y) / SR, 4), sounds=J), open(os.path.join(SFX, 'sfx.json'), 'w'), indent=1)
    print(f"{len(J)} effects, {len(rows)} sounds, {len(y) / SR:.1f} s; " + ', '.join(f"{e} {os.path.getsize(os.path.join(SFX, 'sfx.' + e)) / 1000:.0f} kB" for e in ('mp3', 'ogg'))); print('  '.join(f'{n}{i} {d:.2f}s {l:.0f}dB pk{p:.0f}' for n, i, d, l, p in rows))
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt; from scipy.signal import stft
    k = len(rows); fig, ax = plt.subplots(6, (k + 5) // 6, figsize=(30, 17)); ax = ax.ravel(); sl = [(n, a, d) for n, o in J.items() for a, d in o['slices']]
    for q, (n, a, d) in zip(ax, sl): f, t, Zz = stft(y[int(a * SR):int((a + d) * SR)], SR, nperseg=1024, noverlap=896); q.pcolormesh(t, f / 1000, 20 * np.log10(np.abs(Zz) + 1e-6), vmin=-90, vmax=-20, cmap='magma'); q.set_ylim(0, 9); q.set_title(f'{n} {d:.2f}s', fontsize=9)
    plt.tight_layout(); plt.savefig(os.path.join(IMG, 'sfx.png'), dpi=50)
