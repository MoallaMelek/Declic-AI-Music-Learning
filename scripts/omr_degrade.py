"""Simulated phone photographs of the controlled pages. Synthetic: they are not real photographs."""
import argparse, json, shutil
from pathlib import Path
import cv2
import numpy as np


def photograph(page, rng, strength=1.):
    h, w = page.shape
    pad = int(.05*w)
    page = cv2.copyMakeBorder(page, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=255)
    h, w = page.shape
    # Paper curl: a gentle vertical wave, then a perspective tilt and a rotation of a few degrees.
    x = np.arange(w, dtype=np.float32)
    wave = strength*rng.uniform(2, 7)*np.sin(x/w*np.pi*rng.uniform(.8, 1.6)+rng.uniform(0, 3))
    mx = np.repeat(x[None], h, 0)
    my = np.arange(h, dtype=np.float32)[:, None]+wave[None].astype(np.float32)
    page = cv2.remap(page, mx, my, cv2.INTER_LINEAR, borderValue=255)
    corners = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    shift = rng.uniform(-1, 1, (4, 2))*[.012*w*strength, .02*h*strength]
    page = cv2.warpPerspective(page, cv2.getPerspectiveTransform(corners, np.float32(corners+shift)), (w, h), borderValue=255)
    m = cv2.getRotationMatrix2D((w/2, h/2), rng.uniform(-1.2, 1.2)*strength, 1)
    page = cv2.warpAffine(page, m, (w, h), flags=cv2.INTER_LINEAR, borderValue=255).astype(np.float32)
    # Uneven light, soft focus, sensor noise, JPEG.
    yy, xx = np.mgrid[0:h, 0:w]
    light = 1-.45*strength*np.clip(((xx/w-rng.uniform(0, 1))**2+(yy/h-rng.uniform(0, 1))**2)*rng.uniform(.4, .9), 0, .9)
    page = (page*.82+25)*light
    page = cv2.GaussianBlur(page, (0, 0), rng.uniform(.6, 1.15)*strength)+rng.normal(0, 4*strength, page.shape)
    ok, data = cv2.imencode('.jpg', np.clip(page, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, int(rng.uniform(55, 85))])
    return cv2.imdecode(data, 0)


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument('source', type=Path)
    a.add_argument('out', type=Path)
    a.add_argument('--strength', type=float, default=1.)
    a.add_argument('--seed', type=int, default=20261223)
    o = a.parse_args()
    o.out.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(o.seed)
    for png in sorted(o.source.glob('*.png')):
        cv2.imwrite(str(o.out/png.name), photograph(cv2.imread(str(png), 0), rng, o.strength))
        shutil.copy(png.with_suffix('.musicxml'), o.out)
    print(json.dumps(dict(source=str(o.source.name), strength=o.strength, seed=o.seed)))
