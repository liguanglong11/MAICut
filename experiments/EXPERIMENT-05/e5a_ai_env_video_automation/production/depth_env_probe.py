import time, numpy as np, torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForDepthEstimation
R='/Users/wang/projects/maicut/experiments/EXPERIMENT-05/e5a_ai_env_video_automation'
mid='depth-anything/Depth-Anything-V2-Small-hf'; t0=time.time(); proc=AutoImageProcessor.from_pretrained(mid); model=AutoModelForDepthEstimation.from_pretrained(mid).eval(); print('load',round(time.time()-t0,1),flush=True)
for nm in ['studio','space']:
 im=Image.open(f'{R}/evidence/a_env_seedream_{nm}.png').convert('RGB'); inp=proc(images=im,return_tensors='pt'); t1=time.time()
 with torch.no_grad(): out=model(**inp)
 d=torch.nn.functional.interpolate(out.predicted_depth.unsqueeze(1),(540,960),mode='bicubic',align_corners=False)[0,0].cpu().numpy()
 d=(d-d.min())/(d.max()-d.min()+1e-9); np.save(f'{R}/evidence/a_env_{nm}_depth.npy',d); Image.fromarray((d*255).astype('uint8')).save(f'{R}/evidence/a_env_{nm}_depth.png')
 print(nm,'infer',round(time.time()-t1,2),'minmax',float(d.min()),float(d.max()),flush=True)
