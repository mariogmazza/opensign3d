#!/usr/bin/env python3
"""OpenSign3D Blender track — photoreal bedroom presentation render.

'Sophia' pink script neon over a daybed, Cycles + compositor glare.
Run: blender -b --python build_bedroom.py -- <version> [quick]
Outputs shots/blender-bedroom-night-<version>.png and scene.blend
"""
import bpy, json, math, os, random, sys
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
VERSION = argv[0] if argv else "v1"
QUICK = "quick" in argv

BASE = "/home/hatch/workspace/opensign3d-v2/blender-track"
random.seed(7)
np.random.seed(7)

# ---------------------------------------------------------------- parameters
PINK = (1.0, 0.16, 0.48)
SIGN_SCALE = 0.95
SIGN_CENTRE = Vector((-0.50, 0.014, 1.77))   # world centre of sign bbox
NEON_EMISSION = 22.0
SIGN_LIGHT_A = 16.0                          # pink point, left of sign
SIGN_LIGHT_B = 13.0                          # pink point, right of sign
SIGN_LIGHT_SPILL = 9.0                       # pink point over the bed
LAMP_ENERGY = 4.0
FILL_ENERGY = 0.4
EXPOSURE = 1.0

# ---------------------------------------------------------------- scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------- helpers
def principled(name, color, rough=0.85, sheen=0.0, sheen_col=(1, 1, 1),
               metallic=0.0, emission=None, emit_str=0.0, noise_bump=0.0,
               noise_scale=40.0, img=None, img_repeat=None, bump_img=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    if sheen > 0:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        bsdf.inputs["Sheen Tint"].default_value = (*sheen_col, 1)
        bsdf.inputs["Sheen Roughness"].default_value = 0.55
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    nt = m.node_tree
    if img:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(img)
        if img_repeat:
            tex.image.size  # noqa - keep
            tex.extension = 'REPEAT'
            mapping = nt.nodes.new("ShaderNodeMapping")
            mapping.inputs["Scale"].default_value = tuple(img_repeat)
            coord = nt.nodes.new("ShaderNodeTexCoord")
            nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
            nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if bump_img > 0:
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = bump_img
            bump.inputs["Distance"].default_value = 0.012
            nt.links.new(tex.outputs["Color"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if noise_bump > 0:
        tex = nt.nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = noise_scale
        tex.inputs["Detail"].default_value = 3.0
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = noise_bump
        bump.inputs["Distance"].default_value = 0.004
        nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m

def box(name, loc, dims, mat, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.dimensions = dims
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = o.modifiers.new("bev", "BEVEL")
        mod.width = bevel
        mod.segments = 3
    if mat:
        o.data.materials.append(mat)
    return o

def cyl(name, loc, r1, r2, depth, mat, verts=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2,
                                    depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    if mat:
        o.data.materials.append(mat)
    return o

def ball(name, loc, scale, mat, seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2,
                                         location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    for p in o.data.polygons:
        p.use_smooth = True
    if mat:
        o.data.materials.append(mat)
    return o

# ------------------------------------------------------- fabric textures
# Plain-weave texture generated in-memory (thread-level shading + per-thread
# tint) — used as bump + subtle colour modulation for all cloth materials,
# so fabric reads as woven cloth instead of smooth CG foam.
def weave_image(size=512, threads=120):
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    cell = size / threads
    tx = (xx // cell).astype(np.int32)
    ty = (yy // cell).astype(np.int32)
    fx = (xx % cell) / cell
    fy = (yy % cell) / cell
    over = ((tx + ty) % 2) == 0
    sw = np.sin(fx * np.pi) ** 0.8
    sf = np.sin(fy * np.pi) ** 0.8
    g = np.where(over, 0.45 + 0.55 * sw, 0.45 + 0.55 * sf)
    g *= 0.90 + 0.10 * np.minimum(sw, sf)
    rng = np.random.default_rng(3)
    tint_x = rng.uniform(0.94, 1.04, threads + 2).astype(np.float32)
    tint_y = rng.uniform(0.94, 1.04, threads + 2).astype(np.float32)
    g = g * np.where(over, tint_x[tx], tint_y[ty])
    img = bpy.data.images.new("WeaveTex", size, size, alpha=False)
    rgba = np.empty((size, size, 4), np.float32)
    rgba[..., 0] = g; rgba[..., 1] = g; rgba[..., 2] = g; rgba[..., 3] = 1.0
    img.pixels = rgba.ravel().tolist()
    img.pack()
    return img

WEAVE = weave_image()

def fabric_mat(name, color, rough=0.94, sheen=0.7, sheen_col=(1, 0.87, 0.9),
               repeat=(26, 26, 26), bump_str=0.5, tint=0.25, sss=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    if sss > 0:
        # whisper of subsurface: soft light wrap in the cloth, the way
        # studio fabric shaders avoid a hard CG terminator
        bsdf.inputs["Subsurface Weight"].default_value = sss
        bsdf.inputs["Subsurface Radius"].default_value = (0.012, 0.006, 0.004)
    if sheen > 0:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        bsdf.inputs["Sheen Tint"].default_value = (*sheen_col, 1)
        bsdf.inputs["Sheen Roughness"].default_value = 0.55
    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = tuple(repeat)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = WEAVE
    tex.extension = 'REPEAT'
    nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs["Factor"].default_value = tint
    mix.inputs["A"].default_value = (*color, 1)
    nt.links.new(tex.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_str
    bump.inputs["Distance"].default_value = 0.0025
    nt.links.new(tex.outputs["Color"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    # weave also drives roughness: thread crowns polish slightly, thread
    # valleys stay matte — pore-level variation, nothing CG-uniform
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.30
    mr.inputs["From Max"].default_value = 0.80
    mr.inputs["To Min"].default_value = max(0.55, rough - 0.14)
    mr.inputs["To Max"].default_value = min(1.0, rough + 0.06)
    nt.links.new(tex.outputs["Color"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])
    return m

# Knit throw texture: blush ground, cream stripes near both short ends,
# weave shading baked in. Consumed via the mesh's UV layer.
def throw_image(size=512):
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    img = np.ones((size, size, 3), np.float32) * \
        np.array([0.90, 0.735, 0.735], np.float32)
    v = yy / size
    stripe = ((np.abs(v - 0.075) < 0.016) | (np.abs(v - 0.125) < 0.008) |
              (np.abs(v - 0.925) < 0.016) | (np.abs(v - 0.875) < 0.008))
    img[stripe] = np.array([0.96, 0.92, 0.87], np.float32)
    cell = size / 160
    tx = (xx // cell).astype(int); ty = (yy // cell).astype(int)
    fx = (xx % cell) / cell; fy = (yy % cell) / cell
    over = ((tx + ty) % 2) == 0
    g = np.where(over, 0.5 + 0.5 * np.sin(fx * np.pi),
                 0.5 + 0.5 * np.sin(fy * np.pi))
    img *= (0.90 + 0.14 * g)[..., None]
    rng = np.random.default_rng(5)
    mot = rng.uniform(0.97, 1.03, (16, 16)).astype(np.float32)
    mot = np.kron(mot, np.ones((size // 16, size // 16), np.float32))
    img *= mot[..., None]
    im = bpy.data.images.new("ThrowTex", size, size, alpha=False)
    rgba = np.empty((size, size, 4), np.float32)
    rgba[..., :3] = np.clip(img, 0, 1); rgba[..., 3] = 1.0
    im.pixels = rgba.ravel().tolist()
    im.pack()
    return im

THROW_IMG = throw_image()

def throw_mat_build():
    m = bpy.data.materials.new("ThrowKnit")
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.97
    bsdf.inputs["Sheen Weight"].default_value = 0.6
    bsdf.inputs["Sheen Tint"].default_value = (1.0, 0.82, 0.84, 1)
    bsdf.inputs["Sheen Roughness"].default_value = 0.6
    coord = nt.nodes.new("ShaderNodeTexCoord")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = THROW_IMG
    nt.links.new(coord.outputs["UV"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.5
    bump.inputs["Distance"].default_value = 0.002
    nt.links.new(tex.outputs["Color"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m

# Wall paint: large-scale colour mottling + fine orange-peel bump —
# real painted drywall is never CG-flat.
def paint_mat(name, color, rough=0.94):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    coord = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 2.5
    n1.inputs["Detail"].default_value = 3.0
    nt.links.new(coord.outputs["Generated"], n1.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs["Factor"].default_value = 0.10
    mix.inputs["A"].default_value = (*color, 1)
    nt.links.new(n1.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = 90.0
    n2.inputs["Detail"].default_value = 2.0
    nt.links.new(coord.outputs["Generated"], n2.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.18
    bump.inputs["Distance"].default_value = 0.0015
    nt.links.new(n2.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m

# ---------------------------------------------------------------- materials
wall_mat = paint_mat("WallModern", (0.40, 0.335, 0.375), rough=0.94)
floor_mat = principled("FloorWood", (1, 1, 1), rough=0.65,
                       img=f"{BASE}/tex/wood_floor.png",
                       img_repeat=(2.6, 4.5, 1), bump_img=0.25)
white_paint = principled("WhitePaint", (0.93, 0.90, 0.88), rough=0.52,
                         noise_bump=0.15, noise_scale=60.0)
duvet_mat = fabric_mat("Duvet", (0.93, 0.80, 0.81), rough=0.94, sheen=0.7,
                       repeat=(30, 20, 20), bump_str=0.55, tint=0.30, sss=0.05)
pillow_mat = fabric_mat("Pillow", (0.97, 0.92, 0.91), rough=0.94, sheen=0.65,
                        repeat=(16, 16, 16), bump_str=0.5, tint=0.25, sss=0.08)
sham_mat = fabric_mat("PillowSham", (0.94, 0.815, 0.825), rough=0.94,
                      sheen=0.65, repeat=(16, 16, 16), bump_str=0.5, tint=0.28,
                      sss=0.08)
throw_mat = throw_mat_build()
wood_light = principled("WoodWalnut", (1, 1, 1), rough=0.55,
                        img=f"{BASE}/tex/wood_nightstand.png", bump_img=0.3)
rug_mat = principled("Rug", (0.84, 0.71, 0.70), rough=1.0, sheen=0.4,
                     sheen_col=(1.0, 0.82, 0.84), noise_bump=0.7,
                     noise_scale=180.0)
plush_pink = principled("PlushPink", (0.94, 0.76, 0.78), rough=1.0, sheen=0.9,
                        sheen_col=(1.0, 0.85, 0.87), noise_bump=0.7,
                        noise_scale=320.0)
plush_white = principled("PlushWhite", (0.96, 0.93, 0.91), rough=1.0,
                         sheen=0.9, sheen_col=(1, 0.95, 0.95),
                         noise_bump=0.7, noise_scale=320.0)
plush_lilac = principled("PlushLilac", (0.78, 0.68, 0.85), rough=1.0,
                         sheen=0.9, sheen_col=(0.9, 0.85, 1.0),
                         noise_bump=0.7, noise_scale=320.0)
book_cols = [(0.75, 0.55, 0.5), (0.55, 0.65, 0.6), (0.8, 0.7, 0.55),
             (0.6, 0.55, 0.7)]
dark_mat = principled("Dark", (0.05, 0.045, 0.045), rough=0.7)

# ---------------------------------------------------------------- room shell
# floor: y from wall (0) toward camera (+y), x left(-)..right(+), z up
box("Floor", (0, 2.1, -0.02), (7.4, 4.6, 0.04), floor_mat)
box("BackWall", (0, -0.03, 1.35), (7.4, 0.06, 2.7), wall_mat)
box("SideWall", (2.05, 2.1, 1.35), (0.06, 4.6, 2.7), wall_mat)
box("FarWall", (-3.30, 2.1, 1.35), (0.06, 4.6, 2.7), wall_mat)
box("Ceiling", (0, 2.1, 2.72), (7.4, 4.6, 0.04),
    principled("CeilingMat", (0.33, 0.28, 0.315), rough=0.95,
               noise_bump=0.1, noise_scale=8.0))
box("BaseBack", (0, 0.015, 0.05), (5.6, 0.03, 0.10), white_paint)
box("BaseSide", (2.005, 2.1, 0.05), (0.03, 4.6, 0.10), white_paint)
# rug in front of the bed
box("Rug", (-0.5, 1.62, 0.008), (2.6, 1.15, 0.016), rug_mat, bevel=0.006)

# ---------------------------------------------------------------- the bed
BX0, BX1 = -1.55, 0.45          # bed extent along x (head at BX1)
BY0, BY1 = 0.06, 1.06           # wall -> front edge
BTOP = 0.60                     # mattress top height
# platform + mattress
box("BedBase", ((BX0 + BX1) / 2, (BY0 + BY1) / 2, 0.30),
    (BX1 - BX0, BY1 - BY0, 0.34), white_paint)
box("Mattress", ((BX0 + BX1) / 2, (BY0 + BY1) / 2, 0.50),
    (BX1 - BX0 - 0.04, BY1 - BY0 - 0.04, 0.20),
    principled("Mattress", (0.95, 0.92, 0.90), rough=0.95,
               noise_bump=0.3, noise_scale=140.0), bevel=0.045)
# headboard (left end) + footboard (right end): posts + slats
def slatted_panel(name, x, h_top, h_bot=0.28):
    z_c = (h_top + 0.10) / 2
    box(name + "PostA", (x, BY0 + 0.03, z_c), (0.042, 0.042, h_top - 0.10),
        white_paint, bevel=0.006)
    box(name + "PostB", (x, BY1 - 0.03, z_c), (0.042, 0.042, h_top - 0.10),
        white_paint, bevel=0.006)
    box(name + "TopRail", (x, (BY0 + BY1) / 2, h_top - 0.028),
        (0.034, BY1 - BY0, 0.055), white_paint, bevel=0.007)
    box(name + "MidRail", (x, (BY0 + BY1) / 2, h_bot),
        (0.03, BY1 - BY0, 0.05), white_paint, bevel=0.006)
    n = 11
    for i in range(n):
        y = BY0 + 0.10 + i * (BY1 - BY0 - 0.20) / (n - 1)
        box(f"{name}Slat{i}", (x, y, (h_top + h_bot) / 2 - 0.02),
            (0.02, 0.04, h_top - h_bot - 0.12), white_paint, bevel=0.004)
slatted_panel("Head", BX1 - 0.03, 1.18)
slatted_panel("Foot", BX0 + 0.03, 0.88)
# front guard rail (daybed side facing camera)
box("RailTop", ((BX0 + BX1) / 2, BY1 - 0.01, 0.80),
    (BX1 - BX0 - 0.1, 0.032, 0.05), white_paint, bevel=0.007)
for i in range(15):
    x = BX0 + 0.14 + i * (BX1 - BX0 - 0.28) / 14
    box(f"RailSlat{i}", (x, BY1 - 0.01, 0.575), (0.036, 0.02, 0.37),
        white_paint, bevel=0.004)

# ---- duvet: subdivided surface with folds + front drape
def fractal_noise(nx, ny, octaves=4):
    out = np.zeros((ny, nx))
    amp, total = 1.0, 0.0
    for o in range(octaves):
        gx = max(2, nx // (2 ** (3 - o))) if o < 3 else nx // 2
        gy = max(2, ny // (2 ** (3 - o))) if o < 3 else ny // 2
        g = np.random.rand(gy + 1, gx + 1)
        xs = np.linspace(0, gx, nx)
        ys = np.linspace(0, gy, ny)
        xf = np.clip(xs - np.floor(xs), 0, 1); yf = np.clip(ys - np.floor(ys), 0, 1)
        gpad = np.pad(g, ((0, 1), (0, 1)), mode="edge")
        x0 = np.floor(xs).astype(int); y0 = np.floor(ys).astype(int)
        layer = np.zeros((ny, nx))
        for j in range(ny):
            for i in range(nx):
                a = gpad[y0[j], x0[i]]; b = gpad[y0[j], x0[i] + 1]
                c = gpad[y0[j] + 1, x0[i]]; d = gpad[y0[j] + 1, x0[i] + 1]
                layer[j, i] = (a * (1 - xf[i]) * (1 - yf[j]) + b * xf[i] * (1 - yf[j])
                               + c * (1 - xf[i]) * yf[j] + d * xf[i] * yf[j])
        out += layer * amp
        total += amp
        amp *= 0.5
    return out / total

def noise2(nx, ny, cx, cy, rng):
    """Smooth value noise, shape (ny, nx), values in [0, 1]."""
    g = rng.random((cy + 1, cx + 1))
    xs = np.linspace(0, cx, nx); ys = np.linspace(0, cy, ny)
    x0 = np.minimum(np.floor(xs).astype(int), cx - 1)
    y0 = np.minimum(np.floor(ys).astype(int), cy - 1)
    xf = xs - x0; yf = ys - y0
    sx = xf * xf * (3 - 2 * xf); sy = yf * yf * (3 - 2 * yf)
    Ia = g[np.ix_(y0, x0)]; Ib = g[np.ix_(y0, x0 + 1)]
    Ic = g[np.ix_(y0 + 1, x0)]; Id = g[np.ix_(y0 + 1, x0 + 1)]
    top = Ia * (1 - sx) + Ib * sx
    bot = Ic * (1 - sx) + Id * sx
    return top * (1 - sy)[:, None] + bot * sy[:, None]

NX, NP = 150, 84
# profile: (y, z) from head (wall side) over the top and down the front
prof = []
for j in range(NP):
    t = j / (NP - 1)
    if t < 0.78:                                   # top surface
        y = 0.10 + (BY1 - 0.10) * (t / 0.78)
        z = BTOP + 0.045
    else:                                          # front drape
        tt = (t - 0.78) / 0.22
        y = BY1 + 0.035 * math.sin(tt * math.pi / 2)
        z = (BTOP + 0.045) - (BTOP - 0.225) * tt
    prof.append((y, z))
# Cloth fold field (zero-mean everywhere — no low-frequency dome):
# anisotropic mid folds (crests run across the bed width), fine rumple,
# deliberate crease valleys, and a turned-down fold band at the head end.
_rng = np.random.default_rng(11)
_mid = noise2(NX, NP, 14, 3, _rng); _mid -= _mid.mean()
_fine = noise2(NX, NP, 44, 26, _rng); _fine -= _fine.mean()
_xs = np.array([BX0 + 0.05 + (BX1 - BX0 - 0.10) * i / (NX - 1)
                for i in range(NX)])
_creases = [(-1.12, 0.045, 0.026, 0.05), (-0.52, 0.035, 0.022, -0.04),
            (0.02, 0.05, 0.018, 0.03)]
def _drape_fold(x):
    return (0.014 * math.sin(x * 23.0 + 1.7) + 0.009 * math.sin(x * 38.0 + 4.2)
            + 0.005 * math.sin(x * 67.0 + 0.3))
verts, faces = [], []
for j, (py, pz) in enumerate(prof):
    t = j / (NP - 1)
    for i in range(NX):
        x = _xs[i]
        y, z = py, pz
        if t < 0.78:                                   # top surface
            h = 0.066 * _mid[j, i] + 0.011 * _fine[j, i]
            for xc, w, d, drift in _creases:
                h -= d * math.exp(-(((x - (xc + drift * (py - 0.56))) / w) ** 2))
            # turned-down fold band near the head end: a soft roll with a
            # crease at its foot, running across the width
            win = math.sin(math.pi * min(max((py - 0.08) / 0.96, 0), 1)) ** 0.4
            h += (0.034 * math.exp(-(((x - 0.17) / 0.08) ** 2))
                  - 0.016 * math.exp(-(((x - 0.295) / 0.018) ** 2))) * win
            fade = 1.0 - 0.35 * max(0.0, (t - 0.66) / 0.12)
            z = pz + h * fade
        else:                                          # front drape
            tt = (t - 0.78) / 0.22
            ramp = min(max((t - 0.74) / 0.12, 0.0), 1.0)
            y = py + _drape_fold(x) * (0.3 + 0.7 * tt) * ramp
            z = pz + 0.004 * _fine[j, i] * (1 - tt)
        verts.append((x, y, z))
for j in range(NP - 1):
    for i in range(NX - 1):
        a = j * NX + i; b = a + 1; c = a + NX; d = c + 1
        faces.append((a, c, d, b))
me = bpy.data.meshes.new("DuvetMesh")
me.from_pydata(verts, [], faces)
me.update()
duvet = bpy.data.objects.new("Duvet", me)
bpy.context.collection.objects.link(duvet)
duvet.data.materials.append(duvet_mat)
sol = duvet.modifiers.new("sol", "SOLIDIFY"); sol.thickness = 0.028
sub = duvet.modifiers.new("sub", "SUBSURF"); sub.levels = 2
for p in duvet.data.polygons:
    p.use_smooth = True

# knit throw draped OVER the front rail: a profile grid with real hanging
# fold columns (displacement normal to the hang), striped knit texture on
# UVs, and a fringe along the hanging hem.
def draped_throw():
    TX0, TX1 = -1.32, -0.60
    prof = []
    NP2 = 40
    for j in range(NP2):
        t = j / (NP2 - 1)
        if t < 0.45:                       # lying on the bed top
            y = 0.62 + (1.00 - 0.62) * (t / 0.45)
            z = 0.665
        elif t < 0.62:                     # rising over the rail
            tt = (t - 0.45) / 0.17
            y = 1.00 + 0.055 * tt
            z = 0.665 + (0.88 - 0.665) * math.sin(tt * math.pi / 2)
        else:                              # hanging down the front, soft billow
            tt = (t - 0.62) / 0.38
            y = 1.092 + 0.040 * math.sin(tt * math.pi / 2) \
                + 0.018 * math.sin(tt * math.pi)
            z = 0.88 - (0.88 - 0.44) * tt
        prof.append((y, z))
    NX2 = 72
    def fold(x):
        return (0.020 * math.sin(x * 21.0 + 0.9)
                + 0.011 * math.sin(x * 35.0 + 2.7)
                + 0.006 * math.sin(x * 57.0 + 5.0))
    verts, faces, uvs = [], [], []
    for j, (py, pz) in enumerate(prof):
        t = j / (NP2 - 1)
        if t < 0.45:
            w_y, w_z = 0.30, 0.45          # gentle rumple on the bed top
        elif t < 0.62:
            w_y, w_z = 0.65, 0.35          # folds form over the rail
        else:
            # full fold columns in the hang, but ramped near the crest:
            # in v15 a fold valley at the first hang row pulled the cloth
            # to y 1.030, inside the top rail (front face 1.067), and the
            # rail showed through as a pale triangle. Base pushed out to
            # 1.092 + this ramp keeps every valley in front of the rail.
            tt2 = (t - 0.62) / 0.38
            w_y, w_z = 0.55 + 0.45 * tt2, 0.25
        for i in range(NX2):
            x = TX0 + (TX1 - TX0) * i / (NX2 - 1)
            f = fold(x)
            verts.append((x, py + f * w_y, pz + f * w_z))
            uvs.append((i / (NX2 - 1), t))
    for j in range(NP2 - 1):
        for i in range(NX2 - 1):
            a = j * NX2 + i; b = a + 1; c = a + NX2; d = c + 1
            faces.append((a, c, d, b))
    me = bpy.data.meshes.new("ThrowMesh")
    me.from_pydata(verts, [], faces)
    me.update()
    uv_layer = me.uv_layers.new(name="UVMap")
    loop_uv = np.zeros(len(me.loops) * 2)
    for poly in me.polygons:
        for li in poly.loop_indices:
            loop = me.loops[li]
            loop_uv[li * 2] = uvs[loop.vertex_index][0]
            loop_uv[li * 2 + 1] = uvs[loop.vertex_index][1]
    uv_layer.data.foreach_set("uv", loop_uv)
    o = bpy.data.objects.new("Throw", me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(throw_mat)
    s = o.modifiers.new("sol", "SOLIDIFY"); s.thickness = 0.012
    ss = o.modifiers.new("sub", "SUBSURF"); ss.levels = 2
    for p in o.data.polygons:
        p.use_smooth = True
    # fringe along the hanging hem
    hem_y, hem_z = prof[-1]
    fringe_mat = principled("Fringe", (0.93, 0.85, 0.83), rough=1.0, sheen=0.5,
                            sheen_col=(1.0, 0.88, 0.9))
    rng = random.Random(23)
    for k in range(34):
        fx = TX0 + 0.015 + (TX1 - TX0 - 0.03) * k / 33
        ln = 0.032 + rng.uniform(-0.006, 0.008)
        cyl(f"Fringe{k}", (fx, hem_y + 0.004, hem_z - ln / 2 + 0.002),
            0.0016, 0.0013, ln, fringe_mat, verts=6).rotation_euler = \
            (rng.uniform(-0.06, 0.10), 0, rng.uniform(-0.05, 0.05))
draped_throw()

# ---- pillows: superellipsoid cushions with a seam groove, an oxford
# flange rim, and a per-pillow wrinkle field; layered against the headboard
# like ref-03 (two large at the back, two shams in front, leaning ON the
# headboard — rotation +Y tips the top toward +X where the headboard is).
# Local axes: X = thickness (faces the room), Y = width, Z = height.
def pillow(name, loc, half, rot, mat, seed=0, expo=0.50):
    # NOTE: ball()'s transform_apply bakes location into the verts, so
    # build at the origin, remap the unit sphere, THEN place the object.
    o = ball(name, (0, 0, 0), (1, 1, 1), mat, seg=40)
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 6.28, 4)
    fq = rng.uniform(25.0, 60.0, 4)
    am = rng.uniform(0.008, 0.014, 4)
    crease_a = rng.uniform(0.5, 1.1)          # one diagonal crease
    crease_d = rng.uniform(0.010, 0.016)
    for v in o.data.vertices:
        c = v.co
        nx = half[0] * math.copysign(abs(c.x) ** expo, c.x)
        ny = half[1] * math.copysign(abs(c.y) ** expo, c.y)
        nz = half[2] * math.copysign(abs(c.z) ** expo, c.z)
        # pinch the thickness toward all four edges (pillow seams)
        fy = max(0.0, 1.0 - (ny / half[1]) ** 2) ** 0.35
        fz = max(0.0, 1.0 - (nz / half[2]) ** 2) ** 0.35
        # narrow groove where face meets edge — the seam shadow line
        m = max(abs(ny) / half[1], abs(nz) / half[2])
        groove = 1.0 - 0.30 * math.exp(-(((m - 0.90) / 0.055) ** 2))
        thick = (0.26 + 0.74 * fy * fz) * groove
        # rumple: soft wrinkle field + one crease, on the faces only
        w = sum(am[k] * math.sin(ny * fq[k] + ph[k])
                * math.sin(nz * fq[(k + 1) % 4] + ph[(k + 2) % 4])
                for k in range(4))
        w -= crease_d * math.exp(
            -(((ny * math.cos(crease_a) + nz * math.sin(crease_a)) / 0.022) ** 2))
        # pinched thickness + wrinkle displacement on the faces
        v.co = (nx * thick
                + math.copysign(abs(c.x) ** 1.5, c.x) * w, ny, nz)
    o.location = loc
    o.rotation_euler = rot
    # oxford flange: flat fabric rim in the pillow's YZ plane, wavy edge
    K = 72
    n_exp = 3.33
    phase = float(rng.uniform(0, 6.28))
    verts, faces = [], []
    for k in range(K):
        t = 2 * math.pi * k / K
        ey = math.copysign(abs(math.cos(t)) ** (2 / n_exp), math.cos(t))
        ez = math.copysign(abs(math.sin(t)) ** (2 / n_exp), math.sin(t))
        wob = 1.0 + 0.020 * math.sin(3 * t + phase) \
            + 0.013 * math.sin(7 * t + phase * 2)
        verts.append((0.0, ey * (half[1] + 0.021) * wob,
                      ez * (half[2] + 0.021) * wob))
    for k in range(K):
        t = 2 * math.pi * k / K
        ey = math.copysign(abs(math.cos(t)) ** (2 / n_exp), math.cos(t))
        ez = math.copysign(abs(math.sin(t)) ** (2 / n_exp), math.sin(t))
        verts.append((0.0, ey * (half[1] - 0.004), ez * (half[2] - 0.004)))
    for k in range(K):
        k2 = (k + 1) % K
        faces.append((k, k2, K + k2, K + k))
    me = bpy.data.meshes.new(name + "FlangeMesh")
    me.from_pydata(verts, [], faces)
    me.update()
    fl = bpy.data.objects.new(name + "Flange", me)
    bpy.context.collection.objects.link(fl)
    fl.data.materials.append(mat)
    s = fl.modifiers.new("sol", "SOLIDIFY"); s.thickness = 0.0025
    for p in fl.data.polygons:
        p.use_smooth = True
    fl.location = loc
    fl.rotation_euler = rot
    return o
pillow("Pillow1", (0.21, 0.315, 0.80), (0.095, 0.225, 0.205),
       (0, math.radians(26), math.radians(3)), pillow_mat, seed=1)
pillow("Pillow2", (0.21, 0.755, 0.805), (0.095, 0.225, 0.205),
       (0, math.radians(27), math.radians(-4)), pillow_mat, seed=2)
pillow("Pillow3", (-0.03, 0.36, 0.735), (0.082, 0.20, 0.175),
       (0, math.radians(40), math.radians(-5)), sham_mat, seed=3)
pillow("Pillow4", (-0.05, 0.72, 0.73), (0.082, 0.20, 0.175),
       (0, math.radians(41), math.radians(5)), sham_mat, seed=4)
ball("Cushion", (-0.72, 0.40, 0.735), (0.16, 0.075, 0.16), sham_mat, seg=24
     ).rotation_euler = (math.radians(-8), -0.2, 0.4)

# ---------------------------------------------------------------- nightstand + lamp (right)
NSX, NSY = -1.94, 0.52
box("Nightstand", (NSX, NSY, 0.46), (0.52, 0.40, 0.10), wood_light, bevel=0.01)
box("NSDrawer", (NSX, NSY - 0.005, 0.315), (0.46, 0.385, 0.19),
    principled("NSWhite", (0.94, 0.92, 0.90), rough=0.5,
               noise_bump=0.12, noise_scale=80.0), bevel=0.008)
box("NSKnob", (NSX, NSY - 0.20, 0.315), (0.03, 0.02, 0.03),
    principled("Knob", (0.6, 0.45, 0.25), rough=0.35, metallic=0.7))
for sx in (-0.22, 0.22):
    for sy in (-0.15, 0.15):
        cyl(f"NSLeg{sx}{sy}", (NSX + sx, NSY + sy, 0.115), 0.011, 0.016, 0.23,
            wood_light, verts=12).rotation_euler = (sy * 0.35, -sx * 0.3, 0)
# lamp: base + stem + shade, warm point inside
ball("LampBase", (NSX, NSY, 0.525), (0.075, 0.075, 0.035),
     principled("LampCeramic", (0.95, 0.93, 0.90), rough=0.3))
cyl("LampStem", (NSX, NSY, 0.60), 0.012, 0.012, 0.12,
    principled("LampCeramic2", (0.95, 0.93, 0.90), rough=0.3))
shade_mat = principled("Shade", (0.98, 0.90, 0.78), rough=0.9,
                       emission=(1.0, 0.72, 0.42), emit_str=0.55)
sh = cyl("LampShade", (NSX, NSY, 0.72), 0.105, 0.082, 0.15, shade_mat, verts=32)
sh.visible_shadow = False   # let the bulb's light escape the shade

# ---------------------------------------------------------------- shelves + plush + books (back wall, right)
for i, sz in enumerate((2.02, 1.66)):
    box(f"Shelf{i}", (-1.60, 0.10, sz), (0.78, 0.20, 0.035), white_paint,
        bevel=0.006)
# ---- plush bunny on the top shelf (sitting, one ear flopped)
ball("BunnyBody", (-1.315, 0.10, 2.096), (0.055, 0.048, 0.066), plush_pink)
ball("BunnyHead", (-1.315, 0.098, 2.175), (0.043, 0.040, 0.045), plush_pink)
ball("BunnyMuzzle", (-1.315, 0.132, 2.158), (0.020, 0.015, 0.013), plush_white)
ball("BunnyTail", (-1.315, 0.052, 2.075), (0.020, 0.018, 0.020), plush_white)
e = ball("BunnyEarUp", (-1.331, 0.096, 2.262), (0.013, 0.010, 0.058),
         plush_pink)
e.rotation_euler = (0, 0.18, 0)
e = ball("BunnyEarFlop", (-1.295, 0.118, 2.232), (0.013, 0.010, 0.055),
         plush_pink)
e.rotation_euler = (0.95, -0.15, 0)
for s in (-1, 1):
    ball(f"BunnyFoot{s}", (-1.315 + s * 0.028, 0.148, 2.045),
         (0.020, 0.027, 0.012), plush_pink)
    a = ball(f"BunnyArm{s}", (-1.315 + s * 0.048, 0.128, 2.115),
             (0.014, 0.013, 0.028), plush_pink)
    a.rotation_euler = (0.5, 0, -s * 0.3)
# ---- plush unicorn on the lower shelf (sitting, facing frame-right)
ball("UniBody", (-1.35, 0.10, 1.7245), (0.080, 0.048, 0.052), plush_white)
ball("UniHead", (-1.278, 0.104, 1.772), (0.037, 0.033, 0.041), plush_white)
ball("UniMuzzle", (-1.248, 0.107, 1.755), (0.023, 0.021, 0.019), plush_pink)
for s in (-1, 1):
    cyl(f"UniEar{s}", (-1.290, 0.104 + s * 0.016, 1.812), 0.008, 0.002, 0.022,
        plush_white, verts=10).rotation_euler = (s * 0.25, -0.15, 0)
cyl("UniHorn", (-1.262, 0.104, 1.828), 0.009, 0.001, 0.05,
    principled("Horn", (0.85, 0.65, 0.3), rough=0.3, metallic=0.8), verts=12
    ).rotation_euler = (0, -0.45, 0)
for k, (mx, mz, mm) in enumerate(((-1.298, 1.806, plush_pink),
                                  (-1.318, 1.782, plush_lilac),
                                  (-1.335, 1.758, plush_pink),
                                  (-1.348, 1.736, plush_lilac))):
    ball(f"UniMane{k}", (mx, 0.10, mz), (0.013, 0.020, 0.026), mm)
for k, (tx_, tz_, tm) in enumerate(((-1.428, 1.752, plush_pink),
                                    (-1.432, 1.722, plush_lilac),
                                    (-1.428, 1.694, plush_pink))):
    ball(f"UniTail{k}", (tx_, 0.10, tz_), (0.013, 0.015, 0.020), tm)
# ---- books: standing set with spine bands + title plates, a flat stack
# with visible page blocks, mini books on the top shelf
def standing_book(name, x, zbase, w, d, h, col, bands=True):
    mat = principled(name + "Cover", col, rough=0.72, noise_bump=0.15,
                     noise_scale=200.0)
    box(name, (x, 0.10, zbase + h / 2), (w, d, h), mat, bevel=0.0025)
    if bands:
        band_mat = principled(name + "Band", (0.92, 0.88, 0.80), rough=0.55)
        for fz in (0.22, 0.80):
            box(name + f"Band{fz}", (x, 0.10 + d / 2 + 0.0008,
                zbase + h * fz), (w * 0.96, 0.0016, 0.011), band_mat)
        plate_mat = principled(name + "Plate", (0.80, 0.65, 0.35),
                               rough=0.4, metallic=0.45)
        box(name + "Plate", (x, 0.10 + d / 2 + 0.0008, zbase + h * 0.52),
            (w * 0.5, 0.0016, 0.028), plate_mat)

_cur = -1.565
for i, (w, d, h) in enumerate(((0.030, 0.150, 0.225), (0.026, 0.140, 0.205),
                               (0.034, 0.155, 0.240), (0.028, 0.145, 0.215))):
    standing_book(f"Book{i}", _cur + w / 2, 1.6775, w, d, h, book_cols[i])
    _cur += w + 0.002
pages_mat = principled("Pages", (0.95, 0.92, 0.84), rough=0.9,
                       noise_bump=0.5, noise_scale=400.0)
for k, (w, d, h, zz, rz) in enumerate(((0.155, 0.115, 0.026, 1.6905, 0.0),
                                       (0.145, 0.108, 0.024, 1.7155, 0.12))):
    cm = principled(f"StackCover{k}", book_cols[(k + 1) % 4], rough=0.72)
    box(f"Stack{k}", (-1.72, 0.10, zz), (w, d, h), cm, bevel=0.002,
        rot=(0, 0, rz))
    box(f"StackPages{k}", (-1.72, 0.1015, zz), (w - 0.007, d + 0.003,
        h - 0.008), pages_mat, bevel=0.001, rot=(0, 0, rz))
_cur = -1.56
for i, (w, d, h) in enumerate(((0.024, 0.120, 0.150), (0.028, 0.125, 0.135),
                               (0.022, 0.118, 0.158))):
    standing_book(f"MiniBook{i}", _cur + w / 2, 2.0375, w, d, h,
                  book_cols[(i + 2) % 4], bands=False)
    _cur += w + 0.002
lb = box("MiniLean", (_cur + 0.018, 0.10, 2.0375 + 0.073), (0.024, 0.12, 0.145),
         principled("MiniLeanCover", book_cols[3], rough=0.72), bevel=0.002,
         rot=(0, 0.30, 0))

# -------------------------------------- framed prints (back wall, frame-left)
prints = ["print-eucalyptus.png", "print-peony.png",
          "print-fern.png", "print-citrus.png"]
pos = [(0.90, 2.04), (1.36, 2.04), (0.90, 1.50), (1.36, 1.50)]
for (px, pz), fn in zip(pos, prints):
    box(f"Frame{fn}", (px, 0.015, pz), (0.36, 0.025, 0.46), white_paint,
        bevel=0.004)
    # img_repeat (1, -1, 1): with this plane rotation + Generated coords
    # the texture lands rotated 180 degrees (v11-v16: captions upside
    # down and mirrored — the critic's item 6). The negative V scale is
    # the verified correction: a track-quat camera test (pt5) showed
    # (1,-1) renders the fern upright with its caption readable at the
    # bottom, while (1,1) and (-1,1) both fail. (An earlier test with a
    # hand-set Euler camera read (-1,1) as correct — that camera was
    # itself rolled 180 degrees; the double flip masked the error.)
    pm = principled(f"Art{fn}", (1, 1, 1), rough=0.85,
                    img=f"{BASE}/../assets-c2i/final/{fn}",
                    img_repeat=(1, -1, 1))
    bpy.ops.mesh.primitive_plane_add(
        location=(px, 0.032, pz),
        rotation=(math.radians(-90), 0, math.radians(180)))
    pl = bpy.context.object
    pl.name = f"Print{fn}"
    pl.scale = (0.165, 0.22, 1)   # 0.33 x 0.44 m portrait, local axes
    pl.data.materials.append(pm)

# ---------------------------------------------------------------- the sign
# Real hardware (Mario's order, 22:12 ET): LED neon flex, 8x16 mm class —
# 8 mm emitting face, 16 mm profile depth, rounded-rectangle cross-section
# swept along the skeleton centrelines. Bevel-object profile + per-point
# tilt keeps the flat back to the wall (tilt law measured empirically:
# tilt = (theta - 90deg) - 35deg*sin(2*theta), theta = tangent angle in
# the wall plane; exact on axis strokes, <=~25deg roll on diagonals).
data = json.load(open(f"{BASE}/sign_paths.json"))
paths = data["paths"]
bb = data["bbox"]
cx = (bb[0] + bb[2]) / 2
cy = (bb[1] + bb[3]) / 2

def rounded_rect_pts(w, h, r, n=5):
    pts = []
    for ccx, ccy, a0 in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90),
                         (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((ccx + r * math.cos(a), ccy + r * math.sin(a)))
    return pts

pc = bpy.data.curves.new("FlexProfile", "CURVE")
pc.dimensions = "2D"
psp = pc.splines.new("POLY")
ppts = rounded_rect_pts(0.008, 0.016, 0.0035)
psp.points.add(len(ppts) - 1)
for i, (px, py) in enumerate(ppts):
    psp.points[i].co = (px, py, 0, 1)
psp.use_cyclic_u = True
prof_obj = bpy.data.objects.new("FlexProfile", pc)
bpy.context.collection.objects.link(prof_obj)
prof_obj.hide_render = True

cu = bpy.data.curves.new("NeonCurve", "CURVE")
cu.dimensions = "3D"
cu.bevel_mode = "OBJECT"
cu.bevel_object = prof_obj
cu.use_fill_caps = True
cu.resolution_u = 1

def to_world(pl):
    out = []
    for (px, py) in pl:
        # camera looks along -Y from +Y, so world +X reads frame-left:
        # mirror path X so the word reads correctly in frame
        out.append((SIGN_CENTRE.x - (px - cx) * SIGN_SCALE,
                    SIGN_CENTRE.z + (py - cy) * SIGN_SCALE))
    return out

for pl in paths:
    wpts = to_world(pl)
    sp = cu.splines.new("POLY")
    sp.points.add(len(wpts) - 1)
    tilts = []
    for i in range(len(wpts)):
        a = wpts[max(i - 1, 0)]
        b = wpts[min(i + 1, len(wpts) - 1)]
        theta = math.atan2(b[1] - a[1], b[0] - a[0])
        tilts.append(theta - math.pi / 2
                     - math.radians(35) * math.sin(2 * theta))
    for i in range(1, len(tilts)):           # unwrap for smooth interpolation
        while tilts[i] - tilts[i - 1] > math.pi:
            tilts[i] -= 2 * math.pi
        while tilts[i] - tilts[i - 1] < -math.pi:
            tilts[i] += 2 * math.pi
    for i, (wx, wz) in enumerate(wpts):
        sp.points[i].co = (wx, SIGN_CENTRE.y, wz, 1.0)
        sp.points[i].tilt = tilts[i]
neon_mat = principled("NeonPink", (1, 1, 1), rough=0.4,
                      emission=PINK, emit_str=NEON_EMISSION)
sign_obj = bpy.data.objects.new("NeonSign", cu)
bpy.context.collection.objects.link(sign_obj)
sign_obj.data.materials.append(neon_mat)

# end cap where the power lead exits (heart bottom), real cap proportions
# (~10 x 18 mm sleeve) in matte silicone pink-white
heart = paths[-1]
hb = min(heart, key=lambda p: p[1])
hx = SIGN_CENTRE.x - (hb[0] - cx) * SIGN_SCALE
hz = SIGN_CENTRE.z + (hb[1] - cy) * SIGN_SCALE
cap_mat = principled("EndCap", (0.92, 0.62, 0.70), rough=0.5)
box("EndCap", (hx, SIGN_CENTRE.y, hz), (0.020, 0.019, 0.011), cap_mat,
    bevel=0.003)
# clear mounting clips (real PC/acrylic flex clips) at low points of the
# longest strokes: 16 mm wide plates behind the tube
clip_mat = principled("Clip", (0.9, 0.92, 0.94), rough=0.12)
clip_mat.node_tree.nodes["Principled BSDF"].inputs[
    "Transmission Weight"].default_value = 0.92
longest = sorted(paths, key=lambda pl: -len(pl))[:4]
for k, pl in enumerate(longest):
    lp = min(pl, key=lambda p: p[1])
    wx = SIGN_CENTRE.x - (lp[0] - cx) * SIGN_SCALE
    wz = SIGN_CENTRE.z + (lp[1] - cy) * SIGN_SCALE
    box(f"Clip{k}", (wx, 0.005, wz), (0.016, 0.006, 0.024), clip_mat,
        bevel=0.002)
# power cable: real 2-core sign lead, ~3.2 mm, pale grey; drops from the
# end cap down the wall and along the baseboard to the nightstand
cable_mat = principled("CableMat", (0.78, 0.74, 0.74), rough=0.55)
cc = bpy.data.curves.new("Cable", "CURVE")
cc.dimensions = "3D"; cc.bevel_depth = 0.0016; cc.bevel_resolution = 2
sp = cc.splines.new("BEZIER")
pts = [(hx, 0.03, hz), (hx - 0.01, 0.03, (hz + 0.18) / 2),
       (hx - 0.03, 0.03, 0.18), (-1.80, 0.035, 0.16), (-1.88, 0.25, 0.45)]
sp.bezier_points.add(len(pts) - 1)
for i, p in enumerate(pts):
    bp = sp.bezier_points[i]
    bp.co = p; bp.handle_left_type = "AUTO"; bp.handle_right_type = "AUTO"
cable = bpy.data.objects.new("Cable", cc)
bpy.context.collection.objects.link(cable)
cable.data.materials.append(cable_mat)

# ---------------------------------------------------------------- lights
def point(name, loc, color, energy, size=0.25):
    ld = bpy.data.lights.new(name, "POINT")
    ld.color = color; ld.energy = energy; ld.shadow_soft_size = size
    o = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(o)
    o.location = loc
    return o
point("SignGlowL", (SIGN_CENTRE.x - 0.32, 0.30, SIGN_CENTRE.z + 0.02),
      (1.0, 0.30, 0.58), SIGN_LIGHT_A, 0.35)
point("SignGlowR", (SIGN_CENTRE.x + 0.34, 0.30, SIGN_CENTRE.z + 0.02),
      (1.0, 0.30, 0.58), SIGN_LIGHT_B, 0.35)
point("SignSpill", (SIGN_CENTRE.x, 1.35, 1.45),
      (1.0, 0.34, 0.60), SIGN_LIGHT_SPILL, 0.5)
point("LampLight", (NSX, NSY, 0.72), (1.0, 0.72, 0.42), LAMP_ENERGY, 0.09)
# gentle camera-side fill so shadow side never goes CG-black
ld = bpy.data.lights.new("Fill", "AREA")
ld.color = (1.0, 0.82, 0.85); ld.energy = FILL_ENERGY; ld.shape = "DISK"
ld.size = 2.4
fill = bpy.data.objects.new("Fill", ld)
bpy.context.collection.objects.link(fill)
fill.location = (0.3, 3.6, 1.9)
fill.rotation_euler = (math.radians(96), 0, math.radians(-4))
world = bpy.data.worlds.new("W")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.03, 0.035, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.06

# ---------------------------------------------------------------- camera
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 38          # tightened ~10% per critic item 7 (ref-03
                            # sign presence); rig and target unchanged
cam_data.clip_end = 30
cam = bpy.data.objects.new("Cam", cam_data)
bpy.context.collection.objects.link(cam)
cam.location = (-0.83, 2.69, 1.51)
target = Vector((-0.45, 0.10, 1.18))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

# ---------------------------------------------------------------- render setup
scene.render.engine = "CYCLES"
cy = scene.cycles
cy.device = "CPU"
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.012
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.denoise_prefilter = "ACCURATE"
cy.max_bounces = 10
cy.diffuse_bounces = 6      # deeper diffuse transport: the sign's pink
                            # bounce reads on secondary surfaces like a
                            # real room (light rig itself untouched)
cy.glossy_bounces = 2
cy.transmission_bounces = 2
cy.caustics_reflective = False
cy.caustics_refractive = False
if QUICK:
    cy.samples = 48
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
else:
    cy.samples = 160
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 1280
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "None"
scene.view_settings.exposure = EXPOSURE
scene.render.film_transparent = False

# compositor: fog glow + warm vignette
scene.use_nodes = True
nt = scene.node_tree
nt.nodes.clear()
rl = nt.nodes.new("CompositorNodeRLayers")
glare = nt.nodes.new("CompositorNodeGlare")
glare.glare_type = "FOG_GLOW"
glare.quality = "HIGH"
glare.threshold = 0.55
glare.size = 8
glare.mix = -0.35
cb = nt.nodes.new("CompositorNodeColorBalance")
cb.lift = (1.015, 0.995, 0.985)
cb.gamma = (1.01, 0.995, 0.99)
cb.gain = (1.03, 0.99, 0.955)
mask = nt.nodes.new("CompositorNodeEllipseMask")
mask.width = 0.78; mask.height = 0.78
blur = nt.nodes.new("CompositorNodeBlur")
blur.filter_type = "FLAT"
blur.size_x = 130; blur.size_y = 130
inv = nt.nodes.new("CompositorNodeInvert")
vscale = nt.nodes.new("CompositorNodeMath")
vscale.operation = "MULTIPLY"
vscale.inputs[1].default_value = 0.38     # vignette strength
mixn = nt.nodes.new("CompositorNodeMixRGB")
mixn.blend_type = "MIX"
darken = nt.nodes.new("CompositorNodeRGB")
darken.outputs[0].default_value = (0, 0, 0, 1)
comp = nt.nodes.new("CompositorNodeComposite")
nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
nt.links.new(glare.outputs["Image"], cb.inputs["Image"])
nt.links.new(cb.outputs["Image"], mixn.inputs[1])
nt.links.new(darken.outputs[0], mixn.inputs[2])
nt.links.new(mask.outputs["Mask"], inv.inputs["Color"])
nt.links.new(inv.outputs["Color"], blur.inputs["Image"])
nt.links.new(blur.outputs["Image"], vscale.inputs[0])
nt.links.new(vscale.outputs[0], mixn.inputs[0])
nt.links.new(mixn.outputs["Image"], comp.inputs["Image"])

out = f"{BASE}/shots/blender-bedroom-night-{VERSION}.png"
scene.render.filepath = out
bpy.ops.wm.save_as_mainfile(filepath=f"{BASE}/scene.blend")
t0 = __import__("time").time()
bpy.ops.render.render(write_still=True)
print(f"RENDERED {out} in {__import__('time').time() - t0:.0f}s")
