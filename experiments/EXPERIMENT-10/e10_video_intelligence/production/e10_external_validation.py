#!/usr/bin/env python3
"""External validation on E09's 8 real labelled videos with FROZEN parameters (no tuning here)."""
import sys, json, statistics
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
import e10_detectors as D, e10_route8 as R8, e10_fusion2 as F2
R=Path(__file__).resolve().parent.parent
E9=Path('/Users/wang/projects/maicut/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_corpus.json')
man=json.load(open(R/'qa/E10_synthetic_manifest.json')); frozen=json.load(open(R/'qa/E10_fusion2_results.json'))['frozen']
def e09_baseline(p):
    import subprocess
    b=subprocess.check_output([D.FF,'-v','error','-i',p,'-vf','fps=6,scale=64:64,format=gray','-f','rawvideo','-']); a=np.frombuffer(b,dtype=np.uint8).reshape(-1,64*64).astype(np.float32); d=np.abs((a[1:]-a[:-1])/255).mean(1); t=(np.arange(len(d))+1)/6.0; out=[]
    for i in range(len(d)):
        if d[i]<.075: continue
        lo=max(0,i-2);hi=min(len(d),i+3)
        if d[i]>=d[lo:hi].max() and (not out or t[i]-out[-1]>.8): out.append(float(t[i]))
    return out
rows=[]; corpus=json.load(open(E9))['videos']
for v in corpus:
    if not v['label_metrics']: continue
    gt=[{'t':t,'type':'hard','D':0.0} for t in v['label_metrics']['truth']]
    f=D.feats(v['path']); f['frames']=D.load(v['path'])
    r9,conf=F2.run(f,frozen); r8,_=R8.detect_r8(f,6,min_ratio=1.5); sc=D.scdet(v['path'],10); base=e09_baseline(v['path'])
    row={'id':v['id'],'category':v['category'],'duration_s':v['duration_s'],'gt':len(gt),'det':{'e09_baseline':len(base),'scdet10':len(sc),'r8_ratio':len(r8),'r9_propose_verify':len(r9),'conflicts_kept':len(conf)}}
    for tol in (0.7,0.35):
        row[f'tol{tol}']={k:D.score(gt,d,tol_hard=tol) for k,d in [('e09_baseline',base),('scdet10',sc),('r8_ratio',r8),('r9',r9)]}
    rows.append(row); print(row['id'],'gt',row['gt'],row['det'],'F1@0.7',{k:x['F1'] for k,x in row['tol0.7'].items()},'F1@0.35',{k:x['F1'] for k,x in row['tol0.35'].items()},flush=True)
summ={}
for tol in ('tol0.7','tol0.35'):
    summ[tol]={k:{'F1':round(statistics.mean(r[tol][k]['F1'] for r in rows),3),'P':round(statistics.mean(r[tol][k]['P'] for r in rows),3),'R':round(statistics.mean(r[tol][k]['R'] for r in rows),3),'FP':sum(r[tol][k]['fp'] for r in rows),'miss':sum(r[tol][k]['gt']-r[tol][k]['tp'] for r in rows)} for k in ['e09_baseline','scdet10','r8_ratio','r9']}
print('SUMMARY',json.dumps(summ,indent=1))
(R/'qa/E10_external_validation.json').write_text(json.dumps({'frozen_cfg':frozen,'note':'E09 real labels are authoring records, not independent human annotation; tolerance 0.7 = E09 convention, 0.35 = stricter','rows':rows,'summary':summ},ensure_ascii=False,indent=2))
