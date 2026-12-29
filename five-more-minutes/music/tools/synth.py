# Instruments the sample library does not have, made by calculation: honky-tonk piano, banjo, ukulele, band organ, steam calliope, theatre organ, theremin, xylophone, vibraphone, celesta,
# music box, slide whistle, and the effects table: woodblocks, temple blocks, washboard, snare, brushes, cymbals, cowbell, slapstick, ratchet.
# Every voice returns (mono samples, seconds from the first sample to the moment the note is heard). band.py brings all of them to the same loudness, so levels here do not matter.
import numpy as np
from functools import lru_cache
from scipy.signal import butter, sosfilt, lfilter, fftconvolve
SR = 48000
def hz(m): return 440 * 2 ** ((np.asarray(m, float) - 69) / 12)
def T(s): return np.arange(int(s * SR)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, min(f, SR * .45), fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, min(b, SR * .45)], 'band', fs=SR, output='sos'), x)
def res(x, f, q):
    """one resonance, unity gain at its peak"""
    w = 2 * np.pi * f / SR; al = np.sin(w) / 2 / q; return lfilter(np.array([al, 0, -al]) / (1 + al), np.array([1, -2 * np.cos(w) / (1 + al), (1 - al) / (1 + al)]), x)
def release(x, dur, r):
    n = int(dur * SR)
    if n < len(x): x = x[:n + int(r * 3.2 * SR)].copy(); k = len(x) - n; x[n:] *= np.exp(-np.arange(k) / SR / r * 2.6)
    f = min(len(x), 256); x[-f:] *= np.linspace(1, 0, f); return x
def fadein(x, s): k = max(2, int(s * SR)); x[:k] *= .5 - .5 * np.cos(np.linspace(0, np.pi, k))[:len(x)]; return x
def wander(n, r, sec, depth):
    """a slow random curve, for pitch and breath that are never quite still"""
    k = max(4, int(n / SR / sec) + 3); return np.interp(np.linspace(0, k - 1, n), np.arange(k), np.clip(r.normal(0, 1, k), -2, 2)) * depth
def key_rng(m, salt=0): return np.random.default_rng(int(round(float(m) * 4)) + 1000 * salt)

def strings(f0, dur, amps, t60, B=0., det=(0,), r=None, cap=60):
    """a struck or plucked string: partial k at k f0 sqrt(1 + B k^2), its own decay, one or more strings a few cents apart"""
    t = T(dur); y = np.zeros(len(t)); k = np.arange(1, cap + 1); fk = k * f0 * np.sqrt(1 + B * k * k); ok = fk < 13500
    for kk, f in zip(k[ok], fk[ok]):
        a = amps(kk, f); d = t60(kk, f)
        if a < 1e-4: continue
        m = min(len(t), int(d * 1.15 * SR)); tt = t[:m]; e = .6 * np.exp(-6.91 * tt / d * 2.6) + .4 * np.exp(-6.91 * tt / d); p0 = r.uniform(-.5, .5)          # all strings of a key start together: a quick first decay, then the slow one
        for j, c in enumerate(det): y[:m] += a / len(det) * e * np.sin(2 * np.pi * f * 2 ** (c / 1200) * tt + p0 + .25 * j)
    return y

LENS = (.45, 1.1, 2.6, 5.0)
def held(core):
    """strings ring by themselves: calculate each key once for a few lengths, strengths and takes, then damp it where the note ends"""
    @lru_cache(3000)
    def take(m, L, lv, v): return core(m, L, lv / 6, np.random.default_rng(m * 100 + lv * 7 + v)).astype('f4')
    def play(m, dur, dyn, r, rel, w):
        L = next((l for l in LENS if l >= dur + rel * 2), LENS[-1]); return release(take(int(m), L, int(round(dyn * 6)), int(r.integers(2))).copy(), dur, rel), w
    return play
