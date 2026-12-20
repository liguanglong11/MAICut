import bpy
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb')
ms=[o for o in bpy.data.objects if o.type=='MESH']
print('MESHCOUNT',len(ms))
for o in ms:
 mat=o.data.materials[0] if o.data.materials else None
 col=tuple(round(x,2) for x in mat.diffuse_color[:3]) if mat else None
 if max(o.dimensions)>0.15 or (col and (col[0]+col[1]+col[2])>1.7):
  print('M',o.name,'dims',tuple(round(x,2) for x in o.dimensions),'loc',tuple(round(x,2) for x in o.location),'mat',mat.name if mat else None,'col',col)
mins=Vector((1e9,1e9,1e9)); maxs=Vector((-1e9,-1e9,-1e9))
for o in ms:
 for c in o.bound_box:
  w=o.matrix_world@Vector(c)
  mins=Vector((min(mins[i],w[i]) for i in range(3))); maxs=Vector((max(maxs[i],w[i]) for i in range(3)))
print('BOUNDS',tuple(round(x,2) for x in mins),tuple(round(x,2) for x in maxs))
prefs=bpy.context.preferences.addons.get('cycles')
print('cycles addon',prefs is not None)
try:
 p=bpy.context.preferences.addons['cycles'].preferences
 for dt in ['METAL','OPTIX','CUDA','NONE']:
  try:
   p.compute_device_type=dt; print('set',dt,'ok',p.get_devices_for_type(dt))
  except Exception as e: print('dev',dt,str(e)[:150])
except Exception as e: print('cyc',e)
