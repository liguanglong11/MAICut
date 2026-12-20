import torch,time,os
from diffusers import StableDiffusionPipeline
ROOT='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_ai3d_mybuild'
t0=time.time(); torch.set_num_threads(6)
pipe=StableDiffusionPipeline.from_pretrained('/tmp/e04g_models/sd15',variant='fp16',torch_dtype=torch.float32,safety_checker=None,feature_extractor=None,requires_safety_checker=False)
pipe.to('cpu'); pipe.set_progress_bar_config(disable=False)
prompt='wide empty commercial studio interior, deep muted sage green plaster wall, dark walnut wooden tabletop in foreground, soft window light from right, soft elongated shadows, generous empty tabletop, product display set, 50mm editorial interior photograph, no product, no lamp, no text, no people'
neg='product, lamp, chair, text, logo, watermark, people, cartoon, illustration, lowres, blurry, oversaturated'
t1=time.time()
img=pipe(prompt=prompt,negative_prompt=neg,width=512,height=288,num_inference_steps=4,guidance_scale=7.5,generator=torch.Generator('cpu').manual_seed(20261221)).images[0]
img.save(ROOT+'/evidence/outputs/sd15_env_studio_512x288.png')
print('DONE',round(time.time()-t1,1),'total',round(time.time()-t0,1),flush=True)
