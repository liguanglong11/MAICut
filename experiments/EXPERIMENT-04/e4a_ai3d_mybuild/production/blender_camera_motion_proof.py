import bpy, math, os
from mathutils import Vector
SRC='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/production/blender_studio_open.blend'
OUT='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_ai3d_mybuild/evidence/outputs/blender_camera_motion_frames'
bpy.ops.wm.open_mainfile(filepath=SRC)
sc=bpy.context.scene; cam=sc.camera; orig=cam.location.copy(); target=Vector((0.18,0.0,0.88))
print('CAM_ORIG',tuple(round(x,3) for x in orig),'target',tuple(target))
for f,ang in [(1,-9.0),(24,9.0)]:
    th=math.radians(ang)
    x=target.x+(orig.x-target.x)*math.cos(th)-(orig.y-target.y)*math.sin(th)
    y=target.y+(orig.x-target.x)*math.sin(th)+(orig.y-target.y)*math.cos(th)
    cam.location=Vector((x,y,orig.z)); cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.keyframe_insert(data_path='location',frame=f); cam.keyframe_insert(data_path='rotation_euler',frame=f)
sc.frame_start=1; sc.frame_end=24; sc.render.fps=24
sc.render.resolution_x=480; sc.render.resolution_y=270; sc.render.resolution_percentage=100
sc.cycles.device='CPU'; sc.cycles.samples=4; sc.cycles.use_denoising=True
sc.render.image_settings.file_format='PNG'; os.makedirs(OUT,exist_ok=True)
for f in range(1,25):
    sc.frame_set(f); sc.render.filepath=os.path.join(OUT,f'frame_{f:03d}.png'); bpy.ops.render.render(write_still=True)
print('MOTION_DONE',24)
