#!/usr/bin/env python3
"""Extract neon-tube centerlines for 'Sophia' + heart from Sacramento.

Pipeline: fontTools glyph outlines -> PIL raster -> skimage skeletonize
-> graph walk into polylines -> prune spurs -> Chaikin smooth -> JSON
in meters. Run with the blender-track venv python.
"""
import json, math
import numpy as np
from PIL import Image, ImageDraw
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
from skimage.morphology import skeletonize

FONT = "/home/hatch/workspace/opensign3d-v2/app/public/fonts/Sacramento-Regular.ttf"
WORD = "Sophia"
OUT = "/home/hatch/workspace/opensign3d-v2/blender-track/sign_paths.json"

PX_PER_UNIT = 0.55          # raster density (font units -> px)
SIGN_WORD_WIDTH_M = 1.18    # word alone; heart adds ~0.34 m

font = TTFont(FONT)
upm = font["head"].unitsPerEm
gs = font.getGlyphSet()
cmap = font.getBestCmap()
kern = {}
if "kern" in font:
    for kt in font["kern"].kernTables:
        kern.update(getattr(kt, "kernTable", {}) or {})

# ---- layout: advances + kerning -------------------------------------------
glyphs, advs, kerns = [], [], []
pen_x = 0.0
for i, ch in enumerate(WORD):
    gname = cmap[ord(ch)]
    if i > 0:
        k = kern.get((glyphs[-1], gname), 0)
        kerns.append(k)
        pen_x += k
    glyphs.append(gname)
    advs.append(gs[gname].width)
    pen_x += gs[gname].width
word_units = pen_x

# ---- rasterize the word ----------------------------------------------------
W = int((word_units + upm * 0.85) * PX_PER_UNIT) + 80
H = int(upm * 1.15 * PX_PER_UNIT)
BASE_Y = int(upm * 0.78 * PX_PER_UNIT)   # baseline height from bottom (px)
img = Image.new("L", (W, H), 0)
dr = ImageDraw.Draw(img)

def flatten(ops, steps=14):
    """RecordingPen ops -> list of polygons (lists of (x,y) font units)."""
    polys, cur, start, last = [], [], None, None
    for op, pts in ops:
        if op == "moveTo":
            if cur: polys.append(cur)
            cur = [pts[0]]; start = pts[0]; last = pts[0]
        elif op == "lineTo":
            cur.append(pts[0]); last = pts[0]
        elif op == "curveTo":
            p0 = last; p1, p2, p3 = pts
            for s in range(1, steps + 1):
                t = s / steps; mt = 1 - t
                x = mt**3*p0[0] + 3*mt*mt*t*p1[0] + 3*mt*t*t*p2[0] + t**3*p3[0]
                y = mt**3*p0[1] + 3*mt*mt*t*p1[1] + 3*mt*t*t*p2[1] + t**3*p3[1]
                cur.append((x, y))
            last = pts[-1]
        elif op == "qCurveTo":
            # expand quadratic (possibly implied on-curve) to segments
            seq = list(pts); p0 = last
            # fontTools gives explicit points incl. implied handling via pen;
            # here treat consecutive pairs simply
            for s in range(1, steps + 1):
                pass
            for p in seq:
                cur.append(p)
            last = seq[-1]
        elif op in ("closePath", "endPath"):
            if cur: polys.append(cur)
            cur = []
    if cur: polys.append(cur)
    return polys

x_off = 40.0
pen = 0.0
for i, gname in enumerate(glyphs):
    if i > 0:
        pen += kerns[i - 1]
    rp = RecordingPen()
    gs[gname].draw(rp)
    for poly in flatten(rp.value):
        pts = [((x_off + pen + x) * PX_PER_UNIT,
                BASE_Y - y * PX_PER_UNIT) for (x, y) in poly]
        if len(pts) > 2:
            dr.polygon(pts, fill=255)
    pen += advs[i]

# ---- heart outline: authored directly as a parametric centreline ----------
# (skeletonizing a thick ring leaves medial-axis ticks at the cusps;
#  the parametric curve IS the tube centreline we want)
hx = x_off + word_units + upm * 0.16          # heart centre, font units
hy = upm * 0.52                               # heart centre height (baseline ref)
hs = upm * 0.30                               # heart size

mask = np.array(img) > 0
img.save("/home/hatch/workspace/opensign3d-v2/blender-track/sign_mask.png")

# ---- skeletonize + walk the graph ------------------------------------------
skel = skeletonize(mask)
ys, xs = np.nonzero(skel)
pix = set(zip(xs.tolist(), ys.tolist()))

def neighbours(p):
    x, y = p
    return [(x + dx, y + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)
            if (dx or dy) and (x + dx, y + dy) in pix]

