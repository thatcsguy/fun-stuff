"""Turns raw generated images into the game's webp files.
usage: python art.py ui rawDir      signs, symbols, icons, backdrops
       python art.py chars rawDir   characters named in data/picks.json"""
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from key import cut, trim
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'assets')
for d in 'ui c b e s'.split(): os.makedirs(os.path.join(OUT, d), exist_ok=True)
UI = json.load(open(os.path.join(HERE, '..', 'data', 'ui-picks.json')))


def icon_cut(im, solid=False):
    """Studio icons sit on a green or magenta floor with a soft shadow, so key on hue, not brightness."""
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    bg = np.median(np.concatenate([a[:10].reshape(-1, 3), a[:, :10].reshape(-1, 3)]), 0); green = bg[1] > bg[0]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; mx = np.maximum(a.max(-1), .04)
    k = (g - np.maximum(r, b)) / mx if green else (np.minimum(r, b) - g) / mx
    k0 = (bg[1] - max(bg[0], bg[2])) / bg.max() if green else (min(bg[0], bg[2]) - bg[1]) / bg.max()
    m = k / k0; back = m > .6
    lab, n = nd.label(back); keep = np.zeros(n + 1, bool); keep[np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))] = True
    if n and not solid: keep[1:] |= nd.sum(back, lab, np.arange(1, n + 1)) > 300
    keep[0] = False; back = keep[lab]; near = nd.binary_dilation(back, iterations=5)
    al = np.where(back, 0, np.where(near, 1 - np.clip((m - .12) / .5, 0, 1), 1)); zone = nd.binary_dilation(back, iterations=22)
    if solid: al = np.where(nd.binary_fill_holes(al > .5) & ~near, 1, al)
    c = a.copy()
    if green: c[..., 1] = np.minimum(np.where(zone | solid, np.minimum(g, np.maximum(r, b)), g), np.where(b < r * .62, np.maximum(r * .8, b), 1))
    else:
        ex = np.maximum(np.minimum(r, b) - g, 0) * nd.binary_dilation(back, iterations=6) * .9; ex = np.maximum(ex, np.maximum(np.minimum(r, b) - g, 0) * .75 * solid); c[..., 0] -= ex; c[..., 2] -= ex
    lab, n = nd.label(al > .3)
    if n > 1: size = nd.sum(np.ones_like(al), lab, np.arange(1, n + 1)); al = np.where(np.concatenate([[False], size < size.max() * (.2 if solid else .01)])[lab], 0, al)
    if solid: al = al * nd.binary_dilation(al > .5, iterations=2)
    ind = nd.distance_transform_edt(al < .5, return_distances=False, return_indices=True); c = np.where((al < .02)[..., None], c[ind[0], ind[1]], c)
    return Image.fromarray((np.dstack([c, al]) * 255 + .5).clip(0, 255).astype(np.uint8), 'RGBA')


def save(im, p, q=86): im.save(os.path.join(OUT, p + '.webp'), quality=q, method=6)


def src(raw, f):
    f = os.path.join(raw, f + '.png')
    return Image.open(f).convert('RGB') if os.path.exists(f) else None


def ui(raw, only=()):
    for name, p in UI.items():
        if only and name not in only: continue
        f = os.path.join(raw, f'u_{p.get("src", name)}_{p["n"]}.png')
        if not os.path.exists(f): print('missing', name); continue
        im = Image.open(f).convert('RGB')
        if 'crop' in p: w, h = im.size; x0, y0, x1, y1 = p['crop']; im = im.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)))
        if name.startswith(('sym_', 'ico_')):
            im = trim(icon_cut(im, name.startswith('sym_')), 2); s = 256 if name.startswith('sym') else 128; im.thumbnail((s, s), Image.LANCZOS)
        elif name.startswith('sign_'):        # neon on black: light becomes opacity
            q = np.asarray(im.resize((1024, int(1024 * im.height / im.width)), Image.LANCZOS)).astype(np.float32); l = q.max(-1); yy, xx = np.mgrid[0:q.shape[0], 0:q.shape[1]]; edge = np.minimum.reduce([xx, yy, q.shape[1] - 1 - xx, q.shape[0] - 1 - yy]) / 50
            al = np.clip((l - 34) / 170, 0, 1) * np.clip(edge, 0, 1); im = Image.fromarray(np.dstack([q / np.maximum(l, 1)[..., None] * 255 * np.clip(l / 255 * 1.25, 0, 1)[..., None] ** .35, al * 255]).clip(0, 255).astype(np.uint8), 'RGBA')
        if name == 'sym_door': r, g, b, al = im.split(); im = Image.merge('RGBA', [c.point(lambda v: min(255, int(255 * (v / 255) ** .62))) for c in (r, g, b)] + [al])
        elif name == 'bouncer': im = trim(cut(im, 0)); im.thumbnail((760, 760), Image.LANCZOS)
        elif name == 'door': im = trim(icon_cut(im, True), 2); im.thumbnail((420, 420), Image.LANCZOS)
        save(im, 'ui/' + name)


def one(a):
    raw, cid, pk, five = a
    im = trim(cut(Image.open(os.path.join(raw, f'c_{cid}_{pk["c"]}.png')), pk.get('loose', 0)))
    if pk.get('pink') == 0:                                # nobody pink here, so any pink is backdrop glow
        q = np.asarray(im).astype(np.float32); t = np.clip((np.minimum(q[..., 0], q[..., 2]) - q[..., 1] - 8) / 24, 0, 1) * (q[..., :3].max(-1) > 95); near = nd.binary_dilation(q[..., 3] < 20, iterations=70)
        q[..., 3] *= 1 - t * near; im = Image.fromarray(q.clip(0, 255).astype(np.uint8), 'RGBA')
    big = im.copy(); big.thumbnail((1200, 1500 if five else 1300), Image.LANCZOS); save(big, 'c/' + cid, 88)
    # small standee with a clear white acrylic edge
    s = im.copy(); s.thumbnail((420, 420), Image.LANCZOS); pad = 9; c = Image.new('RGBA', (s.width + pad * 2, s.height + pad * 2), (255, 255, 255, 0)); al = Image.new('L', c.size, 0); al.paste(s.getchannel('A'), (pad, pad))
    d = nd.distance_transform_edt(np.asarray(al) < 110); rim = Image.fromarray((np.clip(6.5 - d, 0, 1) * 255).astype(np.uint8)); base = Image.new('RGBA', c.size, (255, 246, 240, 0)); base.putalpha(rim); layer = Image.new('RGBA', c.size, (0, 0, 0, 0)); layer.paste(s, (pad, pad)); save(Image.alpha_composite(base, layer), 's/' + cid, 84)
    b = src(raw, f'b_{cid}_{pk.get("b", 0)}')
    if b: save(b, 'b/' + cid, 80)
    e = src(raw, f'e_{cid}_{pk.get("e", 0)}') if five else None
    if e: save(e, 'e/' + cid, 84)
    return cid


if __name__ == '__main__':
    if sys.argv[1] == 'ui': ui(sys.argv[2], sys.argv[3:])
    else:
        picks = json.load(open(os.path.join(HERE, '..', 'data', 'picks.json'))); fives = {l.split('|')[1] for l in open(os.path.join(HERE, '..', 'data', 'roster.txt'), encoding='utf8') if l.startswith('5|')}
        only = set(sys.argv[3:]); work = [(sys.argv[2], k, v, k in fives) for k, v in picks.items() if not only or k in only]
        with ProcessPoolExecutor(6) as ex:
            for c in ex.map(one, work): print(c, end=' ', flush=True)
