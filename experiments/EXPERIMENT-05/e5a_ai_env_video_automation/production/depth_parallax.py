import numpy as np
from PIL import Image
from pathlib import Path
R=Path(__file__).resolve().parent.parent
img=Image.open(R/'evidence/a_env_seedream_space.png').convert('RGB').resize((960,540),Image.Resampling.LANCZOS)
I=np.asarray(img,dtype=np.float32)/255.0
D=np.load(R/'evidence/a_env_space_depth.npy').astype(np.float32) # 540x960; near=higher
H,W=D.shape; cx=(W-1)/2; cy=(H-1)/2
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
outdir=R/'evidence/outputs/a_space_2p5d_frames'; outdir.mkdir(parents=True,exist_ok=True)
N=60; K=0.055; LATERAL=5.0
for f in range(N):
    t=f/(N-1); k=K*t; lateral=LATERAL*t
    # forward push: near disparity expands more; slight horizontal camera drift
    xs=cx + (xx-cx)*(1-k*D) - lateral*(0.3+0.7*D)
    ys=cy + (yy-cy)*(1-k*D)
    x0=np.floor(xs).astype(np.int32); y0=np.floor(ys).astype(np.int32)
    x0=np.clip(x0,0,W-2); y0=np.clip(y0,0,H-2)
    wx=(xs-x0)[...,None]; wy=(ys-y0)[...,None]
    v=(I[y0,x0]*(1-wx)*(1-wy)+I[y0,x0+1]*wx*(1-wy)+I[y0+1,x0]*(1-wx)*wy+I[y0+1,x0+1]*wx*wy)
    Image.fromarray(np.clip(v*255,0,255).astype('uint8')).save(outdir/f'frame_{f:03d}.png')
print('frames',N)
