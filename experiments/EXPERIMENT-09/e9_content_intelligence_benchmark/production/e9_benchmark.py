#!/usr/bin/env python3
import subprocess,json,re,hashlib,math
from pathlib import Path
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parent.parent
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
root='/Users/wang/projects/maicut'
P='experiments/'
def add(name,path,category,family,rights,dev=False):
 return {'id':name,'path':root+'/'+path,'category':category,'family':family,'rights':rights,'split':'dev' if dev else 'test'}
S=[]
for i,s in enumerate(['7691712145872283259','7693232955136675072','7698569559465433250','7700199502904413478','7705437558050769321','7706091306736536842','7707414406179622331','7708778461191883170','7714342078620439616'],1):
 S.append(add(f'e03_real_douyin_{i:02d}',P+f'EXPERIMENT-03/research/videos/douyin_{s}.mp4','real_douyin_thirdparty','e03_third_party','public third-party reference; local only, not ours, no redistribution'))
S += [
 add('e01_sup_30s',P+'EXPERIMENT-01/DELIVERABLES/MAICUT_EXPERIMENT-01_RAINFOREST_SUP_30s_1080x1920.mp4','lifestyle_experience','sup_family','own experiment; Pexels illustrative footage (not on-site)'),
 add('e02_douyin_33p8',P+'EXPERIMENT-02/DELIVERABLES/MAICUT_EXPERIMENT-02_DOUYIN_1080x1920_33.8s.mp4','lifestyle_douyin','sup_family','own experiment; illustrative Pexels not on-site',True),
 add('e02_xhs_61p8',P+'EXPERIMENT-02/DELIVERABLES/MAICUT_EXPERIMENT-02_XIAOHONGSHU_1080x1440_61.8s.mp4','lifestyle_xhs','sup_family','own experiment; illustrative Pexels not on-site'),
 add('e04_luma_25s',P+'EXPERIMENT-04/e4a_execution/deliverables/LUMA_E4A_25s_16x9_1920x1080_30fps.mp4','product_ad','luma_family','own experiment, LUMA fictional'),
 add('e04_luma_15s',P+'EXPERIMENT-04/e4a_execution/deliverables/LUMA_E4A_15s_9x16_1080x1920_30fps.mp4','product_ad','luma_family','own experiment, LUMA fictional'),
 add('e04_geom_44s',P+'EXPERIMENT-04/e4a_geometry_lock/deliverables/LUMA_E4A_GeometryLock_Evidence_44s_1920x1080_30fps.mp4','brand_documentary','luma_family','own experiment'),
 add('e04_vislab_40s',P+'EXPERIMENT-04/e4a_visual_lab/deliverables/LUMA_E4A_VisualTechnologyLab_40s_1920x1080_30fps.mp4','brand_documentary','luma_family','own experiment'),
 add('e04_struct_41s',P+'EXPERIMENT-04/e4a_structural_reality/deliverables/LUMA_E4A_StructureConstrainedRealism_41s_1920x1080_30fps.mp4','brand_documentary','luma_family','own experiment'),
 add('e05_reel_14p7',P+'EXPERIMENT-05/e5a_ai_env_video_automation/deliverables/EXPERIMENT-05_four_scene_reel_approx12s.mp4','mixed_reel','luma_family','own experiment; E05 assets'),
 add('e05_s1_3s',P+'EXPERIMENT-05/e5a_ai_env_video_automation/deliverables/scene1_product_ad_3s.mp4','product_ad','luma_family','own experiment'),
 add('e05_s2_space_2p5',P+'EXPERIMENT-05/e5a_ai_env_video_automation/deliverables/scene2_commercial_space_2p5s.mp4','commercial_space','luma_family','own experiment'),
 add('e06_s1_pro_6s',P+'EXPERIMENT-06/e6_professional_creative/deliverables/E06_S1_PRO_QuietFocus_6s.mp4','product_ad_pro','luma_family','own experiment'),
 add('e06_s2_pro_3p5',P+'EXPERIMENT-06/e6_professional_creative/deliverables/E06_S2_PRO_SpaceUnhurried_3p5s.mp4','commercial_space_pro','luma_family','own experiment'),
 add('e06_s3_pro_2p5',P+'EXPERIMENT-06/e6_professional_creative/deliverables/E06_S3_PRO_RoomSlow_2p5s.mp4','home_lifestyle_pro','luma_family','own experiment'),
 add('e06_s4_pro_5s',P+'EXPERIMENT-06/e6_professional_creative/deliverables/E06_S4_PRO_DynamicBalance_5s.mp4','dynamic_product_pro','luma_family','own experiment'),
 add('e06_comp_19s',P+'EXPERIMENT-06/e6_professional_creative/deliverables/E06_COMPREHENSIVE_QuietLight_18s.mp4','mixed_reel','luma_family','own experiment'),
 add('e07_b_method_6s',P+'EXPERIMENT-07/e7_content_intelligence/deliverables/E07_B_viral_methodology_6s.mp4','method_product_ad','luma_family','own experiment'),
]
labels={
'e02_xhs_61p8':[4.2,11.8667,19.1667,31.0667,38.5,46.9333,56.7333],
'e04_luma_25s':[3.8,7.9,12.8,18.0,20.7],
'e04_luma_15s':[2.8,6.4,9.4,12.6],
'e06_s1_pro_6s':[1.5,2.7917,4.0],
'e06_s2_pro_3p5':[2.0],
'e06_s3_pro_2p5':[1.0],
'e06_s4_pro_5s':[0.9167,3.625],
'e07_b_method_6s':[0.9167,1.9167,2.8333,3.75,4.5417,5.3333],
}
def probe(p):
 j=json.loads(subprocess.check_output([FP,'-v','error','-show_streams','-show_format','-of','json',p],text=True)); v=[s for s in j['streams'] if s['codec_type']=='video'][0]; au=[s for s in j['streams'] if s['codec_type']=='audio']
 return {'duration_s':round(float(j['format']['duration']),3),'w':v['width'],'h':v['height'],'fps':v['r_frame_rate'],'has_audio':bool(au),'video_codec':v['codec_name']}
