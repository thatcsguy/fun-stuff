# Where to close each loop. The files carry real music half a second past both ends of the loop, so the join may lie anywhere in that overlap, as long as both ends move together. The codecs leave small errors
# that differ at the two ends; this finds the place where MP3 and Opus both pass from one end to the other with the least step and the least change of slope, and writes it into music.json.
#   python -B tools/joins.py
from paths import OUT
import os, json, numpy as np, soundfile as sf
def close():
    pj = os.path.join(OUT, 'music.json'); J = json.load(open(pj, encoding='utf8'))
    for n, o in J.items():
        if not o['loop']: continue
        cost = 0; keep = []; L = o['loop_s'] if 'loop_s' in o else o['loopEnd'] - o['loopStart']; k = np.arange(int((o['offset'] + .02) * 48000), int((o['offset'] + .40) * 48000)); q = k + L * 48000; i = np.floor(q).astype(int); f = (q - i)[:, None]
        for e in ('mp3', 'ogg'):
            x = sf.read(os.path.join(OUT, f'{n}.{e}'))[0]; typ = np.percentile(np.abs(np.diff(x[k], axis=0)), 50) + 1e-6; at = lambda j: x[i + j] * (1 - f) + x[i + j + 1] * f
            d0 = np.abs(at(0) - x[k]).max(1); d1 = np.abs((at(0) - at(-1)) - (x[k + 1] - x[k])).max(1); c = (d0 + .5 * d1) / typ; keep.append((d0, typ)); cost = np.maximum(cost, c)
        b = int(np.argmin(cost)); o['loopStart'] = round(k[b] / 48000, 7); o['loopEnd'] = round(k[b] / 48000 + L, 7); print(n, f"loop closes {k[b] / 48000 - o['offset']:.4f} s after the bar line; step of the codec there against the usual movement of the music: " + ', '.join(f'{d[b] / t:.3f} (at the bar line {d[0] / t:.2f})' for d, t in keep))
    json.dump(J, open(pj, 'w', encoding='utf8'), indent=1, ensure_ascii=False)
if __name__ == '__main__': close()
