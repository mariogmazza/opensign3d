#!/usr/bin/env python3
"""Procedural wood-plank floor texture (colour) via PIL + numpy."""
import math, random
import numpy as np
from PIL import Image, ImageDraw

random.seed(11)
np.random.seed(11)
S = 1024
img = np.zeros((S, S, 3), dtype=np.float32)
PLANKS = 6
ph = S // PLANKS

for p in range(PLANKS):
    y0 = p * ph
    # per-plank warm oak base
    base = np.array([0.62, 0.47, 0.33]) * random.uniform(0.88, 1.08)
    img[y0:y0 + ph, :, :] = base
    # long grain streaks
    for _ in range(46):
        gy = y0 + random.randint(2, ph - 3)
        amp = random.uniform(0.02, 0.075) * random.choice([-1, 1])
        phase = random.uniform(0, 6.28)
        wav = random.uniform(0.004, 0.012)
        xs = np.arange(S)
        ys = gy + 2.2 * np.sin(xs * wav + phase)
        for x in range(S):
            yy = int(ys[x])
            if y0 <= yy < y0 + ph:
                img[yy, x] = np.clip(img[yy, x] * (1 + amp), 0, 1)
    # a couple of soft knots
    for _ in range(random.randint(0, 2)):
        kx, ky = random.randint(60, S - 60), y0 + random.randint(12, ph - 12)
        for r in range(9, 0, -1):
            f = 1 - 0.05 * (10 - r) / 9
            yy, xx = np.mgrid[ky - r:ky + r, kx - r * 2:kx + r * 2]
            m = ((xx - kx) / (r * 2)) ** 2 + ((yy - ky) / r) ** 2 <= 1
            img[ky - r:ky + r, kx - r * 2:kx + r * 2][m] *= f
    # plank seam (dark line) + butt joints
    img[y0:y0 + 2, :, :] *= 0.45
    jx = random.randint(100, S - 100)
    img[y0:y0 + ph, jx:jx + 2, :] *= 0.5

# fine noise over everything, then lighten, cool and desaturate a touch
noise = np.random.normal(0, 0.012, (S, S, 1)).astype(np.float32)
img = np.clip(img + noise, 0, 1)
img = np.clip(img * np.array([0.80, 0.79, 0.80]), 0, 1)
lum = img.mean(axis=2, keepdims=True)
img = np.clip(img * 0.76 + lum * 0.24, 0, 1)
out = Image.fromarray((img * 255).astype(np.uint8), "RGB")
out.save("/home/hatch/workspace/opensign3d-v2/blender-track/tex/wood_floor.png")
print("wood_floor.png written")
