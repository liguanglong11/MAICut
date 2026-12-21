from PIL import Image, ImageDraw, ImageFont, ImageEnhance
from pathlib import Path
import subprocess, shutil, os, math, json
R=Path(__file__).resolve().parent.parent
E6=Path('/Users/wang/projects/maicut/experiments/EXPERIMENT-06/e6_professional_creative')
FF='/Users/wang/.local/bin/ffmpeg'; W,H,FPS=1920,1080,24
SERIF='/System/Library/Fonts/Supplemental/Didot.ttc'; SANS='/System/Library/Fonts/STHeiti Medium.ttc'; SONG='/System/Library/Fonts/Supplemental/Songti.ttc'
AUD=E6/'evidence/e6_ambient_original.wav'
OUT=R/'evidence'/'abc_frames'; OUT.mkdir(parents=True,exist_ok=True)
DEL=R/'deliverables'; DEL.mkdir(exist_ok=True)

def ease(t): return t*t*(3-2*t)
def ff(args):
 p=subprocess.run([FF,'-y','-v','error']+args,capture_output=True,text=True)
 if p.returncode: raise RuntimeError(p.stderr[-2000:])
def base_img(src):
 return Image.open(src).convert('RGB').resize((W,H),Image.Resampling.LANCZOS)
def zoom_frame(img,k,n,z0=1,z1=1.04):
 im0=img; iw,ih=im0.size; t=ease(k/(n-1)) if n>1 else 0; z=z0+(z1-z0)*t
 cw,ch=iw/z,ih/z; im=im0.crop((int((iw-cw)/2),int((ih-ch)/2),int((iw+cw)/2),int((ih+ch)/2))).resize((W,H),Image.Resampling.LANCZOS)
 return im
def grade(im,bright=1.0,contrast=1.0,sat=1.0,warm=0):
 im=ImageEnhance.Brightness(im).enhance(bright); im=ImageEnhance.Contrast(im).enhance(contrast); im=ImageEnhance.Color(im).enhance(sat)
 return im
def write_frame(im,n,out):
 d=ImageDraw.Draw(im); im.save(out/f'f{n:03d}.png')
def cap(im,text,size=40,xy=(110,920),fill=(244,234,210)):
 d=ImageDraw.Draw(im); f=ImageFont.truetype(SANS,size); d.text(xy,text,font=f,fill=fill,stroke_width=2,stroke_fill=(0,0,0)); return im
def title(im,main,sub=None,main_size=140,xy=(125,260),fill=(245,236,215),font=SONG):
 d=ImageDraw.Draw(im); f=ImageFont.truetype(font,main_size); d.text(xy,main,font=f,fill=fill,stroke_width=1,stroke_fill=(0,0,0))
 if sub:
  d.text((xy[0]+8,xy[1]+main_size+26),sub,font=ImageFont.truetype(SANS,34),fill=(210,190,150))
 return im
HERO=E6/'evidence/baseline/BASE_B_hero.png'; SHADE=E6/'evidence/baseline/BASE_S1_detail_src.png'; BASE=E6/'evidence/pro/B_DETAIL_BASE_SRC.png'; SPACE=E6/'evidence/pro/SPACE_DETAIL_SRC.png'; HOME=E6/'evidence/pro/HOME_DETAIL_SRC.png'

def build_b():
 out=R/'evidence/abc_frames/B'; shutil.rmtree(out,ignore_errors=True); out.mkdir(parents=True)
 hero=base_img(HERO); shade=base_img(SHADE); bd=base_img(BASE); sp=base_img(SPACE); hm=base_img(HOME)
 segs=[('title',22),('hero',24),('shade',22),('base',22),('space',19),('home',19),('end',16)]
 n=0
 for kind,N in segs:
  for k in range(N):
   if kind=='title':
    im=Image.new('RGB',(W,H),'#050907'); im=title(im,'夜，有时候很长。',None,120,(130,360)); im=cap(im,'0—0.9s · 钩子 / 未闭环',30,(140,930),(170,160,120))
   elif kind=='hero':
    im=grade(zoom_frame(hero,k,N,1,1.04),.97,1.02,.97,.01); im=cap(im,'一盏灯，把黄昏留在桌上。')
   elif kind=='shade':
    im=zoom_frame(shade,k,N,1.01,1.06); im=cap(im,'光落在想读的那一页。')
   elif kind=='base':
    im=zoom_frame(bd,k,N,1.0,1.045); im=cap(im,'四段折叠 · USB-C · 最长8小时')
   elif kind=='space':
    im=zoom_frame(sp,k,N,1.0,1.04); im=cap(im,'关掉大灯，房间没有变暗。')
   elif kind=='home':
    im=zoom_frame(hm,k,N,1.0,1.04); im=cap(im,'留给今晚还在的你。')
   else:
    im=grade(zoom_frame(hero,k,N,1.03,1.06),.96,1.02,.97,.01); im=title(im,'今晚，先开灯。',None,100,(130,700)); im=cap(im,'LUMA · 折叠台灯',32,(150,880),(215,190,140))
   write_frame(im,n,out); n+=1
 assert n==144,n
 return out
