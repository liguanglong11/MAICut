import os, sys, time
os.environ.setdefault('HF_HOME','/tmp/e04g_hf_cache')
import torch
from PIL import Image
from diffusers import StableDiffusionControlNetImg2ImgPipeline, ControlNetModel, DDIMScheduler
root='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock'
base='/tmp/e04g_models/sd15'; cdir='/tmp/e04g_models/control_depth'
print('torch',torch.__version__,'mps',torch.backends.mps.is_available(),flush=True)
t0=time.time()
cn=ControlNetModel.from_pretrained(cdir,torch_dtype=torch.float16,variant='fp16',local_files_only=True)
print('control loaded',time.time()-t0,flush=True)
pipe=StableDiffusionControlNetImg2ImgPipeline.from_pretrained(base,controlnet=cn,torch_dtype=torch.float16,variant='fp16',local_files_only=True,safety_checker=None,requires_safety_checker=False)
pipe.scheduler=DDIMScheduler.from_config(pipe.scheduler.config)
pipe=pipe.to('mps')
print('pipe loaded',time.time()-t0,flush=True)
img=Image.open('/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_visual_lab/evidence/inputs/luma_ref_h_open.jpg').convert('RGB').resize((768,432),Image.Resampling.LANCZOS)
depth=Image.open(root+'/evidence/constraints/depthcn_full_open.png').convert('RGB').resize((768,432),Image.Resampling.LANCZOS)
prompt=('High-end commercial studio photograph of a small minimalist LUMA folding desk lamp: sage-green enamel dome shade with warm glowing interior, cream matte base, fine brass joints and slim articulated cream arm links. Dark green-black studio, polished dark glass tabletop, soft cool key light from upper left, warm rim, realistic soft shadows, contact shadow, accurate reflections, subtle micro-texture, 85mm product photography, crisp detail, photorealistic.')
neg=('cartoon, illustration, anime, painting, CGI, 3D render, plastic toy, low detail, overexposed, distorted geometry, extra parts, missing parts, duplicated joints, text, logo, watermark, people')
t1=time.time()
out=pipe(prompt=prompt,negative_prompt=neg,image=img,control_image=depth,strength=.52,guidance_scale=7.5,num_inference_steps=24,controlnet_conditioning_scale=.95,generator=torch.Generator('cpu').manual_seed(20261221)).images[0]
out.save(root+'/evidence/outputs/sd15_controlnet_depth_open_v1.png')
print('generated',time.time()-t1,'s total',time.time()-t0,flush=True)
