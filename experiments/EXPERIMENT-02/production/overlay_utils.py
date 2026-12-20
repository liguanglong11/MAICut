from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
FONTS=ROOT.parents[1]/'remotion/public/assets/fonts'
F_BLACK=str(FONTS/'AlibabaPuHuiTi-3-115-Black.ttf')
F_HEAVY=str(FONTS/'SourceHanSansSC-Heavy.otf')
F_BOLD=str(FONTS/'SourceHanSansSC-Bold.otf')
F_MED=str(FONTS/'SourceHanSansSC-Medium.otf')
F_MID=str(FONTS/'MiSans-Medium.ttf')
F_SERIF=str(FONTS/'SourceHanSerifSC-Bold.otf')
F_SERIF_SEMI=str(FONTS/'SourceHanSerifSC-SemiBold.otf')
F_LATIN='/System/Library/Fonts/SFNS.ttf'
WHITE=(250,247,235,255); LIME=(219,246,106,255); CORAL=(255,121,98,255); DARK=(16,35,29,255)

def font(path,size): return ImageFont.truetype(path,size)
def length(d,text,f): return d.textlength(text,font=f)

def scrim(w,h,top_frac=0.12,bottom_start=0.30,bottom_alpha=215,top_alpha=140):
    a=np.zeros((h,w,4),dtype=np.uint8); y=np.arange(h)
    bot=np.clip((y-bottom_start*h)/(h-bottom_start*h),0,1)**1.15*bottom_alpha
    top=np.clip(1-y/(top_frac*h),0,1)*top_alpha
    a[:,:,3]=np.maximum(bot,top).astype(np.uint8)[:,None]
    return Image.fromarray(a,'RGBA')

def shadow_text(layer,xy,text,f,fill,blur=18,dy=6):
    sh=Image.new('RGBA',layer.size,(0,0,0,0)); ImageDraw.Draw(sh).text((xy[0],xy[1]+dy),text,font=f,fill=(0,0,0,210))
    layer.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))
    ImageDraw.Draw(layer).text(xy,text,font=f,fill=fill)

def shadow_runs(layer,xy,runs,f,blur=18,dy=6):
    # runs: [(text, color), ...] keep on one baseline
    sh=Image.new('RGBA',layer.size,(0,0,0,0)); sd=ImageDraw.Draw(sh); x=xy[0]
    for text,col in runs:
        sd.text((x,xy[1]+dy),text,font=f,fill=(0,0,0,210)); x+=sd.textlength(text,font=f)
    layer.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))
    d=ImageDraw.Draw(layer); x=xy[0]
    for text,col in runs:
        d.text((x,xy[1]),text,font=f,fill=col); x+=d.textlength(text,font=f)

def fit(text,path,size,maxw):
    d=ImageDraw.Draw(Image.new('RGBA',(1,1)))
    while size>24:
        f=font(path,size)
        if d.textlength(text,font=f)<=maxw: return f
        size-=2
    return font(path,size)

def tracked(d,xy,text,f,fill,tracking=3):
    x,y=xy
    for ch in text:
        d.text((x,y),ch,font=f,fill=fill); x+=d.textlength(ch,font=f)+tracking

def pill(layer,box,text,f,fill=(12,22,18,160),fg=WHITE):
    d=ImageDraw.Draw(layer); d.rounded_rectangle(box,radius=22,fill=fill); tw=d.textlength(text,font=f); x=(box[0]+box[2]-tw)/2; y=(box[1]+box[3]-f.size)/2-4; d.text((x,y),text,font=f,fill=fg)

def header(layer,idx,total,left='WANNING · RAINFOREST SUP',right='资料示意 · 非万宁实景',w=1080,dark=False):
    """top header + disclaimer pill + index; dark=True uses dark text on light card (XHS card uses outside)."""
    d=ImageDraw.Draw(layer); fg=WHITE if not dark else DARK
    d.rectangle((66,84,97,92),fill=LIME if not dark else (22,91,70,255))
    tracked(d,(112,60),left,font(F_LATIN,24),fg,3.5)
    f=font(F_MID,23); tw=d.textlength(right,font=f); pill(layer,(w-70-tw-33,54,w-70,101),right,f,fill=(10,24,19,155) if not dark else (249,245,232,230),fg=WHITE if not dark else DARK)
    if idx is not None:
        s=f'{idx:02d} / {total:02d}'; f=font(F_LATIN,23); tw=d.textlength(s,font=f); d.text((w-70-tw,114),s,font=f,fill=fg)

def gradient_rgba(w,h): return scrim(w,h)