def _pno(m, L, dyn, r):
    """an upright that has stood in a fairground for years: tacks in the hammers, the strings of a note 6 to 13 cents apart"""
    f = float(hz(m)); q = key_rng(m, 1); w = q.uniform(5, 9) * (1.25 if m > 72 else 1); off = q.normal(0, 2.2); det = (off - w * .5, off + w * .6) if m >= 41 else (off,)
    if m >= 58: det = (off - w * .6, off + q.normal(0, 1.5), off + w * .75)
    B = 2.2e-4 * 2 ** ((m - 56) / 9) if m > 48 else 2.2e-4 * 2 ** ((48 - m) / 14); fc = 1500 + 3600 * dyn ** 1.4 + max(0, m - 60) * 55; T0 = np.clip(7.5 * 2 ** (-(m - 45) / 15), .7, 11)
    y = strings(f, L, lambda k, g: (abs(np.sin(np.pi * k * .121)) + .06) / k ** .62 * np.exp(-(g / fc) ** 1.15), lambda k, g: T0 / (1 + (g / 1900) ** .9), B, det, r, 46)
    t = T(.06); kn = bp(r.standard_normal(len(t)), 220, 3800, 1) * np.exp(-t / .006) + .8 * np.sin(2 * np.pi * 172 * t) * np.exp(-t / .016); y[:len(t)] += kn * (.05 + .10 * dyn) * np.abs(y[:2400]).max(); return fadein(y, .0012)
def _bjo(m, L, dyn, r):
    """plectrum banjo: bright, dry, over a skin head"""
    f = float(hz(m)); fc = 2600 + 3200 * dyn
    y = strings(f, min(L, 1.4), lambda k, g: (abs(np.sin(np.pi * k * .085)) + .05) / k ** .35 * np.exp(-(g / fc) ** 1.3) * (.35 + .65 * min(1, g / 480)), lambda k, g: np.clip(1.15 * (330 / f) ** .3, .4, 1.5) / (1 + (g / 1700) ** .8), 4e-5, (0, 1.6), r, 40)
    y = y + .9 * res(y, 690, 2.2) + .7 * res(y, 1250, 2.5) + .5 * res(y, 2500, 2); t = T(.02); y[:len(t)] += bp(r.standard_normal(len(t)), 1500, 7000, 1) * np.exp(-t / .0025) * .25 * np.abs(y[:2400]).max(); return fadein(y, .0008)
def _uke(m, L, dyn, r):
    f = float(hz(m)); fc = 1300 + 2300 * dyn
    y = strings(f, min(L, 2.6), lambda k, g: (abs(np.sin(np.pi * k * .19)) + .04) / k ** .9 * np.exp(-(g / fc) ** 1.2), lambda k, g: np.clip(1.7 * (392 / f) ** .5, .6, 2.6) / (1 + (g / 1500) ** 1.0), 2e-5, (0, .8), r, 28)
    y = y + .8 * res(y, 430, 2.5) + .4 * res(y, 900, 2); t = T(.02); y[:len(t)] += bp(r.standard_normal(len(t)), 600, 3500, 1) * np.exp(-t / .004) * .10 * np.abs(y[:2400]).max(); return fadein(y, .0015)
_p, _b, _u = held(_pno), held(_bjo), held(_uke)
def pno(m, dur, dyn, r, **_): return _p(m, dur, dyn, r, .055, .002)
def bjo(m, dur, dyn, r, **_): return _b(m, dur, dyn, r, .05, .001)
def uke(m, dur, dyn, r, **_): return _u(m, dur, dyn, r, .12, .002)

def wind(f, n, r, parts, noise=.0, nb=(.7, 3.2)):
    """a blown tone. f: Hz for every sample. parts: [(harmonic, gain)]"""
    ph = 2 * np.pi * np.cumsum(f) / SR; y = np.zeros(n); fm = float(np.median(f))
    for k, a in parts:
        if fm * k < 14000: y += a * np.sin(ph * k + r.uniform(0, 6.28))
    if noise: y += noise * bp(r.standard_normal(n), max(120, fm * nb[0]), min(12000, fm * nb[1]), 1) * 2.2
    return y
def env(n, nd, a, rel):
    t = np.arange(n) / SR; e = np.clip(t / a, 0, 1); e = e * e * (3 - 2 * e); e[nd:] *= np.exp(-(t[nd:] - nd / SR) / rel * 2.6); e[-200:] *= np.linspace(1, 0, 200); return e
