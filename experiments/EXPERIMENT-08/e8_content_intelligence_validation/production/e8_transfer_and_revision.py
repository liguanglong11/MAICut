from pathlib import Path
import subprocess, shutil, os, json
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parent.parent; D=R/'deliverables'; D.mkdir(exist_ok=True); E=R/'evidence'; E.mkdir(exist_ok=True)
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
E7=Path('/Users/wang/projects/maicut/experiments/EXPERIMENT-07/e7_content_intelligence/deliverables')
E2=Path('/Users/wang/projects/maicut/experiments/EXPERIMENT-02/DELIVERABLES')
E6=Path('/Users/wang/projects/maicut/experiments/EXPERIMENT-06/e6_professional_creative/deliverables')
font='/tmp/e8font.ttc'; shutil.copyfile('/System/Library/Fonts/STHeiti Medium.ttc',font)
def ff(a): subprocess.run([FF,'-y','-v','error']+a,check=True)
def title(path,text): Path(path).write_text(text)
# C revision: raise luminance/saturation, keep structure/audio
ff(['-i',str(E7/'E07_C_methodology_plus_dna_6s.mp4'),'-vf','eq=brightness=0.055:contrast=1.04:saturation=1.15,fade=t=in:st=0:d=0.2,fade=t=out:st=5.6:d=0.4','-af','volume=12dB,afade=t=in:st=0:d=0.4,afade=t=out:st=5.4:d=0.6','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(D/'E08_C2_revised_brighter_6s.mp4')])
# B1 Douyin transfer: E02 Douyin first 12s + new top-left hook overlay
title('/tmp/e8_title_1.txt','雨林 SUP · 先看体验，再看滤镜。'); title('/tmp/e8_title_2.txt','第一次去雨林桨板，先问清 6 件事。')
ff(['-i',str(E2/'MAICUT_EXPERIMENT-02_DOUYIN_1080x1920_33.8s.mp4'),'-t','12','-vf',f"drawtext=fontfile={font}:textfile=/tmp/e8_title_1.txt:fontsize=46:fontcolor=white:borderw=2:bordercolor=black:box=1:boxcolor=black@0.32:boxborderw=10:x=40:y=75",'-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(D/'E08_B1_SUP_Douyin_transfer_12s.mp4')])
ff(['-i',str(E2/'MAICUT_EXPERIMENT-02_XIAOHONGSHU_1080x1440_61.8s.mp4'),'-t','15','-vf',f"drawtext=fontfile={font}:textfile=/tmp/e8_title_2.txt:fontsize=42:fontcolor=white:borderw=2:bordercolor=black:box=1:boxcolor=black@0.32:boxborderw=10:x=40:y=75",'-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(D/'E08_B1_SUP_XHS_transfer_15s.mp4')])
# B2 space transfer: E06 S2 PRO (E05 space material) with new editorial line
title('/tmp/e8_title_3.txt','把灯放对地方，空间才开始说话。')
ff(['-i',str(E6/'E06_S2_PRO_SpaceUnhurried_3p5s.mp4'),'-vf',f"drawtext=fontfile={font}:textfile=/tmp/e8_title_3.txt:fontsize=34:fontcolor=white:borderw=2:bordercolor=black:box=1:boxcolor=black@0.32:boxborderw=10:x=60:y=930:enable='between(t,0,3.1)'",'-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(D/'E08_B2_Space_transfer_3p5s.mp4')])
# brightness objective for E07 C vs C2
def mean_bright(p):
 b=subprocess.check_output([FF,'-v','error','-i',p,'-vf','fps=2,scale=32:32,format=rgb24','-f','rawvideo','-']); a=np.frombuffer(b,dtype=np.uint8).reshape(-1,32,32,3).mean(axis=(1,2,3)); return round(float(a.mean()),3)
res={}
for nm,p in [('E07_C',E7/'E07_C_methodology_plus_dna_6s.mp4'),('E08_C2',D/'E08_C2_revised_brighter_6s.mp4'),('E07_A',E7/'E07_A_general_method_6s.mp4'),('E07_B',E7/'E07_B_viral_methodology_6s.mp4')]: res[nm]={'mean_brightness_0_255':mean_bright(p),'file':str(p)}
(R/'qa'/'E08_critic_revision.json').write_text(json.dumps(res,ensure_ascii=False,indent=2)); print(json.dumps(res,indent=2))
