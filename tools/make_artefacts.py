"""Model the six display-case artefacts in Blender and export them as GLB.
Usage: python tools/make_artefacts.py [--preview folder]     (needs: pip install bpy==4.5.* numpy)
These are original interpretive models, not scans of museum objects."""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, noise

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'artefacts'); os.makedirs(OUT, exist_ok=True)
TAU = math.tau

def lin(c): return tuple(((v / 255) / 12.92 if v / 255 <= .04045 else (((v / 255) + .055) / 1.055) ** 2.4) for v in c)
def rgb(h): return lin(((h >> 16) & 255, (h >> 8) & 255, h & 255))

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()

MATS = {}
def mat(kind):
    if kind in MATS: return MATS[kind]
    m = bpy.data.materials.new(kind); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    col = nt.nodes.new('ShaderNodeVertexColor'); col.layer_name = 'Col'; nt.links.new(col.outputs['Color'], b.inputs['Base Color'])
    rough, metal = {'wood': (.48, 0), 'carved': (.62, 0), 'matte': (.9, 0), 'gloss': (.18, 0), 'metal': (.3, .85), 'straw': (.8, 0)}[kind]
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    MATS[kind] = m; return m

# every part is a list of vertices and faces plus a colour function evaluated per vertex (stored as vertex colours)
def obj(name, verts, faces, colour, kind='wood', smooth=True, sharp=40):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    layer = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices):
        c = colour(v.co) if callable(colour) else colour; layer.data[i].color = (*c, 1)
    me.materials.append(mat(kind))
    if smooth:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(sharp))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def grain(base, scale=1.0, strength=.45, axis=2):
    base = rgb(base)
    def f(p):
        q = Vector((p.x * 38, p.y * 38, p.z * 38)); q[axis] *= .12
        n = noise.noise(q * scale) * .6 + noise.noise(q * scale * 3.1) * .4
        ring = math.sin((p.x + p.y + noise.noise(p * 9) * .05) * 240 * scale) * .12
        k = 1 + (n + ring) * strength
        return tuple(max(0, c * k) for c in base)
    return f

def lathe(name, profile, colour, seg=72, centre=(0, 0, 0), radial=None, **kw):
    v, f = [], []
    for j, (r, z) in enumerate(profile):
        for i in range(seg):
            a = TAU * i / seg; k = radial(a, j, z) if radial else 1
            v.append(Vector((centre[0] + math.cos(a) * r * k, centre[1] + math.sin(a) * r * k, centre[2] + z)))
    for j in range(len(profile) - 1):
        for i in range(seg):
            f.append((j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i))
    if profile[0][0] > 1e-4: f.append(tuple(range(seg))[::-1])
    if profile[-1][0] > 1e-4: f.append(tuple((len(profile) - 1) * seg + i for i in range(seg)))
    return obj(name, v, f, colour, **kw)

def tube(name, pts, radius, colour, seg=8, closed=False, **kw):
    v, f, n = [], [], len(pts)
    up = Vector((0, 0, 1)); prev = None
    for k, p in enumerate(pts):
        t = (pts[(k + 1) % n] - pts[k - 1]) if closed else (pts[min(k + 1, n - 1)] - pts[max(k - 1, 0)]); t.normalize()
        if prev is None: prev = t.orthogonal().normalized()
        prev = (prev - t * prev.dot(t)).normalized(); b = t.cross(prev)
        r = radius(k / max(1, n - 1)) if callable(radius) else radius
        for i in range(seg): v.append(Vector(p) + (prev * math.cos(TAU * i / seg) + b * math.sin(TAU * i / seg)) * r)
    for k in range(n if closed else n - 1):
        for i in range(seg):
            a, c = k * seg, ((k + 1) % n) * seg; f.append((a + i, a + (i + 1) % seg, c + (i + 1) % seg, c + i))
    if not closed: f += [tuple(range(seg))[::-1], tuple((n - 1) * seg + i for i in range(seg))]
    return obj(name, v, f, colour, **kw)

