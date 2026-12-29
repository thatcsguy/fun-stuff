# Loudness, tone and the last stage. kweight, lufs, comp, limit, shelf and bell are those of hatchling/music/tools/render.py.
import numpy as np, os
from scipy.signal import butter, sosfilt, lfilter, resample_poly
from scipy.ndimage import minimum_filter1d, uniform_filter1d
SR = 48000
def kweight(x):
    x = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x, axis=0); return lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], x, axis=0)
def lufs(x):
    k = kweight(x); b = int(.4 * SR); h = int(.1 * SR); e = (k ** 2).sum(1) if x.ndim == 2 else 2 * k ** 2; c = np.concatenate([[0], np.cumsum(e)]); i = np.arange(0, max(1, len(e) - b), h); p = (c[np.minimum(i + b, len(e))] - c[i]) / b; p = p[p > 10 ** (-69.3 / 10)]
    if not len(p): return -99.
    g = 10 * np.log10(p.mean()) - 10; q = p[10 * np.log10(p) > g]; return -.691 + 10 * np.log10(q.mean())
def true_peak(x): x = x if x.ndim == 2 else x[:, None]; return max(np.abs(resample_poly(x[:, c], 4, 1)).max() for c in range(x.shape[1]))
def comp(x, thr, ratio, att=.012, rel=.16):
    w = int(.02 * SR); e = np.sqrt(np.maximum(0, uniform_filter1d((x.astype(float) ** 2).mean(1), w))); db = 20 * np.log10(e + 1e-9); over = np.clip(db - thr + 3, 0, None); g = np.where(over < 6, over ** 2 / 12, over - 3) * (1 / ratio - 1)
    hop = 48; gs = g[::hop].copy(); a, r = np.exp(-hop / SR / att), np.exp(-hop / SR / rel); s = gs[0]
    for i in range(len(gs)): k = a if gs[i] < s else r; s = k * s + (1 - k) * gs[i]; gs[i] = s
    return x * 10 ** (np.interp(np.arange(len(x)), np.arange(len(gs)) * hop, gs) / 20)[:, None]
def limit(x, ceil):
    p = np.maximum(*[np.abs(resample_poly(x[:, c], 4, 1))[:len(x) * 4].reshape(-1, 4).max(1) for c in (0, 1)]); g = np.minimum(1, ceil / np.maximum(p, 1e-9))
    if g.min() >= 1: return x, 0.
    la = int(.003 * SR); g = minimum_filter1d(g, 2 * la + 1); r = int(.06 * SR); m = np.minimum(g, uniform_filter1d(minimum_filter1d(g, r), r)); m = uniform_filter1d(m, la); return x * m[:, None], 20 * np.log10(m.min())
def shelf(x, f, db, hi=True):
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w); al = s / 2 * np.sqrt(2); q = 2 * np.sqrt(A) * al; k = -1 if hi else 1
    b = [A * ((A + 1) - k * (A - 1) * c + q), 2 * k * A * ((A - 1) - k * (A + 1) * c), A * ((A + 1) - k * (A - 1) * c - q)]; a = [(A + 1) + k * (A - 1) * c + q, -2 * k * ((A - 1) + k * (A + 1) * c), (A + 1) + k * (A - 1) * c - q]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)
def bell(x, f, db, q=1.):
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / 2 / q; c = np.cos(w); a0 = 1 + al / A; return lfilter(np.array([1 + al * A, -2 * c, 1 - al * A]) / a0, np.array([a0, -2 * c, 1 - al / A]) / a0, x, axis=0)
def growl_bass(y, amt=.5):
    """a small loudspeaker plays nothing under 200 Hz: give the bass line overtones of its own, second and third, that follow its loudness"""
    b = sosfilt(butter(2, [42, 230], 'band', fs=SR, output='sos'), y.astype(float)); e = np.sqrt(np.maximum(0, uniform_filter1d(b ** 2, int(.03 * SR), mode='wrap'))) + 1e-5; h = b * b / e * .8 + b * np.abs(b) / e * .6; return y + amt * sosfilt(butter(2, [170, 1500], 'band', fs=SR, output='sos'), h).astype(y.dtype)
def tone(x, warm=1., air=0., width=.72):
    """1930 as a colour: a little narrow, round at the top, the valve amplifier a little warm; never muffled"""
    x = sosfilt(butter(2, 48, 'high', fs=SR, output='sos'), x, axis=0); x = bell(x, 330, -1.8, .8); x = bell(x, 1700, 1.2 * warm, .7); x = shelf(x, 7500, -1.4 * warm + air); x = sosfilt(butter(2, 14500, fs=SR, output='sos'), x, axis=0)
    m, s = x.mean(1, keepdims=True), (x[:, :1] - x[:, 1:]) / 2 * width; return np.concatenate([m + s, m - s], 1)
def valve(x, drive): return np.tanh(x * drive + .06) / drive - np.tanh(.06) / drive
def finish(x, goal=-16., ceil=-2.1, loop=True):
    """x: one round. Three rounds go through the compressor and the limiter and the middle one is kept, so that the end knows its beginning"""
    n = len(x); y = np.concatenate([x] * 3) if loop else x; pick = (lambda v: v[n:2 * n]) if loop else (lambda v: v); y = y * 10 ** ((goal - lufs(pick(y))) / 20); red = 0
    for _ in range(4):
        z = valve(comp(y, goal + 4, 2.2), 1.15); z, red = limit(z, 10 ** (ceil / 20)); d = goal - lufs(pick(z))
        if abs(d) < .05: break
        y = y * 10 ** (d / 20)
    return pick(z), red
