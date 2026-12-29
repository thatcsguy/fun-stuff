# Looks at what was rendered: python -B tools/check.py [cue ...]      (FILES=1: decode the delivered MP3 and Opus files too)
# Loudness, peaks, the join, loudness by bar, who is how loud in each section, tone balance, attacks on the beat, harmony; pictures in scratch/img.
import sys, os, json
from paths import OUT, WAV, IMG, BUILD
import numpy as np, soundfile as sf, master as M
from scipy.signal import stft, butter, sosfilt
from render import timing, LEAD, TAIL, SR
from compile import ORDER
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
BANDS = [(45, 100), (100, 200), (200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]; db = lambda v: 20 * np.log10(np.abs(v) + 1e-9); rms = lambda v: float(np.sqrt((v ** 2).mean()))
def bands(x):
    n = 1 << 14; P = sum(np.abs(np.fft.rfft(x[i:i + n].mean(1) * np.hanning(n))) ** 2 for i in range(0, max(1, len(x) - n), n // 2)); f = np.fft.rfftfreq(n, 1 / SR); return [round(10 * np.log10(P[(f >= a) & (f < b)].sum() / P.sum() + 1e-9), 1) for a, b in BANDS]
def phone(x): return sosfilt(butter(4, 350, 'high', fs=SR, output='sos'), sosfilt(butter(2, [500, 9000], 'band', fs=SR, output='sos'), x, axis=0), axis=0)
def flux(x):
    f, t, Z = stft(x, SR, nperseg=1024, noverlap=1024 - 240); a = np.log1p(200 * np.abs(Z)); d = np.maximum(0, np.diff(a, axis=1)).sum(0); return np.concatenate([[0], d]), 240 / SR
def look(n):
    c = json.load(open(os.path.join(BUILD, n + '.json'))); T, base = timing(c); loop = not c.get('once'); x = np.load(os.path.join(WAV, n + '.npy')).astype(float); a = int(LEAD * SR) if loop else 0; N = len(x) - (a + int(TAIL * SR) if loop else 0); body = x[a:a + N]; st = c['starts']; S = {k: v for k, v in np.load(os.path.join(WAV, n + '.stems.npz')).items()}
    print(f"== {n}: {N / SR:.2f} s, {M.lufs(body):.2f} LUFS, true peak {db(M.true_peak(x)):.2f} dB, mono correlation {np.corrcoef(body.T)[0, 1]:.2f}, crest {db(np.abs(body).max()) - db(rms(body)):.1f} dB")
    k = (M.kweight(body) ** 2).sum(1); lb = [-.691 + 10 * np.log10(k[int(base(p) * SR):int(base(q) * SR)].mean() + 1e-12) for p, q in zip(st, st[1:]) if int(base(p) * SR) < N]; print('   LUFS by bar:', ' '.join(f'{i + 1}:{v:.0f}' for i, v in enumerate(lb)))
    b = bands(body); p = phone(body); print('   bands', ' '.join(f'{lo}:{v}' for (lo, _), v in zip(BANDS, b)), f'| through a phone it keeps {M.lufs(p) - M.lufs(body):.1f} dB')
    if loop:
        two = np.concatenate([body, body]); j = two[N - 4800:N + 4800]; d = np.abs(np.diff(j, axis=0)).max(1); print(f'   join: step {d[4799]:.4f}, 95th percentile around it {np.sort(d)[-len(d) // 20]:.4f}; dB each 50 ms across it', ' '.join(f'{db(rms(two[N + int(q * SR / 20):N + int((q + 1) * SR / 20)])):.0f}' for q in range(-6, 6)))
        # attacks: how strong is the flux on the beat, between beats, and at random
        w = np.tile(body.mean(1), 1); F, h = flux(w); step = c.get('pulse', c['bpm']); pul = 60 / step; ph = np.arange(0, N / SR - pul, pul); on = np.array([F[max(0, int((q - .02) / h)):int((q + .035) / h) + 1].max() for q in ph]); off = np.array([F[int((q + pul * .30) / h):int((q + pul * .42) / h) + 1].max() for q in ph]); print(f'   beat: attack on the felt beat {on.mean() / F.mean():.1f} times the average, weakest tenth {np.sort(on)[len(on) // 10] / F.mean():.1f}, between beats {off.mean() / F.mean():.1f}')
    secs = sorted({int(v) for v in c['lead']} | {1}); tb = {}
    print('   who is how loud, K-weighted dB below the sum, by section:')
    ks = {q: M.kweight(np.repeat(v, 1)[:, None].astype(float))[:, 0] ** 2 for q, v in S.items()}          # stems are at a quarter rate: weighting is only roughly right, the same for all
    for i, s0 in enumerate(secs):
        s1 = secs[i + 1] if i + 1 < len(secs) else c['bars'] + 1; q0, q1 = int(base(st[s0 - 1]) * SR / 4), int(base(st[s1 - 1]) * SR / 4); e = {q: v[q0:q1].mean() for q, v in ks.items()}; tot = sum(e.values()) + 1e-15; print(f'     {s0}:', ' '.join(f'{q}{10 * np.log10(v / tot):.0f}' for q, v in sorted(e.items(), key=lambda z: -z[1]) if v / tot > 10 ** -3.2))
    if c['chords']:
        from common import chord
        H = sorted((float(q), s) for q, s in c['chords'].items()); bad = []; good = 0
        for (p0, s), nx in zip(H, [q for q, _ in H[1:]] + [st[-1]]):
            if s == 'N': continue
            v = body[int(base(p0) * SR):int(base(nx) * SR)].mean(1); P = np.abs(np.fft.rfft(v * np.hanning(len(v)), 1 << 16)) ** 2; f = np.fft.rfftfreq(1 << 16, 1 / SR); m = (f > 70) & (f < 1800); pc = np.round(69 + 12 * np.log2(f[m] / 440)).astype(int) % 12; ch = np.bincount(pc, P[m] ** .5, 12); wv = np.array([1. if i in chord(s)[1] else 0. for i in range(12)]); r = [ch @ np.roll(wv, q) for q in range(12)]
            if np.argmax(r) == 0: good += 1
            else: bad.append(f"{next(i for i in range(len(st)) if p0 < st[i + 1]) + 1}:{s}")
        print(f"   harmony: {good} of {good + len(bad)} chords sound as written", '(not ' + ' '.join(bad) + ')' if bad else '')
    f, t, Z = stft(x.mean(1), SR, nperseg=4096, noverlap=3072); fig, ax = plt.subplots(2, 1, figsize=(20, 9), height_ratios=[5, 1], sharex=True); ax[0].pcolormesh(t, f[1:], db(Z[1:]), vmin=-95, vmax=-28, cmap='magma', shading='auto', rasterized=True); ax[0].set_yscale('log'); ax[0].set_ylim(45, 15000); m = len(x) // 2000; u = x[:m * 2000].reshape(2000, m, 2); ax[1].fill_between(np.arange(2000) * m / SR, u.min((1, 2)), u.max((1, 2))); ax[1].set_ylim(-1, 1)
    for i, s in enumerate(st): ax[0].axvline(a / SR + base(s), color='c', lw=.3 if i % 8 else 1)
    plt.tight_layout(); plt.savefig(os.path.join(IMG, n + '.png'), dpi=60); plt.close()
    if os.environ.get('FILES'):
        o = json.load(open(os.path.join(OUT, 'music.json')))[n]
        for e in ('mp3', 'ogg'):
            fn = os.path.join(OUT, f'{n}.{e}'); y, sr = sf.read(fn, dtype='float64', always_2d=True); m = min(len(y), len(x)); L0, L1 = round(o['loopStart'] * SR), round(o['loopEnd'] * SR); s = ''
            if loop:   # the loop as Web Audio plays it, also with the points wrong by what a decoder may add
                for off in (0, 576, 1105, 2257): q = np.concatenate([y[L0 + off:L1 + off], y[L0 + off:L0 + off + 4800]]) if L1 + off <= len(y) else None; s += f' {np.abs(np.diff(q[L1 - L0 - 1:L1 - L0 + 1], axis=0)).max() / np.sort(np.abs(np.diff(q[L1 - L0 - 4800:], axis=0)).max(1))[-480]:.2f}' if q is not None else ' -'
            print(f"   {e}: {os.path.getsize(fn) / 1000:.0f} kB, {os.path.getsize(fn) * 8 / (len(y) / SR) / 1000:.0f} kbit/s, length off by {len(y) - len(x)}, {M.lufs(y[L0:L1] if loop else y):.2f} LUFS, true peak {db(M.true_peak(y)):.2f} dB, step at the join / 95th percentile, 0 to 47 ms of decoder offset:{s}")
if __name__ == '__main__':
    for n in sys.argv[1:] or [n for n in ORDER if os.path.exists(os.path.join(WAV, n + '.npy'))]: look(n)
