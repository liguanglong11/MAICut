#!/usr/bin/env python3
"""Synthetic shot-boundary benchmark with EXACT ground truth and transition types.
Sources are existing experiment clips (own/third-party already in repo); output small 640x360 24fps videos.
Transition types: hard, dissolve(D), fadeblack(D), flashwhite(D), plus in-shot traps: fastmotion, freeze, static.
"""
import subprocess, json, random
from pathlib import Path
R=Path(__file__).resolve().parent.parent; E=R/'evidence'/'synthetic'; E.mkdir(parents=True,exist_ok=True)
FF='/Users/wang/.local/bin/ffmpeg'; root='/Users/wang/projects/maicut/'
SRC=[
 root+'experiments/EXPERIMENT-02/production/douyin/shots/douyin_01.mp4',
 root+'experiments/EXPERIMENT-02/production/douyin/shots/douyin_03.mp4',
 root+'experiments/EXPERIMENT-02/production/douyin/shots/douyin_05.mp4',
 root+'experiments/EXPERIMENT-02/production/douyin/shots/douyin_07.mp4',
 root+'experiments/EXPERIMENT-02/production/douyin/shots/douyin_09.mp4',
 root+'experiments/EXPERIMENT-02/production/xiaohongshu/shots/xhs_02.mp4',
 root+'experiments/EXPERIMENT-02/production/xiaohongshu/shots/xhs_06.mp4',
 root+'experiments/EXPERIMENT-04/e4a_geometry_lock/production/segments/03_motion.mp4',
 root+'experiments/EXPERIMENT-04/e4a_geometry_lock/production/segments/08_lookdev.mp4',
 root+'experiments/EXPERIMENT-05/e5a_ai_env_video_automation/deliverables/scene4_dynamic_product_2s.mp4',
 root+'experiments/EXPERIMENT-06/e6_professional_creative/deliverables/E06_S4_PRO_DynamicBalance_5s.mp4',
 root+'experiments/EXPERIMENT-06/e6_professional_creative/deliverables/E06_S2_PRO_SpaceUnhurried_3p5s.mp4',
]
def run(a):
 p=subprocess.run([FF,'-y','-v','error']+a,capture_output=True,text=True)
 if p.returncode: raise RuntimeError(p.stderr[-800:])