def build_c():
 out=R/'evidence/abc_frames/C'; shutil.rmtree(out,ignore_errors=True); out.mkdir(parents=True)
 hero=base_img(HERO); shade=base_img(SHADE); bd=base_img(BASE); sp=base_img(SPACE); hm=base_img(HOME)
 # 3D unfold frames from E04 baseline
 src='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/inputs/3d_baseline_unfold.mp4'
 d3=R/'evidence/abc_frames/C3d'; shutil.rmtree(d3,ignore_errors=True); d3.mkdir(parents=True)
 ff(['-i',src,'-vf','fps=24,scale=1920:1080','-frames:v','29',str(d3/'x%03d.png')])
 segs=[('title',19),('hero',24),('unfold',29),('base',26),('space',22),('end',24)]
 n=0
 for kind,N in segs:
  for k in range(N):
   if kind=='title':
    im=Image.new('RGB',(W,H),'#030504'); im=title(im,'先别开灯。',None,170,(120,350),(249,238,208)); im=cap(im,'大字冲击 · 反向钩子',30,(140,930),(180,165,125))
   elif kind=='hero':
    im=grade(zoom_frame(hero,k,N,1.02,1.065),.72,1.18,.7,.035); im=cap(im,'先开一盏。',42,(120,900),(244,230,195))
   elif kind=='unfold':
    p=d3/f'x{k+1:03d}.png'; im=Image.open(p).convert('RGB'); im=grade(im,.75,1.15,.75,.03); im=cap(im,'像打开一只保险箱，拆开一束光。',32)
   elif kind=='base':
    im=grade(zoom_frame(bd,k,N,1.0,1.05),.83,1.1,.85,.03); im=cap(im,'四段折叠 · USB-C · 最长8小时',40)
   elif kind=='space':
    im=grade(zoom_frame(sp,k,N,1,1.04),.85,1.08,.9,.03); im=cap(im,'把黄昏，带在身边。',40)
   else:
    im=grade(zoom_frame(hero,k,N,1.03,1.07),.70,1.16,.7,.035); im=title(im,'评论区留「灯」。',None,92,(130,650),(245,232,200)); im=cap(im,'LUMA · 折叠台灯 · CTA 收尾',30,(150,850),(215,190,140))
   write_frame(im,n,out); n+=1
 assert n==144,n
 return out

def encode(frames,outname):
 v=R/'evidence'/f'{outname}_v.mp4'
 ff(['-framerate','24','-i',str(frames/'f%03d.png'),'-vf','fade=t=in:st=0:d=0.2,fade=t=out:st=5.6:d=0.4','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p',str(v)])
 ff(['-i',str(v),'-i',str(AUD),'-t','6.0','-vf','fade=t=in:st=0:d=0.2,fade=t=out:st=5.6:d=0.4','-af','volume=12dB,afade=t=in:st=0:d=0.4,afade=t=out:st=5.4:d=0.6','-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(DEL/outname)])
if __name__=='__main__':
 shutil.copyfile(E6/'deliverables/E06_S1_PRO_QuietFocus_6s.mp4',DEL/'E07_A_general_method_6s.mp4')
 b=build_b(); encode(b,'E07_B_viral_methodology_6s.mp4')
 c=build_c(); encode(c,'E07_C_methodology_plus_dna_6s.mp4')
 print('done')
