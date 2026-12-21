#!/usr/bin/env python3
"""Route R8: persistent-change ratio = cross-boundary dissimilarity / within-segment dissimilarity.
A real edit boundary separates two visually different segments (ratio >> 1); fast motion / camera shake
inside one shot keeps within-segment dissimilarity high, so ratio ~ 1. Also robust to flash/fade because
the post-window keeps differing from the pre-window only if the content really changed.
"""
import sys, json, statistics
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
import e10_detectors as D
W=6  # 0.5 s windows at 12 fps
def ratio_series(f):
    n=len(f); out=np.zeros(n-1,dtype=np.float32)
    for i in range(n-1):
        pre=f[max(0,i-W+1):i+1]; post=f[i+1:min(n,i+1+W)]
        if len(pre)<2 or len(post)<2: out[i]=1.0; continue
        wp=np.mean([np.abs(pre[a]-pre[a+1]).mean() for a in range(len(pre)-1)])
        wo=np.mean([np.abs(post[a]-post[a+1]).mean() for a in range(len(post)-1)])
        idx_p=np.linspace(0,len(pre)-1,min(3,len(pre))).astype(int); idx_q=np.linspace(0,len(post)-1,min(3,len(post))).astype(int)
        cross=np.mean([np.abs(pre[a]-post[b]).mean() for a in idx_p for b in idx_q])
        out[i]=cross/(0.5*(wp+wo)+1e-4)
    return out
def detect_r8(f,k,nms=0.5,min_ratio=1.0):
    r=ratio_series(f['frames']); t=f['t']
    det,thr=D.peaks(t,r,k,nms=nms)
    return [d for d in det if r[min(max(int(round(d*D.FPS))-1,0),len(r)-1)]>=min_ratio],thr
if __name__=='__main__':
    R=Path(__file__).resolve().parent.parent; man=json.load(open(R/'qa/E10_synthetic_manifest.json'))
    data={}
    for m in man:
        f=D.feats(m['path']); f['frames']=D.load(m['path']); data[m['id']]=(f,m)
    dev=[m['id'] for m in man][:6]; test=[m['id'] for m in man][6:]
    res=[]
    for k in (3,4,5,6,8):
        for mr in (1.5,2.0,3.0):
            rs={'dev':[],'test':[]}
            for vid,(f,m) in data.items():
                det,_=detect_r8(f,k,min_ratio=mr); rs['dev' if vid in dev else 'test'].append(D.score(m['boundaries'],det))
            res.append({'k':k,'min_ratio':mr,'dev':{'F1':round(statistics.mean(x['F1'] for x in rs['dev']),3),'P':round(statistics.mean(x['P'] for x in rs['dev']),3),'R':round(statistics.mean(x['R'] for x in rs['dev']),3),'FP':sum(x['fp'] for x in rs['dev'])},'test':{'F1':round(statistics.mean(x['F1'] for x in rs['test']),3),'P':round(statistics.mean(x['P'] for x in rs['test']),3),'R':round(statistics.mean(x['R'] for x in rs['test']),3),'FP':sum(x['fp'] for x in rs['test'])}})
    res.sort(key=lambda r:(-r['dev']['F1'],r['dev']['FP']))
    for r in res[:6]: print(r)
    (R/'qa/E10_route8_tuning.json').write_text(json.dumps({'note':'R8 tuned on dev only (syn01-06); test reported frozen','results':res},ensure_ascii=False,indent=2))
