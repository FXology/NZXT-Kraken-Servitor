"""Torn wires hanging under the servo skull: meshes plus a bone rig, for physics in the app.

Each wire is one mesh skinned to a chain of bones in the armature 'Wires Rig' (child of the root 'Servo Skull').
Chains start at the skull ('Wires_Root') and run to the torn end: give them physics in the app (spring or
rigid-body bones, first bone pinned). The wires are built from the rest curves in WIRES: change a point there
and run again to re-route one.

Background:  blender --background servo_skull.blend --python build_wires.py -- out.blend [--check]
Live (MCP):  import build_wires as W; W.build()
"""
import math
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = 'D:/Work/CoolerScreen/servo-skull-blender/build'          # the servo skull kit, written out of the blend
if not os.path.isdir(KIT):                                       # elsewhere: the kit travels inside servo_skull.blend as text blocks
    import tempfile
    KIT = os.path.join(tempfile.gettempdir(), 'servo_skull_kit')
    os.makedirs(KIT, exist_ok=True)
    for n in ('kit.py', 'groups.py', 'materials.py', 'parts.py'):
        with open(os.path.join(KIT, n), 'w') as fh:
            fh.write(bpy.data.texts[n].as_string())
for p in (KIT, HERE):
    if p not in sys.path:
        sys.path.insert(0, p)
sys.dont_write_bytecode = True

import groups
import kit
import materials
from groups import store
from kit import TAU, Frame, around, block, finish, lathe, mesh, rivets

ROOT = 'Servo Skull'
TOP = 'Torn Wires'
LIB = 'Wire Pieces'
UP = Frame((0, 0, 0), (0, 1, 0), (0, 0, -1))                    # lathe axis = Blender +Z, like the kit's library
MATS = dict(steel='Gunmetal', dark='Blackened Iron', pipe='Pipe Steel', bright='Worn Steel', brass='Old Brass', copper='Copper', rubber='Rubber')
PLASTIC = dict(red=(.30, .022, .014), ochre=(.40, .25, .045), blue=(.025, .06, .20), cream=(.50, .45, .34), green=(.05, .14, .045))


# ---------------------------------------------------------------- scene
def clear():
    """Take out what an earlier run made, so the script can run again on the same file."""
    for c in (TOP, LIB):
        col = bpy.data.collections.get(c)
        if col:
            for ch in list(col.children_recursive):
                for o in list(ch.objects):
                    bpy.data.objects.remove(o, do_unlink=True)
                bpy.data.collections.remove(ch)
            for o in list(col.objects):
                bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.collections.remove(col)
    if 'SS Wire Dress' in bpy.data.node_groups:
        bpy.data.node_groups.remove(bpy.data.node_groups['SS Wire Dress'])
    if 'Wires Rig' in bpy.data.armatures:
        bpy.data.armatures.remove(bpy.data.armatures['Wires Rig'])


def setup():
    clear()
    kit.COLLECTIONS.clear()
    kit.COLLECTIONS.update({c.name: c for c in bpy.data.collections})
    M = {k: bpy.data.materials[v] for k, v in MATS.items()}
    for k, c in PLASTIC.items():
        name = 'Wire ' + k.title()
        m = bpy.data.materials.get(name) or materials.metal(name, Paint=c, Bare_Metal=tuple(min(1, x * 1.6 + .03) for x in c), Metallic=0., Roughness=.42, Rust=0., Wear=.35, Grime=.9, Relief=.25)
        M[k] = m
    kit.STATE.update(mats=M, atlas=[], root=bpy.data.objects[ROOT], parent=None)


