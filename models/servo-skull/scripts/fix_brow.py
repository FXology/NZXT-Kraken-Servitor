"""Seats the forehead brow plate on the real (displaced) bone, so nothing of it is buried.

The plate was flat on the line between its two rings; the forehead curves, so its middle sank in.
Fits a smooth surface to the bone under the plate, bends plate, trim and slot cutter onto it
(their thickness kept), and moves rings, hubs and bolts onto it without bending them.
Run once on a file:  blender --background file.blend --python fix_brow.py -- out.blend
"""
import math
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

BEND = ('Brow Plate', 'Brow Trim')                     # bent with the forehead, vertex by vertex
SLOT = 'Brow Slot'                                     # the cutter of the plate's slot
RIGID = {1: ('Brow Ring 1', 'Brow Hub 1', 'Brow Rivets 1'), 2: ('Brow Ring 2', 'Brow Hub 2', 'Brow Rivets 2')}
MARGIN = .02                                           # a little air over the highest bump of the bone


def bone_tree():
    dg = bpy.context.evaluated_depsgraph_get()
    ev = bpy.data.objects['Bone'].evaluated_get(dg)
    me = ev.to_mesh()
    me.transform(ev.matrix_world)
    t = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    ev.to_mesh_clear()
    return t


def fit(F, tree):
    """Height of the bone above the plate's plane, h(x, y) = a smooth quadratic, in the plate's own space."""
    z, o = F.col[2].to_3d().normalized(), F.translation
    xs, ys, hs = [], [], []
    for x in np.arange(-2.5, 2.51, .1):
        for y in np.arange(-1.3, 1.31, .1):
            p = F @ Vector((x, y, 0))
            hit = tree.ray_cast(p + z * 4, -z, 8)[0]
            if hit is not None:
                xs.append(x), ys.append(y), hs.append((hit - p).dot(z))
    x, y, h = map(np.array, (xs, ys, hs))
    A = np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], 1)
    c = np.linalg.lstsq(A, h, rcond=None)[0]
    bump = float((h - A @ c).max())                     # the bone's relief above the smooth surface
    c[0] += max(bump, 0) + MARGIN
    print('brow fit: %d samples, relief above fit %.3f cm' % (len(h), bump))
    return lambda x, y: c[0] + c[1] * x + c[2] * y + c[3] * x * x + c[4] * x * y + c[5] * y * y, c


def rows(me):
    """Extra cuts across the flat plate so that it can bend."""
    bm = bmesh.new()
    bm.from_mesh(me)
    for no, rng in (((1, 0, 0), np.arange(-2.4, 2.41, .2)), ((0, 1, 0), np.arange(-1.2, 1.21, .2))):
        for s in rng:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector(no) * s, plane_no=no, dist=1e-5)
    bm.to_mesh(me)
    bm.free()


def bend(o, F, h):
    Fi = F.inverted()
    to_f, back = Fi @ o.matrix_world, o.matrix_world.inverted() @ F
    for v in o.data.vertices:
        q = to_f @ v.co
        q.z += h(q.x, q.y)
        v.co = back @ q
    o.data.update()


def seat(objs, F, h, c, x0, y0):
    """Move parts onto the surface at (x0, y0) and tilt them to its slope, without bending them."""
    gx = c[1] + 2 * c[3] * x0 + c[4] * y0
    gy = c[2] + c[4] * x0 + 2 * c[5] * y0
    n = Vector((-gx, -gy, 1)).normalized()
    pivot = Vector((x0, y0, 0))
    local = Matrix.Translation(pivot + Vector((0, 0, h(x0, y0)))) @ Vector((0, 0, 1)).rotation_difference(n).to_matrix().to_4x4() @ Matrix.Translation(-pivot)
    T = F @ local @ F.inverted()
    for name in objs:
        o = bpy.data.objects.get(name)
        if o:
            o.matrix_world = T @ o.matrix_world


def main():
    if bpy.data.objects['Brow Plate'].get('brow_seated'):
        print('brow already seated, nothing done')
        return
    tree = bone_tree()
    plate = bpy.data.objects['Brow Plate']
    F = plate.matrix_world.copy()
    h, c = fit(F, tree)
    rows(plate.data)
    for n in BEND:
        bend(bpy.data.objects[n], F, h)
    s = bpy.data.objects[SLOT]
    seat([SLOT], F, h, c, *(F.inverted() @ s.matrix_world.translation).xy)
    for i, names in RIGID.items():
        ring = bpy.data.objects[names[0]]
        seat(names, F, h, c, *(F.inverted() @ ring.matrix_world.translation).xy)
    plate['brow_seated'] = True


if __name__ == '__main__':
    main()
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if args:
        with open(__file__) as fh:
            t = bpy.data.texts.get('fix_brow.py') or bpy.data.texts.new('fix_brow.py')
            t.from_string(fh.read())
        bpy.ops.wm.save_as_mainfile(filepath=args[0], compress=True)
        print('saved', args[0])
