#!/usr/bin/env python3
"""E10 multi-route shot-boundary detection.
Routes: R1 rgb_diff (E09 baseline), R2 hsv_diff, R3 hist_chi, R4 ssim, R5 edge_hist (flash/motion robust),
R6 ffmpeg scdet, R7 fusion (agreement + edge-hist veto + gradual detection).
All features sampled at 12fps, 64x64. Peak picking uses adaptive threshold median+k*MAD (k tuned on dev only).
"""
import subprocess, json, re, sys, itertools
from pathlib import Path
import numpy as np
FF='/Users/wang/.local/bin/ffmpeg'; FPS=12; N=64
def load(p):
    b=subprocess.check_output([FF,'-v','error','-i',p,'-vf',f'fps={FPS},scale={N}:{N}','-f','rawvideo','-pix_fmt','rgb24','-'])
    return np.frombuffer(b,dtype=np.uint8).reshape(-1,N,N,3).astype(np.float32)/255.
def feats(p):
    f=load(p); g=0.299*f[...,0]+0.587*f[...,1]+0.114*f[...,2]
    rgb=np.abs(f[1:]-f[:-1]).mean(axis=(1,2,3))
    mx=f.max(3); mn=f.min(3); v=mx; s=np.where(mx>1e-6,(mx-mn)/np.maximum(mx,1e-6),0)
    hsv=np.abs(v[1:]-v[:-1]).mean(axis=(1,2))*0.5+np.abs(s[1:]-s[:-1]).mean(axis=(1,2))
    def hist(x):
        q=(x*7.999).astype(np.int32); idx=q[...,0]*64+q[...,1]*8+q[...,2]; h=np.bincount(idx.ravel(),minlength=512).astype(np.float32); return h/h.sum()
    H=[hist(x) for x in f]; hc=np.array([0.5*np.abs(H[i+1]-H[i]).sum() for i in range(len(H)-1)])  # 0..1 (L1/2)
    def ssim(a,b):
        ma,mb=a.mean(),b.mean(); va,vb=a.var(),b.var(); cov=((a-ma)*(b-mb)).mean(); c1,c2=0.01**2,0.03**2
        return ((2*ma*mb+c1)*(2*cov+c2))/((ma**2+mb**2+c1)*(va+vb+c2))
    ss=np.array([ssim(g[i],g[i+1]) for i in range(len(g)-1)]); ssd=1-ss
    def edges(x):
        gx=np.abs(np.diff(x,axis=1))[:-1,:]; gy=np.abs(np.diff(x,axis=0))[:,:-1]
        mag=np.hypot(gx,gy); ang=(np.arctan2(gy,gx)%np.pi); w=np.maximum(mag,1e-6)
        hh=np.histogram(ang,bins=8,range=(0,np.pi),weights=w)[0]; return hh/(hh.sum()+1e-9)
    E=[edges(x) for x in g]; ec=np.array([0.5*np.abs(E[i+1]-E[i]).sum() for i in range(len(E)-1)])
    # phase correlation global shift (motion continuity evidence)
    def pc(a,b):
        A=np.fft.fft2(a-a.mean()); B=np.fft.fft2(b-b.mean()); R=A*np.conj(B); R/= (np.abs(R)+1e-9)
        r=np.fft.ifft2(R).real; i=np.unravel_index(np.argmax(r),r.shape); peak=float(r[i])
        dy=i[0] if i[0]<N//2 else i[0]-N; dx=i[1] if i[1]<N//2 else i[1]-N
        return abs(dx)+abs(dy), peak
    mv=np.array([pc(g[i],g[i+1])[0] for i in range(len(g)-1)]); pk=np.array([pc(g[i],g[i+1])[1] for i in range(len(g)-1)])
    return {'t':(np.arange(len(g)-1)+1)/FPS,'rgb':rgb,'hsv':hsv,'hist':hc,'ssim':ssd,'edge':ec,'shift':mv,'pcpeak':pk,'dur':len(g)/FPS}
def peaks(t,x,k,nms=0.5,floor=1e-4,robust=True):
    # robust noise floor: estimate median/MAD on the lower 75% of values only, so that cuts,
    # dissolves and high-motion bursts do not inflate the threshold (E10 finding on dev split)
    if robust:
        cut=np.percentile(x,75); low=x[x<=cut]
        med=np.median(low) if len(low) else np.median(x); mad=np.median(np.abs(low-med))+1e-9 if len(low) else np.median(np.abs(x-med))+1e-9
    else:
        med=np.median(x); mad=np.median(np.abs(x-med))+1e-9
    thr=med+k*1.4826*mad
    out=[]
    for i in range(1,len(x)-1):
        if t[i]<0.3: continue  # startup artefact of fps resampling (seen in every video)
        if x[i]>=thr and x[i]>=x[i-1] and x[i]>=x[i+1] and (not out or t[i]-out[-1]>=nms):
            out.append(float(t[i]))
    return out,float(thr)
def scdet(p,th):
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',p,'-vf',f'scdet=threshold={th}','-an','-f','null','-'],capture_output=True,text=True).stderr
    return [float(x) for x in re.findall(r'lavfi\.scd\.score: ([0-9.]+)',s)] and [float(x) for x in re.findall(r'lavfi\.scd\.time: ([0-9.]+)',s)] or []
