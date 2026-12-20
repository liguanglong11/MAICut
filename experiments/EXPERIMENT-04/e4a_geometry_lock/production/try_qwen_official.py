from gradio_client import Client, handle_file
import shutil, os
from pathlib import Path
root=Path(__file__).resolve().parent.parent
src=Path('/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_visual_lab/evidence/inputs/luma_ref_h_open.jpg')
prompt=("Turn this 3D render into a high-end studio product photograph. Preserve EXACTLY the same LUMA lamp geometry: all four articulated arm links, all five brass hinges, their connections, and the shade/base proportions and current open pose. Only improve physical materials, studio lighting, reflections, contact shadows, depth and photographic detail. Do not redesign, add or remove any part, do not change the arm angles, do not move the lamp or camera. No text, no logo, no people.")
c=Client('https://qwen-qwen-image-edit.hf.space', verbose=True)
print('calling...', flush=True)
res=c.predict(image=handle_file(str(src)), prompt=prompt, seed=1234, randomize_seed=False, true_guidance_scale=4.0, num_inference_steps=30, rewrite_prompt=False, api_name='/infer')
print('RESULT',res,flush=True)
p=res[0] if isinstance(res,(tuple,list)) else res
if isinstance(p,dict): p=p.get('path') or p.get('url')
if p and os.path.exists(p):
 shutil.copy(p,root/'evidence/outputs/qwen_official_open_3d_edit.png'); print('SAVED')