# ---------------------------------------------------------------- dressing: curve -> sheath, links, end pieces, as one mesh
def dress_group():
    k, i, out = groups.geometry_group('SS Wire Dress', [
        ('Segment', 'Float', .3, .05, 5),
        ('Radius', 'Float', .3, .005, 5), ('Rib Pitch', 'Float', .19, .02, 3), ('Rib Depth', 'Float', .2, 0, .8), ('Sides', 'Int', 16, 3, 64),
        ('Material', 'Material', None, None, None), ('Piece Scale', 'Float', .3, .001, 10),
        ('Start Piece', 'Collection', None, None, None), ('End Piece', 'Collection', None, None, None),
        ('Link', 'Collection', None, None, None), ('Link Pitch', 'Float', .6, .05, 10), ('Link Start', 'Float', 1., 0, 100), ('Link End', 'Float', 2., 0, 100)], 'Curve')
    g = k('GeometryNodeResampleCurve', Curve=i['Curve'], Mode='Length', Length=i['Segment']).outputs[0]
    g = store(k, g, 'arc', k('GeometryNodeSplineParameter').outputs['Length'], 'FLOAT', 'POINT')   # length along the wire: the skin weights come from it
    smooth = k('GeometryNodeCurveSplineType', spline_type='CATMULL_ROM', Curve=g).outputs[0]
    sheath = k('GeometryNodeGroup', node_tree=bpy.data.node_groups['SS Cable'], Curve=smooth, Radius=i['Radius'], Rib_Pitch=i['Rib Pitch'], Rib_Depth=i['Rib Depth'], Sides=i['Sides'], Material=i['Material']).outputs[0]
    join = k('GeometryNodeJoinGeometry')
    k.link(sheath, join.inputs[0])

    def rot():
        a = k('FunctionNodeAlignRotationToVector', axis='Z', Vector=k('GeometryNodeInputTangent').outputs[0])
        return k('FunctionNodeAlignRotationToVector', axis='X', pivot_axis='Z', Rotation=a.outputs[0], Vector=(1., 0., 0.)).outputs[0]

    def piece(points, sel, coll):
        ins = k('GeometryNodeCollectionInfo', transform_space='ORIGINAL', Collection=coll, Separate_Children=False, Reset_Children=False).outputs[0]
        n = k('GeometryNodeInstanceOnPoints', Points=points, Selection=sel, Instance=ins, Rotation=rot(), Scale=i['Piece Scale'])
        k.link(n.outputs[0], join.inputs[0])

    lc = k('GeometryNodeResampleCurve', Curve=smooth, Mode='Length', Length=i['Link Pitch']).outputs[0]
    arc = k('GeometryNodeSplineParameter').outputs['Length']
    span = k('GeometryNodeSplineLength').outputs['Length']
    sel = k.math('MULTIPLY', k.math('GREATER_THAN', arc, i['Link Start']), k.math('LESS_THAN', arc, k.math('SUBTRACT', span, i['Link End'])))
    piece(lc, sel, i['Link'])
    piece(smooth, k('GeometryNodeCurveEndpointSelection', Start_Size=1, End_Size=0).outputs[0], i['Start Piece'])
    piece(smooth, k('GeometryNodeCurveEndpointSelection', Start_Size=0, End_Size=1).outputs[0], i['End Piece'])
    k.link(k('GeometryNodeRealizeInstances', Geometry=join.outputs[0]).outputs[0], out)


# ---------------------------------------------------------------- end pieces (unit radius, +Z runs out of the cable)
def tube_mesh(P, r, sides=10, caps=True):
    """Round tube along points (Blender coords), radius r or a function of 0..1."""
    P = np.asarray(P, float)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    N = np.cross(T[0], (0., 1., 0.)) if abs(T[0][1]) < .9 else np.cross(T[0], (1., 0., 0.))
    N /= np.linalg.norm(N)
    v = []
    a = np.linspace(0, TAU, sides + 1)[:-1]
    n = len(P)
    for j in range(n):
        N = N - T[j] * N.dot(T[j])
        N /= np.linalg.norm(N)
        C = np.cross(T[j], N)
        rr = r(j / (n - 1)) if callable(r) else r
        v += [tuple(P[j] + (N * math.cos(t) + C * math.sin(t)) * rr) for t in a]
    f = [(j * sides + s, j * sides + (s + 1) % sides, (j + 1) * sides + (s + 1) % sides, (j + 1) * sides + s) for j in range(n - 1) for s in range(sides)]
    if caps:
        f += [tuple(range(sides))[::-1], tuple((n - 1) * sides + s for s in range(sides))]
    return v, f


