#!/usr/bin/env python3
"""Calibrate the camera-motion estimator on clips with KNOWN motion (generated from a still image)."""
import sys, json, subprocess
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
import e10_intel_record as M
R=Path(__file__).resolve().parent.parent; FF='/Users/wang/.local/bin/ffmpeg'
src='/Users/wang/projects/maicut/experiments/EXPERIMENT-06/e6_professional_creative/evidence/baseline/BASE_B_hero.png'
out=R/'evidence'/'motion_cal'; out.mkdir(parents=True,exist_ok=True)
cases={'static':"scale=1280:720",'pan_right':"scale=1600:900,crop=1280:720:x='(iw-1280)*t/4':y='(ih-720)/2'",'zoom_in':"zoompan=z='1+0.15*on/96':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1280x720:fps=24"}
res={}
for name,vf in cases.items():
    p=out/f'{name}.mp4'
    subprocess.run([FF,'-y','-v','error','-loop','1','-t','4','-i',src,'-vf',vf+',fps=24','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p',str(p)],check=True)
    g=M.gray_frames(p); m=M.motion_for_range(g,0,len(g)-1)
    res[name]={'expected':{'static':'static','pan_right':'pan (positive tx)','zoom_in':'zoom_in'}[name],'measured':m}
    print(name,m)
(R/'qa/E10_motion_calibration.json').write_text(json.dumps(res,ensure_ascii=False,indent=2))
