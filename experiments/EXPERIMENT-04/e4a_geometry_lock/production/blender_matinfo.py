import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/constraints/luma_open.glb')
for m in bpy.data.materials:
 imgs=[n.image.name for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image]
 print(m.name,'users',m.users,'blend',m.blend_method if hasattr(m,'blend_method') else '-', 'nodes',[n.type for n in m.node_tree.nodes][:10],'imgs',imgs)
