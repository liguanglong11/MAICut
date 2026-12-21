#!/usr/bin/env python3
import json, itertools, statistics, sys
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
import e10_detectors as D
R=Path(__file__).resolve().parent.parent; man=json.load(open(R/'qa/E10_synthetic_manifest.json'))
F={m['id']:(D.feats(m['path']),m) for m in man}
dev=[m['id'] for m in man][:6]; test=[m['id'] for m in man][6:]
def run(cfg,vid):
    f,m=F[vid]; k,minagree,veto,mv=cfg['k'],cfg['minagree'],cfg['veto'],cfg['motion_veto']
    per={n:D.peaks(f['t'],f[n],k)[0] for n in ['rgb','hsv','hist','ssim']}
    ecut=np.percentile(f['edge'],75); elow=f['edge'][f['edge']<=ecut]; e_med=np.median(elow); e_mad=np.median(np.abs(elow-e_med))+1e-9; e_thr=e_med+cfg['edge_k']*1.4826*e_mad
    sh_hi=np.percentile(f['shift'],95)
    cands=sorted(set(round(x,2) for n in per for x in per[n])); merged=[]
    for c in cands:
        grp=sorted(set(n for n in per if any(abs(x-c)<=0.3 for x in per[n])))
        if merged and c-merged[-1][0]<=0.3: merged[-1]=(merged[-1][0],sorted(set(merged[-1][1]+grp)))
        else: merged.append((c,grp))
    out=[]
    for c,grp in merged:
        if len(grp)<minagree: continue
        i=min(max(int(round(c*D.FPS))-1,0),len(f['edge'])-1); ewin=f['edge'][max(0,i-1):i+2].min()
        if veto and ewin<e_thr*cfg['edge_mult'] and 'hist' not in grp: continue
        if mv and f['shift'][i]>=sh_hi and ewin<e_thr: continue
        out.append(c)
    return out
def agg(cfg,ids):
    rs=[D.score(F[v][1]['boundaries'],run(cfg,v)) for v in ids]
    return {'F1':round(statistics.mean(x['F1'] for x in rs),3),'P':round(statistics.mean(x['P'] for x in rs),3),'R':round(statistics.mean(x['R'] for x in rs),3),'FP':sum(x['fp'] for x in rs),'miss':sum(x['gt']-x['tp'] for x in rs)}
grid=[{'k':k,'minagree':ma,'veto':v,'edge_k':ek,'edge_mult':em,'motion_veto':mv}
      for k in (3,4,5,6,8) for ma in (1,2,3) for v in (True,) for ek in (0.5,1.0) for em in (0.5,1.0) for mv in (False,True)]
res=[]
for cfg in grid:
    a=agg(cfg,dev); res.append({'cfg':cfg,'dev':a})
res.sort(key=lambda r:(-r['dev']['F1'],r['dev']['FP']))
print('TOP dev configs:')
for r in res[:8]: print(r['cfg'],r['dev'])
best=res[0]['cfg']; print('FROZEN',best)
testres=agg(best,test); devres=agg(best,dev); print('dev',devres,'test',testres)
# per transition type recall on all synthetic with frozen config
bytype={}
for vid,(f,m) in F.items():
    det=run(best,vid); hits,_=D.match(m['boundaries'],det)
    got={id(g) for g,_ in hits}
    for g in m['boundaries']:
        bytype.setdefault(g['type'],{'gt':0,'hit':0})['gt']+=1
        if any(g is h for h,_ in hits): bytype[g['type']]['hit']+=1
print('per-type recall',{k:f"{v['hit']}/{v['gt']}" for k,v in bytype.items()})
traps={}
for vid,(f,m) in F.items():
    det=run(best,vid); _,fp=D.match(m['boundaries'],det)
    has_trap=any('trap' in str(m) for _ in [0]) or ('fastmotion' in json.dumps(m) or 'freeze' in json.dumps(m))
    traps[vid]={'fp':len(fp),'fp_times':[round(x,2) for x in fp]}
(R/'qa/E10_fusion_tuning.json').write_text(json.dumps({'grid_size':len(grid),'top_dev':res[:8],'frozen_cfg':best,'dev':devres,'test':testres,'per_type_recall':{k:f"{v['hit']}/{v['gt']}" for k,v in bytype.items()},'per_video_fp':traps},ensure_ascii=False,indent=2))