def grad(x,t,tol=0.25,sustain=0.3):
    """classify a detection as hard (single spike) or gradual (sustained elevation)"""
    i=int(round(t*FPS))-1; lo=max(0,i-2); hi=min(len(x),i+3); w=x[lo:hi]
    med=np.median(x); mad=np.median(np.abs(x-med))+1e-9
    n=int(sustain*FPS); a=max(0,i-n); b=min(len(x),i+n)
    frac=float((x[a:b]>med+1.0*1.4826*mad).mean())
    return ('gradual' if frac>0.5 else 'hard'), frac
def detect(F,k,mode,veto=True,min_agree=2,edge_thr=None):
    per={}
    for name in ['rgb','hsv','hist','ssim']:
        per[name]=peaks(F['t'],F[name],k)[0]
    if edge_thr is None:
        e_med=np.median(F['edge']); e_mad=np.median(np.abs(F['edge']-e_med))+1e-9; edge_thr=e_med+1.0*1.4826*e_mad
    if mode=='single_rgb': return per['rgb'],'hard'
    cands=sorted(set(round(x,2) for n in per for x in per[n]))
    merged=[]
    for c in cands:
        grp=[n for n in per if any(abs(x-c)<=0.3 for x in per[n])]
        if merged and c-merged[-1][0]<=0.3: merged[-1]=(merged[-1][0],sorted(set(merged[-1][1]+grp)))
        else: merged.append((c,grp))
    out=[]
    for c,grp in merged:
        if len(grp)<min_agree: continue
        if veto:
            i=int(round(c*FPS))-1; i=min(max(i,0),len(F['edge'])-1)
            ewin=F['edge'][max(0,i-1):i+2].min()
            if ewin<edge_thr*0.5 and 'hist' not in grp: continue  # structure preserved -> flash / fast motion
        out.append(c)
    return out,None
def match(gt,det,tol_hard=0.25):
    hits=[];used=set()
    for g in gt:
        tol = tol_hard + (g.get('D',0)/2 if g['type']!='hard' else 0)
        best=None
        for j,d in enumerate(det):
            if j in used: continue
            if abs(d-g['t'])<=tol and (best is None or abs(d-g['t'])<abs(det[best]-g['t'])): best=j
        if best is not None: used.add(best); hits.append((g,det[best]))
    fp=[d for j,d in enumerate(det) if j not in used]
    return hits,fp
def score(gt,det,tol_hard=0.25):
    hits,fp=match(gt,det,tol_hard)
    tp=len(hits); P=tp/max(1,len(det)); R=tp/max(1,len(gt)); F=2*P*R/(P+R) if P+R else 0
    bias=[d-g['t'] for g,d in hits]
    return {'tp':tp,'gt':len(gt),'det':len(det),'fp':len(fp),'P':round(P,3),'R':round(R,3),'F1':round(F,3),'mean_bias_s':round(float(np.mean(bias)),3) if bias else None,'fp_times':[round(x,2) for x in fp]}
if __name__=='__main__':
    R=Path(__file__).resolve().parent.parent; man=json.load(open(R/'qa/E10_synthetic_manifest.json'))
    cache={}
    for m in man:
        cache[m['id']]=(feats(m['path']),m)
    print('features cached',len(cache),flush=True)
    # E09 baseline reproduction (6fps 64x64 gray .075 NMS .8) on synthetic
    def e09_baseline(p):
        b=subprocess.check_output([FF,'-v','error','-i',p,'-vf','fps=6,scale=64:64,format=gray','-f','rawvideo','-']); a=np.frombuffer(b,dtype=np.uint8).reshape(-1,64*64).astype(np.float32); d=np.abs((a[1:]-a[:-1])/255).mean(1); t=(np.arange(len(d))+1)/6.0; out=[]
        for i in range(len(d)):
            if d[i]<.075: continue
            lo=max(0,i-2);hi=min(len(d),i+3)
            if d[i]>=d[lo:hi].max() and (not out or t[i]-out[-1]>.8): out.append(float(t[i]))
        return out
    dev=[m['id'] for m in man][:6]; test=[m['id'] for m in man][6:]
    rows=[]
    for vid,(F,m) in cache.items():
        rows.append({'id':vid,'split':'dev' if vid in dev else 'test','gt':m['boundaries'],'e09_baseline':score(m['boundaries'],e09_baseline(m['path'])),'scdet10':score(m['boundaries'],scdet(m['path'],10)),'scdet5':score(m['boundaries'],scdet(m['path'],5))})
    for r in rows:
        for name in ['rgb','hsv','hist','ssim']:
            d,_=detect(F,k=0,mode='x') if False else (peaks(cache[r['id']][0]['t'],cache[r['id']][0][name],6)[0],None)
            r['single_'+name+'_k6']=score(r['gt'],d)
    (R/'qa/E10_route_scan.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
    import statistics
    for key in ['e09_baseline','scdet10','scdet5','single_rgb_k6','single_hsv_k6','single_hist_k6','single_ssim_k6']:
        for split in ['dev','test']:
            rs=[r[key] for r in rows if r['split']==split]
            print(key,split,'F1',round(statistics.mean(x['F1'] for x in rs),3),'P',round(statistics.mean(x['P'] for x in rs),3),'R',round(statistics.mean(x['R'] for x in rs),3),'FP',sum(x['fp'] for x in rs),flush=True)
