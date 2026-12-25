"""
Builds the landing scene: the desk, and the machine room underneath it.

    blender --background --factory-startup --python tools/blender/build_desk.py

Writes two files to src/assets/scene:
  desk.glb       solid meshes, one per (group, material); colours live in JS
  deskInk.json   the pen strokes: polylines per group, in drawing order

Units are metres-ish, Z up, front of the desk faces -Y. glTF flips to Y up.
"""

import json
import math
import os

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "src", "assets", "scene"))
os.makedirs(OUT, exist_ok=True)

# Must match the hero azimuth in src/three/shots.js: curved parts have no hard
# side edges, so their outline is inked where this camera sees it.
CAM_AZ = math.radians(28)
CAM_EL = math.radians(24)
CAM_DIR = Vector((
    math.sin(CAM_AZ) * math.cos(CAM_EL),
    -math.cos(CAM_AZ) * math.cos(CAM_EL),
    math.sin(CAM_EL),
))

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {}
ink = {}


def mat(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def add_ink(group, points):
    pts = []
    for a, b in zip(points, points[1:]):
        steps = max(1, math.ceil((b - a).length / 0.09))
        for i in range(steps):
            pts.append(a.lerp(b, i / steps))
    pts.append(points[-1])
    # Z up -> Y up, same as the glTF export.
    ink.setdefault(group, []).append(
        [[round(p.x, 3), round(p.z, 3), round(-p.y, 3)] for p in pts]
    )


def ink_sharp_edges(group, bm, angle=math.radians(32)):
    """Chain hard edges into long strokes so it draws like a hand would."""
    links = {}
    left = set()
    for e in bm.edges:
        if len(e.link_faces) != 2 or e.calc_face_angle(0) > angle:
            left.add(e)
            for v in e.verts:
                links.setdefault(v, []).append(e)
    while left:
        start = next((e for e in bm.edges if e in left), None)
        left.discard(start)
        chain = list(start.verts)
        grown = True
        while grown:
            grown = False
            for e in links[chain[-1]]:
                if e in left:
                    left.discard(e)
                    chain.append(e.other_vert(chain[-1]))
                    grown = True
                    break
        add_ink(group, [v.co.copy() for v in chain])


def commit(group, material, bm, bevel=0.0, segments=2, lines=True, smooth=False):
    bm.normal_update()
    if lines:
        ink_sharp_edges(group, bm)
    if bevel:
        bmesh.ops.bevel(
            bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.5],
            offset=bevel, segments=segments, profile=0.6, affect="EDGES",
            clamp_overlap=True,
        )
    me = bpy.data.meshes.new(group)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat(material))
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(180 if smooth else 34))
    ob = bpy.data.objects.new(group, me)
    bpy.context.collection.objects.link(ob)
    parts.setdefault((group, material), []).append(ob)
    return ob


def xform(loc, rot=(0, 0, 0), pivot=None):
    m = Matrix.Translation(Vector(loc)) @ Euler(rot).to_matrix().to_4x4()
    return m


