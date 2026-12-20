import os, time, torch
from PIL import Image
from diffusers import StableDiffusionControlNetImg2ImgPipeline, ControlNetModel, DDIMScheduler

torch.set_num_threads(6)
root = '/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock'
inp = os.environ['CN_INPUT']
depthp = os.environ['CN_DEPTH']
outp = os.environ['CN_OUT']
label = os.environ.get('CN_LABEL', 'open')

t0 = time.time()
cn = ControlNetModel.from_pretrained('/tmp/e04g_models/control_depth', torch_dtype=torch.float32, variant='fp16', local_files_only=True)
pipe = StableDiffusionControlNetImg2ImgPipeline.from_pretrained('/tmp/e04g_models/sd15', controlnet=cn, torch_dtype=torch.float32, variant='fp16', local_files_only=True, safety_checker=None, requires_safety_checker=False)
pipe.scheduler = DDIMScheduler.from_config(pipe.scheduler.config)
pipe.enable_attention_slicing(); pipe.enable_vae_slicing()
print('LOADED', time.time()-t0, flush=True)

img = Image.open(inp).convert('RGB').resize((512, 288), Image.Resampling.LANCZOS)
depth = Image.open(depthp).convert('RGB').resize((512, 288), Image.Resampling.LANCZOS)
prompt = ('high-end studio product photograph, sage-green enamel dome shade with warm glowing interior, cream base, '
          'all four thin articulated arm links and five fine brass hinges, slim cream links, dark green studio, '
          'polished dark glass tabletop, soft cinematic light, realistic contact shadows and reflections, 85mm product photo')
if label == 'folded':
    prompt += ', compact folded form'
if label == 'side':
    prompt += ', side view'
neg = 'cartoon, illustration, painting, CGI, 3D render, toy, low detail, overexposed, distorted, extra parts, missing parts, text, watermark, people'

print('START', label, flush=True); t1 = time.time()
out = pipe(prompt=prompt, negative_prompt=neg, image=img, control_image=depth,
           strength=.36, guidance_scale=7.0, num_inference_steps=10, controlnet_conditioning_scale=.95,
           generator=torch.Generator('cpu').manual_seed(20261221)).images[0]
out.save(outp)
print('DONE', label, time.time()-t1, flush=True)
