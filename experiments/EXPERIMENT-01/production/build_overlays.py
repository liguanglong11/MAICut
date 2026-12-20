from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
from pathlib import Path
ROOT=Path(__file__).parent.parent
W,H=1080,1920
FONTS=ROOT.parents[1]/'remotion/public/assets/fonts'
CJK_BOLD=FONTS/'SourceHanSansSC-Heavy.otf'
CJK_SERIF=FONTS/'SourceHanSerifSC-Bold.otf'
CJK_SANS=FONTS/'SourceHanSansSC-Medium.otf'
LATIN='/System/Library/Fonts/SFNS.ttf'
LIME=(226,245,158,255); WHITE=(247,245,233,255); DIM=(232,236,221,230)

def font(size,kind='sans'):
    if kind=='serif': return ImageFont.truetype(str(CJK_SERIF),size)
    if kind=='medium': return ImageFont.truetype(str(CJK_SANS),size)
    if kind=='latin': return ImageFont.truetype(LATIN,size)
    return ImageFont.truetype(str(CJK_BOLD),size)

def gradient():
    a=np.zeros((H,W,4),dtype=np.uint8)
    y=np.arange(H)
    # bottom scrim 800..1920, top scrim 0..320
    bot=np.clip((y-760)/(H-760),0,1)**1.25*190
    top=np.clip(1-y/330,0,1)*145
    alpha=np.maximum(bot,top).astype(np.uint8)
    a[:,:,3]=alpha[:,None]
    return Image.fromarray(a,'RGBA')

def tracked(draw, xy, text, fnt, fill, tracking=3):
    x,y=xy
    for ch in text:
        draw.text((x,y),ch,font=fnt,fill=fill)
        x += draw.textlength(ch,font=fnt)+tracking

def draw_text(layer, xy, text, fnt, fill, blur=14, dy=5):
    # shadow
    shadow=Image.new('RGBA',layer.size,(0,0,0,0)); sd=ImageDraw.Draw(shadow)
    sd.text((xy[0],xy[1]+dy),text,font=fnt,fill=(0,0,0,200))
    shadow=shadow.filter(ImageFilter.GaussianBlur(blur))
    layer.alpha_composite(shadow)
    ImageDraw.Draw(layer).text(xy,text,font=fnt,fill=fill)

def fit(text,size,kind='sans',maxw=900):
    while size>30:
        f=font(size,kind); d=ImageDraw.Draw(Image.new('RGBA',(1,1)))
        if d.textlength(text,font=f)<=maxw: return size,f
        size-=2
    return size,font(size,kind)

def add_header(layer, idx, label):
    d=ImageDraw.Draw(layer)
    d.rectangle((70,105,92,111),fill=LIME)
    tracked(d,(112,86),'RAINFOREST SUP',font(25,'latin'),LIME,4)
    # right index
    num=f'{idx:02d}'
    f=font(24,'latin'); w=d.textlength(num,font=f)
    d.text((W-70-w,86),num,font=f,fill=(245,245,230,220))
    d.text((70,142),label,font=font(22,'latin'),fill=(230,236,214,200))

def caption(idx,label,lines,sub,block_y=1015):
    layer=Image.new('RGBA',(W,H),(0,0,0,0)); layer.alpha_composite(gradient()); add_header(layer,idx,label)
    y=block_y
    for i,line in enumerate(lines):
        size,f=fit(line,106,'sans',maxw=920); draw_text(layer,(70,y),line,f,WHITE); y += int(size*1.12)
    y+=44
    f=font(26,'latin'); tracked(ImageDraw.Draw(layer),(74,y),sub.upper(),f,LIME,3)
    out=ROOT/'production'/'overlays'/f'overlay_{idx:02d}.png'; layer.save(out)
    return out

def endcard():
    layer=Image.new('RGBA',(W,H),(0,0,0,0)); layer.alpha_composite(gradient())
    # center dark rectangle / warm vignette is supplied by frame grade; keep clean type
    d=ImageDraw.Draw(layer)
    d.rectangle((70,104,92,110),fill=LIME); tracked(d,(112,86),'A RAINFOREST SUP STORY',font(25,'latin'),LIME,4)
    # thin horizontal rule
    d.line((70,805,1010,805),fill=(238,245,170,170),width=2)
    # title serif
    title='雨林之上'; f=font(238,'serif'); w=d.textlength(title,font=f); draw_text(layer,((W-w)/2,845),title,f,WHITE,blur=20,dy=8)
    sub='RAINFOREST SUP'; fs=font(62,'latin')
    # manual tracking centered
    total=sum(d.textlength(ch,font=fs)+7 for ch in sub)-7
    x=(W-total)/2
    for ch in sub: d.text((x,1150),ch,font=fs,fill=LIME); x+=d.textlength(ch,font=fs)+7
    d.line((340,1250,740,1250),fill=(245,245,230,120),width=2)
    text='去雨林，划进夏天。'; f=font(70,'serif'); w=d.textlength(text,font=f); draw_text(layer,((W-w)/2,1275),text,f,WHITE,blur=16)
    foot='CONCEPT FILM  ·  FOOTAGE PEXELS  ·  MUSIC COVERR — JUNGLE EXPEDITION'
    f=font(21,'latin'); total=d.textlength(foot,font=f); d.text(((W-total)/2,1760),foot,font=f,fill=(235,238,220,180))
    f2=font(20,'latin'); t2='MAICUT EXPERIMENT-01  /  2026'; w=d.textlength(t2,font=f2); d.text(((W-w)/2,1798),t2,font=f2,fill=(235,238,220,120))
    out=ROOT/'production'/'overlays'/'overlay_08.png'; layer.save(out); return out

if __name__=='__main__':
    outdir=ROOT/'production'/'overlays'; outdir.mkdir(parents=True,exist_ok=True)
    caption(1,'TROPICAL RAINFOREST  /  SUP', ['你试过','在雨林里划 SUP 吗？'], 'Have you ever paddled a rainforest river?')
    caption(2,'THE ESCAPE  /  START HERE', ['把城市，','留在岸上。'], 'Leave the city on the shore.')
    caption(3,'THE GREEN  /  BREATHE IN', ['划进一片','会呼吸的绿'], 'Paddle into the living green.')
    caption(4,'THE WATER  /  GO DEEPER', ['沿着水声','往深处去'], 'Follow the water.')
    caption(5,'YOUR PACE  /  STAND UP', ['站起来','世界就慢了'], 'Stand up. Slow down.')
    caption(6,'WILD SUMMER  /  EXPLORE', ['把夏天','过成一场探险'], 'Turn summer into an adventure.')
    caption(7,'THE CALL  /  RAINFOREST SUP', ['这个夏天','去雨林划 SUP'], 'Your rainforest SUP escape.')
    endcard()
    print('overlays written', sorted(x.name for x in outdir.glob('*.png')))