def path(pts, n=24):
    """Smooth points through a few (Catmull-Rom)."""
    P = np.array(pts, float)
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for t in np.linspace(0, len(pts) - 1 - 1e-9, n):
        j, u = int(t), t - int(t)
        a, b, c, d = P[j:j + 4]
        out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)


class Bag:
    """Collects tubes per material, then makes one object per material."""

    def __init__(self, name):
        self.name, self.parts = name, {}

    def add(self, mat, vf):
        v, f = vf
        V, F = self.parts.setdefault(mat, ([], []))
        b = len(V)
        V += v
        F += [tuple(b + x for x in q) for q in f]

    def make(self):
        for mat, (v, f) in self.parts.items():
            nm = '%s %s' % (self.name, mat.title())
            finish(kit._object(nm, mesh(nm, v, f), None, mat), 0, uv=False)


def strands(bag, seed, count, length, splay, rad=.17, colours=('red', 'ochre', 'blue', 'rubber', 'cream', 'green', 'red')):
    """Insulated wires pulled out of a torn end, bare copper at their tips, frayed into fine filaments."""
    rng = np.random.default_rng(seed)
    for s in range(count):
        a = s * TAU / count + rng.uniform(-.3, .3)
        r0 = 0. if s == 0 else rng.uniform(.30, .52)
        L = length * rng.uniform(.55, 1.0)
        sp = splay * rng.uniform(.5, 1.2)
        d = np.array([math.cos(a), math.sin(a), 0.])
        side = np.array([-d[1], d[0], 0.]) * rng.uniform(-.25, .25)
        key = [np.array([r0 * d[0], r0 * d[1], -.15]) + d * sp * u ** 1.6 * L + side * u * L + np.array([0, 0, L * u]) for u in (0, .3, .6, 1.)]
        P = path(key, 22)
        cut = int(len(P) * rng.uniform(.70, .86))
        if colours[s % len(colours)] != 'copper':
            bag.add(colours[s % len(colours)], tube_mesh(P[:cut + 1], rad, 8))
        else:
            cut = 2
        tip = P[cut - 1:]
        bag.add('copper', tube_mesh(tip, rad * .58, 6))
        end, dirn = tip[-1], (tip[-1] - tip[-2]) / np.linalg.norm(tip[-1] - tip[-2])
        for _ in range(int(rng.integers(3, 6))):                          # frayed copper hairs
            w = dirn + rng.normal(0, .55, 3)
            w /= np.linalg.norm(w)
            ln = rng.uniform(.18, .5)
            bag.add('copper', tube_mesh(path([end - dirn * .05, end + (dirn * .6 + w * .4) * ln * .5, end + w * ln], 6), rad * .14, 4))


def lip(name, seed, mat='rubber'):
    """Ragged end of the torn sheath, peeled a little outwards."""
    rng = np.random.default_rng(seed)
    n = 40
    h = .10 + .5 * rng.random(n) ** 2.2
    h = (h + np.roll(h, 1) * .5 + np.roll(h, -1) * .5) / 2
    h[rng.integers(0, n, 3)] += .45                                       # a few long flaps
    v = []
    for j in range(n):
        a = TAU * j / n
        c, s = math.cos(a), math.sin(a)
        fl = .08 + .22 * (h[j] / h.max())
        for r, z in ((1.03, -.4), (1.03 + fl, h[j]), (.90 + fl, h[j] - .03), (.90, -.4)):
            v.append((r * c, r * s, z))
    f = [(j * 4 + q, ((j + 1) % n) * 4 + q, ((j + 1) % n) * 4 + (q + 1) % 4, j * 4 + (q + 1) % 4) for j in range(n) for q in range(4)]
    finish(kit._object(name, mesh(name, v, f), None, mat), 0, uv=False)


