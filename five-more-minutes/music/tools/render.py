# Renders the cues to ../assets/music/<cue>.mp3 and .opus.ogg and writes music.json beside them.
#   python -B tools/render.py                  all of them
#   python -B tools/render.py midway ghost     only these (music.json keeps the others)
#   DRAFT=1 ...                                no files for the game, only scratch/wav/<cue>.npy for check.py
import sys, os, json, time
from paths import BUILD, OUT, WAV
import numpy as np, soundfile as sf
import master as M
SR = 48000; LEAD = TAIL = .5       # seconds of real music before and after the loop, against the few ms a decoder may add
BUDGET = dict(mp3=dict(bitrate_mode='AVERAGE', compression_level=.80), opus=dict(compression_level=.92)); COMP = {}
from compile import ORDER
def timing(c):
    """beat -> seconds. swing: where the second eighth of a beat falls (.5 straight, .667 triplets). tempo: [(beat, stretch), ...] for the short cues"""
    s = c.get('swing', .5); P = c.get('tempo'); q = 60 / c['bpm']; tot = c['starts'][-1]
    if P: g = np.linspace(0, tot + 16, int((tot + 16) * 48) + 1); k = np.interp(g, [a for a, _ in P], [b for _, b in P]); t = np.concatenate([[0], np.cumsum((k[1:] + k[:-1]) / 2 * np.diff(g))]) * q; base = lambda b: float(np.interp(b, g, t)) if b >= 0 else b * q * P[0][1]
    else: base = lambda b: b * q
    def sw(b): i = np.floor(b + 1e-9); f = b - i; return i + (f * 2 * s if f < .5 else s + (f - .5) * 2 * (1 - s))
    return (lambda b: base(sw(b))), base
def ride(c, D, base, N):
    """the hand on the faders: bar by bar, how far the tune stands over the rest between 500 and 4000 Hz, and the moves that bring it to its goal"""
    from scipy.signal import butter, sosfilt
    from scipy.ndimage import uniform_filter1d
    lead = {int(k): v.split() for k, v in c['lead'].items()}; nb = c['bars']; sp = [(min(N - 9, int(base(a) * SR)), min(N, int(base(b) * SR))) for a, b in zip(c['starts'], c['starts'][1:])]; q = butter(3, [500, 4000], 'band', fs=SR, output='sos'); E = {}
    for p, x in D.items(): k = np.concatenate([[0], np.cumsum((sosfilt(q, x, axis=0) ** 2).sum(1))]); E[p] = np.array([(k[b] - k[a]) / (b - a) + 1e-14 for a, b in sp])
    G = {p: np.zeros(nb) for p in D}; note = []; goal = c.get('goal', 1.5)
    for b in range(nb):
        ks = [k for k in lead if k <= b + 1]; L = [p for p in lead[max(ks)] if p in D] if ks else []
        if not L: continue
        a = sum(E[p][b] for p in L); top = max(sum(E[p][i] for p in L) for i in range(max(0, b - 3), min(nb, b + 4))); o = sum(E[p][b] for p in D if p not in L)
        if a < top * 10 ** -1.3: continue
        bal = 10 * np.log10(a / o); need = np.clip(goal - bal, -2, 11)
        for p in D: G[p][b] = need * .5 if p in L else -need * (.5 if p not in ('bd', 'bdb', 'tba', 'cbp', 'sn', 'toml', 'tomh', 'tomf') else .2)
        note.append(f'{b + 1}:{bal:+.0f}')
    mid = np.array([(a + b) / 2 for a, b in sp]); t = np.arange(N); K = {}
    for p, g in G.items():
        if np.abs(g).max() > .2: g = np.convolve(np.concatenate([g[-1:], g, g[:1]]), [.2, .6, .2], 'valid'); K[p] = (10 ** (np.interp(t, np.concatenate([[mid[-1] - N], mid, [mid[0] + N]]), np.concatenate([[g[-1]], g, [g[0]]])) / 20)).astype('f4')
    return K, ' '.join(note)
def conduct(c, x, base, loop):
    """the conductor: c['levels'] = [(bar, dB), ...] is how loud each place should be against the others; most of the difference is corrected, slowly, so that what the players do inside a phrase stays"""
    P = c.get('levels')
    if not P: return x
    N = len(x); hop = SR // 10; m = N // hop; k = (M.kweight(np.concatenate([x, x]) if loop else x)[-N:] ** 2).sum(1)[:m * hop].reshape(m, hop).mean(1); w = np.hanning(33)[1:-1]; w /= w.sum(); wide = lambda v: np.convolve(np.concatenate([v[-15:], v, v[:15]]) if loop else np.pad(v, 15, mode='edge'), w, 'valid')
    l = 10 * np.log10(wide(k) + 1e-9); st = c['starts']; want = np.interp((np.arange(m) + .5) / 10, [base(st[min(int(b) - 1, len(st) - 1)]) for b, _ in P], [d for _, d in P]); g = c.get('hand', .8) * (want - want.mean() - (l - np.median(l))); g = wide(np.clip(g, -9, 9))
    t = (np.arange(m) + .5) * hop; return x * (10 ** (np.interp(np.arange(N), np.concatenate([[t[-1] - N], t, [t[0] + N]]) if loop else t, np.concatenate([[g[-1]], g, [g[0]]]) if loop else g) / 20))[:, None]
