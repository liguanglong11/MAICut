import numpy as np
from PIL import Image
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
d=np.load(ROOT/'evidence/outputs/depth_anything_v2_open.npy') # 540 x 960
h,w=d.shape; W,H=160,90
ys=np.linspace(0,h-1,H).astype(int); xs=np.linspace(0,w-1,W).astype(int)
z=d[np.ix_(ys,xs)]
verts=[]; faces=[]
for j in range(H):
    for i in range(W):
        verts.append(((i/(W-1)-.5)*1.6, (j/(H-1)-.5)*0.9, float(z[j,i])*0.55))
for j in range(H-1):
    for i in range(W-1):
        a=j*W+i+1; faces.append((a,a+1,a+W+1,a+W))
out=ROOT/'evidence/outputs/depth_anything_v2_open_relief.obj'
with open(out,'w') as f:
    f.write('# AI monocular depth 2.5D relief from Depth Anything V2 Small; single view; not editable product geometry\n')
    for v in verts: f.write('v %.6f %.6f %.6f\n'%v)
    for q in faces: f.write('f %d %d %d %d\n'%q)
print(out,len(verts),len(faces))