def piece_torn(name='Torn End', seed=3, bare=False):
    kit.use(name, LIB)
    lip(name + ' Lip', seed)
    lathe(name + ' Filler', UP, [(0, -.3), (.9, -.3), (.9, .02), (.55, .07), (0, .09)], n=32, mat='rubber', bevel=0)
    b = Bag(name)
    if bare:
        strands(b, seed, 4, 6.0, .45, .34, ('copper',))
    else:
        strands(b, seed, 7, 3.6, .75)
    b.make()


def piece_plug(name='Broken Plug'):
    kit.use(name, LIB)
    lathe(name + ' Boot', UP, [(0, -.3), (1.10, -.3), (1.10, .08)] + [p for z in (.1, .36, .62) for p in ((1.22, z + .06), (1.22, z + .18), (1.10, z + .24))] + [(1.10, .95), (0, .95)], n=40, mat='rubber', bevel=.02)
    lathe(name + ' Body', UP, [(0, .9), (1.50, .9), (1.62, 1.0), (1.62, 1.7), (1.48, 1.8), (1.40, 1.86), (1.40, 2.50), (1.48, 2.56), (1.48, 2.76), (1.36, 2.86), (1.12, 2.86), (1.12, 2.66), (0, 2.66)], n=48, mat='pipe', bevel=.025)
    v, f = block(1.58, 1.70, .045, 1.08, 1.62)
    around(name + ' Knurl', UP, v, f, 30, bevel=0, mat='pipe')
    lathe(name + ' Face', UP, [(0, 2.6), (1.13, 2.6), (1.13, 2.74), (0, 2.74)], n=40, mat='dark', bevel=.01)
    b = Bag(name)
    for j in range(6):
        a = TAU * j / 6 + .4
        x, y = .66 * math.cos(a), .66 * math.sin(a)
        if j == 4:                                                       # snapped off
            b.add('copper', tube_mesh([(x, y, 2.6), (x, y, 2.86)], .12, 8))
        elif j == 1:                                                     # bent
            b.add('copper', tube_mesh(path([(x, y, 2.6), (x, y, 2.98), (x + .14 * math.cos(a), y + .14 * math.sin(a), 3.2), (x + .42 * math.cos(a), y + .42 * math.sin(a), 3.3)], 10), .11, 8))
        else:
            b.add('copper', tube_mesh(path([(x, y, 2.6), (x, y, 3.0), (x, y, 3.38)], 5), lambda u: .11 if u < .9 else .075, 8))
    b.make()


def piece_jack(name='Jack End'):
    kit.use(name, LIB)
    lathe(name + ' Ferrule', UP, [(0, -.3), (1.08, -.3), (1.08, 0), (1.2, .06), (1.2, .3), (1.1, .36), (1.2, .42), (1.2, .66), (1.1, .72), (1.2, .78), (1.2, 1.02), (1.45, 1.1), (1.45, 1.5), (1.2, 1.6), (.75, 2.0), (.62, 2.05), (0, 2.05)], n=40, mat='brass', bevel=.02)
    lathe(name + ' Insulator', UP, [(0, 2.0), (.6, 2.0), (.62, 2.1), (.62, 2.5), (.5, 2.55), (0, 2.55)], n=32, mat='dark', bevel=.01)
    lathe(name + ' Tip', UP, [(0, 2.5), (.33, 2.5), (.33, 3.3), (.25, 3.38), (.25, 3.5), (.33, 3.58), (.33, 4.0), (.2, 4.25), (0, 4.32)], n=32, mat='bright', bevel=.01)