def org(m, dur, dyn, r, **_):
    """fairground band organ: stopped and open flutes with violin pipes, an octave rank and a very small one, none quite in tune with another; the paper roll is loud or silent, so every note chiffs"""
    q = key_rng(m, 2); f = float(hz(m)); rel = .07; n = int((dur + rel * 3) * SR); nd = int(dur * SR); y = np.zeros(n)
    for ratio, g, det, parts in ((1, 1, 0, ((1, 1), (2, .28), (3, .30), (4, .07), (5, .05))), (1, .55, 9, ((1, .6), (2, .6), (3, .5), (4, .4), (5, .3), (6, .22), (7, .15), (8, .1))), (2, .42, -5, ((1, 1), (2, .3), (3, .12))), (4, .14, 6, ((1, 1), (2, .2)))):
        if f * ratio > 7500: continue
        c = det + q.normal(0, 3); y += g * wind(np.full(n, f * ratio * 2 ** (c / 1200)) * 2 ** (wander(n, r, .25, 1.6) / 1200), n, r, parts, .02)
    t = np.arange(n) / SR; ch = bp(r.standard_normal(n), f * 1.8, f * 5, 1) * np.exp(-t / .016) * .9; return (y + ch) * env(n, nd, .014, rel), .010
def cal(m, dur, dyn, r, **_):
    """steam calliope: whistles that overblow, sag and never agree on the pitch; loud all the time"""
    q = key_rng(m, 3); f = float(hz(m)); rel = .05; n = int((dur + rel * 3) * SR); nd = int(dur * SR); t = np.arange(n) / SR; c = q.normal(0, 6) - 70 * np.exp(-t / .018) + wander(n, r, .11, 5) + 9 * np.sin(2 * np.pi * (6.8 + q.uniform(-.6, .6)) * t + r.uniform(0, 6))
    y = wind(f * 2 ** (c / 1200), n, r, ((1, 1), (2, .42), (3, .20), (4, .10), (5, .05)), .10, (.8, 4)); y *= 1 + wander(n, r, .05, .06); return y * env(n, nd, .022, rel), .016
def tib(m, dur, dyn, r, **_):
    """theatre organ: tibia and a reedy vox humana, both on one tremulant"""
    f = float(hz(m)); rel = .12; n = int((dur + rel * 3) * SR); nd = int(dur * SR); t = np.arange(n) / SR; tr = np.sin(2 * np.pi * 6.1 * t + r.uniform(-.4, .4)) * np.clip(t / .12, .3, 1); fv = f * 2 ** (tr * 22 / 1200)
    y = wind(fv, n, r, ((1, 1), (2, .16), (3, .10)), .008) + .4 * wind(fv * 2, n, r, ((1, 1), (2, .1)), 0); v = wind(fv * 1.002, n, r, [(k, 1 / k ** .55) for k in range(1, 15)], 0); v = res(v, 640, 3) + .9 * res(v, 1150, 4) + .55 * res(v, 2700, 5) + .10 * v
    return (y + .85 * v) * (1 + .2 * tr) * env(n, nd, .035, rel), .02
def thr(m, dur, dyn, r, prev=None, tied=False, **_):
    """theremin: slides into every note, wide vibrato that opens as the note is held"""
    f0 = float(m); rel = .10 if tied else .22; n = int((dur + rel * 3) * SR); nd = int(dur * SR); t = np.arange(n) / SR; g = min(.15, dur * .42); src = f0 - 2.2 if prev is None else np.clip(prev, f0 - 12, f0 + 12); u = np.clip(t / g, 0, 1); p = f0 + (src - f0) * (1 - u * u * (3 - 2 * u))
    p = p + .38 * np.sin(2 * np.pi * (5.7 + r.uniform(-.2, .2)) * t + 4.7) * np.clip((t - .10) / .22, .15, 1) + wander(n, r, .3, .05); a = .3 + .7 * dyn
    y = wind(hz(p), n, r, ((1, 1), (2, .55 * a), (3, .30 * a), (4, .16 * a), (5, .09 * a), (6, .05 * a), (7, .03 * a)), .004); e = env(n, nd, .05 if prev is not None else .09, rel); return y * e * (1 + .10 * np.sin(2 * np.pi * 5.7 * t)), .035