def ring(name, centre, r, thick, colour, tilt=None, n=64, **kw):
    pts = [Vector((math.cos(TAU * i / n) * r, math.sin(TAU * i / n) * r, 0)) for i in range(n)]
    if tilt: pts = [tilt @ p for p in pts]
    return tube(name, [p + Vector(centre) for p in pts], thick, colour, closed=True, **kw)

def bevel_box(name, size, centre, colour, bevel=.01, rot=None, **kw):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges, offset=bevel, segments=3, affect='EDGES', profile=.6)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=2, use_grid_fill=True)
    M = Matrix.Translation(centre) @ (rot or Matrix.Identity(4)); bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    bm.verts.ensure_lookup_table(); bm.verts.index_update()
    v = [x.co.copy() for x in bm.verts]; f = [[x.index for x in face.verts] for face in bm.faces]; bm.free()
    return obj(name, v, f, colour, **kw)

def ball(name, centre, radii, colour, seg=20, rings=12, rot=None, **kw):
    v, f = [], []
    for j in range(rings + 1):
        phi = math.pi * j / rings
        for i in range(seg):
            a = TAU * i / seg; p = Vector((math.sin(phi) * math.cos(a) * radii[0], math.sin(phi) * math.sin(a) * radii[1], math.cos(phi) * radii[2]))
            if rot: p = rot @ p
            v.append(p + Vector(centre))
    for j in range(rings):
        for i in range(seg): f.append((j * seg + i, (j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg, j * seg + (i + 1) % seg))
    return obj(name, v, f, colour, **kw)

# ---------------------------------------------------------------- Asante stool (the "front" faces -Y)
def stool():
    wood = grain(0xa9692f, 1, .4, 0)
    def slab(name, z0, thick, w, d, curve, colour, nx=60, ny=14):
        v, f = [], []
        for layer in (0, 1):
            for j in range(ny + 1):
                for i in range(nx + 1):
                    u = i / nx * 2 - 1; t = j / ny * 2 - 1
                    x = u * w / 2; y = t * d / 2 * (1 - .08 * u ** 4)
                    edge = (1 - max(0, abs(t) - .85) / .15 * .35)
                    z = z0 + curve * abs(u) ** 2.3 + (thick * edge if layer else thick * (1 - edge) * .5)
                    v.append(Vector((x, y, z)))
        W = nx + 1; N = W * (ny + 1)
        for j in range(ny):
            for i in range(nx):
                a = j * W + i; f.append((a, a + W, a + W + 1, a + 1)); f.append((N + a, N + a + 1, N + a + W + 1, N + a + W))
        for i in range(nx):
            for a in (i, ny * W + i): f.append((a, a + 1, N + a + 1, N + a))
        for j in range(ny):
            for a in (j * W, j * W + nx): f.append((a, a + W, N + a + W, N + a))
        return obj(name, v, f, colour)
    slab('seat', .43, .062, .82, .34, .17, wood)
    bevel_box('base', (.66, .31, .07), (0, 0, .035), wood, .014)
    bevel_box('step', (.56, .25, .035), (0, 0, .088), wood, .008)
    # central pillar with carved openwork: interlocked rings
    lathe('column', [(.085, .1), (.1, .125), (.052, .17), (.048, .36), (.1, .405), (.085, .435)], grain(0x95561f, 1, .4), seg=48,
          radial=lambda a, j, z: 1 + .045 * math.cos(a * 12))
    for z, r in ((.215, .098), (.31, .098)):
        for ang in (0, math.pi / 2):
            ring('knot', (0, 0, z), r, .017, grain(0xb0712f), Matrix.Rotation(math.pi / 2, 3, 'X') if ang == 0 else Matrix.Rotation(math.pi / 2, 3, 'Y'))
        ring('collar', (0, 0, z + .047), .063, .008, rgb(0xd9a62b), kind='metal')
    for sx in (-1, 1):
        for sy in (-1, 1):
            pts = [Vector((sx * (.255 + .05 * math.sin(math.pi * t) + .045 * t), sy * .1, .1 + t * .385)) for t in [i / 20 for i in range(21)]]
            tube('post', pts, lambda t: .036 - .012 * math.sin(math.pi * t), grain(0x9b5b25), seg=14)
    # beaten brass strips on the seat and carved notches along the base
    for u in (-.82, -.02, .02, .82):
        pts = [Vector((u * .41 + 0, t * .166 * (1 - .08 * u ** 4), .43 + .17 * abs(u) ** 2.3 + .064)) for t in [i / 10 - 1 for i in range(21)]]
        tube('strip', pts, .0065, rgb(0xd9a62b), seg=8, kind='metal')
    for i in range(-10, 11):
        for sy in (-1, 1): bevel_box('notch', (.016, .008, .042), (i * .03, sy * .157, .036), rgb(0x3a1d0a), .002, kind='carved')

# ---------------------------------------------------------------- Atumpan talking drums
def drum():
    for cx, R, h, lean, shade in ((-.215, .185, .72, -.13, 0x9a521f), (.22, .165, .68, .13, 0x7f421a)):
        parts = set(bpy.data.objects)
        prof = [(.055, .1), (.1, .115), (.085, .15), (.075, .2), (R * .62, .26), (R * .93, .34), (R * 1.06, .46), (R * 1.04, .56), (R * .98, h - .03), (R * .99, h)]
        def flute(a, j, z): return 1 + (.035 * abs(math.sin(a * 14)) - .018 if .27 < z < .47 else 0)
        base = grain(shade, 1, .35)
        def body(p):
            r = math.hypot(p.x - cx, p.y); a = math.atan2(p.y, p.x - cx); c = base(p)
            if .27 < p.z < .47 and abs(math.sin(a * 14)) < .25: c = tuple(v * .45 for v in c)
            if .485 < p.z < .525: c = rgb(0x1b0f08) if (int((a / TAU * 36 + p.z * 90)) % 2) else rgb(0xd8c08a)
            return c
        fine = []
        for k in range(len(prof) - 1):
            for s in range(6): t = s / 6; fine.append((prof[k][0] + (prof[k + 1][0] - prof[k][0]) * t, prof[k][1] + (prof[k + 1][1] - prof[k][1]) * t))
        fine.append(prof[-1])
        lathe('shell', fine, body, seg=168, centre=(cx, 0, 0), radial=flute)
        skin = rgb(0xe3cfa2)
        lathe('head', [(R * 1.01, h - .005), (R * 1.015, h + .012), (R * .9, h + .02), (R * .42, h + .022), (.001, h + .022)],
              lambda p: tuple(v * (.62 if math.hypot(p.x - cx, p.y) < R * .43 else 1) * (1 + .12 * noise.noise(p * 45)) for v in skin), centre=(cx, 0, 0), kind='matte')
        ring('hoop', (cx, 0, h - .004), R * 1.045, .014, grain(0x4a2810), kind='carved')
        pegs = 8
        for i in range(pegs):
            a = TAU * (i + .5) / pegs; d = Vector((math.cos(a), math.sin(a), 0)); c = Vector((cx, 0, 0))
            tube('peg', [c + d * (R * 1.0) + Vector((0, 0, .53)), c + d * (R * 1.3) + Vector((0, 0, .575))], lambda t: .016 + .006 * t, grain(0xc08a45), seg=10)
            top = lambda k: c + Vector((math.cos(TAU * k / pegs) * R * 1.07, math.sin(TAU * k / pegs) * R * 1.07, h - .004))
            peg = c + d * (R * 1.2) + Vector((0, 0, .562))
            for t in (top(i), top(i + 1)): tube('rope', [t, (t + peg) / 2 + d * .006, peg], .0055, rgb(0xcdb27c), seg=6, kind='straw')
        ring('foot ring', (cx, 0, .215), .082, .01, rgb(0xb5361f), kind='carved')
        T = Matrix.Translation((cx, 0, .1)) @ Matrix.Rotation(lean, 4, 'Y') @ Matrix.Translation((-cx, 0, -.1))
        for o in set(bpy.data.objects) - parts: o.data.transform(T)
    bevel_box('stand', (.68, .3, .05), (0, 0, .025), grain(0x3d2210, 1, .35, 0), .012)
    for x in (-.215, .22): lathe('socket', [(.12, .045), (.11, .09), (.07, .115)], grain(0x4c2a12), centre=(x, 0, 0))
    for side in (-1, 1):  # the two hooked playing sticks
        pts = [Vector((side * .02 + side * .2 * t, -.2 - .03 * t, .065 + .008 * t)) for t in [i / 8 for i in range(9)]]
        pts += [Vector((side * (.22 + .035 * math.sin(q)), -.23 - .035 * (1 - math.cos(q)), .073)) for q in [i * .3 for i in range(1, 7)]]
        tube('stick', pts, .012, grain(0xb98a52), seg=10)

# ---------------------------------------------------------------- Akuaba figure
def akuaba():
    dark = grain(0x4a2a18, 1, .4); darker = rgb(0x241208)
    lathe('base', [(.19, 0), (.2, .018), (.185, .045), (.13, .07), (.095, .085)], dark)
    lathe('torso', [(.075, .08), (.062, .14), (.056, .24), (.068, .34), (.082, .4), (.06, .45), (.04, .47)], dark)
    for s in (-1, 1):
        tube('arm', [Vector((s * x, 0, .372 - .006 * x * 8)) for x in (.04, .1, .16, .22, .245)], lambda t: .042 - .014 * t, dark, seg=18)
        ball('breast', (s * .033, -.071, .355), (.017, .016, .017), dark)
    ball('navel', (0, -.06, .235), (.011, .014, .011), dark)
    for i in range(5):
        z = .465 + i * .033; lathe('neck ring', [(.03, z - .017), (.052 - i * .0018, z - .006), (.054 - i * .0018, z + .004), (.03, z + .017)], dark, seg=48)
    cz = .86; R = .245
    v, f, seg, rings = [], [], 96, 26
    for side in (-1, 1):
        start = len(v)
        for j in range(rings + 1):
            k = j / rings
            for i in range(seg):
                a = TAU * i / seg; depth = .037 * math.sqrt(max(0, 1 - k ** 6))
                v.append(Vector((math.cos(a) * R * k * 1.02, side * depth, cz + math.sin(a) * R * k * .97)))
        for j in range(rings):
            for i in range(seg):
                a = start + j * seg; q = (a + i, a + seg + i, a + seg + (i + 1) % seg, a + (i + 1) % seg); f.append(q if side < 0 else q[::-1])
    head = obj('head', v, f, dark)
    front = -.037
    for s in (-1, 1):
        tube('brow', [Vector((s * (.008 + .105 * t), front - .006, cz + .005 + .052 * math.sin(math.pi * t * .92))) for t in [i / 16 for i in range(17)]], .0085, darker, seg=10, kind='carved')
        ball('eye', (s * .056, front - .003, cz - .003), (.028, .012, .0105), darker, kind='carved')
        tube('lid', [Vector((s * .056 + .027 * math.cos(q), front - .013, cz - .003 + .003 * math.sin(q))) for q in [i * math.pi / 8 for i in range(9)]], .0032, dark, seg=6)
    tube('nose', [Vector((0, front - .006, cz + .014)), Vector((0, front - .013, cz - .045)), Vector((0, front - .015, cz - .072))], lambda t: .0065 + .005 * t, dark, seg=12)
    ring('mouth', (0, front - .004, cz - .112), .019, .0058, darker, Matrix.Rotation(math.pi / 2, 3, 'X'), kind='carved')
    for k in range(7): tube('crest', [Vector((-.1 + k * .033, front - .004, cz + .1)), Vector((-.1 + k * .033 + .012, front - .004, cz + .16 - abs(k - 3) * .012))], .0042, darker, seg=6, kind='carved')
    for i in range(26):  # carved scalloped rim
        a = TAU * i / 26; ball('scallop', (math.cos(a) * R * .93, front + .012, cz + math.sin(a) * R * .885), (.011, .02, .011), dark, seg=10, rings=6)
    def beads(z, r, n, cols, size):
        for i in range(n):
            a = TAU * i / n; ball('bead', (math.cos(a) * r, math.sin(a) * r, z + .004 * math.sin(a * 3)), (size,) * 3, rgb(cols[i % len(cols)]), seg=10, rings=7, kind='gloss')
    beads(.458, .064, 34, (0xe5a91f, 0xe5a91f, 0x1c5f9e), .0075); beads(.205, .072, 40, (0xb92d20, 0xf1e4c4), .0076); beads(.184, .075, 42, (0x128a56, 0xe5a91f), .0076)
    for s in (-1, 1): ring('earring', (s * (R * 1.05), 0, cz - .045), .024, .0048, rgb(0xd9a62b), Matrix.Rotation(math.pi / 2, 3, 'X'), kind='metal')

# ---------------------------------------------------------------- Krobo-style glass beads on a display cushion
def beads():
    cloth = rgb(0x2b1a12)
    bevel_box('plinth', (.74, .54, .05), (0, 0, .025), grain(0x3d2210, 1, .35, 0), .012)
    lathe('cushion', [(.31, .048), (.325, .075), (.29, .105), (.2, .125), (.001, .132)], lambda p: tuple(v * (1 + .25 * noise.noise(p * 120)) for v in cloth), kind='matte')
    random.seed(4)
    def strand(rx, ry, cy, z, tilt, cols, size, wobble):
        pts = []
        for k in range(400):
            a = TAU * k / 400; pts.append(Vector((math.cos(a) * rx * (1 + wobble * math.sin(3 * a + rx * 9)), cy + math.sin(a) * ry, z + tilt * -math.sin(a) + .006 * math.sin(5 * a))))
        d = [0]
        for i in range(1, len(pts)): d.append(d[-1] + (pts[i] - pts[i - 1]).length)
        s, i, n = 0, 0, 0
        while s < d[-1] - size:
            while d[i] < s: i += 1
            t = (pts[(i + 1) % len(pts)] - pts[i - 1]).normalized(); rot = t.to_track_quat('Z', 'Y').to_matrix()
            big = n % 9 == 4; sp = n % 3 == 1
            rad = size * (1.45 if big else 1); length = rad * (1.5 if sp else 1)
            base = rgb(cols[(n // 2) % len(cols)]); stripe = rgb(0xf4e7c2 if n % 2 else 0x14100e)
            colour = (lambda c, st, o, ax: (lambda p: st if abs((p - o).dot(ax)) < size * .22 else c))(base, stripe if big else base, pts[i].copy(), t.copy())
            ball('bead', pts[i], (rad, rad, length * .92), colour, seg=18, rings=12, rot=rot, kind='gloss', sharp=70)
            s += length * 1.9; n += 1
    strand(.265, .2, 0, .108, .006, (0xe5a91f, 0x1c5f9e, 0xe5a91f, 0xb92d20), .019, .015)
    strand(.19, .145, -.005, .135, .006, (0xb92d20, 0xf1e4c4, 0x128a56), .016, .03)
    strand(.115, .088, .005, .148, .004, (0x128a56, 0xe8641c, 0x1c5f9e, 0xe5a91f), .0135, .045)
    # a necklace shown upright on a carved stand behind
    tube('post', [Vector((0, .19, .08)), Vector((0, .2, .62))], lambda t: .022 - .008 * t, grain(0x5a3218), seg=14)
    tube('bar', [Vector((x, .2, .62 + .028 * abs(x) * 6)) for x in (-.2, -.1, 0, .1, .2)], .018, grain(0x5a3218), seg=12)
    for drop, width, cols, size in ((.3, .17, (0x1c5f9e, 0xf1e4c4, 0x1c5f9e, 0xe5a91f), .017), (.21, .125, (0xe5a91f, 0xb92d20), .014)):
        n = int(34 * width / .17)
        for k in range(n + 1):
            u = k / n * 2 - 1; p = Vector((u * width, .165, .645 - drop * (1 - u * u) ** .8)); ball('hang', p, (size,) * 3, rgb(cols[k % len(cols)]), seg=14, rings=10, kind='gloss')
    ball('pendant', (0, .158, .3), (.04, .018, .052), rgb(0xd9a62b), kind='metal')

# ---------------------------------------------------------------- Bolgatanga basket: actually woven
def basket():
    profile = [(.0, .012), (.2, .018), (.285, .07), (.335, .16), (.34, .25), (.3, .34), (.262, .4), (.268, .45), (.3, .49)]
    def at(t):
        k = t * (len(profile) - 1); i = min(int(k), len(profile) - 2); u = k - i
        P = lambda j: profile[max(0, min(len(profile) - 1, j))]
        return [.5 * ((2 * P(i)[c]) + (-P(i - 1)[c] + P(i + 1)[c]) * u + (2 * P(i - 1)[c] - 5 * P(i)[c] + 4 * P(i + 1)[c] - P(i + 2)[c]) * u * u + (-P(i - 1)[c] + 3 * P(i)[c] - 3 * P(i + 1)[c] + P(i + 2)[c]) * u ** 3) for c in (0, 1)]
    straw, red, dark, green = 0xd9ad5e, 0xa8301f, 0x2b1c10, 0x1f6b45
    spokes, rows = 40, 52
    random.seed(11)
    for j in range(rows):
        t = .08 + .92 * j / (rows - 1); r, z = at(t); n = spokes * 6; pts = []
        for i in range(n):
            a = TAU * i / n; wave = math.sin(a * spokes / 2 + (j % 2) * math.pi)
            rr = max(.02, r) + wave * .0055; pts.append(Vector((math.cos(a) * rr, math.sin(a) * rr, z + noise.noise(Vector((a * 3, j, 0))) * .0015)))
        def colour(p, j=j):
            a = math.atan2(p.y, p.x); phase = abs(((a / TAU * 16) % 1) - .5) * 2
            base = straw
            if 12 <= j < 22: base = red if abs((j - 12) / 9 - phase) < .22 else straw
            if j in (23, 24, 35, 36): base = dark
            if 26 <= j < 34: base = green if (phase > .5) == (j < 30) else straw
            if j >= 46: base = red if j % 3 else dark
            k = 1 + .28 * noise.noise(p * 70) + .12 * noise.noise(p * 260)
            return tuple(max(0, c * k) for c in rgb(base))
        tube('weft', pts, .0062, colour, seg=6, closed=True, kind='straw', sharp=75)
    for s in range(spokes):
        a = TAU * s / spokes; pts = [Vector((math.cos(a) * at(t)[0], math.sin(a) * at(t)[0], at(t)[1])) for t in [i / 40 for i in range(41)]]
        tube('spoke', pts, .0042, rgb(0xb88a43), seg=5, kind='straw')
    for k in range(9): ring('floor', (0, 0, .013 + k * .0004), .02 + k * .022, .009, rgb(0xc49549 if k % 3 else 0x8a2a1a), kind='straw')
    for dz, rad in ((.0, .017), (.016, .012)): ring('rim', (0, 0, .493 + dz), .302 - dz * .3, rad, grain(0x8a5a22, 3, .5), n=120, kind='straw')
    path = [Vector((math.cos(q) * .298, 0, .495 + math.sin(q) * .27)) for q in [math.pi * i / 60 for i in range(61)]]
    tube('handle', path, .017, grain(0x6b3c1c), seg=12)
    wrapping = []
    for i in range(700):
        u = i / 699; k = 8 + u * 44; q = math.pi * k / 60; c = Vector((math.cos(q) * .298, 0, .495 + math.sin(q) * .27))
        t = Vector((-math.sin(q), 0, math.cos(q))); n1 = Vector((0, 1, 0)); n2 = t.cross(n1); w = u * 46 * TAU
        wrapping.append(c + (n1 * math.cos(w) + n2 * math.sin(w)) * .0215)
    tube('leather', wrapping, .0058, rgb(0x46200f), seg=6, kind='carved')

# ---------------------------------------------------------------- Ga figurative coffin in miniature: a fish
def fish():
    cz = .43
    def section(u):  # u: 0 tail .. 1 nose
        h = .2 * math.sin(math.pi * min(1, u ** .8)) ** .75 * (1 - .3 * u ** 6) + .034 * (1 - u) + .008
        return -.37 + .76 * u, h, h * .56
    blue, pale, deep, gold = rgb(0x1f7f9c), rgb(0xd9e4d2), rgb(0x0d3f58), rgb(0xe0a526)
    def paint(p):
        u = (p.x + .37) / .76; x, h, d = section(max(0, min(1, u))); k = (p.z - cz) / max(h, 1e-3)
        c = pale if k < -.45 else deep if k > .5 else blue
        if .745 < u < .765: c = gold
        if abs(k - .02) < .028 and u < .75: c = rgb(0x2a1206)  # the lid seam of the coffin
        return tuple(v * (1 + .12 * noise.noise(p * 40)) for v in c)
    seg, n = 64, 70; v, f = [], []
    for j in range(n + 1):
        x, h, d = section(j / n)
        for i in range(seg):
            a = TAU * i / seg; groove = 1 - (.03 if abs(math.sin(a)) < .05 else 0)
            v.append(Vector((x, math.cos(a) * d * groove, cz + math.sin(a) * h * groove)))
    for j in range(n):
        for i in range(seg): a = j * seg; f.append((a + i, a + (i + 1) % seg, a + seg + (i + 1) % seg, a + seg + i))
    f += [tuple(range(seg)), tuple(n * seg + i for i in range(seg))]
    obj('body', v, f, paint, kind='gloss')
    for row in range(-5, 6):  # overlapping scales
        for col in range(15):
            u = .16 + col * .038 + (row % 2) * .019; th = row * .21
            if u > .72: continue
            x, h, d = section(u)
            for side in (-1, 1):
                arc = [Vector((x - .022 * math.cos(q) + .004, side * (d * math.cos(th + .12 * math.sin(q)) + .0028), cz + h * math.sin(th + .12 * math.sin(q)))) for q in [-1.45 + 2.9 * i / 8 for i in range(9)]]
                tube('scale', arc, .0026, gold if row % 2 == 0 else rgb(0x57b7c4), seg=5, kind='gloss')
    def fin(name, root, tip, thick, colour, rays=9):
        v, f = [], []; m = len(root)
        for side in (-1, 1):
            for a, b in zip(root, tip): v.append(Vector((a[0], side * thick, a[1]))); v.append(Vector((b[0], side * thick * .25, b[1])))
        for side in (0, 1):
            for i in range(m - 1): a = side * m * 2 + i * 2; f.append((a, a + 1, a + 3, a + 2))
        for i in range(m - 1): f.append((i * 2 + 1, i * 2 + 3, m * 2 + i * 2 + 3, m * 2 + i * 2 + 1))
        obj(name, v, f, colour, kind='gloss', sharp=30)
        for a, b in zip(root, tip):
            for side in (-1, 1): tube('ray', [Vector((a[0], side * (thick + .001), a[1])), Vector((b[0], side * thick * .35, b[1]))], .0035, gold, seg=5, kind='metal')
    L = lambda a, b, n: [(a[0] + (b[0] - a[0]) * i / (n - 1), a[1] + (b[1] - a[1]) * i / (n - 1)) for i in range(n)]
    tail_root = L((-.355, cz - .033), (-.355, cz + .033), 9)
    tail_tip = [(-.47 + .055 * (1 - abs(i - 4) / 4), cz + (i - 4) / 4 * .185) for i in range(9)]
    fin('tail', tail_root, tail_tip, .013, rgb(0xd5901c))
    fin('dorsal', [(-.2 + i * .045, cz + section((-.2 + i * .045 + .37) / .76)[1] - .012) for i in range(9)], [(-.25 + i * .045, cz + section((-.2 + i * .045 + .37) / .76)[1] + .035 + .075 * math.sin(math.pi * (i + 1) / 10)) for i in range(9)], .008, rgb(0xb3321f))
    fin('belly', [(-.17 + i * .03, cz - section((-.17 + i * .03 + .37) / .76)[1] + .012) for i in range(5)], [(-.24 + i * .03, cz - section((-.17 + i * .03 + .37) / .76)[1] - .05) for i in range(5)], .007, rgb(0xb3321f))
    for s in (-1, 1):
        x, h, d = section(.86)
        ball('eye', (x, s * d * .9, cz + .035), (.038, .016, .038), rgb(0xf4efe2), kind='gloss'); ball('pupil', (x + .006, s * (d * .9 + .013), cz + .035), (.019, .008, .019), rgb(0x0c0806), kind='gloss')
        ring('eye ring', (x, s * (d * .9 + .006), cz + .035), .041, .0055, gold, Matrix.Rotation(math.pi / 2, 3, 'X'), kind='metal')
        gx, gh, gd = section(.73)
        tube('gill', [Vector((gx - .055 * math.cos(q), s * (gd * math.cos(q) + .004), cz + gh * math.sin(q))) for q in [-1.15 + 2.3 * i / 20 for i in range(21)]], .006, gold, seg=6, kind='metal')
        tube('pectoral', [Vector((.14, s * .1, cz - .045)), Vector((.07, s * .15, cz - .085)), Vector((-.01, s * .155, cz - .11))], lambda t: .028 * (1 - t) + .006, rgb(0xd5901c), seg=10, kind='gloss')
        for hx in (-.14, .07):  # carrying handles
            _, hh, hd = section((hx + .37) / .76)
            tube('rail', [Vector((hx - .07, s * (hd * .95), cz - .06)), Vector((hx - .055, s * (hd + .035), cz - .062)), Vector((hx + .055, s * (hd + .035), cz - .062)), Vector((hx + .07, s * (hd * .95), cz - .06))], .008, gold, seg=8, kind='metal')
    ring('lips', (.388, 0, cz - .006), .014, .0085, rgb(0xb3321f), Matrix.Rotation(math.pi / 2, 3, 'Y'), kind='gloss')
    bevel_box('stand', (.56, .24, .05), (0, 0, .025), grain(0x3d2210, 1, .35, 0), .012)
    for x in (-.16, .12): lathe('post', [(.045, .045), (.022, .08), (.018, .2), (.032, cz - section((x + .37) / .76)[1] + .015)], grain(0x5a3218), centre=(x, 0, 0))

def export(name, preview=None):
    bpy.ops.object.select_all(action='SELECT')
    groups = {}
    for o in list(bpy.context.scene.collection.objects): groups.setdefault(o.data.materials[0].name, []).append(o)
    for group in groups.values():  # one mesh per material keeps draw calls low
        bpy.ops.object.select_all(action='DESELECT')
        for o in group: o.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        if len(group) > 1: bpy.ops.object.join()
    tris = sum(len(p.vertices) - 2 for o in bpy.context.scene.collection.objects for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', export_vertex_color='MATERIAL', export_texcoords=False, export_yup=True,
                              export_draco_mesh_compression_enable=False)
    print(name, 'triangles', tris, 'bytes', os.path.getsize(os.path.join(OUT, name + '.glb')), flush=True)
    if preview:
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 70
        cam.location = (.9, -2.3, 1.05); cam.rotation_euler = (Vector((0, 0, .43)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.12, .1, .09, 1)
        for loc, e in (((1, -1.5, 2), 45), ((-1.8, -.5, 1), 18), ((0, 1.5, 1.6), 25)):
            l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); l.data.energy = e; l.data.size = .8; l.location = loc; l.rotation_euler = (Vector((0, 0, .4)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(l)
        sc.render.resolution_x = sc.render.resolution_y = 420; sc.render.filepath = os.path.join(preview, name + '.png'); bpy.ops.render.render(write_still=True)

preview = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
only = [a for a in sys.argv[1:] if a in ('stool', 'drum', 'akuaba', 'beads', 'basket', 'fish')]
for fn in (stool, drum, akuaba, beads, basket, fish):
    if only and fn.__name__ not in only: continue
    reset(); fn(); export(fn.__name__, preview)