def loud(p):
 s=subprocess.run([FF,'-hide_banner','-nostats','-i',p,'-filter_complex','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
 m=re.findall(r'I:\s+(-?[0-9.]+) LUFS',s); pk=re.findall(r'Peak:\s+(-?[0-9.]+) dBFS',s)
 return (float(m[-1]) if m else None,float(pk[-1]) if pk else None)
def analyze(v):
 p=v['path']; pr=probe(p); b=subprocess.check_output([FF,'-v','error','-i',p,'-vf','fps=6,scale=64:64,format=gray','-f','rawvideo','-']); a=np.frombuffer(b,dtype=np.uint8).reshape(-1,64*64).astype(np.float32); d=np.abs((a[1:]-a[:-1])/255).mean(1); times=(np.arange(len(d))+1)/6.0; cand=[]
 for i in range(len(d)):
  if d[i] < .075: continue
  lo=max(0,i-2); hi=min(len(d),i+3)
  if d[i]>=d[lo:hi].max() and (not cand or times[i]-cand[-1]>.8): cand.append(round(float(times[i]),3))
 # color from 1fps 32x32
 bb=subprocess.check_output([FF,'-v','error','-i',p,'-vf','fps=1,scale=32:32','-f','rawvideo','-pix_fmt','rgb24','-']); rgb=np.frombuffer(bb,dtype=np.uint8).reshape(-1,32,32,3).astype(np.float32)/255.; br=float(rgb.mean()); sat=float((rgb.max(3)-rgb.min(3)).mean());
 lu,peak=loud(p) if pr['has_audio'] else (None,None)
 truth=labels.get(v['id']); met=None
 if truth:
  hits=0; used=set()
  for t in truth:
   for i,c in enumerate(cand):
    if i not in used and abs(c-t)<=.7: used.add(i); hits+=1; break
  recall=hits/len(truth); precision=hits/max(1,len(cand)); f1=2*precision*recall/(precision+recall) if precision+recall else 0; met={'truth':truth,'hits':hits,'recall':round(recall,3),'precision':round(precision,3),'f1':round(f1,3)}
 return {**v,**pr,'sha256':hashlib.sha256(open(p,'rb').read()).hexdigest(),'detected_cuts':cand,'cut_count':len(cand),'cut_score_threshold':.075,'brightness_0_1':round(br,3),'saturation_0_1':round(sat,3),'integrated_lufs':lu,'peak_dbfs':peak,'label_metrics':met,'label_source':'existing timeline/authoring record (not independent human annotation)' if truth else None}
out=[]
for v in S:
 try: out.append(analyze(v)); print('ok',v['id'],len(out),flush=True)
 except Exception as e: print('FAIL',v['id'],e,flush=True)
(R/'qa').mkdir(exist_ok=True); (R/'qa/E09_corpus.json').write_text(json.dumps({'count':len(out),'dev_ids':[v['id'] for v in out if v['split']=='dev'],'test_ids':[v['id'] for v in out if v['split']=='test'],'note':'25 distinct files but families are not fully independent: 9 E03 third-party, E01/E02 share SUP stock, E04-E07 share LUMA product; not cross-industry representative.','videos':out},ensure_ascii=False,indent=2))
print('DONE',len(out))
