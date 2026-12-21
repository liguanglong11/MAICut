import bpy, math, os
ROOT='/Users/wang/projects/maicut/experiments/EXPERIMENT-05/e5a_ai_env_video_automation'
BLEND='/Users/wang/projects/maicut/experiments/EXPERIMENT-05/e5a_ai_env_video_automation/production/blender_studio_open.blend'
OUT=ROOT+'/evidence/outputs/c_env_rot_frames'
bpy.ops.wm.open_mainfile(filepath=BLEND)
sc=bpy.context.scene; root=bpy.data.objects['Node_0']; cam_scene=sc.camera
# make the warm practical follow the lamp root (it is inside the shade)
wp=bpy.data.objects.get('Warm_Practical')
if wp:
    wp.parent=root; wp.matrix_parent_inverse=root.matrix_world.inverted()
root.rotation_mode='XYZ'
sc.frame_start=1; sc.frame_end=24; sc.render.fps=24
sc.render.resolution_x=960; sc.render.resolution_y=540; sc.render.resolution_percentage=100
sc.cycles.device='CPU'; sc.cycles.samples=8; sc.cycles.use_denoising=True
sc.render.image_settings.file_format='PNG'; os.makedirs(OUT,exist_ok=True)
for f in range(1,25):
    th=math.radians(-8.0+16.0*(f-1)/23.0)
    root.rotation_euler[2]=th; root.keyframe_insert(data_path='rotation_euler',frame=f)
    sc.frame_set(f); sc.render.filepath=os.path.join(OUT,f'frame_{f:03d}.png')
    bpy.ops.render.render(write_still=True)
print('ROTATION_DONE',24)
