import bpy,math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_ai3d_mybuild/evidence/outputs/depth_anything_v2_open_relief.obj')
ob=bpy.context.selected_objects[0]
m=bpy.data.materials.new('Clay'); m.diffuse_color=(.55,.62,.55,1); ob.data.materials.append(m)
sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.light='STUDIO'; sc.display.shading.show_shadows=True; sc.display.shading.show_cavity=True
sc.render.resolution_x=800; sc.render.resolution_y=450; sc.render.resolution_percentage=100; sc.render.image_settings.file_format='PNG'; sc.render.filepath='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_ai3d_mybuild/evidence/outputs/depth_anything_v2_open_relief_preview.png'
cd=bpy.data.cameras.new('Cam'); cam=bpy.data.objects.new('Cam',cd); sc.collection.objects.link(cam); cam.location=Vector((1.25,-2.2,1.0)); tgt=Vector((0,0.05,.18)); cam.rotation_euler=(tgt-cam.location).to_track_quat('-Z','Y').to_euler(); cd.lens=48; sc.camera=cam
sc.world=bpy.data.worlds.new('w'); bpy.ops.render.render(write_still=True)
