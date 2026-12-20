import bpy,time
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
p='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb'
t0=time.time(); bpy.ops.import_scene.gltf(filepath=p); print('IMPORT_SECONDS',round(time.time()-t0,3))
obs=list(bpy.data.objects); print('COUNTS',len(obs),'MESH',sum(o.type=='MESH' for o in obs),'EMPTY',sum(o.type=='EMPTY' for o in obs),'CAM',sum(o.type=='CAMERA' for o in obs),'LIGHT',sum(o.type=='LIGHT' for o in obs))
print('ACTION_COUNT',len(bpy.data.actions),'MATERIAL_COUNT',len(bpy.data.materials),'IMAGE_COUNT',len(bpy.data.images))
print('PARENT_COUNTS',sum(bool(o.parent) for o in obs),'ROOTS',sum(not o.parent for o in obs),'MAX_DEPTH',max((len(o.matrix_world.copy()) and 0) for o in obs) if False else 'n/a')
print('TOP_NAMES',[o.name for o in obs[:15]])
print('MATERIAL_NAMES',[m.name for m in bpy.data.materials][:15])
print('DIMENSIONS',[round(x,3) for x in (max((o.matrix_world@Vector(c)).x for o in obs if o.type=='MESH' for c in o.bound_box)-min((o.matrix_world@Vector(c)).x for o in obs if o.type=='MESH' for c in o.bound_box), max((o.matrix_world@Vector(c)).y for o in obs if o.type=='MESH' for c in o.bound_box)-min((o.matrix_world@Vector(c)).y for o in obs if o.type=='MESH' for c in o.bound_box), max((o.matrix_world@Vector(c)).z for o in obs if o.type=='MESH' for c in o.bound_box)-min((o.matrix_world@Vector(c)).z for o in obs if o.type=='MESH' for c in o.bound_box))])
print('PARENT_EXAMPLES',[(o.name,o.parent.name if o.parent else None) for o in obs[:12]])