def bar(f, modes, t60, r, dur=None, mallet=.0, ml=(1500, 7000), mt=.002):
    y = np.zeros(int(min(4, max(t60 * a_ for _, _, a_ in modes) * 1.1) * SR)); t = np.arange(len(y)) / SR
    for k, a, d in modes:
        if f * k < 15000: y += a * np.sin(2 * np.pi * f * k * t + r.uniform(-.3, .3)) * np.exp(-6.91 * t / (t60 * d))
    if mallet: h = T(.03); y[:len(h)] += (bp(r.standard_normal(len(h)), *ml, 1) * np.exp(-h / mt) * mallet)[:len(y)]
    return fadein(y, .0007)
def xyl(m, dur, dyn, r, **_):
    f = float(hz(m)); return bar(f, ((1, 1, 1), (3.0, .34 + .2 * dyn, .42), (6.1, .12 + .16 * dyn, .22), (9.6, .06 * dyn, .15)), np.clip(.62 * (880 / f) ** .55, .22, .9), r, mallet=.5 + .5 * dyn, ml=(1800, 8000)), .001
def vib(m, dur, dyn, r, **_):
    f = float(hz(m)); y = bar(f, ((1, 1, 1), (4.0, .20 + .15 * dyn, .32), (9.9, .05 * dyn, .1)), np.clip(5 * (440 / f) ** .4, 2, 6), r, mallet=.12, ml=(500, 3000), mt=.004); t = np.arange(len(y)) / SR; y *= 1 + .30 * np.sin(2 * np.pi * 5.2 * t + r.uniform(0, 6)); return release(y, dur, .22), .002
def cel(m, dur, dyn, r, **_):
    f = float(hz(m)); return bar(f, ((1, 1, 1), (1.0016, .3, .8), (2.0, .12, .5), (3.98, .18 * (.4 + dyn), .2), (6.7, .06 * dyn, .1), (10.4, .04 * dyn, .06)), np.clip(2.4 * (523 / f) ** .45, .7, 3.5), r, mallet=.12, ml=(600, 2600), mt=.004), .001
def mbox(m, dur, dyn, r, **_):
    """a steel comb plucked by pins, a few cents out"""
    f = float(hz(m)) * 2 ** (key_rng(m, 4).normal(0, 3) / 1200); return bar(f, ((1, 1, 1), (2.0, .22, .6), (3.0, .10, .4), (5.42, .16 + .1 * dyn, .22), (8.9, .05, .1)), np.clip(2.1 * (880 / f) ** .5, .7, 3), r, mallet=.35, ml=(3000, 9000), mt=.0012), .001

def slw(m, dur, dyn, r, start=None, **_):
    """slide whistle: from `start` to m, a flutter of the lips at the end, breath all along"""
    s = m if start is None else start; rel = .05; n = int((dur + rel * 3) * SR); nd = int(dur * SR); t = np.arange(n) / SR; u = np.clip(t / (dur * .92), 0, 1); u = u ** 1.15; p = s + (m - s) * u + .35 * np.sin(2 * np.pi * 7.5 * t) * np.clip((t / dur - .55) / .3, 0, 1) + wander(n, r, .08, .06)
    return wind(hz(p), n, r, ((1, 1), (2, .13), (3, .16), (4, .03), (5, .04)), .05, (.8, 3)) * env(n, nd, .025, rel) * (1 + wander(n, r, .06, .06)), .015

# ---- the effects table (no pitch): name -> function(dyn, r, dur, roll)
def wblock(f, r, dyn, d=.022, hol=.0):
    t = T(.22); y = np.zeros(len(t))
    for k, a, q in ((1, 1, 1), (1.47, .45, .8), (2.31, .28 + .2 * dyn, .6), (3.6, .14 * dyn, .4)): y += a * np.sin(2 * np.pi * f * k * (1 + r.normal(0, .003)) * t + r.uniform(-.4, .4)) * np.exp(-t / (d * q))
    y += hol * np.sin(2 * np.pi * f * .5 * t) * np.exp(-t / (d * 1.6)); h = T(.01); y[:len(h)] += bp(r.standard_normal(len(h)), 1200, 8000, 1) * np.exp(-h / .0012) * (.3 + .5 * dyn); return fadein(y, .0004)
