import time, os, numpy as np
import torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForDepthEstimation
ROOT='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_ai3d_mybuild'
imgp='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/inputs/3d_open_ref.jpg'
t0=time.time()
mid='depth-anything/Depth-Anything-V2-Small-hf'
print('LOAD',mid,flush=True)
proc=AutoImageProcessor.from_pretrained(mid)
model=AutoModelForDepthEstimation.from_pretrained(mid).eval()
print('LOADED',round(time.time()-t0,1),flush=True)
im=Image.open(imgp).convert('RGB')
inp=proc(images=im,return_tensors='pt')
t1=time.time()
with torch.no_grad(): out=model(**inp)
pred=out.predicted_depth
pred=torch.nn.functional.interpolate(pred.unsqueeze(1),size=im.size[::-1] if False else (540,960),mode='bicubic',align_corners=False)[0,0].cpu().numpy()
d=(pred-pred.min())/(pred.max()-pred.min()+1e-9)
os.makedirs(ROOT+'/evidence/outputs',exist_ok=True)
np.save(ROOT+'/evidence/outputs/depth_anything_v2_open.npy',d)
Image.fromarray((d*255).astype('uint8')).save(ROOT+'/evidence/outputs/depth_anything_v2_open.png')
print('INFER_SECONDS',round(time.time()-t1,2),'shape',d.shape,'minmax',float(pred.min()),float(pred.max()),flush=True)
