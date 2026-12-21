import bpy, math, sys, os
from mathutils import Vector

ROOT = '/Users/wang/projects/maicut/experiments/EXPERIMENT-05/e5a_ai_env_video_automation'
HDRI = '/Users/wang/Applications/Blender.app/Contents/Resources/5.3/datafiles/studiolights/world/studio.exr'

MODE = os.environ.get('LUMA_MODE', 'open')
PREVIEW = os.environ.get('LUMA_PREVIEW', '1') == '1'

CFG = {
    'open': dict(fov=34.5, cam=(1.95, -4.35, 1.38), target=(0.18, 0.0, 0.88), glb='luma_open.glb'),
    'folded': dict(fov=33.0, cam=(1.55, -4.00, 1.12), target=(0.08, 0.0, 0.34), glb='luma_folded.glb'),
    'side': dict(fov=34.5, cam=(-2.70, -3.75, 1.38), target=(0.18, 0.0, 0.88), glb='luma_open.glb'),
}[MODE]

def set_in(node, name, value):
    if name in node.inputs:
        node.inputs[name].default_value = value

def principled(name, color, rough=0.4, metal=0.0, coat=0.0, coat_rough=0.25, noise_scale=0.0, noise_strength=0.0, emission=None, emit_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes.get('Principled BSDF')
    set_in(bs, 'Base Color', (*color, 1))
    set_in(bs, 'Roughness', rough)
    set_in(bs, 'Metallic', metal)
    set_in(bs, 'Coat Weight', coat)
    set_in(bs, 'Coat Roughness', coat_rough)
    set_in(bs, 'IOR', 1.45)
    if emission:
        set_in(bs, 'Emission Color', (*emission, 1))
        set_in(bs, 'Emission Strength', emit_strength)
    if noise_scale > 0:
        tx = nt.nodes.new('ShaderNodeTexNoise'); tx.inputs['Scale'].default_value = noise_scale; tx.inputs['Detail'].default_value = 6.0; tx.inputs['Roughness'].default_value = .55
        bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = noise_strength; bump.inputs['Distance'].default_value = .025
        nt.links.new(tx.outputs['Fac'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bs.inputs['Normal'])
    return m

def add_area(name, loc, target, power, color, size):
    ld = bpy.data.lights.new(name, 'AREA'); ld.energy = power; ld.color = color; ld.shape = 'DISK'; ld.size = size
    ob = bpy.data.objects.new(name, ld); bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat('-Z', 'Y').to_euler()
    return ob

def add_point(name, loc, power, color, radius):
    ld = bpy.data.lights.new(name, 'POINT'); ld.energy = power; ld.color = color; ld.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, ld); bpy.context.collection.objects.link(ob); ob.location = loc
    return ob

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'evidence', 'constraints', CFG['glb']))

# Remove the huge additive beam cone (material 9); it is not geometry.
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'Material_9':
        bpy.data.objects.remove(o, do_unlink=True)

# Strengthen the already-imported LUMA Principled materials without changing geometry.
mat_by_old = {m.name: m for m in bpy.data.materials}
settings = {
    'Material_0': dict(rough=.35, metal=.04, coat=.35, coat_rough=.28, ns=120, nst=.10),  # cream base/arms
    'Material_1': dict(rough=.52, metal=.08, coat=.0, ns=70, nst=.05),                  # dark parts
    'Material_2': dict(rough=.24, metal=.92, coat=.08, coat_rough=.2, ns=300, nst=.035), # brass
    'Material_3': dict(rough=.33, metal=.22, coat=.25, coat_rough=.3, ns=150, nst=.05),  # cream trim
    'Material_5': dict(rough=.38, metal=.03, coat=.46, coat_rough=.24, ns=220, nst=.09), # sage enamel
    'Material_6': dict(rough=.56, metal=.0, coat=.1, coat_rough=.4, ns=80, nst=.05),     # inner shade
}
for old, s in settings.items():
    m = mat_by_old.get(old)
    if not m or not m.use_nodes: continue
    bs = m.node_tree.nodes.get('Principled BSDF')
    if not bs: continue
    set_in(bs, 'Roughness', s['rough']); set_in(bs, 'Metallic', s['metal'])
    set_in(bs, 'Coat Weight', s.get('coat', 0)); set_in(bs, 'Coat Roughness', s.get('coat_rough', .25))
    tx = m.node_tree.nodes.new('ShaderNodeTexNoise'); tx.inputs['Scale'].default_value = s['ns']; tx.inputs['Detail'].default_value = 5.0
    bump = m.node_tree.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = s['nst']; bump.inputs['Distance'].default_value = .02
    m.node_tree.links.new(tx.outputs['Fac'], bump.inputs['Height'])
    m.node_tree.links.new(bump.outputs['Normal'], bs.inputs['Normal'])

# Light disc, bulb, dial halo: keep geometry, re-tune emission for a physical warm source.
for old, strength, col in [('Material_7', 7.0, (1.0, .72, .40)), ('Material_8', 24.0, (1.0, .85, .61)), ('Material_4', 3.0, (1.0, .62, .30))]:
    m = mat_by_old.get(old)
    if m and m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'EMISSION':
                set_in(n, 'Strength', strength); set_in(n, 'Color', (*col, 1))

