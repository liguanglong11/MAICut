#!/usr/bin/env python3
"""R9 propose-and-verify: candidates from 4 feature routes (high recall) verified by R8 persistent-change ratio.
Rejected candidates are kept as conflicts with reduced confidence instead of being silently dropped.
Tuned on dev (syn01-06) only; test (syn07-12) and E09 real labels are frozen validation.
"""
import sys, json, statistics
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
import e10_detectors as D, e10_route8 as R8
R=Path(__file__).resolve().parent.parent
def propose(f,k,minagree):
    per={n:D.peaks(f['t'],f[n],k)[0] for n in ['rgb','hsv','hist','ssim']}
    cands=sorted(set(round(x,2) for n in per for x in per[n])); merged=[]
    for c in cands:
        grp=sorted(set(n for n in per if any(abs(x-c)<=0.3 for x in per[n])))
        if merged and c-merged[-1][0]<=0.3: merged[-1]=(merged[-1][0],sorted(set(merged[-1][1]+grp)))
        else: merged.append((c,grp))
    return [(c,g) for c,g in merged if len(g)>=minagree]
def verify(f,cands,r_thr):
    r=R8.ratio_series(f['frames']); accepted=[]; conflicts=[]
    for c,grp in cands:
        i=min(max(int(round(c*D.FPS))-1,0),len(r)-1)
        win=r[max(0,i-1):i+2].max(); conf=min(1.0,win/ (r_thr*2))
        rec={'t':round(c,3),'routes':grp,'ratio':round(float(win),3),'confidence':round(float(conf),3)}
        (accepted if win>=r_thr else conflicts).append(rec)
    return accepted,conflicts
def run(f,cfg):
    c=propose(f,cfg['k'],cfg['minagree']); a,cf=verify(f,c,cfg['r_thr']); return [x['t'] for x in a],cf
if __name__=='__main__':
    man=json.load(open(R/'qa/E10_synthetic_manifest.json'))
    data={}
    for m in man:
        f=D.feats(m['path']); f['frames']=D.load(m['path']); data[m['id']]=(f,m)
    dev=[m['id'] for m in man][:6]; test=[m['id'] for m in man][6:]
    grid=[{'k':k,'minagree':ma,'r_thr':rt} for k in (4,6,8) for ma in (1,2) for rt in (1.2,1.5,2.0,3.0)]
    res=[]
    for cfg in grid:
        out={}
        for split,ids in (('dev',dev),('test',test)):
            rs=[D.score(data[v][1]['boundaries'],run(data[v][0],cfg)[0]) for v in ids]
            out[split]={'F1':round(statistics.mean(x['F1'] for x in rs),3),'P':round(statistics.mean(x['P'] for x in rs),3),'R':round(statistics.mean(x['R'] for x in rs),3),'FP':sum(x['fp'] for x in rs),'miss':sum(x['gt']-x['tp'] for x in rs)}
        res.append({'cfg':cfg,**out})
    res.sort(key=lambda r:(-r['dev']['F1'],r['dev']['FP']))
    for r in res[:6]: print(r)
    best=res[0]['cfg']; print('FROZEN',best)
    bytype={}; conflicts_total=0; per_video={}
    for vid,(f,m) in data.items():
        det,conf=run(f,best); hits,_=D.match(m['boundaries'],det); conflicts_total+=len(conf)
        got={id(g) for g,_ in hits}
        for g in m['boundaries']:
            bytype.setdefault(g['type'],{'gt':0,'hit':0})['gt']+=1
            if id(g) in got: bytype[g['type']]['hit']+=1
        sc=D.score(m['boundaries'],det); per_video[vid]={'split':'dev' if vid in dev else 'test','F1':sc['F1'],'P':sc['P'],'R':sc['R'],'fp':sc['fp'],'conflicts':len(conf)}
    print('per-type recall',{k:f"{v['hit']}/{v['gt']}" for k,v in bytype.items()},'conflicts kept',conflicts_total)
    (R/'qa/E10_fusion2_results.json').write_text(json.dumps({'grid':res,'frozen':best,'per_type_recall':{k:f"{v['hit']}/{v['gt']}" for k,v in bytype.items()},'conflicts_kept':conflicts_total,'per_video':per_video},ensure_ascii=False,indent=2))
