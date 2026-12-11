"""Convert Microsoft Rocketbox (MIT) avatars and motion-captured clips to web-ready GLB.
Usage: python tools/convert_people.py /path/to/Microsoft-Rocketbox     (needs: pip install bpy==4.5.*)"""
import bpy, sys, os, glob, tempfile
R = os.path.join(sys.argv[1], 'Assets'); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'people')
AVATARS = {'guide':'Professions/Business_Female_01','isabella':'Adults/Female_Party_02','emmanuel':'Adults/Male_Adult_04',
 'marnim':'Adults/Male_Adult_12','koomson':'Adults/Male_Adult_18','drey':'Professions/Business_Male_05',
 'junior':'Professions/Sports_Male_03','farihan':'Adults/Male_Adult_17'}
CLIPS = {'walk':'walk_neutral_01','idle':'idle_neutral_01','idle2':'idle_neutral_02','look':'idle_look_around_01','talk':'gestic_talk_neutral_01',
 'talk2':'gestic_talk_relaxed_01','listen':'gestic_listen_accept_01','think':'gestic_thoughtful_01','present':'gestic_presentation_left_01','wave':'wave_01'}
tmp = tempfile.mkdtemp()

def avatar(key, rel):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d = os.path.join(R, 'Avatars', rel); bpy.ops.import_scene.fbx(filepath=os.path.join(d, 'Export', os.path.basename(rel) + '.fbx'))
    for m in bpy.data.materials:
        part = m.name.split('_')[-1].split('.')[0]
        found = glob.glob(os.path.join(d, 'Textures', f'*_{part}_color.tga'))
        if not found: continue
        im = bpy.data.images.load(found[0]); size = 512 if part == 'opacity' else 1024
        im.scale(size, size); alpha = part == 'opacity'
        path = os.path.join(tmp, f'{key}_{part}.' + ('png' if alpha else 'jpg'))
        im.file_format = 'PNG' if alpha else 'JPEG'; im.filepath_raw = path; im.save(quality=86)
        small = bpy.data.images.load(path)
        m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = small
        b.inputs['Roughness'].default_value = .78; b.inputs['Specular IOR Level'].default_value = .2
        nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(b.outputs[0], out.inputs[0])
        if alpha: nt.links.new(t.outputs['Alpha'], b.inputs['Alpha']); m.surface_render_method = 'DITHERED'
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, key + '.glb'), export_format='GLB', export_animations=False, export_image_format='AUTO', export_morph=False)

def clips(sex):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    base = None; kept = []
    for name, file in CLIPS.items():
        pattern = os.path.join(R, 'Animations', 'all_animations_max_motextr_' + ('xy' if name == 'walk' else 'static'), f'{sex}_{file}.max.fbx')
        if not os.path.exists(pattern): print('missing', pattern); continue
        before = set(bpy.data.objects); acts = set(bpy.data.actions)
        bpy.ops.import_scene.fbx(filepath=pattern)
        new = [o for o in bpy.data.objects if o not in before]
        arm = next(o for o in new if o.type == 'ARMATURE')
        action = arm.animation_data.action
        action.name = name
        for fc in list(action.fcurves):  # keep bone rotations and the pelvis translation only
            p = fc.data_path
            body = p.startswith('pose.bones') and not any(k in p for k in ('Nub', 'Mouth', 'Lip', 'Tongue', 'Masseter', 'Caninus', 'Brow', 'Cheek', 'Nose', 'Lid', 'MJaw', 'Eye'))
            root = p in ('location', 'rotation_euler', 'rotation_quaternion')  # the armature object carries hip travel and bob
            if not (root or (body and (p.endswith('rotation_quaternion') or p.endswith('rotation_euler') or (p.endswith('location') and '"Bip01 Pelvis"' in p)))): action.fcurves.remove(fc)
        kept.append(action)
        if base is None: base = arm
        for o in new:
            if o is not base: bpy.data.objects.remove(o)
    for a in list(bpy.data.actions):
        if a not in kept: bpy.data.actions.remove(a)
    ad = base.animation_data or base.animation_data_create(); ad.action = None
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    for a in kept:
        t = ad.nla_tracks.new(); t.name = a.name; s = t.strips.new(a.name, int(a.frame_range[0]), a); s.name = a.name
    bpy.context.scene.render.fps = 30
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'clips_{sex}.glb'), export_format='GLB', export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                              export_optimize_animation_size=True, export_anim_slide_to_zero=True)

for k, v in ({} if '--clips-only' in sys.argv else AVATARS).items(): avatar(k, v)
for s in 'mf': clips(s)

def slim(path):
    """Drop every channel except bone rotations and the pelvis translation, then repack the buffer."""
    import json, struct
    b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20 + n]); binary = b[20 + n + 8:]
    face = ('Nub', 'Mouth', 'Lip', 'lip', 'Tongue', 'Masseter', 'Caninus', 'brow', 'Cheek', 'Nose', 'Blink', 'MJaw', 'Eye')
    for a in j['animations']:
        keep = []
        for c in a['channels']:
            name = j['nodes'][c['target']['node']]['name']; p = c['target']['path']
            if not any(f in name for f in face) and (p == 'rotation' or (p == 'translation' and name in ('Bip01', 'Bip01 Pelvis'))): keep.append(c)
        used = sorted({c['sampler'] for c in keep}); remap = {s: i for i, s in enumerate(used)}
        a['samplers'] = [a['samplers'][s] for s in used]
        for c in keep: c['sampler'] = remap[c['sampler']]
        a['channels'] = keep
    acc = sorted({s[k] for a in j['animations'] for s in a['samplers'] for k in ('input', 'output')}); amap = {}; views = []; accessors = []; out = bytearray()
    for i in acc:
        A = j['accessors'][i]; V = j['bufferViews'][A['bufferView']]; comps = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[A['type']]
        assert A['componentType'] == 5126 and 'byteStride' not in V
        start = V.get('byteOffset', 0) + A.get('byteOffset', 0); data = binary[start:start + 4 * comps * A['count']]
        amap[i] = len(accessors); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)})
        accessors.append({**A, 'bufferView': len(views) - 1, 'byteOffset': 0}); out += data
    for a in j['animations']:
        for s in a['samplers']: s['input'] = amap[s['input']]; s['output'] = amap[s['output']]
    j['accessors'] = accessors; j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(out)}]
    for k in ('meshes', 'skins', 'materials', 'textures', 'images'): j.pop(k, None)
    for node in j['nodes']: node.pop('mesh', None); node.pop('skin', None)
    text = json.dumps(j, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4); out += b'\0' * (-len(out) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(out)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))

for s in 'mf': slim(os.path.join(OUT, f'clips_{s}.glb'))