def piece_root(name='Root Collar'):
    kit.use(name, LIB)
    lathe(name, UP, [(.62, -.3), (1.32, -.3), (1.32, .1), (1.25, .16), (1.25, .42), (1.32, .48), (1.32, .62), (1.18, .74), (1.06, .9), (.62, .9)], n=40, mat='dark', close='loop', bevel=.02)


def piece_link(name='Spine Link'):
    """One vertebra of the armoured spine cable: drum, flange, four lugs with bolts."""
    kit.use(name, LIB)
    lathe(name + ' Drum', UP, [(.62, -.36), (1.12, -.36), (1.22, -.28), (1.22, .28), (1.12, .36), (.62, .36)], n=40, mat='pipe', close='loop', bevel=.02)
    lathe(name + ' Flange', UP, [(.62, -.12), (1.36, -.12), (1.40, -.06), (1.40, .06), (1.36, .12), (.62, .12)], n=40, mat='steel', close='loop', bevel=.01)
    v, f = block(1.0, 1.62, .34, -.30, .30)
    around(name + ' Lugs', UP, v, f, 4, start=math.pi / 4, bevel=.05, mat='pipe')
    a = [math.pi / 4 + j * math.pi / 2 for j in range(4)]
    rivets(name + ' Bolts', UP, [(1.62 * math.cos(t), 1.62 * math.sin(t), 0) for t in a], .13, 'Hex Bolt', normals=[(math.cos(t), math.sin(t), 0) for t in a])


def pieces():
    kit.STATE['parent'], keep = None, kit.STATE['root']
    kit.STATE['root'] = None
    lib = kit.collection(LIB, kit.COLLECTIONS.get('Library') or kit.collection('Library', kit.COLLECTIONS[ROOT]))
    piece_torn('Torn End', 3)
    piece_torn('Torn End Copper', 11, True)
    piece_plug()
    piece_jack()
    piece_root()
    piece_link()
    lib.hide_viewport = lib.hide_render = True
    kit.STATE['root'] = keep


# ---------------------------------------------------------------- the wires
P1, P2, P3 = (-2.6, 1.6, -7.9), (0., 1.6, -7.9), (2.6, 1.6, -7.9)     # inside the three ports under the base cover
WIRES = [
    # name, rest points (Blender cm), inputs
    ('Wire Spine', [P2, (0, 1.6, -9.6), (.4, 1.9, -13), (.9, 2.4, -17), (.6, 2.6, -21), (-.3, 2.3, -25), (-.9, 1.8, -28.5)],
     dict(Radius=.36, Rib_Pitch=.16, Rib_Depth=.18, Material='rubber', Piece_Scale=.55, Start_Piece='Root Collar', End_Piece='Torn End', Link='Spine Link', Link_Pitch=.62, Link_Start=1.2, Link_End=2.2)),
    ('Wire Hose', [P1, (-2.6, 1.6, -9.3), (-3.4, 1.2, -12.5), (-4.3, .9, -16), (-4.4, 1.3, -19.5), (-3.9, 1.9, -22.5)],
     dict(Radius=.36, Rib_Pitch=.2, Rib_Depth=.28, Material='rubber', Piece_Scale=.36, Start_Piece='Root Collar', End_Piece='Broken Plug')),
    ('Wire Conduit', [P3, (2.6, 1.6, -9.3), (3.3, 2.2, -12), (3.8, 2.8, -15), (3.5, 3.0, -18.5)],
     dict(Radius=.28, Rib_Pitch=.11, Rib_Depth=.12, Material='pipe', Piece_Scale=.28, Start_Piece='Root Collar', End_Piece='Jack End')),
    ('Wire Lead A', [(-2.2, -1.3, -7.55), (-2.2, -1.3, -8.6), (-2.0, -1.8, -11), (-1.4, -2.0, -14), (-1.0, -1.7, -16.5)],
     dict(Radius=.12, Rib_Depth=0., Sides=10, Material='rubber', Piece_Scale=.12, Start_Piece='Root Collar', End_Piece='Torn End Copper', Segment=.25)),
    ('Wire Lead B', [(1.9, -1.5, -7.55), (1.9, -1.5, -8.6), (2.4, -1.9, -10.5), (2.7, -1.8, -12.8)],
     dict(Radius=.1, Rib_Depth=0., Sides=10, Material='red', Piece_Scale=.1, Start_Piece='Root Collar', End_Piece='Torn End Copper', Segment=.25)),
]


