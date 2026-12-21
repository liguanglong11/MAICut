from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import subprocess, json, time, os, shutil

R=Path(__file__).resolve().parent.parent
OUT=R/'evidence/outputs/scene_clips'; OUT.mkdir(parents=True,exist_ok=True)
DEL=R/'deliverables'; DEL.mkdir(exist_ok=True)
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
FONT='/System/Library/Fonts/STHeiti Medium.ttc'
W,H,FPS=1920,1080,24

def ff(args):
    p=subprocess.run([FF,'-y','-v','error']+args,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    if p.returncode: raise RuntimeError(p.stderr[-2000:])
    return p

def frames_from(imgpath, n, outdir, zoom0=1.0, zoom1=1.05, center=None, ext='png'):
    outdir=Path(outdir); outdir.mkdir(parents=True,exist_ok=True)
    im=Image.open(imgpath).convert('RGB')
    iw,ih=im.size
    cx,cy=center or (iw/2,ih/2)
    for k in range(n):
        t=k/(n-1) if n>1 else 0
        z=zoom0+(zoom1-zoom0)*t
        cw,ch=iw/z,ih/z
        x1=max(0,min(iw-cw,cx-cw/2)); y1=max(0,min(ih-ch,cy-ch/2))
        crop=im.crop((round(x1),round(y1),round(x1+cw),round(y1+ch))).resize((W,H),Image.Resampling.LANCZOS)
        crop.save(outdir/f'frame_{k:03d}.png')

def encode_frames(framesdir,out):
    ff(['-framerate',str(FPS),'-i',str(Path(framesdir)/'frame_%03d.png'),'-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(out)])

def title_card(title,sub,out,seconds=1.0):
    im=Image.new('RGB',(W,H),'#06110d'); d=ImageDraw.Draw(im)
    d.rectangle((0,0,20,H),fill='#c5a267')
    f1=ImageFont.truetype(FONT,70); f2=ImageFont.truetype(FONT,32); f3=ImageFont.truetype(FONT,24)
    d.text((130,380),title,font=f1,fill='#f0e7d2'); d.text((134,495),sub,font=f2,fill='#cfd5c6')
    d.text((134,900),'EXPERIMENT-05 · AI环境 / 3D融合 / Agent自动化 · HARNESS-ONLY INTERNAL',font=f3,fill='#8da18f')
    im.save(out)
    ff(['-loop','1','-framerate',str(FPS),'-t',str(seconds),'-i',str(out),'-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(out.with_suffix('.mp4'))])

if __name__=='__main__':
    t0=time.time()
    # S1 product ad: hero wide push + shade/arm detail crop push
    frames_from(R/'evidence/b_fusion_seedream_luma.png',48,OUT/'s1_hero',1.0,1.045)
    encode_frames(OUT/'s1_hero',OUT/'s1_hero.mp4')
    frames_from(R/'evidence/outputs/s1_detail_src.png',24,OUT/'s1_detail',1.0,1.06)
    encode_frames(OUT/'s1_detail',OUT/'s1_detail.mp4')
    (OUT/'s1_list.txt').write_text("file 's1_hero.mp4'\nfile 's1_detail.mp4'\n")
    ff(['-f','concat','-safe','0','-i',str(OUT/'s1_list.txt'),'-c','copy',str(DEL/'scene1_product_ad_3s.mp4')])
    # S2 commercial space already a 2.5s 2.5D clip; copy with fade
    ff(['-i',str(R/'evidence/outputs/A_space_2p5d_push_2p5s.mp4'),'-vf','fade=t=in:st=0:d=0.25,fade=t=out:st=2.25:d=0.25','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(DEL/'scene2_commercial_space_2p5s.mp4')])
    # S3 Vena room crop from MyBuild screenshot
    frames_from(R/'evidence/outputs/s3_vena_room_crop.png',48,OUT/'s3_home',1.0,1.035)
    encode_frames(OUT/'s3_home',OUT/'s3_home.mp4')
    ff(['-i',str(OUT/'s3_home.mp4'),'-vf','fade=t=in:st=0:d=0.2,fade=t=out:st=1.8:d=0.2','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(DEL/'scene3_furniture_home_mybuild_2s.mp4')])
    # S4 dynamic product: 24f turntable forward + reversed = 2s loop (actual 3D rotation, AI backdrop)
    frames_from(R/'evidence/b_fusion_seedream_luma.png',1,OUT/'s4_dummy',1,1) # keep dir; real frames copied below
    seq=OUT/'s4_dyn'; seq.mkdir(exist_ok=True)
    for i in range(24): shutil.copy(R/f'evidence/outputs/c_env_rot_comp/frame_{i+1:03d}.png',seq/f'frame_{i:03d}.png')
    for i in range(24): shutil.copy(R/f'evidence/outputs/c_env_rot_comp/frame_{24-i:03d}.png',seq/f'frame_{24+i:03d}.png')
    encode_frames(seq,OUT/'s4_dynamic.mp4')
    ff(['-i',str(OUT/'s4_dynamic.mp4'),'-vf','fade=t=in:st=0:d=0.2,fade=t=out:st=1.8:d=0.2','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(DEL/'scene4_dynamic_product_2s.mp4')])
    # chapter cards
    cards=R/'evidence/outputs/chapter_cards'; cards.mkdir(exist_ok=True)
    title_card('01 · 产品广告','AI棚拍环境 + 原始 LUMA 3D；主图推近 + 灯罩/臂细节插镜',cards/'card01.png',1.0)
    title_card('02 · 商业空间宣传','Seedream 5.5 空镜 + Depth Anything 2.5D 推镜（单目估深，不是真多视角）',cards/'card02.png',1.0)
    title_card('03 · 家具与家居','MyBuild Vena 室内 + 同一 LUMA GLB；实时 WebGL 截图，非棚拍级',cards/'card03.png',1.0)
    title_card('04 · 动态产品展示','原LUMA 3D转台 ±8° + AI棚拍背景；真实几何保持一致（无AI重绘）',cards/'card04.png',1.0)
    # reel: intro card + 4 scenes with chapter cards
    intro=R/'evidence/outputs/chapter_cards/card00.png'
    title_card('EXPERIMENT-05 · 四场景实验','AI环境 × 原始3D融合 × 镜头/动画 × Agent自动化（内部技术样片）',intro,1.2)
    fl=R/'evidence/outputs/scene_clips/reel_list.txt'
    fl.write_text('\n'.join(f"file '{p}'" for p in [
        cards/'card00.mp4',cards/'card01.mp4',DEL/'scene1_product_ad_3s.mp4',cards/'card02.mp4',
        DEL/'scene2_commercial_space_2p5s.mp4',cards/'card03.mp4',DEL/'scene3_furniture_home_mybuild_2s.mp4',cards/'card04.mp4',
        DEL/'scene4_dynamic_product_2s.mp4']) + '\n')
    ff(['-f','concat','-safe','0','-i',str(fl),'-c','copy',str(DEL/'EXPERIMENT-05_four_scene_reel_approx12s.mp4')])
    print('DONE',round(time.time()-t0,1))