def wb(dyn, r, dur=0, roll=False): return wblock(1240, r, dyn), .0005
def wbl(dyn, r, dur=0, roll=False): return wblock(830, r, dyn, .026), .0005
def tmb(dyn, r, dur=0, roll=False, n=0): return wblock([392, 466, 523, 622, 740][n % 5], r, dyn, .042, .15), .0005
def clv(dyn, r, dur=0, roll=False): return wblock(2350, r, dyn, .030), .0005
def wsh(dyn, r, dur=.1, roll=False):
    """thimbles over the ridges of a washboard: a dozen clicks that speed up, then the tap at the end"""
    L = .055 + .03 * r.random(); n = 9 + int(5 * dyn); y = np.zeros(int(.20 * SR))
    for i in range(n):
        at = L * (i / n) ** .85 + r.normal(0, .0006); h = T(.009); g = bp(r.standard_normal(len(h)), 1700, 7500, 1) * np.exp(-h / .0013) + .5 * np.sin(2 * np.pi * r.uniform(2600, 3400) * h) * np.exp(-h / .002); k = max(0, int(at * SR)); y[k:k + len(h)] += g * (.45 + .55 * i / n) * r.uniform(.7, 1.2)
    h = T(.03); y[int(L * SR):int(L * SR) + len(h)] += (.8 * np.sin(2 * np.pi * 1850 * h) + .5 * np.sin(2 * np.pi * 760 * h)) * np.exp(-h / .006) * 1.1; return y, L * .55
def wtap(dyn, r, dur=.1, roll=False): h = T(.08); return fadein((.7 * np.sin(2 * np.pi * 2100 * h) + .6 * np.sin(2 * np.pi * 930 * h) + .9 * bp(r.standard_normal(len(h)), 1800, 8000, 1)) * np.exp(-h / .007), .0004), .0005
def snare1(dyn, r, tight=1.):
    t = T(.26); p = 188 * (1 + .35 * np.exp(-t / .012)); y = (np.sin(2 * np.pi * np.cumsum(p) / SR) * np.exp(-t / .045) + .5 * np.sin(2 * np.pi * np.cumsum(p * 1.74) / SR) * np.exp(-t / .028)) * .8
    n = r.standard_normal(len(t)); w = bp(n, 1300, 9000, 1) * (np.exp(-t / (.018 + .02 * dyn)) + .55 * np.exp(-t / (.052 + .045 * dyn * tight))) * (.75 + .5 * dyn); return fadein(y + w * 1.15, .0005)
def sn(dyn, r, dur=.1, roll=False):
    if not roll: return snare1(dyn, r), .001
    y = np.zeros(int((dur + .3) * SR)); at = 0.; i = 0
    while at < dur - .012:           # a press roll: strokes about 24 a second, each bouncing once, swelling a little
        g = (.45 + .4 * at / dur) * r.uniform(.8, 1.1); x = snare1(dyn * .6, r, .5) * g; k = int(at * SR); y[k:k + len(x)] += x[:len(y) - k]; k2 = k + int(.019 * SR); x = x[:len(y) - k2] * .5; y[k2:k2 + len(x)] += x; at += r.uniform(.036, .044); i += 1
    return y, .001
def rim(dyn, r, dur=.1, roll=False): t = T(.09); return fadein((np.sin(2 * np.pi * 1720 * t) * np.exp(-t / .009) + .7 * np.sin(2 * np.pi * 512 * t) * np.exp(-t / .014) + bp(r.standard_normal(len(t)), 1500, 7000, 1) * np.exp(-t / .004)), .0004), .0005
def br(dyn, r, dur=.1, roll=False):
    if roll: n = int((dur + .05) * SR); t = np.arange(n) / SR; e = np.sin(np.pi * np.clip(t / (dur + .05), 0, 1)) ** .8; return bp(r.standard_normal(n), 1600, 7500, 1) * e * .6, .02
    t = T(.16); return bp(r.standard_normal(len(t)), 1200, 8000, 1) * (np.exp(-t / .016) + .3 * np.exp(-t / .05)) * np.clip(t / .003, 0, 1) + .25 * np.sin(2 * np.pi * 205 * t) * np.exp(-t / .03), .003