def probe(p):
    return float(subprocess.check_output(['/Users/wang/.local/bin/ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)],text=True).strip())
def mkclip(src,dur,trap,tmp,idx):
 out=tmp/f'c{idx:02d}.mp4'
 if trap=='fastmotion': vf=f'setpts=PTS/3,scale=640:360,fps=24'  # speed x3 inside a shot -> false-positive trap
 elif trap=='freeze': vf=f'scale=640:360,fps=24,tpad=stop_mode=clone:stop_duration=2'
 else: vf='scale=640:360,fps=24'
 run(['-stream_loop','-1','-i',src,'-t',str(dur),'-vf',vf,'-an','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p',str(out)])
 return out
def build(name,plan,seed):
 random.seed(seed); tmp=E/'tmp'; tmp.mkdir(exist_ok=True)
 acc=0.0; cur=None; gt=[]; idx=0
 for step in plan:
  src=random.choice(SRC); dur=step['dur']; trap=step.get('trap'); tr=step.get('transition','hard'); D=step.get('D',0.5)
  clip=mkclip(src,dur,trap,tmp,idx); idx+=1
  if cur is None: cur=clip; acc=probe(clip); continue
  if tr=='hard':
   out=tmp/f's{idx:02d}.mp4'; run(['-i',str(cur),'-i',str(clip),'-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0[v]','-map','[v]','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p',str(out)])
   gt.append({'t':round(probe(cur),3),'type':'hard','D':0.0}); cur=out; acc=probe(out)
  else:
   # gradual transition of length D centred on the boundary
   off=probe(cur)-D/2
   if tr=='dissolve': x='fade'
   elif tr=='fadeblack': x='fadeblack'
   elif tr=='flashwhite': x='fadewhite'
   else: raise ValueError(tr)
   out=tmp/f's{idx:02d}.mp4'; run(['-i',str(cur),'-i',str(clip),'-filter_complex',f'[0:v][1:v]xfade=transition={x}:duration={D}:offset={off}[v]','-map','[v]','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p',str(out)])
   gt.append({'t':round(probe(cur),3),'type':tr,'D':D}); cur=out; acc=probe(out)
 final=E/f'{name}.mp4'; run(['-i',str(cur),'-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p',str(final)])
 meta={'id':name,'path':str(final),'duration_s':round(probe(final),3),'assembled_duration_s':round(acc,3),'boundaries':gt,'source':'synthetic assembly of existing experiment clips','note':'ground truth is exact by construction; gradual transitions are labelled with centre time and length D'}
 (E/f'{name}.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)); return meta
if __name__=='__main__':
 plans={
 'syn01':[{'dur':3.0},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'hard'}],
 'syn02':[{'dur':3.0},{'dur':3.0,'transition':'dissolve','D':0.8},{'dur':3.0,'transition':'dissolve','D':0.8},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'dissolve','D':0.8}],
 'syn03':[{'dur':3.0},{'dur':3.0,'transition':'fadeblack','D':1.0},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'fadeblack','D':1.0},{'dur':3.0,'transition':'hard'}],
 'syn04':[{'dur':3.0},{'dur':3.0,'transition':'flashwhite','D':0.4},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'flashwhite','D':0.4},{'dur':3.0,'transition':'hard'}],
 'syn05':[{'dur':4.0,'trap':'fastmotion'},{'dur':3.0,'transition':'hard'},{'dur':4.0,'trap':'fastmotion'},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'hard'}],
 'syn06':[{'dur':4.0,'trap':'freeze'},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'dissolve','D':0.6},{'dur':4.0,'trap':'fastmotion'},{'dur':3.0,'transition':'hard'}],
 'syn07':[{'dur':2.0},{'dur':2.0,'transition':'hard'},{'dur':2.0,'transition':'hard'},{'dur':2.0,'transition':'hard'},{'dur':2.0,'transition':'hard'},{'dur':2.0,'transition':'hard'},{'dur':2.0,'transition':'hard'}],
 'syn08':[{'dur':5.0},{'dur':2.5,'transition':'hard'},{'dur':5.0,'transition':'dissolve','D':1.0},{'dur':2.5,'transition':'hard'},{'dur':4.0,'trap':'fastmotion'}],
 'syn09':[{'dur':3.0},{'dur':3.0,'transition':'fadeblack','D':0.6},{'dur':3.0,'transition':'flashwhite','D':0.3},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'dissolve','D':0.5}],
 'syn10':[{'dur':6.0,'trap':'fastmotion'},{'dur':6.0,'transition':'hard'},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'dissolve','D':0.8}],
 'syn11':[{'dur':2.5},{'dur':2.5,'transition':'hard'},{'dur':2.5,'transition':'fadeblack','D':0.5},{'dur':2.5,'transition':'hard'},{'dur':2.5,'transition':'flashwhite','D':0.3},{'dur':2.5,'transition':'hard'}],
 'syn12':[{'dur':4.0,'trap':'freeze'},{'dur':4.0,'trap':'fastmotion'},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'hard'},{'dur':3.0,'transition':'dissolve','D':1.2}],
 }
 out=[]
 for i,(n,p) in enumerate(plans.items()):
  try: out.append(build(n,p,1000+i)); print('built',n,out[-1]['duration_s'],len(out[-1]['boundaries']),flush=True)
  except Exception as e: print('FAIL',n,str(e)[:200],flush=True)
 (R/'qa'/'E10_synthetic_manifest.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)); print('total',len(out))
