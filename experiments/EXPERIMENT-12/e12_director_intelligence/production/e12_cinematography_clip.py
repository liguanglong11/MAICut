import subprocess, json, time, os
from pathlib import Path
from PIL import Image
import torch
from transformers import CLIPModel, CLIPProcessor
R=Path(__file__).resolve().parent.parent
FF='/Users/wang/.local/bin/ffmpeg'
root='/Users/wang/projects/maicut/'
vids={
 'e04_25s': (root+'experiments/EXPERIMENT-04/e4a_execution/deliverables/LUMA_E4A_25s_16x9_1920x1080_30fps.mp4',[0,3.8,7.9,12.8,18.0,20.7,25.0]),
 'e04_15s': (root+'experiments/EXPERIMENT-04/e4a_execution/deliverables/LUMA_E4A_15s_9x16_1080x1920_30fps.mp4',[0,2.8,6.4,9.4,12.6,15.0]),
 'e06_s1': (root+'experiments/EXPERIMENT-06/e6_professional_creative/deliverables/E06_S1_PRO_QuietFocus_6s.mp4',[0,1.5,2.7917,4.0,6.0]),
}
labels={
 'shot_size': ['extreme close-up','close-up','medium shot','wide shot','extreme wide shot'],
 'purpose': ['showing the whole product','showing a product detail','showing the product in use','establishing the atmosphere','showing a logo or call to action'],
 'lighting': ['soft bright light','dark dramatic light','warm light','cool light','strong backlight'],
 'composition': ['centered composition','left third composition','right third composition','negative space composition','leading lines composition'],
}
ref_size={
 'e04_25s':['close-up','medium shot','wide shot','medium shot','medium shot','wide shot'],
 'e04_15s':['close-up','medium shot','medium shot','close-up','wide shot'],
 'e06_s1':['wide shot','close-up','close-up','wide shot'],
}
ref_purpose={
 'e04_25s':['showing the whole product','showing the whole product','showing the whole product','showing the whole product','showing the whole product','showing a logo or call to action'],
 'e04_15s':['showing the whole product','showing the whole product','showing the whole product','showing a product detail','showing a logo or call to action'],
 'e06_s1':['showing the whole product','showing a product detail','showing a product detail','showing a logo or call to action'],
}
def frame_at(src,t,out):
 subprocess.run([FF,'-y','-v','error','-ss',str(t),'-i',src,'-frames:v','1','-vf','scale=1024:-1',str(out)],check=True)
def softmax(x): import numpy as np; e=np.exp(x-x.max()); return e/e.sum()
model=CLIPModel.from_pretrained('/tmp/e11_models/clip'); proc=CLIPProcessor.from_pretrained('/tmp/e11_models/clip')
out={'model':'openai/clip-vit-base-patch32','prompt':'zero-shot English label prompts; authoring-record references, not independent human labels','videos':{}}
fr=R/'evidence/vision_frames'; fr.mkdir(parents=True,exist_ok=True)
for vid,(path,bounds) in vids.items():
 shots=[]
 for i in range(len(bounds)-1):
  t=(bounds[i]+bounds[i+1])/2; f=fr/f'{vid}_shot{i+1}.jpg'; frame_at(path,t,f)
  im=Image.open(f).convert('RGB'); rec={'shot':i+1,'t_mid':round(t,2),'t0':bounds[i],'t1':bounds[i+1],'labels':{}}
  for dim,cands in labels.items():
   inp=proc(text=[f'a photograph of {c}' if dim in ('shot_size',) else c for c in cands],images=im,return_tensors='pt',padding=True)
   with torch.no_grad(): pr=softmax(model(**inp).logits_per_image[0].numpy())
   order=pr.argsort()[::-1][:3]; rec['labels'][dim]={'top':cands[order[0]],'p':round(float(pr[order[0]]),3),'top3':[{'label':cands[k],'p':round(float(pr[k]),3)} for k in order]}
  if vid in ref_size: rec['ref_shot_size']=ref_size[vid][i]; rec['ref_purpose']=ref_purpose[vid][i]
  rec['shot_size_correct']=rec['labels']['shot_size']['top']==rec.get('ref_shot_size'); rec['purpose_correct']=rec['labels']['purpose']['top']==rec.get('ref_purpose')
  shots.append(rec)
 out['videos'][vid]={'path':path,'bounds':bounds,'shots':shots}
 # summary
 out['videos'][vid]['size_acc']=round(sum(1 for s in shots if s.get('shot_size_correct'))/len(shots),3)
 out['videos'][vid]['purpose_acc']=round(sum(1 for s in shots if s.get('purpose_correct'))/len(shots),3)
 print(vid,'size_acc',out['videos'][vid]['size_acc'],'purpose_acc',out['videos'][vid]['purpose_acc'],flush=True)
 for s in shots: print(' ',s['shot'],s['labels']['shot_size']['top'],s['labels']['shot_size']['p'],'|',s['labels']['purpose']['top'],s['labels']['purpose']['p'],'|',s['labels']['lighting']['top'],s['labels']['lighting']['p'])
# totals
allshots=[s for v in out['videos'].values() for s in v['shots']]
out['summary']={'n_shots':len(allshots),'shot_size_accuracy':round(sum(s['shot_size_correct'] for s in allshots)/len(allshots),3),'purpose_accuracy':round(sum(s['purpose_correct'] for s in allshots)/len(allshots),3),'note':'reference labels are authoring records; not independent human annotation'}
(R/'qa/E12_cinematography_clip.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)); print(out['summary'])
