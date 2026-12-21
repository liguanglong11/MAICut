#!/usr/bin/env python3
"""Director-Critic loop on a REAL detection defect.
Problem: R8 over-segments e06_s4_pro_5s (authored 3 segments, detected 6).
Diagnosis: short spurious boundaries produced by eased turntable / frame-blended motion.
Fix: post-process with a minimum-gap merge (boundaries closer than min_gap are merged, lower confidence kept).
Tuned on synthetic dev only; evaluated on synthetic test and on E09 real labels (never tuned there).
"""
import sys, json, statistics
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
import e10_detectors as D, e10_route8 as R8
R=Path(__file__).resolve().parent.parent
def merge_gap(shots,min_gap):
    if not shots: return [],[]
    keep=[shots[0]]; dropped=[]
    for s in shots[1:]:
        if s-keep[-1]<min_gap: dropped.append(s)
        else: keep.append(s)
    return keep,dropped
def r8_with_gap(f,min_gap):
    det,_=R8.detect_r8(f,6,min_ratio=1.5); return merge_gap(det,min_gap)
if __name__=='__main__':
    man=json.load(open(R/'qa/E10_synthetic_manifest.json'))
    syn={m['id']:(D.feats(m['path']) if False else None,m) for m in man}
    data={}
    for m in man:
        f=D.feats(m['path']); f['frames']=D.load(m['path']); data[m['id']]=(f,m)
    dev=[m['id'] for m in man][:6]; test=[m['id'] for m in man][6:]
    E9=json.load(open('/Users/wang/projects/maicut/experiments/EXPERIMENT-09/e9_content_intelligence_benchmark/qa/E09_corpus.json'))['videos']
    real={v['id']:(v,[{'t':t,'type':'hard','D':0.0} for t in v['label_metrics']['truth']]) for v in E9 if v['label_metrics']}
    real_f={}
    for vid,(v,gt) in real.items():
        f=D.feats(v['path']); f['frames']=D.load(v['path']); real_f[vid]=f
    grid=[0.0,0.4,0.6,0.8,1.0]
    rows=[]
    for g in grid:
        d=[D.score(data[v][1]['boundaries'],r8_with_gap(data[v][0],g)[0]) for v in dev]
        t=[D.score(data[v][1]['boundaries'],r8_with_gap(data[v][0],g)[0]) for v in test]
        rr=[D.score(real[vid][1],r8_with_gap(real_f[vid],g)[0],tol_hard=0.7) for vid in real]
        rows.append({'min_gap':g,'dev_F1':round(statistics.mean(x['F1'] for x in d),3),'dev_FP':sum(x['fp'] for x in d),
                     'test_F1':round(statistics.mean(x['F1'] for x in t),3),'test_FP':sum(x['fp'] for x in t),
                     'e09_real_F1':round(statistics.mean(x['F1'] for x in rr),3),'e09_real_FP':sum(x['fp'] for x in rr),'e09_real_miss':sum(x['gt']-x['tp'] for x in rr)})
        print(rows[-1],flush=True)
    best=max(rows,key=lambda r:(r['dev_F1'],-r['dev_FP']))
    print('FROZEN min_gap (chosen on synthetic dev):',best['min_gap'])
    # the original problem video
    v=[x for x in E9 if x['id']=='e06_s4_pro_5s'][0]
    f=D.feats(v['path']); f['frames']=D.load(v['path'])
    before,_=R8.detect_r8(f,6,min_ratio=1.5); after,dropped=r8_with_gap(f,best['min_gap'])
    print('e06_s4 before',[round(x,2) for x in before],'after',[round(x,2) for x in after],'dropped',[round(x,2) for x in dropped],'authored',v['label_metrics']['truth'])
    out={'problem':'R8 over-segments e06_s4_pro_5s: authored internal boundaries 2 (3 segments), detected 6','diagnosis':'eased turntable + frame blending produce short-lived appearance changes that pass the persistent-change ratio','fix':'merge boundaries closer than min_gap (kept as lower-confidence candidates, not silently deleted)','grid':rows,'frozen_min_gap':best['min_gap'],
         'case_video':{'id':'e06_s4_pro_5s','authored_boundaries':v['label_metrics']['truth'],'detected_before':[round(x,2) for x in before],'detected_after':[round(x,2) for x in after],'dropped_as_low_confidence':[round(x,2) for x in dropped]},
         'unchanged_conditions':['R8 parameters (k=6,min_ratio=1.5)','feature extraction','ground truth labels','tolerance'],
         'side_effects':'a real fast-cut sequence with cuts closer than min_gap will lose boundaries (see e09_real_miss / test_FP columns)'}
    (R/'qa/E10_critic_loop.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
