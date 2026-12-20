import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb')
print('OBJECTS',len(bpy.data.objects),'MESHES',len([o for o in bpy.data.objects if o.type=='MESH']))
for o in bpy.data.objects:
 print(o.type,o.name,tuple(round(x,2) for x in o.dimensions))
print('MATS',[m.name for m in bpy.data.materials][:20])
print('BOUNDS',[tuple(round(x,2) for x in o.dimensions) for o in bpy.data.objects if o.type=='MESH'][:20])
