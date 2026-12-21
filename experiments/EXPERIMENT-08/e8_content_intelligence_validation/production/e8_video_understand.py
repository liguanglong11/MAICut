#!/usr/bin/env python3
import subprocess, numpy as np, json, re, os
from pathlib import Path
from PIL import Image
R=Path(__file__).resolve().parent.parent; E=R/'evidence'; E.mkdir(exist_ok=True); FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
V=[('e02_douyin','/Users/wang/projects/maicut/experiments/EXPERIMENT-02/DELIVERABLES/MAICUT_EXPERIMENT-02_DOUYIN_1080x1920_33.8s.mp4',[2.6667,7.5,11.0,15.4,19.7333,23.7667,26.6333,30.9333])]
def probe(p):
 j=json.loads(subprocess.check_output([FP,'-v','error','-show_streams','-show_format','-of','json',p],text=True)); v=[s for s in j['streams'] if s['codec_type']=='video'][0]; return {'duration_s':float(j['format']['duration']),'w':v['width'],'h':v['height'],'fps':v['r_frame_rate']}
def loud(p):
 s=subprocess.run([FF,'-hide_banner','-nostats','-i',p,'-filter_complex','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
 m=re.findall(r'I:\s+(-?[0-9.]+) LUFS',s); pk=re.findall(r'Peak:\s+(-?[0-9.]+) dBFS',s)
 return {'integrated_lufs':float(m[-1]) if m else None,'peak_dbfs':float(pk[-1]) if pk else None}
out={}
for name,p,truth in V:
 pr=probe(p); b=subprocess.check_output([FF,'-v','error','-i',p,'-vf','fps=6,scale=64:64,format=gray','-f','rawvideo','-']); a=np.frombuffer(b,dtype=np.uint8).reshape(-1,64*64).astype(np.float32); d=np.abs((a[1:]-a[:-1])/255).mean(1)/1.0
 times=(np.arange(len(d))+1)/6.0
 # local maxima in +/- 0.4 sec (2 frames); min separation .8s
 cand=[]
 for i in range(len(d)):
  if d[i] < .075: continue
  lo=max(0,i-2); hi=min(len(d),i+3)
  if d[i]>=d[lo:hi].max() and (not cand or times[i]-cand[-1][0]>.8): cand.append((float(times[i]),float(d[i])))
 hits=[]; missed=[]
 for t in truth:
  m=[c for c in cand if abs(c[0]-t)<=.7]; (hits if m else missed).append(t)
 false=[c for c in cand if all(abs(c[0]-t)>.7 for t in truth)]
 # representative keyframes at detected segment midpoints, with first 0/end
 segs=[0]+[c[0] for c in cand]+[pr['duration_s']]; kf=[]
 kd=R/'evidence/keyframes'; kd.mkdir(exist_ok=True)
 for i in range(len(segs)-1):
  t=(segs[i]+segs[i+1])/2; f=kd/f'{name}_{i+1:02d}_{t:.2f}s.jpg'; subprocess.run([FF,'-y','-v','error','-ss',str(t),'-i',p,'-frames:v','1','-vf','scale=320:-1',str(f)],check=True); kf.append({'time_s':round(t,2),'path':str(f.relative_to(R))})
 # color at 1fps (rough)
 bb=subprocess.check_output([FF,'-v','error','-i',p,'-vf','fps=1,scale=32:32','-f','rawvideo','-pix_fmt','rgb24','-']); rgb=np.frombuffer(bb,dtype=np.uint8).reshape(-1,32,32,3).astype(np.float32)/255.0; bright=rgb.mean(axis=(1,2,3)); sat=(rgb.max(3)-rgb.min(3)).mean(axis=(1,2))
 out[name]={'path':p,'probe':pr,'truth_cuts':truth,'detected_cuts':[c[0] for c in cand],'detector':'6fps 64x64 grayscale mean abs frame diff, threshold .075, ±2-frame local maxima, 0.8s NMS','detected_scores':[c[1] for c in cand],'hits':hits,'missed':missed,'false':false,'recall':len(hits)/len(truth),'precision':len(hits)/max(1,len(hits)+len(false)),'keyframes':kf,'color_mean_brightness_0_1':round(float(bright.mean()),3),'color_mean_saturation_0_1':round(float(sat.mean()),3),'loudness':loud(p)}
 Path(R/'qa'/'E08_video_understanding.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)); print(json.dumps({k:{kk:v.get(kk) for kk in ['probe','detected_cuts','hits','missed','false','recall','precision','color_mean_brightness_0_1','color_mean_saturation_0_1','loudness']} for k,v in out.items()},ensure_ascii=False,indent=2))