def wires():
    kit.STATE['parent'] = kit.STATE['root']
    kit.STATE['coll'] = kit.collection(TOP, kit.COLLECTIONS[ROOT])
    made = []
    for name, pts, inputs in WIRES:
        cu = bpy.data.curves.new(name, 'CURVE')
        cu.dimensions, cu.twist_mode, cu.resolution_u = '3D', 'MINIMUM', 12
        sp = cu.splines.new('BEZIER')
        sp.bezier_points.add(len(pts) - 1)
        for b, p in zip(sp.bezier_points, pts):
            b.co = p
            b.handle_left_type = b.handle_right_type = 'AUTO'
        o = kit._object(name, cu, None, inputs['Material'])
        val = {}
        for key, v in inputs.items():
            key = key.replace('_', ' ')
            if key == 'Material':
                v = kit.STATE['mats'][v]
            elif key in ('Start Piece', 'End Piece', 'Link'):
                v = bpy.data.collections[v]
            elif key in ('Sides',):
                v = int(v)
            elif isinstance(v, (int, float)):
                v = float(v)
            val[key] = v
        kit.nodes(o, 'SS Wire Dress', **val)
        made.append(o)
    return made


# ---------------------------------------------------------------- bake to meshes and rig
BONE = 2.6                                                       # about this long, in cm


def rest_line(o, res=24):
    """The rest curve as a fine polyline (Blender cm) and the length along it."""
    from mathutils.geometry import interpolate_bezier
    b = o.data.splines[0].bezier_points
    P = [b[0].co.copy()]
    for a, c in zip(b[:-1], b[1:]):
        P += interpolate_bezier(a.co, a.handle_right, c.handle_left, c.co, res + 1)[1:]
    P = np.array([tuple(p) for p in P])
    return P, np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]


def at_length(P, L, s):
    return np.stack([np.interp(s, L, P[:, j]) for j in range(3)], 1)


def bake(made):
    """Each dressed curve becomes a plain mesh; its rest line and its length-along-wire per vertex are kept for the rig."""
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in made:
        P, L = rest_line(o)
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        name = o.name
        cu = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.curves.remove(cu)
        me.name = name
        m = bpy.data.objects.new(name, me)
        kit.STATE['coll'].objects.link(m)
        arc = np.empty(len(me.vertices))
        me.attributes['arc'].data.foreach_get('value', arc)
        me.attributes.remove(me.attributes['arc'])
        out.append((m, P, L, arc * L[-1] / max(arc.max(), 1e-6)))
    return out