def box(group, material, size, loc, rot=(0, 0, 0), bevel=0.02, taper=1.0,
        parent=None, lines=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z < 0 else 1
        v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
    m = xform(loc, rot)
    bm.transform(parent @ m if parent else m)
    return commit(group, material, bm, bevel, lines=lines)


def lathe(group, material, profile, loc, rot=(0, 0, 0), segs=40, parent=None,
          lines=True, rings=None, sides=True):
    """Spin (radius, z) pairs. Rings are inked at `rings` (default: ends)."""
    m = xform(loc, rot)
    if parent:
        m = parent @ m
    bm = bmesh.new()
    grid = []
    for r, z in profile:
        if r < 1e-5:
            grid.append([bm.verts.new((0, 0, z))])
        else:
            grid.append([
                bm.verts.new((r * math.cos(2 * math.pi * i / segs),
                              r * math.sin(2 * math.pi * i / segs), z))
                for i in range(segs)
            ])
    for a, b in zip(grid, grid[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if lines:
        idx = rings if rings is not None else range(len(profile))
        for k in idx:
            r, z = profile[k]
            if r > 0.02:
                add_ink(group, [
                    m @ Vector((r * math.cos(2 * math.pi * i / segs),
                                r * math.sin(2 * math.pi * i / segs), z))
                    for i in range(segs + 1)
                ])
        d = (m.to_3x3().inverted() @ CAM_DIR)
        az = math.atan2(d.y, d.x)
        for side in (1, -1) if sides else ():
            a = az + side * math.pi / 2
            add_ink(group, [
                m @ Vector((r * math.cos(a), r * math.sin(a), z))
                for r, z in profile
            ])
    bm.transform(m)
    return commit(group, material, bm, lines=False)


def cyl(group, material, r, h, loc, rot=(0, 0, 0), r2=None, segs=32, parent=None,
        lines=True, soft=0.0):
    r2 = r if r2 is None else r2
    s = soft
    prof = [(0, -h / 2), (r - s, -h / 2), (r, -h / 2 + s), (r2, h / 2 - s),
            (r2 - s, h / 2), (0, h / 2)]
    if not s:
        prof = [(0, -h / 2), (r, -h / 2), (r2, h / 2), (0, h / 2)]
    return lathe(group, material, prof, loc, rot, segs, parent, lines,
                 rings=[2, 3] if s else [1, 2])


def tube(group, material, pts, r, segs=10, res=10, lines=True, closed=False):
    """Round tube through points, on a Catmull-Rom curve."""
    P = [Vector(p) for p in pts]
    path = []
    n = len(P)
    spans = n if closed else n - 1
    for i in range(spans):
        g = (lambda k: P[k % n]) if closed else (lambda k: P[max(0, min(n - 1, k))])
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        for s in range(res):
            t = s / res
            path.append(0.5 * (2 * p1 + (p2 - p0) * t
                               + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                               + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed:
        path.append(P[-1])
    bm = bmesh.new()
    rings = []
    m = len(path)
    prev = None
    edge = [[], []]
    for i, p in enumerate(path):
        a = path[(i - 1) % m] if closed or i else p
        b = path[(i + 1) % m] if closed or i < m - 1 else p
        tan = (b - a).normalized()
        if prev is None:
            prev = tan.orthogonal().normalized()
        nrm = (prev - tan * prev.dot(tan)).normalized()
        prev = nrm
        bi = tan.cross(nrm)
        rings.append([
            bm.verts.new(p + r * (math.cos(2 * math.pi * k / segs) * nrm
                                  + math.sin(2 * math.pi * k / segs) * bi))
            for k in range(segs)
        ])
        side = tan.cross(CAM_DIR)
        side = side.normalized() if side.length > 1e-4 else nrm
        edge[0].append(p + side * r)
        edge[1].append(p - side * r)
    for i in range(m if closed else m - 1):
        a, b = rings[i], rings[(i + 1) % m]
        for k in range(segs):
            j = (k + 1) % segs
            bm.faces.new((a[k], a[j], b[j], b[k]))
    if not closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if lines:
        for e in edge:
            add_ink(group, e + ([e[0]] if closed else []))
    return commit(group, material, bm, lines=False)


def ball(group, material, r, loc, scale=(1, 1, 1), sub=3, lines=True):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(loc)
    if lines:
        u = CAM_DIR.orthogonal().normalized()
        w = CAM_DIR.cross(u).normalized()
        pts = []
        for i in range(41):
            a = 2 * math.pi * i / 40
            d = u * math.cos(a) + w * math.sin(a)
            pts.append(Vector((d.x * scale[0], d.y * scale[1], d.z * scale[2])) * r * 1.012
                       + Vector(loc))
        add_ink(group, pts)
    return commit(group, material, bm, lines=False, smooth=True)


# ---------------------------------------------------------------- the desk ---
TOP = 1.46  # desk surface

box("floor", "floor", (5.0, 3.3, 0.3), (0, 0.05, -0.15), bevel=0.06)
box("floor", "rug", (3.5, 2.0, 0.03), (0, -0.25, 0.015), bevel=0.01)

box("desk", "wood", (3.5, 1.6, 0.11), (0, 0, TOP - 0.055), bevel=0.03)
for sx in (-1, 1):
    for sy in (-1, 1):
        box("desk", "woodDark", (0.13, 0.13, TOP - 0.11),
            (sx * 1.58, sy * 0.64, (TOP - 0.11) / 2), bevel=0.02, taper=0.62)
box("desk", "woodDark", (0.92, 1.3, 0.62), (1.02, 0, TOP - 0.11 - 0.31), bevel=0.02)
for i in range(2):
    z = TOP - 0.11 - 0.17 - i * 0.29
    box("desk", "wood", (0.82, 0.04, 0.25), (1.02, -0.66, z), bevel=0.012)
    cyl("desk", "brass", 0.028, 0.05, (1.02, -0.70, z), rot=(math.pi / 2, 0, 0), segs=14)

# Laptop, slightly turned, on the drawer-free side.
lap = xform((-0.28, -0.06, TOP), (0, 0, math.radians(7)))
box("laptop", "metal", (1.16, 0.78, 0.045), (0, 0, 0.0325), bevel=0.018, parent=lap)
box("laptop", "keys", (1.0, 0.36, 0.012), (0, 0.10, 0.058), bevel=0.004, parent=lap)
box("laptop", "keys", (0.34, 0.2, 0.008), (0, -0.24, 0.057), bevel=0.003, parent=lap)
for r in range(4):
    for c in range(12):
        box("laptop", "keycap", (0.066, 0.066, 0.014),
            (-0.44 + c * 0.08, 0.225 - r * 0.082, 0.068), bevel=0.0,
            parent=lap, lines=False)
lid = lap @ Matrix.Translation((0, 0.38, 0.055)) @ Euler((math.radians(-17), 0, 0)).to_matrix().to_4x4()
box("laptop", "metal", (1.16, 0.035, 0.76), (0, 0.0, 0.38), bevel=0.016, parent=lid)
bm = bmesh.new()
uv = bm.loops.layers.uv.new("UVMap")
vs = [bm.verts.new(lid @ Vector((x, -0.0195, z)))
      for x, z in ((-0.53, 0.05), (0.53, 0.05), (0.53, 0.71), (-0.53, 0.71))]
f = bm.faces.new(vs)
for l, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
    l[uv].uv = c
commit("laptop", "screen", bm)

# Mug: hollow, with coffee in it.
M = (0.72, -0.36, TOP)
lathe("mug", "ceramic",
      [(0, 0), (0.125, 0), (0.14, 0.02), (0.14, 0.29), (0.122, 0.29), (0.122, 0.05), (0, 0.05)],
      M, rings=[2, 3, 4])
cyl("mug", "coffee", 0.121, 0.01, (M[0], M[1], TOP + 0.235), lines=False)
tube("mug", "ceramic",
     [(M[0] + 0.13, M[1] - 0.02, TOP + 0.235), (M[0] + 0.235, M[1] - 0.04, TOP + 0.215),
      (M[0] + 0.235, M[1] - 0.04, TOP + 0.10), (M[0] + 0.13, M[1] - 0.02, TOP + 0.075)], 0.022)

# Books.
z = TOP
for w, d, h, a, cover in ((0.66, 0.46, 0.10, 4, "bookA"), (0.60, 0.43, 0.075, -7, "bookB"),
                          (0.54, 0.40, 0.09, 9, "bookC")):
    b = xform((1.22, 0.30, z), (0, 0, math.radians(a)))
    t = 0.014
    box("books", cover, (w, d, t), (0, 0, t / 2), bevel=0.004, parent=b)
    box("books", cover, (w, d, t), (0, 0, h - t / 2), bevel=0.004, parent=b)
    box("books", cover, (t, d, h), (-w / 2, 0, h / 2), bevel=0.004, parent=b)
    box("books", "paper", (w - 0.04, d - 0.04, h - 2 * t), (0.006, 0, h / 2), bevel=0.0,
        parent=b, lines=False)
    z += h

# Lamp.
L = Vector((-1.36, 0.42, TOP))
cyl("lamp", "metalDark", 0.17, 0.045, L + Vector((0, 0, 0.0225)), soft=0.012)
e0, e1, e2 = L + Vector((0, 0, 0.05)), L + Vector((-0.14, 0.02, 0.62)), L + Vector((0.32, -0.22, 0.98))
tube("lamp", "brass", [e0, e0.lerp(e1, 0.5), e1], 0.02)
tube("lamp", "brass", [e1, e1.lerp(e2, 0.5), e2], 0.02)
ball("lamp", "metalDark", 0.04, e1, sub=2)
lathe("lamp", "lampShade",
      [(0.0, 0.10), (0.055, 0.10), (0.075, 0.06), (0.20, -0.14), (0.188, -0.14), (0.065, 0.045), (0, 0.045)],
      e2, rot=(math.radians(10), math.radians(-16), 0), rings=[2, 3])
ball("lamp", "bulb", 0.062, e2 + Vector((0.02, -0.01, -0.065)), sub=2, lines=False)

# Plant, on the floor beside the desk: a pot and a few broad leaves.
P = Vector((2.12, -0.30, 0))
lathe("plant", "pot", [(0, 0), (0.19, 0), (0.27, 0.42), (0.30, 0.42), (0.30, 0.49), (0.25, 0.49),
                       (0.24, 0.43), (0, 0.43)], P, rings=[1, 2, 4])


def leaf(base, az, length, lift, width, droop):
    bm = bmesh.new()
    n = 10
    mid, left_, right_ = [], [], []
    for i in range(n + 1):
        t = i / n
        out = length * t
        up = lift * t - droop * t * t
        w = width * math.sin(math.pi * min(1, t * 0.94 + 0.04)) ** 0.8 * (1 - 0.35 * t)
        c = Vector((math.cos(az) * out, math.sin(az) * out, up)) + base
        s = Vector((-math.sin(az), math.cos(az), 0)) * w
        mid.append(c + Vector((0, 0, -w * 0.28)))
        left_.append(c + s)
        right_.append(c - s)
    rows = [[bm.verts.new(p) for p in row] for row in (left_, mid, right_)]
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    add_ink("plant", left_ + right_[::-1])
    add_ink("plant", mid)
    commit("plant", "leaf", bm, lines=False, smooth=True)


for i, (ln, lf, wd, dr) in enumerate(((0.55, 1.25, 0.15, 0.45), (0.62, 1.0, 0.16, 0.5),
                                      (0.50, 1.45, 0.14, 0.4), (0.60, 0.85, 0.15, 0.5),
                                      (0.42, 1.55, 0.13, 0.35), (0.62, 1.1, 0.15, 0.6),
                                      (0.56, 0.9, 0.14, 0.45))):
    leaf(P + Vector((0, 0, 0.42)), i * 2.4 + 1.25, ln, lf, wd, dr)

# Letter and pen, front left.
T = xform((-1.18, -0.42, TOP), (0, 0, math.radians(16)))
box("letter", "paper", (0.50, 0.33, 0.014), (0, 0, 0.007), bevel=0.003, parent=T)
add_ink("letter", [T @ Vector(p) for p in ((-0.25, 0.165, 0.017), (0, -0.02, 0.017), (0.25, 0.165, 0.017))])
cyl("letter", "seal", 0.036, 0.014, (0, -0.02, 0.02), parent=T, segs=18)
cyl("letter", "brass", 0.013, 0.34, (0.36, 0.0, 0.013), rot=(math.pi / 2, 0, 0.2), parent=T, segs=10)

# The signature cloud from the intro, hanging over the laptop.
C = Vector((0.22, 0.30, TOP + 1.52))
for dx, dy, dz, r in ((0, 0, 0.05, 0.27), (-0.28, 0.02, -0.03, 0.19), (0.27, 0.0, -0.02, 0.21),
                      (-0.12, -0.02, 0.02, 0.21), (0.12, 0.03, 0.13, 0.20), (0.45, 0.01, -0.09, 0.13),
                      (-0.45, 0.01, -0.09, 0.12)):
    ball("cloud", "cloud", r, C + Vector((dx, dy, dz)), scale=(1, 0.8, 0.9))

# --------------------------------------------------------- the machine room ---
D = -5.4  # deck surface
B = D + 0.74  # belt surface

box("deck", "deck", (11.4, 3.3, 0.3), (0.3, 0.05, D - 0.15), bevel=0.06)
for x in (-4.9, 5.5):  # posts tie the deck to the floor above it
    box("deck", "metalDark", (0.14, 0.14, -D - 0.3), (x * 0.42 + 0.17, 1.35, (D - 0.3) / 2), bevel=0.02)

# Belt.
box("belt", "metal", (5.5, 0.66, 0.14), (-1.2, 0, B - 0.09), bevel=0.05)
box("belt", "belt", (5.42, 0.50, 0.02), (-1.2, 0, B - 0.012), bevel=0.0)
for x in (-3.6, -2.2, 0.0):
    for y in (-0.24, 0.24):
        box("belt", "metalDark", (0.09, 0.09, B - 0.16 - D), (x, y, (B - 0.16 + D) / 2), bevel=0.01)
for i in range(11):
    cyl("belt", "metalDark", 0.045, 0.03, (-3.75 + i * 0.5, -0.34, B - 0.09),
        rot=(math.pi / 2, 0, 0), segs=14, lines=False)

# 01 Ingest: a hopper that swallows everything and drops it on the belt.
I = Vector((-3.5, 0, 0))
lathe("ingest", "machine", [(0.0, 1.02), (0.13, 1.02), (0.15, 1.30), (0.62, 1.98), (0.68, 1.98), (0.68, 2.16),
                            (0.60, 2.16), (0.12, 1.42), (0, 1.42)],
      I + Vector((0, 0, D)), rings=[1, 2, 3, 5, 6])
for a in range(4):
    t = math.pi / 4 + a * math.pi / 2
    x, y = math.cos(t) * 0.56, math.sin(t) * 0.56
    box("ingest", "metalDark", (0.07, 0.07, 1.86), I + Vector((x, y, D + 0.93)), bevel=0.01)
lathe("ingest", "accent", [(0.155, 1.30), (0.215, 1.30), (0.215, 1.38), (0.17, 1.38)],
      I + Vector((0, 0, D)), rings=[1, 2])

# 02 Catalog: a gate over the belt with a stamp in it.
G = Vector((-1.15, 0, D))
for y in (-0.52, 0.52):
    box("catalog", "machine", (0.72, 0.22, 1.62), G + Vector((0, y, 0.81)), bevel=0.03)
box("catalog", "machine", (0.86, 1.34, 0.46), G + Vector((0, 0, 1.78)), bevel=0.05)
box("catalog", "accent", (0.5, 0.02, 0.2), G + Vector((0, -0.675, 1.78)), bevel=0.0)
for i in range(3):
    box("catalog", "led", (0.05, 0.02, 0.05), G + Vector((-0.18 + i * 0.18, -0.64, 1.36)), bevel=0.0)
box("catalog", "paper", (0.44, 0.02, 0.5), G + Vector((0, -0.635, 0.86)), bevel=0.0)
for i in range(4):
    box("catalog", "ink", (0.32 - 0.07 * (i % 2), 0.01, 0.025), G + Vector((-0.02, -0.648, 1.02 - i * 0.1)),
        bevel=0.0, lines=False)
cyl("stamp", "metal", 0.05, 0.5, G + Vector((0, 0, 1.45)), segs=16)
box("stamp", "accent", (0.34, 0.42, 0.11), G + Vector((0, 0, 1.2)), bevel=0.02)

# 03 Store: columnar, like the files in it.
S = Vector((1.95, 0.05, D))
box("store", "machine", (1.7, 1.2, 2.24), S + Vector((0, 0, 1.12)), bevel=0.04)
box("store", "metalDark", (1.8, 1.3, 0.1), S + Vector((0, 0, 2.27)), bevel=0.02)
box("store", "dark", (0.05, 0.7, 0.52), S + Vector((-0.845, -0.05, 0.98)), bevel=0.0)
cols = ("colA", "colB", "colC", "colD")
for c in range(4):
    for r in range(6):
        w, h = 0.345, 0.29
        x = -0.585 + c * 0.39
        z = 0.27 + r * 0.335
        box("store", cols[c], (w, 0.05, h), S + Vector((x, -0.615, z)), bevel=0.012)
        box("store", "metalDark", (0.12, 0.025, 0.022), S + Vector((x, -0.65, z + 0.05)), bevel=0.0, lines=False)

# 04 Query: a console with a lens. Ask, look, know.
Q = Vector((4.55, 0, D))
cyl("query", "metalDark", 0.62, 0.12, Q + Vector((0, 0, 0.06)), soft=0.02)
lathe("query", "machine", [(0, 0.12), (0.46, 0.12), (0.26, 0.42), (0.24, 0.92), (0.34, 1.0), (0, 1.0)], Q,
      rings=[1, 2, 3, 4])
face = xform(Q + Vector((0, 0, 1.56)), (math.radians(78), 0, math.radians(14)))
lathe("query", "machine", [(0.50, -0.10), (0.64, -0.10), (0.68, -0.04), (0.68, 0.06), (0.62, 0.12), (0.52, 0.12),
                           (0.50, 0.05), (0.50, -0.10)], (0, 0, 0), parent=face, segs=48, rings=[0, 3, 5],
      sides=False)
cyl("query", "lens", 0.505, 0.05, (0, 0, 0.0), parent=face, segs=48, lines=False)
lathe("query", "accent", [(0.44, 0.03), (0.47, 0.03), (0.47, 0.045), (0.44, 0.045), (0.44, 0.03)], (0, 0, 0),
      parent=face, segs=48, rings=[], sides=False)
for i, h in enumerate((0.14, 0.24, 0.19, 0.34, 0.46)):
    box("query", "accent", (0.075, h, 0.02), (-0.24 + i * 0.12, -0.24 + h / 2, 0.04), parent=face, bevel=0.0,
        lines=False)

# Pipe from the store to the console, and the two cables that tie the room to
# the laptop: events go down on the left, answers come back up on the right.
tube("pipe", "metal", [(2.75, 0, B + 0.1), (3.2, 0, B + 0.1), (3.75, 0, B - 0.1), (4.42, 0, B - 0.1)], 0.09, segs=14)
DOWN = [(-0.45, 0.42, TOP + 0.05), (-0.62, 0.80, TOP - 0.08), (-0.72, 0.95, 0.7), (-0.75, 1.0, -0.4),
        (-1.1, 0.95, -1.7), (-3.1, 0.5, -2.2), (-3.5, 0.0, -2.75), (-3.5, 0, D + 2.02)]
UP = [(4.55, 0.1, D + 2.22), (4.5, 0.4, -2.5), (3.7, 0.8, -1.9), (1.0, 1.0, -1.5), (0.35, 1.0, -0.4),
      (0.25, 0.98, 0.7), (0.15, 0.85, TOP - 0.08), (0.05, 0.42, TOP + 0.05)]
tube("cables", "cable", DOWN, 0.035, res=14)
tube("cables", "cable", UP, 0.035, res=14)

# --------------------------------------------------------------- join, export ---
for (group, material), obs in parts.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    obs[0].name = f"{group}__{material}"
    obs[0].data.name = obs[0].name

tris = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, "desk.glb"), export_format="GLB", export_yup=True,
    export_apply=True, export_animations=False, export_materials="EXPORT",
)


def yup(pts):
    return [[p[0], round(p[2], 3), -p[1]] for p in pts]


with open(os.path.join(OUT, "deskInk.json"), "w", newline="\n") as fh:
    json.dump({"ink": ink, "down": yup(DOWN), "up": yup(UP)}, fh, separators=(",", ":"))

print("BUILT", len(bpy.data.objects), "meshes", tris, "tris",
      os.path.getsize(os.path.join(OUT, "desk.glb")) // 1024, "KB glb",
      os.path.getsize(os.path.join(OUT, "deskInk.json")) // 1024, "KB ink")
