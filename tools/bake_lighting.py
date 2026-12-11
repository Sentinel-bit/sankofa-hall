"""Bake the hall's ambient occlusion and bounced strip-light into small textures.
Usage:  node tools/dump_layout.mjs > layout.json && python tools/bake_lighting.py layout.json     (needs: pip install bpy==4.5.* numpy)
Re-run after adding, removing or moving exhibits; until you do, the gallery falls back to painted contact shadows."""
import bpy, bmesh, json, math, os, sys
import numpy as np
from mathutils import Vector

data = json.load(open(sys.argv[1])); L = data['layout']; HW, H = 4.0, 5.0
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'lightmaps'); os.makedirs(OUT, exist_ok=True)
QUICK = '--quick' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.max_bounces = 4
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)

def B(p): return Vector((p[0], -p[2], p[1]))          # three.js (y up) to Blender (z up)

def material(name, colour, emit=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes['Principled BSDF']
    n.inputs['Base Color'].default_value = (*colour, 1); n.inputs['Roughness'].default_value = .9
    if emit: n.inputs['Emission Color'].default_value = (1.0, .72, .45, 1); n.inputs['Emission Strength'].default_value = emit
    return m

MATS = {'plaster': material('plaster', (.6, .52, .4)), 'wood': material('wood', (.13, .07, .035)), 'woodDark': material('woodDark', (.045, .025, .014)),
        'brass': material('brass', (.35, .25, .1)), 'plinth': material('plinth', (.65, .6, .5)), 'niche': material('niche', (.16, .11, .07)),
        'cove': material('cove', (0, 0, 0), 26), 'led': material('led', (0, 0, 0), 11)}

def mesh_object(name, verts, faces, mat):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o

def rot(p, r):  # three.js Euler XYZ
    x, y, z = p
    c, s = math.cos(r[2]), math.sin(r[2]); x, y = c * x - s * y, s * x + c * y
    c, s = math.cos(r[1]), math.sin(r[1]); x, z = c * x + s * z, -s * x + c * z
    c, s = math.cos(r[0]), math.sin(r[0]); y, z = c * y - s * z, s * y + c * z
    return (x, y, z)

def place(local, part): 
    q = rot(local, part['r']); return B([q[i] + part['p'][i] for i in range(3)])

for k, part in enumerate(data['parts']):
    s, a, mat = part['s'], part['a'], MATS[part['mat']]
    if s == 'box':
        w, h, d = [v / 2 for v in a]
        v = [place((x, y, z), part) for x in (-w, w) for y in (-h, h) for z in (-d, d)]
        mesh_object(f'p{k}', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat)
    elif s == 'plane':
        w, h = a[0] / 2, a[1] / 2
        mesh_object(f'p{k}', [place(c, part) for c in ((-w, -h, 0), (w, -h, 0), (w, h, 0), (-w, h, 0))], [(0, 1, 2, 3)], mat)
    elif s in ('disc', 'halfdisc'):
        n = 16; span = 2 * math.pi if s == 'disc' else math.pi
        v = [place((0, 0, 0), part)] + [place((math.cos(span * i / n) * a[0], math.sin(span * i / n) * a[0], 0), part) for i in range(n + 1)]
        mesh_object(f'p{k}', v, [(0, i, i + 1) for i in range(1, n + 1)], mat)
    elif s == 'cyl':
        n = 12; v = [place((math.cos(6.2832 * i / n) * r, y, math.sin(6.2832 * i / n) * r), part) for r, y in ((a[0], a[2] / 2), (a[1], -a[2] / 2)) for i in range(n)]
        mesh_object(f'p{k}', v, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], mat)
    elif s == 'arch':
        n, m = 20, 6; R_, r = a
        v = [place(((R_ + r * math.cos(6.2832 * j / m)) * math.cos(math.pi * i / n), (R_ + r * math.cos(6.2832 * j / m)) * math.sin(math.pi * i / n), r * math.sin(6.2832 * j / m)), part) for i in range(n + 1) for j in range(m)]
        mesh_object(f'p{k}', v, [(i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(n) for j in range(m)], mat)

length, mid, front, end = L['length'], L['mid'], L['front'], L['end']
RECEIVERS = {   # name: (width, height, local->world), UVs identical to three.js PlaneGeometry
    'floor': (2 * HW, length, lambda x, y: (x, 0, mid - y)), 'ceiling': (2 * HW, length, lambda x, y: (x, H, mid + y)),
    'left': (length, H, lambda x, y: (-HW, H / 2 + y, mid - x)), 'right': (length, H, lambda x, y: (HW, H / 2 + y, mid + x)),
    'end': (2 * HW, H, lambda x, y: (x, H / 2 + y, end)), 'front': (2 * HW, H, lambda x, y: (-x, H / 2 + y, front))}
PPM = 14 if QUICK else 30
objs = {}
for name, (w, h, f) in RECEIVERS.items():
    o = mesh_object(name, [B(f(x, y)) for x, y in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))], [(0, 1, 2, 3)],
                    material(name, {'floor': (.2, .12, .07), 'ceiling': (.35, .28, .18)}.get(name, (.55, .45, .31))))
    uv = o.data.uv_layers.new()
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): uv.data[i].uv = c
    size = [int(math.ceil(v * PPM / 8) * 8) for v in (w, h)]
    objs[name] = (o, size)

def blur(a, n):
    for _ in range(n):
        for ax in (0, 1):
            p = np.pad(a, [(1, 1) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge')
            lo = np.take(p, range(0, a.shape[ax]), axis=ax); hi = np.take(p, range(2, a.shape[ax] + 2), axis=ax)
            a = (lo + 2 * a + hi) / 4
    return a

def bake(name, kind, samples):
    o, (w, h) = objs[name]
    img = bpy.data.images.new(f'{kind}_{name}', w, h, alpha=False, float_buffer=True)
    nt = o.data.materials[0].node_tree; node = nt.nodes.new('ShaderNodeTexImage'); node.image = img; nt.nodes.active = node
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    scene.cycles.samples = samples
    if kind == 'ao': bpy.ops.object.bake(type='AO', margin=2)
    else: bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=2)
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
    nt.nodes.remove(node); bpy.data.images.remove(img)
    return a

def save(name, a):
    h, w = a.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.ones((h, w, 4), np.float32); rgba[..., :3] = np.clip(a, 0, 1)
    img.pixels = rgba.ravel(); img.filepath_raw = os.path.join(OUT, name + '.jpg'); img.file_format = 'JPEG'; img.save(quality=90)

world.light_settings.distance = 1.1
light = {}
for name in RECEIVERS:
    ao = blur(bake(name, 'ao', 24 if QUICK else 80), 1)
    save('ao_' + name, ao); print('ao', name, flush=True)
    light[name] = blur(bake(name, 'light', 48 if QUICK else 224), 3)
    print('light', name, flush=True)
peak = float(np.percentile(np.concatenate([v.reshape(-1, 3).max(1) for v in light.values()]), 99.3))
for name, a in light.items():
    save('light_' + name, np.power(np.clip(a / peak, 0, 1), 1 / 2.2))
json.dump({'hash': data['hash'], 'peak': round(peak, 4), 'surfaces': list(RECEIVERS)}, open(os.path.join(OUT, 'manifest.json'), 'w'))
print('done, peak', peak)