def render(name):
    import band
    t0 = time.time(); c = json.load(open(os.path.join(BUILD, name + '.json'))); loop = not c.get('once'); T, base = timing(c); tot = c['starts'][-1]; Ls = base(tot); N = round((Ls if loop else c['once']) * SR); by = {}
    for e in c['events']: by.setdefault(e['part'], []).append(e)
    band.STAGE.update({k: tuple(v) for k, v in (c.get('stage') or {}).items()}); D = {}; S = {}; mix = c.get('mix') or {}
    for p, es in by.items():
        y = band.render_part(name, p, es, N, (lambda b: T(b)), tot, loop) * np.float32(10 ** (mix.get(p, 0) / 20))
        if p in ('tba', 'cbp', 'cb', 'bcl', 'vcp'): y = M.growl_bass(y, c.get('bassgrowl', .5))
        D[p], S[p] = band.place(p, y)
    K, note = ride(c, D, base, N)
    for p, g in K.items(): D[p] = D[p] * g[:, None]; S[p] = S[p] * g
    lv = {p: M.lufs(x) for p, x in D.items()}; stems = {p: x[::4].mean(1) for p, x in D.items()}
    dry = sum(D.values()); snd = sum(S.values()); wet = band.around(snd, band.room(c.get('rt', .75), c.get('size', 1.)), loop); wet = M.sosfilt(M.butter(2, 170, 'high', fs=SR, output='sos'), wet, axis=0)
    x = dry + wet * 10 ** (-c.get('dr', 9) / 20) * np.sqrt((dry ** 2).sum() / (wet ** 2).sum()); x = np.concatenate([x, x]) if loop else x; x = M.tone(x, c.get('warm', 1), c.get('air', 0), c.get('width', .72)); x = x[N:] if loop else x
    x = conduct(c, x, base, loop)
    x, red = M.finish(x, c.get('lufs', -16.), loop=loop); lead = LEAD if loop else 0.
    if not loop: f = int(c.get('fade', .25) * SR); x[-f:] *= (np.linspace(1, 0, f) ** 1.5)[:, None]
    if loop: a, z = int(LEAD * SR), int(TAIL * SR); x = np.concatenate([x[-a:], x, x[:z]]); 
    np.save(os.path.join(WAV, name + '.npy'), x.astype('f4')); np.savez(os.path.join(WAV, name + '.stems.npz'), **stems)
    o = dict(file=name + '.mp3', opus=name + '.ogg', bpm=c.get('pulse', c['bpm']), beatsPerBar=c.get('perbar', c['starts'][1]), offset=lead + c.get('pickup', 0), loop=loop, loopStart=lead if loop else 0, loopEnd=round(lead + N / SR, 6) if loop else 0, length=round(len(x) / SR, 6), gain=c.get('gain', 1), bars=c['bars'], title=c.get('title', name), key=c.get('key', ''))
    if c.get('marks'): o['marks'] = {k: round(lead + base(v), 4) for k, v in c['marks'].items()}
    r = dict(name=name, sec=round(N / SR, 2), lufs=round(M.lufs(x), 2), tp=round(20 * np.log10(M.true_peak(x)), 2), limiter=round(float(red), 1), took=round(time.time() - t0), parts={k: round(v, 1) for k, v in sorted(lv.items(), key=lambda q: -q[1])}, tune=note)
    if not os.environ.get('DRAFT'): encode(name, x, OUT, c.get('q')); r['kB'] = [round(os.path.getsize(os.path.join(OUT, f'{name}.{e}')) / 1000) for e in ('mp3', 'ogg')]
    return name, o, r
def encode(name, x, out, q=None, ch=2):
    for ext, f, s, kw in (('mp3', 'MP3', 'MPEG_LAYER_III', BUDGET['mp3']), ('ogg', 'OGG', 'OPUS', BUDGET['opus'])):
        with sf.SoundFile(os.path.join(out, f'{name}.{ext}'), 'w', SR, ch, format=f, subtype=s, **kw) as h:
            for i in range(0, len(x), 8192): h.write((x[i:i + 8192] * (1.05 if ext == 'mp3' else 1)).astype('f4'))          # LAME turns everything down by 5 per cent
def job(n):
    try: return render(n)
    except Exception:
        import traceback; return n, None, traceback.format_exc()
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    todo = [a for a in sys.argv[1:]] or [n for n in ORDER if os.path.exists(os.path.join(BUILD, n + '.json'))]; pj = os.path.join(OUT, 'music.json'); bad = 0
    with ProcessPoolExecutor(min(len(todo), 6)) as ex:
        for n, o, r in ex.map(job, todo):
            if o is None: print('FAILED', n, r, flush=True); bad = 1; continue
            Dj = json.load(open(pj, encoding='utf8')) if os.path.exists(pj) else {}; Dj[n] = o; json.dump({k: Dj[k] for k in ORDER if k in Dj}, open(pj, 'w', encoding='utf8'), indent=1, ensure_ascii=False); print(json.dumps(r, default=float), flush=True)
    if not os.environ.get('DRAFT'):
        import joins; joins.close()
    sys.exit(bad)