# Physical tabletop + dark backdrop (new studio, not part of the product geometry).
table = principled('Studio_Table', (0.010, .026, .022), rough=.23, metal=.0, coat=.75, coat_rough=.13, noise_scale=90, noise_strength=.035)
bpy.ops.mesh.primitive_cylinder_add(vertices=160, radius=2.28, depth=.08, location=(0, 0, -.04))
top = bpy.context.object; top.name = 'Studio_Table'; top.data.materials.append(table)
bpy.ops.object.shade_smooth()
back = principled('Studio_Backdrop', (0.008, .018, .015), rough=.78, coat=0, noise_scale=25, noise_strength=.025)
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 4.0, 3.2), rotation=(math.radians(90), 0, 0))
wall = bpy.context.object; wall.name = 'Studio_Backdrop'; wall.data.materials.append(back)

# Floor is just the dark tabletop; no bright room.
world = bpy.data.worlds.new('Studio_World'); world.use_nodes = True
wn = world.node_tree; wn.nodes.clear()
out = wn.nodes.new('ShaderNodeOutputWorld')
env = wn.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(HDRI)
bg = wn.nodes.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value = .32
wn.links.new(env.outputs['Color'], bg.inputs['Color'])
dark = wn.nodes.new('ShaderNodeBackground'); dark.inputs['Color'].default_value = (.002, .005, .004, 1); dark.inputs['Strength'].default_value = 1.0
mix = wn.nodes.new('ShaderNodeMixShader'); lp = wn.nodes.new('ShaderNodeLightPath')
wn.links.new(lp.outputs['Is Camera Ray'], mix.inputs[0]); wn.links.new(bg.outputs[0], mix.inputs[1]); wn.links.new(dark.outputs[0], mix.inputs[2]); wn.links.new(mix.outputs[0], out.inputs['Surface'])
bpy.context.scene.world = world

# Light ring. Same directions as the old scene's key/rim/fill, with soft boxes for photographic take.
add_area('Key_Softbox', (3.2, -2.8, 3.4), (0.1, 0.0, 0.75), 700, (1.0, .86, .68), 2.8)
add_area('Rim_Strip', (-3.2, 1.8, 2.7), (0.15, 0.0, .85), 180, (.62, .80, 1.0), 1.6)
add_area('Fill', (-2.8, -2.2, 1.25), (0.1, 0.0, .6), 55, (.55, .65, .70), 2.0)
add_area('Top', (0.0, .2, 4.4), (0.1, 0.0, .7), 80, (1.0, .93, .82), 2.5)

# Warm practical inside the shade: locate the imported light disc (Material_7) center.
light_center = None
for o in bpy.data.objects:
    if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'Material_7':
        cs = [o.matrix_world @ Vector(c) for c in o.bound_box]
        light_center = sum(cs, Vector()) / 8.0
        break
if light_center is None: light_center = Vector((.18, 0, .70))
add_point('Warm_Practical', (light_center.x, light_center.y, light_center.z - .03), 11.0, (1.0, .55, .28), .07)

cam = bpy.data.cameras.new('Camera'); cam.type = 'PERSP'; cam.sensor_fit = 'VERTICAL'; cam.angle = math.radians(CFG['fov'])
cob = bpy.data.objects.new('Camera', cam); bpy.context.collection.objects.link(cob); cob.location = CFG['cam']
cob.rotation_euler = (Vector(CFG['target']) - cob.location).to_track_quat('-Z', 'Y').to_euler()
cam.dof.use_dof = True; cam.dof.focus_object = None; cam.dof.focus_distance = (Vector(CFG['target'])-cob.location).length; cam.dof.aperture_fstop = 6.3
bpy.context.scene.camera = cob

sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = os.environ.get('LUMA_DEVICE','GPU')
try:
    pref = bpy.context.preferences.addons['cycles'].preferences
    pref.compute_device_type = 'METAL'
    pref.get_devices()
    for d in pref.devices: d.use = (d.type == 'METAL')
except Exception as e:
    print('GPU setup fallback', e)
sc.cycles.samples = int(os.environ.get('LUMA_SAMPLES', 32 if PREVIEW else 96))
sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = .03
sc.render.resolution_x = int(os.environ.get('LUMA_WIDTH', 960 if PREVIEW else 1920))
sc.render.resolution_y = int(os.environ.get('LUMA_HEIGHT', 540 if PREVIEW else 1080))
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'
sc.render.film_transparent = True
try:
    top.is_shadow_catcher=True; top.hide_render=False; wall.hide_render=True
except Exception as e: print('set shadow catcher',e)
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except: pass
sc.view_settings.exposure = 0.35
sc.render.filepath = os.path.join(ROOT, 'evidence', 'b_luma_window_matte_1600x900.png')
os.makedirs(os.path.dirname(sc.render.filepath), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'production', f'blender_studio_{MODE}.blend'))
print('RENDER_START', sc.render.filepath, flush=True)
bpy.ops.render.render(write_still=True)
print('RENDER_DONE', sc.render.filepath, flush=True)