def rig(baked):
    """One armature: a root bone in the base block, one chain of bones down every wire, skin weights by length."""
    root = bpy.data.objects[ROOT]
    arm = bpy.data.armatures.new('Wires Rig')
    ao = bpy.data.objects.new('Wires Rig', arm)
    kit.STATE['coll'].objects.link(ao)
    ao.parent = root
    ao.matrix_parent_inverse.identity()
    ao.show_in_front = True
    arm.display_type = 'STICK'
    vl = bpy.context.view_layer
    for o in vl.objects:
        o.select_set(False)
    vl.objects.active = ao
    ao.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    base = arm.edit_bones.new('Wires_Root')
    base.head, base.tail, base.use_deform = (0, 1.6, -7.2), (0, 1.6, -5.9), False
    chains = []
    for m, P, L, arc in baked:
        n = max(3, int(round(L[-1] / BONE)))
        s = np.linspace(0, L[-1], n + 1)
        Q = at_length(P, L, s)
        prefix = m.name.replace(' ', '_')
        names, prev = [], base
        for j in range(n):
            b = arm.edit_bones.new('%s_%02d' % (prefix, j + 1))
            b.head, b.tail = Q[j], Q[j + 1]
            b.parent, b.use_connect = prev, j > 0
            b.align_roll((1., 0., 0.))
            names.append(b.name)
            prev = b
        chains.append((m, names, L[-1] / n, arc))
    bpy.ops.object.mode_set(mode='OBJECT')
    for m, names, step, arc in chains:
        t = np.clip(arc / step - .5, 0, len(names) - 1)          # blend between the two nearest bone middles
        j0 = np.floor(t).astype(int)
        j1 = np.minimum(j0 + 1, len(names) - 1)
        f = t - j0
        groups_ = [m.vertex_groups.new(name=nm) for nm in names]
        for j, g in enumerate(groups_):
            for w, sel in ((1 - f, j0 == j), (f, (j1 == j) & (j0 != j))):
                idx = np.nonzero(sel & (w > 1e-4))[0]
                for v, ww in zip(idx.tolist(), w[idx].tolist()):
                    g.add([v], ww, 'ADD')
        m.parent = ao
        m.matrix_parent_inverse.identity()
        md = m.modifiers.new('Armature', 'ARMATURE')
        md.object = ao
    return ao, chains


def build():
    setup()
    dress_group()
    pieces()
    made = wires()
    bpy.context.view_layer.update()
    baked = bake(made)
    ao, chains = rig(baked)
    for c in list(bpy.data.collections[LIB].children):               # the pieces live on inside the meshes now
        for o in list(c.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.collections.remove(c)
    bpy.data.collections.remove(bpy.data.collections[LIB])
    bpy.data.node_groups.remove(bpy.data.node_groups['SS Wire Dress'])
    bpy.context.view_layer.update()
    return ao, chains


# ---------------------------------------------------------------- check: every vertex skinned, bones bend the wires
def check(ao, chains):
    dg = bpy.context.evaluated_depsgraph_get()
    res = {}
    for m, names, step, arc in chains:
        me = m.data
        tot = np.zeros(len(me.vertices))
        for v in me.vertices:
            tot[v.index] = sum(g.weight for g in v.groups)
        rest = np.array([v.co[:] for v in m.evaluated_get(dg).data.vertices])
        res[m.name] = dict(verts=len(me.vertices), tris=sum(len(p.vertices) - 2 for p in me.polygons), bones=len(names),
                           weights_ok=bool(np.allclose(tot, 1, atol=1e-3)), mats=[s.material.name for s in m.material_slots if s.material], rest=rest)
    for m, names, step, arc in chains:                               # bend every chain 18 degrees per bone
        for nm in names:
            pb = ao.pose.bones[nm]
            pb.rotation_mode = 'XYZ'
            pb.rotation_euler = (math.radians(18), 0, 0)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for m, names, step, arc in chains:
        bent = np.array([v.co[:] for v in m.evaluated_get(dg).data.vertices])
        r = res[m.name]
        r['tip_moved'] = float(np.linalg.norm(bent - r.pop('rest'), axis=1).max())
    for pb in ao.pose.bones:
        pb.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.update()
    return res


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ao, chains = build()
    if '--check' in args:
        for n, r in check(ao, chains).items():
            print('CHECK', n, r)
    with open(os.path.abspath(__file__)) as fh:
        t = bpy.data.texts.get('build_wires.py') or bpy.data.texts.new('build_wires.py')
        t.from_string(fh.read())
    if args and args[0].endswith('.blend'):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args[0]), compress=True)
        print('saved', args[0])
