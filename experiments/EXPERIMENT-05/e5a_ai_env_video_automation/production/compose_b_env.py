from PIL import Image, ImageEnhance
import numpy as np
from pathlib import Path
R=Path(__file__).resolve().parent.parent
bg=Image.open(R/'evidence/a_env_seedream_studio.png').convert('RGBA')
m=Image.open(R/'evidence/b_luma_window_matte_1600x900.png').convert('RGBA').resize(bg.size,Image.Resampling.LANCZOS)
# avoid faint alpha haze in empty areas; keep actual object and shadow catcher (alpha>3)
a=np.array(m.getchannel('A')); a2=np.where(a>3,a,0).astype('uint8'); m.putalpha(Image.fromarray(a2))
out=bg.copy(); out.alpha_composite(m); out.convert('RGB').save(R/'evidence/b_fusion_seedream_luma.png')
# compare board: bg | composite
sheet=Image.new('RGB',(bg.width*2,bg.height)); sheet.paste(bg.convert('RGB'),(0,0)); sheet.paste(out.convert('RGB'),(bg.width,0)); sheet.thumbnail((1800,600)); sheet.save(R/'evidence/b_fusion_compare_bg_comp.jpg',quality=90)
print('saved',out.size)