deg = {p: len(neighbours(p)) for p in pix}
junctions = {p for p, d in deg.items() if d > 2}
endpoints = {p for p, d in deg.items() if d == 1}
special = junctions | endpoints          # segment boundary pixels

# label junction blobs (8-connected clusters) so intra-blob micro-edges
# can be skipped entirely
blob = {}
_bid = 0
for j in junctions:
    if j in blob:
        continue
    _bid += 1
    stack = [j]
    blob[j] = _bid
    while stack:
        c = stack.pop()
        for n in neighbours(c):
            if n in junctions and n not in blob:
                blob[n] = _bid
                stack.append(n)

def ekey(a, b):
    return (a, b) if a <= b else (b, a)

visited = set()
paths = []

def walk(start, first):
    """Walk from a special pixel through degree-2 pixels to the next
    special pixel (or back to start for a pure cycle)."""
    path = [start, first]
    visited.add(ekey(start, first))
    prev, cur = start, first
    while cur not in special:
        nxts = [n for n in neighbours(cur) if n != prev]
        if not nxts:
            break
        nxt = nxts[0]
        visited.add(ekey(cur, nxt))
        path.append(nxt)
        prev, cur = cur, nxt
    return path

for p in list(special):
    for n in neighbours(p):
        if p in junctions and n in junctions and blob.get(p) == blob.get(n):
            visited.add(ekey(p, n))      # intra-blob edge: not a segment
            continue
        if ekey(p, n) not in visited:
            paths.append(walk(p, n))
# pure cycles (closed loops with no special pixel at all)
for p in list(pix):
    if deg[p] == 2:
        for n in neighbours(p):
            if ekey(p, n) not in visited:
                cyc = walk(p, n)
                if len(cyc) > 3:
                    paths.append(cyc)

# ---- prune short spurs ending at free endpoints -----------------------------
def path_len(pl):
    return sum(math.hypot(pl[i+1][0]-pl[i][0], pl[i+1][1]-pl[i][1])
               for i in range(len(pl) - 1))

clean = []
for pl in paths:
    ends_free = (deg.get(pl[0], 0) == 1) or (deg.get(pl[-1], 0) == 1)
    if ends_free and path_len(pl) < 34:
        continue                      # skeleton spur (stroke is ~58 px wide)
    if len(pl) >= 2:
        clean.append(pl)

# ---- simplify + Chaikin smooth ----------------------------------------------
def chaikin(pl, iters=3):
    for _ in range(iters):
        out = [pl[0]]
        for i in range(len(pl) - 1):
            a, b = pl[i], pl[i + 1]
            out.append((0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]))
            out.append((0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]))
        out.append(pl[-1])
        pl = out
    return pl

def thin(pl, min_d=2.2):
    out = [pl[0]]
    for p in pl[1:-1]:
        if math.hypot(p[0]-out[-1][0], p[1]-out[-1][1]) >= min_d:
            out.append(p)
    out.append(pl[-1])
    return out

scale = SIGN_WORD_WIDTH_M / (word_units / upm)   # meters per em-scaled unit
m_per_px = (1.0 / PX_PER_UNIT) / upm * scale
x0_units = x_off
out_paths = []
for pl in clean:
    sm = thin(chaikin(pl, 3), 2.0)
    pts = [[(px - x0_units * PX_PER_UNIT) * m_per_px,
            (BASE_Y - py) * m_per_px] for (px, py) in sm]
    plen = sum(math.hypot(pts[i+1][0]-pts[i][0], pts[i+1][1]-pts[i][1])
               for i in range(len(pts) - 1))
    if len(pts) >= 2 and plen >= 0.008:
        out_paths.append(pts)

# append the heart as one closed centreline path, in metres
u2m = scale / upm
heart_m = []
for i in range(161):
    t = 2 * math.pi * i / 160
    x = 16 * math.sin(t) ** 3
    y = (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t)
         - math.cos(4 * t))
    heart_m.append([(hx + x / 16 * hs - x_off) * u2m,
                    (hy + y / 16 * hs) * u2m])
out_paths.append(heart_m)

allx = [p[0] for pl in out_paths for p in pl]
ally = [p[1] for pl in out_paths for p in pl]
json.dump({"paths": out_paths,
           "bbox": [min(allx), min(ally), max(allx), max(ally)]},
          open(OUT, "w"))
print(f"paths: {len(out_paths)}  points: {sum(len(p) for p in out_paths)}")
print(f"bbox m: x {min(allx):.2f}..{max(allx):.2f}  y {min(ally):.2f}..{max(ally):.2f}")
print(f"word advance: {word_units:.0f} units (upm {upm}), kern pairs used: {len(kerns)}")
