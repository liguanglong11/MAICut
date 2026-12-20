import bpy, time, math
from mathutils import Vector

ROOT='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_ai3d_mybuild'
GLB=ROOT+'/evidence/mybuild_scene_export_clean.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
t0=time.time()
bpy.ops.import_scene.gltf(filepath=GLB)
print('IMPORT_SECONDS',round(time.time()-t0,2))
obs=list(bpy.data.objects); meshes=[o for o in obs if o.type=='MESH']
print('BEFORE',len(obs),len(meshes))
# Keep geometry around the imported LUMA at park [-10, spec_y=1, spec_z=.03] ->
# after glTF Y-up->Z-up: Blender (-10, 1, ~0..1.37)
kept=[]
for o in meshes:
    try:
        corners=[o.matrix_world @ Vector(c) for c in o.bound_box]
        xs=[p.x for p in corners]; ys=[p.y for p in corners]; zs=[p.z for p in corners]
        if max(xs)<-15 or min(xs)>-5 or max(ys)<-4 or min(ys)>6 or min(zs)>3.5 or max(zs)<-1: continue
        kept.append(o); o.hide_render=False
    except Exception: pass
for o in meshes:
    if o not in set(kept): o.hide_render=True
print('KEPT_NEAR',len(kept))
# A clean studio light setup added by Blender; geometry/materials remain MyBuild export.
scene=bpy.context.scene
world=bpy.data.worlds.new('SynergyWorld'); world.use_nodes=True; scene.world=world
bg=world.node_tree.nodes.get('Background'); bg.inputs[0].default_value=(0.055,0.085,0.07,1); bg.inputs[1].default_value=0.7

def area(name,loc,energy,size,color):
    d=bpy.data.lights.new(name,type='AREA'); d.energy=energy; d.shape='DISK'; d.size=size; d.color=color
    o=bpy.data.objects.new(name,d); scene.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector((-10,1,0.7))-o.location).to_track_quat('-Z','Y').to_euler(); return o
area('Key',(-6.8,-3.0,4.5),650,3.0,(1.0,0.88,0.72))
area('Fill',(-13.0,-1.5,3.2),320,2.4,(0.72,0.86,1.0))
area('Rim',(-10.0,4.5,3.2),520,2.0,(1.0,0.92,0.78))

cd=bpy.data.cameras.new('SynergyCam'); cam=bpy.data.objects.new('SynergyCam',cd); scene.collection.objects.link(cam)
cam.location=Vector((-7.4,-3.2,2.716)); tgt=Vector((-10.0,1.0,0.716))
cam.rotation_euler=(tgt-cam.location).to_track_quat('-Z','Y').to_euler(); cd.lens=50; scene.camera=cam
scene.render.engine='CYCLES'; scene.cycles.device='CPU'; scene.cycles.samples=12; scene.cycles.use_denoising=True
scene.render.resolution_x=960; scene.render.resolution_y=540; scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'; scene.render.filepath=ROOT+'/evidence/blender_render_mybuild_export_clean_960x540.png'
t1=time.time(); bpy.ops.render.render(write_still=True); print('RENDER_SECONDS',round(time.time()-t1,2))
print('DONE')
