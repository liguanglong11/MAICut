from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
from pathlib import Path
import json, math
ROOT=Path(__file__).resolve().parent.parent
photo=Image.open(ROOT/'evidence/real_photos/pexels_26747989.jpg').convert('RGBA')
lum=Image.open(ROOT/'evidence/outputs/blender_luma_matte_open.png').convert('RGBA')
bbox=lum.getchannel('A').getbbox(); print('alpha bbox',bbox)
lamp=lum.crop(bbox)
# Target: desk-lamp scale (~0.43m) on the right-side desk top; not the product's 1.5m scale.
th=180; tw=round(lamp.width*th/lamp.height)
lamp=lamp.resize((int(tw),th),Image.Resampling.LANCZOS)
# match warm photo light slightly; color grade only the overlay (3D stays structurally unchanged)
r,g,b,a=lamp.split()
r=r.point(lambda v:min(255,int(v*1.00)))
g=g.point(lambda v:min(255,int(v*0.95)))
b=b.point(lambda v:min(255,int(v*0.86)))
lamp=Image.merge('RGBA',(r,g,b,a))
lamp=ImageEnhance.Brightness(lamp).enhance(0.95)
w,h=photo.size
cx,by=625,530
# soft directional cast shadow + contact shadow; drawn before subject
shadow=Image.new('RGBA',photo.size,(0,0,0,0)); d=ImageDraw.Draw(shadow)
d.ellipse((cx-88,by-15,cx+80,by+22),fill=(8,6,4,118))
d.ellipse((cx-125,by-30,cx+25,by+20),fill=(8,6,4,50))  # window-right casts to left
shadow=shadow.filter(ImageFilter.GaussianBlur(9))
container=Image.new('RGBA',photo.size); container.alpha_composite(photo); container.alpha_composite(shadow)
container.alpha_composite(lamp,(cx-lamp.width//2,by-lamp.height))
out=container.convert('RGB')
out.save(ROOT/'evidence/outputs/composite_real_photo_luma_open.jpg',quality=94)
# comparison contact: source photo | 3D cutout | composite
cut=Image.new('RGB',(photo.width,photo.height),(35,35,35)); cut.paste(lum.crop(bbox),((cut.width-lum.width)//2,0),lum.crop(bbox))
sheet=Image.new('RGB',(photo.width*2,photo.height),(20,20,20)); sheet.paste(photo.convert('RGB'),(0,0)); sheet.paste(out,(photo.width,0));
sheet.save(ROOT/'evidence/outputs/compare_real_photo_before_after.jpg',quality=92)
meta={'source_photo':'Pexels #26747989 (photo by Image Hunter) https://www.pexels.com/fr-fr/photo/maisons-bureau-peinture-maison-26747989/ License: Pexels free','photo_file':'evidence/real_photos/pexels_26747989.jpg','lamp_matte':'evidence/outputs/blender_luma_matte_open.png (Blender Cycles CPU, original LUMA GLB, film_transparent)','placement_px':[cx,by],'lamp_height_px':th,'scaling_note':'tiny desk-lamp scale (~0.43m), not original 1.5m product height; single view; simplified shadow only','lighting_note':'photo window is right; the transparent render main key came from left/HDRI - direction mismatch remains','occlusion_note':'no per-pixel occlusion from chair/wall; shallow compositing only'}
(ROOT/'evidence/outputs/composite_real_photo_meta.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
print('wrote',out,out.size,'lamp',tw,th)
