from PIL import Image, ImageDraw, ImageFont, ImageEnhance
from pathlib import Path
import numpy as np, subprocess, time, os, math, shutil, json

R=Path(__file__).resolve().parent.parent
OUT=R/'evidence/pro'; OUT.mkdir(parents=True,exist_ok=True)
DEL=R/'deliverables'; DEL.mkdir(exist_ok=True)
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
W,H,FPS=1920,1080,24
SERIF='/System/Library/Fonts/Supplemental/Didot.ttc'; SANS='/System/Library/Fonts/STHeiti Medium.ttc'
AUD=R/'evidence/e6_ambient_original.wav'

def ease(t): return t*t*(3-2*t)
def ff(args,timeout=600):
    p=subprocess.run([FF,'-y','-v','error']+args,capture_output=True,text=True,timeout=timeout)
    if p.returncode: raise RuntimeError(p.stderr[-2000:])
    return p
def dur_of(p): return float(subprocess.check_output([FP,'-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)],text=True).strip())

def graded(im,sat=1.0,contrast=1.0,warm=0.0):
    if sat==1 and contrast==1 and warm==0: return im
    a=np.asarray(im,dtype=np.float32)/255.0
    g=a.mean(2,keepdims=True); a=g+(a-g)*sat; a=(a-.5)*contrast+.5
    if warm: a[:,:,0]+=warm; a[:,:,2]-=warm
    return Image.fromarray(np.clip(a*255,0,255).astype('uint8'))

def zoom_frames(src,outdir,n,z0,z1,center=None,ease_it=True,grade_opts=None):
    outdir=Path(outdir); outdir.mkdir(parents=True,exist_ok=True)
    im0=Image.open(src).convert('RGB'); iw,ih=im0.size; cx,cy=center or (iw/2,ih/2)
    for k in range(n):
        t=k/(n-1) if n>1 else 0
        if ease_it: t=ease(t)
        z=z0+(z1-z0)*t
        cw,ch=iw/z,ih/z
        x1=max(0,min(iw-cw,cx-cw/2)); y1=max(0,min(ih-ch,cy-ch/2))
        im=im0.crop((round(x1),round(y1),round(x1+cw),round(y1+ch))).resize((W,H),Image.Resampling.LANCZOS)
        if grade_opts: im=graded(im,**grade_opts)
        im.save(outdir/f'frame_{k:03d}.png')
    return n

def overlay(framesdir,n,lines):
    # lines = [(text,font_path,size,xy,color)]
    for k in range(n):
        p=Path(framesdir)/f'frame_{k:03d}.png'; im=Image.open(p).convert('RGB'); d=ImageDraw.Draw(im)
        for text,fp,size,xy,color in lines:
            f=ImageFont.truetype(fp,size); d.text(xy,text,font=f,fill=color)
        im.save(p)

def encode(framesdir,out,fade_in=.2,fade_out=.25,audio=True):
    out=Path(out); v=OUT/(out.stem+'_v.mp4'); n=len(list(Path(framesdir).glob('frame_*.png'))); d=n/FPS
    ff(['-framerate',str(FPS),'-i',str(Path(framesdir)/'frame_%03d.png'),'-vf',f'fade=t=in:st=0:d={fade_in},fade=t=out:st={max(0,d-fade_out):.4f}:d={fade_out}','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(v)])
    if audio:
        ff(['-i',str(v),'-ss','0','-i',str(AUD),'-t',f'{d:.4f}','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(out)])
    else: shutil.copy(v,out)
    return d

def concat_parts(parts,out,audio=False):
    # re-encode video + audio if present
    tmp=OUT/(Path(out).stem+'_list.txt'); tmp.write_text(''.join(f"file '{Path(p).resolve()}'\n" for p in parts))
    if audio:
        ff(['-f','concat','-safe','0','-i',str(tmp),'-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(out)])
    else:
        ff(['-f','concat','-safe','0','-i',str(tmp),'-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(out)])

def card(textlines,outpng,seconds=1.0,dark=True,accent=(211,177,112)):
    im=Image.new('RGB',(W,H),'#050b08'); d=ImageDraw.Draw(im); d.rectangle((0,0,18,H),fill=accent)
    y=300
    for txt,fp,size,col in textlines:
        f=ImageFont.truetype(fp,size); d.text((130,y),txt,font=f,fill=col); y+=size+18
    im.save(outpng)
    ff(['-loop','1','-framerate',str(FPS),'-t',str(seconds),'-i',str(outpng),'-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(Path(outpng).with_suffix('.mp4'))])

def depth_fix_frames(outdir,n=48,K=.018,LAT=1.2):
    # corrected from E05 S2; single view shallow parallax, eased, small movement
    src=Image.open(R/'evidence/baseline/ENV_space.png').convert('RGB').resize((960,540),Image.Resampling.LANCZOS)
    I=np.asarray(src,dtype=np.float32)/255; D=np.load('/Users/wang/projects/maicut/experiments/EXPERIMENT-05/e5a_ai_env_video_automation/evidence/a_env_space_depth.npy').astype(np.float32)
    h,w=D.shape; cx=(w-1)/2; cy=(h-1)/2; yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
    outdir=Path(outdir); outdir.mkdir(parents=True,exist_ok=True)
    for f in range(n):
        t=ease(f/(n-1)); k=K*t; lat=LAT*t
        xs=cx+(xx-cx)*(1-k*D)-lat*(.3+.7*D); ys=cy+(yy-cy)*(1-k*D)
        x0=np.floor(xs).astype(np.int32); y0=np.floor(ys).astype(np.int32); x0=np.clip(x0,0,w-2); y0=np.clip(y0,0,h-2)
        wx=(xs-x0)[...,None]; wy=(ys-y0)[...,None]
        v=I[y0,x0]*(1-wx)*(1-wy)+I[y0,x0+1]*wx*(1-wy)+I[y0+1,x0]*(1-wx)*wy+I[y0+1,x0+1]*wx*wy
        Image.fromarray(np.clip(v*255,0,255).astype('uint8')).resize((W,H),Image.Resampling.LANCZOS).save(outdir/f'frame_{f:03d}.png')

def eased_turntable(outdir,n=65):
    outdir=Path(outdir); outdir.mkdir(parents=True,exist_ok=True)
    src=[Image.open(f'/Users/wang/projects/maicut/experiments/EXPERIMENT-05/e5a_ai_env_video_automation/evidence/outputs/c_env_rot_comp/frame_{i:03d}.png').convert('RGB') for i in range(1,25)]
    for k in range(n):
        t=ease(k/(n-1))*23.0; i=min(22,int(math.floor(t))); a=t-i
        im=Image.blend(src[i],src[i+1],a) if a>1e-6 else src[i]
        im.save(outdir/f'frame_{k:03d}.png')

if __name__=='__main__':
    t0=time.time()
    # S1 PRO Quiet Focus, 6.0s /144f
    Q1=OUT/'s1_q1'; Q2=OUT/'s1_q2'; Q3=OUT/'s1_q3'; Q4=OUT/'s1_q4'
    zoom_frames(R/'evidence/baseline/BASE_B_hero.png',Q1,36,1.0,1.04,grade_opts=dict(sat=.96,contrast=1.025,warm=.008))
    zoom_frames(R/'evidence/baseline/BASE_S1_detail_src.png',Q2,31,1.0,1.06)
    zoom_frames(OUT/'B_DETAIL_BASE_SRC.png',Q3,29,1.0,1.04)
    zoom_frames(R/'evidence/baseline/BASE_B_hero.png',Q4,48,1.04,1.075,grade_opts=dict(sat=.96,contrast=1.025,warm=.008))
    overlay(Q4,48,[('LUMA',SERIF,150,(145,770),(247,236,213)),('F O L D   T H E   L I G H T .',SANS,28,(156,930),(227,220,202))])
    p1=OUT/'s1_q1.mp4'; p2=OUT/'s1_q2.mp4'; p3=OUT/'s1_q3.mp4'; p4=OUT/'s1_q4.mp4'
    for n,o in [(Q1,p1),(Q2,p2),(Q3,p3),(Q4,p4)]: encode(n,o,audio=False)
    concat_parts([p1,p2,p3,p4],OUT/'S1_PRO_video.mp4')
    d=dur_of(OUT/'S1_PRO_video.mp4'); ff(['-i',str(OUT/'S1_PRO_video.mp4'),'-i',str(AUD),'-t',f'{d:.4f}','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(DEL/'E06_S1_PRO_QuietFocus_6s.mp4')])
    # S2 PRO: corrected 2.5D + detail shot, 3.5s /84f
    q1=OUT/'s2_q1'; zoom_frames(R/'evidence/baseline/BASE_S1_detail_src.png',OUT/'s2_dummy',1,1,1) # ensure folder only
    depth_fix_frames(q1,48,.018,1.2); encode(q1,OUT/'s2_q1.mp4',audio=False)
    q2=OUT/'s2_q2'; zoom_frames(OUT/'SPACE_DETAIL_SRC.png',q2,36,1.0,1.045)
    overlay(q2,36,[('A  R O O M ,  I N  N O  H U R R Y .',SANS,28,(130,930),(235,226,206))])
    encode(q2,OUT/'s2_q2.mp4',audio=False)
    concat_parts([OUT/'s2_q1.mp4',OUT/'s2_q2.mp4'],OUT/'S2_PRO_video.mp4'); d=dur_of(OUT/'S2_PRO_video.mp4')
    ff(['-i',str(OUT/'S2_PRO_video.mp4'),'-i',str(AUD),'-t',f'{d:.4f}','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(DEL/'E06_S2_PRO_SpaceUnhurried_3p5s.mp4')])
    # S3 PRO: room establishing + detail, warm grade + title
    q1=OUT/'s3_q1'; q2=OUT/'s3_q2'
    zoom_frames(R/'evidence/baseline/BASE_S3_room_crop.png',q1,24,1.0,1.035,grade_opts=dict(sat=1.03,contrast=1.04,warm=.012))
    zoom_frames(OUT/'HOME_DETAIL_SRC.png',q2,36,1.0,1.045,grade_opts=dict(sat=1.03,contrast=1.04,warm=.012))
    overlay(q2,36,[('A  P L A C E  T O  B E G I N .',SANS,28,(130,930),(235,226,206)),('LUMA',SERIF,75,(150,80),(245,235,212))])
    encode(q1,OUT/'s3_q1.mp4',audio=False); encode(q2,OUT/'s3_q2.mp4',audio=False)
    concat_parts([OUT/'s3_q1.mp4',OUT/'s3_q2.mp4'],OUT/'S3_PRO_video.mp4'); d=dur_of(OUT/'S3_PRO_video.mp4')
    ff(['-i',str(OUT/'S3_PRO_video.mp4'),'-i',str(AUD),'-t',f'{d:.4f}','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(DEL/'E06_S3_PRO_RoomSlow_2p5s.mp4')])
    # S4 PRO: hero hold -> eased turntable -> detail end, 5.0s /120f
    q1=OUT/'s4_q1'; q2=OUT/'s4_q2'; q3=OUT/'s4_q3'
    zoom_frames(R/'evidence/baseline/BASE_B_hero.png',q1,22,1.03,1.055)
    eased_turntable(q2,65); zoom_frames(R/'evidence/baseline/BASE_S1_detail_src.png',q3,33,1.01,1.07)
    overlay(q3,33,[('I N  B A L A N C E .',SANS,28,(130,930),(235,226,206)),('LUMA',SERIF,85,(150,80),(245,235,212))])
    for n,o in [(q1,OUT/'s4_q1.mp4'),(q2,OUT/'s4_q2.mp4'),(q3,OUT/'s4_q3.mp4')]: encode(n,o,audio=False)
    concat_parts([OUT/'s4_q1.mp4',OUT/'s4_q2.mp4',OUT/'s4_q3.mp4'],OUT/'S4_PRO_video.mp4'); d=dur_of(OUT/'S4_PRO_video.mp4')
    ff(['-i',str(OUT/'S4_PRO_video.mp4'),'-i',str(AUD),'-t',f'{d:.4f}','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(DEL/'E06_S4_PRO_DynamicBalance_5s.mp4')])
    # Built to Bend alternative concept: intro card + E04 3D baseline unfold + end card
    c1=OUT/'btb_card1.png'; c2=OUT/'btb_card2.png'
    card([('FOUR LINKS.',SERIF,100,(245,235,212)),('FIVE JOINTS.',SERIF,100,(245,235,212)),('ONE MOTION.',SERIF,100,(214,180,114))],c1,1.0)
    card([('LUMA',SERIF,150,(245,235,212)),('B U I L T  T O  B E N D .',SANS,34,(214,180,114))],c2,1.0)
    base_src='/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_geometry_lock/evidence/inputs/3d_baseline_unfold.mp4'
    ff(['-i',base_src,'-vf','fps=24,scale=1920:1080,eq=saturation=.55:contrast=1.12','-t','4.0','-an','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p',str(OUT/'btb_foot.mp4')])
    concat_parts([Path(str(c1.with_suffix('.mp4'))),OUT/'btb_foot.mp4',Path(str(c2.with_suffix('.mp4')))],OUT/'BTB_video.mp4')
    d=dur_of(OUT/'BTB_video.mp4'); ff(['-i',str(OUT/'BTB_video.mp4'),'-i',str(AUD),'-t',f'{d:.4f}','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(DEL/'E06_CONCEPT_BuiltToBend_6s.mp4')])
    # Comprehensive supercut: intro + space + quiet focus + balance + home + end
    c0=OUT/'comp_card0.png'; cend=OUT/'comp_card_end.png'
    card([('LUMA',SERIF,160,(245,235,212)),('L I G H T ,  C O N S I D E R E D .',SANS,34,(214,180,114))],c0,0.8)
    card([('F O L D  T H E  L I G H T .',SERIF,86,(245,235,212)),('LUMA · fictional product · internal experiment',SANS,28,(150,165,150))],cend,1.2)
    parts=[Path(str(c0.with_suffix('.mp4'))),DEL/'E06_S2_PRO_SpaceUnhurried_3p5s.mp4',DEL/'E06_S1_PRO_QuietFocus_6s.mp4',DEL/'E06_S4_PRO_DynamicBalance_5s.mp4',DEL/'E06_S3_PRO_RoomSlow_2p5s.mp4',Path(str(cend.with_suffix('.mp4')))]
    ff(['-f','concat','-safe','0','-i',str(c0.with_suffix('.mp4')),'-f','concat','-safe','0','-i',str(cend.with_suffix('.mp4'))],) if False else None
    # concat with reencode to normalize included audio
    fl=OUT/'comp_list.txt'; fl.write_text(''.join(f"file '{Path(p).resolve()}'\n" for p in parts))
    ff(['-f','concat','-safe','0','-i',str(fl),'-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(DEL/'E06_COMPREHENSIVE_QuietLight_18s.mp4')])
    print('DONE',round(time.time()-t0,1))
