import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
path='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_ai3d_mybuild/evidence/mybuild_scene_export.glb'
bpy.ops.import_scene.gltf(filepath=path)
obs=list(bpy.data.objects); ms=[o for o in obs if o.type=='MESH']
print('COUNTS',len(obs),len(ms),'cameras',sum(o.type=='CAMERA' for o in obs),'lights',sum(o.type=='LIGHT' for o in obs),'armatures',sum(o.type=='ARMATURE' for o in obs))
print('ACTIONS',len(bpy.data.actions),'IMAGES',len(bpy.data.images),'MATERIALS',len(bpy.data.materials))
print('TOPNAMES',[o.name for o in obs[:30]])
print('LUMA_NAMED',[o.name for o in obs if 'luma' in o.name.lower()][:20])
# asset extras present?
try:
 print('ASSET_KEYS',list(bpy.data.objects[0].keys())[:30])
except Exception as e: print(e)
print('DONE')
