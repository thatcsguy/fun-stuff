"""Cuts a character off its flat green or magenta backdrop.
usage: python key.py in.png out.png [maxHeight]"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd


def cut(im, loose=False):
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    edge = np.concatenate([a[:12].reshape(-1, 3), a[:, :12].reshape(-1, 3), a[:, -12:].reshape(-1, 3)])
    bg = np.median(edge, 0)
    green = bg[1] > bg[0] and bg[1] > bg[2]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    k = g - np.maximum(r, b) if green else np.minimum(r, b) - g
    k0 = bg[1] - max(bg[0], bg[2]) if green else min(bg[0], bg[2]) - bg[1]
    m = np.clip(k / k0, 0, 1.2)
    dist = np.abs(a - bg).sum(-1)
    solid = (m > .72) & (dist < .55)
    lab, n = nd.label(solid)
    keep = np.zeros(n + 1, bool)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    keep[border] = True
    # enclosed gaps (between arm and body, inside hair loops) must match the backdrop closely
    idx = np.arange(1, n + 1)
    if n:
        size = nd.sum(solid, lab, idx)
        d = nd.mean(dist, lab, idx)
        keep[1:] |= (size > 25) & (d < .2)
    keep[0] = False
    back = keep[lab]
    if loose:   # the drawing has a glow tinted by the backdrop: follow it inwards
        back = nd.binary_propagation(back, mask=back | ((m > .16) & (a.max(-1) > .42)))
    # a floor shadow is the backdrop's own hue, only darker, down by the feet
    mx = np.maximum(a.max(-1), .02)
    hue = (k / mx) / (k0 / bg.max())
    low = np.zeros_like(back)
    low[int(a.shape[0] * .84):] = True
    back = nd.binary_propagation(back, mask=back | (low & (hue > .62) & (mx > .12)))
    near = nd.binary_dilation(back, iterations=5)
    alpha = np.where(back, 0, np.where(near, 1 - np.clip((m - .06) / .8, 0, 1), 1))
    al = np.maximum(alpha, .05)[..., None]
    c = np.where((alpha < 1)[..., None], np.clip((a - (1 - alpha[..., None]) * bg) / al, 0, 1), a)
    zone = nd.binary_dilation(back, iterations=9)   # take the backdrop's tint off the rim
    if green:
        lim = np.maximum(c[..., 0], c[..., 2])
        c[..., 1] = np.where(zone, np.minimum(c[..., 1], lim), c[..., 1])
    else:
        ex = np.maximum(np.minimum(c[..., 0], c[..., 2]) - c[..., 1], 0) * zone * .85
        c[..., 0] -= ex
        c[..., 2] -= ex
    # drop floating specks
    lab, n = nd.label(alpha > .3)
    if n > 1:
        size = nd.sum(np.ones_like(alpha), lab, np.arange(1, n + 1))
        bad = np.concatenate([[False], size < 60])
        alpha = np.where(bad[lab], 0, alpha)
    # bleed colour outward so filtering never picks up the backdrop
    ind = nd.distance_transform_edt(alpha < .5, return_distances=False, return_indices=True)
    c = np.where((alpha < .02)[..., None], c[ind[0], ind[1]], c)
    return Image.fromarray((np.dstack([c, alpha]) * 255 + .5).clip(0, 255).astype(np.uint8), 'RGBA')


def trim(im, pad=6):
    x0, y0, x1, y1 = im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


if __name__ == '__main__':
    trim(cut(Image.open(sys.argv[1]))).save(sys.argv[2])