@lru_cache(8)
def metalnoise(k):
    r = np.random.default_rng(90 + k); t = T(2.6); y = np.zeros(len(t))
    for _ in range(90): f = np.exp(r.uniform(np.log(2300), np.log(12500))); y += np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * r.uniform(.3, 1) * (3800 / f) ** .25
    return y / y.std()
def hh(dyn, r, dur=.1, roll=False): t = T(.12); y = metalnoise(int(r.integers(3)))[:len(t)] * .5 + hp(r.standard_normal(len(t)), 5200, 1) * .6; return fadein(hp(y, 3500) * (np.exp(-t / .013) + .25 * np.exp(-t / .035)), .0005), .001
def hho(dyn, r, dur=.2, roll=False): L = min(.5, max(.1, dur)); t = T(L + .06); y = metalnoise(int(r.integers(3)))[:len(t)] * .6 + hp(r.standard_normal(len(t)), 4500, 1) * .4; y = hp(y, 2800) * np.exp(-t / .16); k = int(L * SR); y[k:] *= np.exp(-np.arange(len(y) - k) / SR / .012); return fadein(y, .001), .002
def ride(dyn, r, dur=.2, roll=False): t = T(.8); y = metalnoise(3)[:len(t)] * (np.exp(-t / .22) * .35 + .6 * np.exp(-t / .02)) + 1.2 * np.sin(2 * np.pi * 3150 * t) * np.exp(-t / .05) + .8 * np.sin(2 * np.pi * 4700 * t) * np.exp(-t / .04); return fadein(hp(y, 1800), .0004), .001
def chk(dyn, r, dur=.1, roll=False): t = T(.35); y = metalnoise(4)[:len(t)] + .8 * hp(r.standard_normal(len(t)), 1800, 1); return fadein(bp(y, 900, 11000, 1) * np.where(t < .085, 1 - t * 3, np.exp(-(t - .085) / .022) * .75), .0008), .001
def spl(dyn, r, dur=.5, roll=False): t = T(1.1); y = metalnoise(5)[:len(t)] + .5 * hp(r.standard_normal(len(t)), 2500, 1) * np.exp(-t / .05); return fadein(hp(y, 1500) * np.exp(-t / .22), .001), .001
def cow(dyn, r, dur=.1, roll=False): t = T(.3); return fadein((np.sin(2 * np.pi * 562 * t) + .75 * np.sin(2 * np.pi * 845 * t) + .3 * np.sin(2 * np.pi * 1690 * t) + .2 * np.sin(2 * np.pi * 2480 * t) * np.exp(-t / .02)) * (np.exp(-t / .05) + .5 * np.exp(-t / .012)), .0004), .0005
def whip(dyn, r, dur=.1, roll=False): t = T(.12); return fadein(bp(r.standard_normal(len(t)), 700, 9000, 1) * (np.exp(-t / .004) + .25 * np.exp(-t / .02)) + .4 * np.sin(2 * np.pi * 430 * t) * np.exp(-t / .012), .0003), .0005
def clack(dyn, r, dur=.1, roll=False): t = T(.16); y = sum(a * np.sin(2 * np.pi * f * t + r.uniform(0, 6)) * np.exp(-t / d) for f, a, d in ((410, .9, .016), (977, .8, .012), (1630, .6, .009), (2790, .5, .007), (4130, .3, .004))); return fadein(y + bp(r.standard_normal(len(t)), 900, 6000, 1) * np.exp(-t / .005) * .9, .0004), .0005
KIT = dict(wb=wb, wbl=wbl, clv=clv, wsh=wsh, wtap=wtap, sn=sn, rim=rim, br=br, hh=hh, hho=hho, ride=ride, chk=chk, spl=spl, cow=cow, whip=whip, clack=clack, **{f'tb{i}': (lambda i: lambda d, r, dur=0, roll=False: tmb(d, r, dur, roll, i))(i) for i in range(5)})
VOICES = dict(pno=pno, bjo=bjo, uke=uke, org=org, cal=cal, tib=tib, thr=thr, xyl=xyl, vib=vib, cel=cel, mbox=mbox, slw=slw)
