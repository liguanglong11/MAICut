#!/usr/bin/env python3
"""E10 structured Video Intelligence record for one video.
Layers: ObservableFacts / ShotAnalysis / AudioAnalysis / CinematographyInterpretation (from CONSECUTIVE frames) /
conflicts / provenance. Camera motion is estimated from consecutive frames (block matching + similarity fit),
never from a single keyframe.
"""
import sys, json, subprocess, re, math
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
import e10_detectors as D, e10_route8 as R8
FF=D.FF; FPS=D.FPS
def gray_frames(p,w=192):
    b=subprocess.check_output([FF,'-v','error','-i',p,'-vf',f'fps={FPS},scale={w}:{w},format=gray','-f','rawvideo','-'])
    return np.frombuffer(b,dtype=np.uint8).reshape(-1,w,w).astype(np.float32)/255.
def block_match(a,b,bs=16,search=8):
    """integer search + parabolic sub-pixel refinement of the SAD minimum"""
    h,w=a.shape; pts=[]
    for y in range(bs//2,h-bs,bs):
        for x in range(bs//2,w-bs,bs):
            patch=a[y-bs//2:y+bs//2,x-bs//2:x+bs//2]
            sad=np.full((2*search+1,2*search+1),np.inf,dtype=np.float32)
            for dy in range(-search,search+1):
                for dx in range(-search,search+1):
                    yy,xx=y+dy,x+dx
                    if yy-bs//2<0 or xx-bs//2<0 or yy+bs//2>h or xx+bs//2>w: continue
                    sad[dy+search,dx+search]=np.abs(patch-b[yy-bs//2:yy+bs//2,xx-bs//2:xx+bs//2]).mean()
            iy,ix=np.unravel_index(np.argmin(sad),sad.shape)
            if not np.isfinite(sad[iy,ix]): continue
            dx=float(ix-search); dy=float(iy-search)
            if 0<ix<2*search and np.isfinite(sad[iy,ix-1]) and np.isfinite(sad[iy,ix+1]):
                s0,s1,s2=sad[iy,ix-1],sad[iy,ix],sad[iy,ix+1]; den=(s0-2*s1+s2)
                if abs(den)>1e-9: dx+=0.5*(s0-s2)/den
            if 0<iy<2*search and np.isfinite(sad[iy-1,ix]) and np.isfinite(sad[iy+1,ix]):
                s0,s1,s2=sad[iy-1,ix],sad[iy,ix],sad[iy+1,ix]; den=(s0-2*s1+s2)
                if abs(den)>1e-9: dy+=0.5*(s0-s2)/den
            pts.append((x,y,dx,dy,float(sad[iy,ix])))
    return np.array(pts,dtype=np.float32)
def similarity_fit(pts):
    if len(pts)<8: return None
    x,y,dx,dy=pts[:,0],pts[:,1],pts[:,2],pts[:,3]
    ones=np.ones_like(x); zeros=np.zeros_like(x)
    rows_dx=np.stack([x,-y,ones,zeros],1); rows_dy=np.stack([y,x,zeros,ones],1)
    M=np.concatenate([rows_dx,rows_dy],0); rhs=np.concatenate([dx,dy])
    # least squares with median-based outlier rejection
    sol,*_=np.linalg.lstsq(M,rhs,rcond=None); res=np.abs(M@sol-rhs)
    keep=res<=max(0.5,np.median(res)*3)
    if keep.sum()<8: return None
    sol,*_=np.linalg.lstsq(M[keep],rhs[keep],rcond=None)
    # the model fits the DISPLACEMENT field: dx = a*x - b*y + tx ; dy = b*x + a*y + ty
    # -> pure translation gives a=b=0, so per-frame scale = 1 + a (NOT hypot(a,b))
    a,b,tx,ty=sol; scale=1.0+float(a); resid=float(np.mean(res[keep]))
    return {'scale_per_frame':round(scale,5),'tx_px':round(float(tx),3),'ty_px':round(float(ty),3),'resid':round(resid,3),'blocks':int(keep.sum())}
def motion_for_range(frames,i0,i1,w=192):
    fits=[]
    for i in range(i0,max(i0+1,min(i1,len(frames)-1))):
        pts=block_match(frames[i],frames[i+1]); f=similarity_fit(pts)
        if f: fits.append(f)
    if not fits: return {'label':'unknown','reason':'insufficient texture/blocks'}
    sc=np.mean([f['scale_per_frame'] for f in fits]); tx=np.mean([f['tx_px'] for f in fits]); ty=np.mean([f['ty_px'] for f in fits]); rs=np.mean([f['resid'] for f in fits])
    scale_pct_s=(sc-1)*100*FPS; tx_pct_s=tx/w*100*FPS; ty_pct_s=ty/w*100*FPS
    lab='static'
    if abs(scale_pct_s)>1.0 and abs(scale_pct_s)>max(abs(tx_pct_s),abs(ty_pct_s)): lab='zoom_in' if scale_pct_s>0 else 'zoom_out'
    elif max(abs(tx_pct_s),abs(ty_pct_s))>1.5: lab='pan' if abs(tx_pct_s)>=abs(ty_pct_s) else 'tilt'
    if rs>1.2 and lab=='static': lab='handheld_or_shake'
    return {'label':lab,'scale_pct_per_s':round(scale_pct_s,2),'tx_pct_per_s':round(tx_pct_s,2),'ty_pct_per_s':round(ty_pct_s,2),'mean_residual':round(rs,3),'frames_used':len(fits),'method':'block matching (16px blocks, +-8px search, parabolic sub-pixel) + least-squares similarity fit on consecutive 12fps frames at 192px'}
def audio(p):
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',p,'-filter_complex','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
    I=re.findall(r'I:\s+(-?[0-9.]+) LUFS',s); PK=re.findall(r'Peak:\s+(-?[0-9.]+) dBFS',s); LRA=re.findall(r'LRA:\s+([0-9.]+) LU',s)
    sil=subprocess.run([FF,'-hide_banner','-nostats','-i',p,'-af','silencedetect=noise=-35dB:d=0.4','-f','null','-'],capture_output=True,text=True).stderr
    segs=[(float(a),float(b)) for a,b in zip(re.findall(r'silence_start: ([0-9.]+)',sil),re.findall(r'silence_end: ([0-9.]+)',sil))]
    # onset envelope + tempo via autocorrelation (numpy only)
    b=subprocess.check_output([FF,'-v','error','-i',p,'-ac','1','-ar','22050','-f','s16le','-']); x=np.frombuffer(b,dtype=np.int16).astype(np.float32)/32768.
    hop=512; n=len(x)//hop; env=np.array([np.sqrt(np.mean(x[i*hop:(i+1)*hop]**2)+1e-12) for i in range(n)])
    on=np.maximum(0,np.diff(env)); on=on-on.mean()
    ac=np.correlate(on,on,'full')[len(on)-1:]; sr=22050/hop; bpm=None; beat_times=[]
    lo,hi=int(sr*60/200),int(sr*60/60)
    if hi>lo and len(ac)>hi:
        k=lo+int(np.argmax(ac[lo:hi])); bpm=60*sr/k
        # beat phase: strongest onset periodicity
        period=k; phase=int(np.argmax(ac[:period])) if period>0 else 0
        beat_times=[round((phase+i*period)/sr,3) for i in range(int((len(x)/22050-phase/sr)/ (period/sr)))]
    return {'integrated_lufs':float(I[-1]) if I else None,'peak_dbfs':float(PK[-1]) if PK else None,'lra_lu':float(LRA[-1]) if LRA else None,'silence_segments':[[round(a,2),round(b,2)] for a,b in segs],'bpm_estimate':round(bpm,1) if bpm else None,'beat_count':len(beat_times),'beats_first10':beat_times[:10],'method':'ebur128 + silencedetect + numpy onset-autocorrelation tempo (no librosa)'}
def build(path,vid):
    f=D.feats(path); f['frames']=D.load(path); g=gray_frames(path)
    shots,_=R8.detect_r8(f,6,min_ratio=1.5)
    bounds=[0.0]+[round(s,3) for s in shots]+[round(float(f['dur']),3)]
    shot_list=[]; kd=R/'evidence'/'keyframes'/vid; kd.mkdir(parents=True,exist_ok=True)
    for i in range(len(bounds)-1):
        t0,t1=bounds[i],bounds[i+1]; mid=(t0+t1)/2
        kf=kd/f'shot{i+1:02d}_{mid:.2f}s.jpg'
        subprocess.run([FF,'-y','-v','error','-ss',str(mid),'-i',path,'-frames:v','1','-vf','scale=320:-1',str(kf)],check=True)
        i0=int(round(t0*FPS)); i1=int(round(t1*FPS))
        seg=f['frames'][i0:max(i0+1,i1)]
        br=float(seg.mean()) if len(seg) else None
        shot_list.append({'shot':i+1,'t0':t0,'t1':t1,'dur':round(t1-t0,3),'keyframe':str(kf.relative_to(R)),'mean_brightness_0_1':round(br,3) if br is not None else None,'camera_motion':motion_for_range(g,i0,i1)})
    has_audio=any(s_.get('codec_type')=='audio' for s_ in json.loads(subprocess.check_output(['/Users/wang/.local/bin/ffprobe','-v','error','-show_streams','-of','json',path],text=True))['streams'])
    au=audio(path) if has_audio else None
    rec={'video_id':vid,'path':path,'duration_s':round(float(f['dur']),3),'ObservableFacts':{'probe':{'duration_s':round(float(f['dur']),3)},'detected_shot_boundaries':[round(s,3) for s in shots],'detector':'R8 persistent-change ratio (frozen k=6,min_ratio=1.5)','keyframes':[s['keyframe'] for s in shot_list],'audio':au},
         'ShotAnalysis':shot_list,
         'CinematographyInterpretation':{'note':'camera motion from consecutive frames only; focal length/aperture NOT measured (no EXIF) and must not be inferred as fact','per_shot':[{'shot':s['shot'],'label':s['camera_motion'].get('label'),'evidence':s['camera_motion']} for s in shot_list]},
         'conflicts':[],'provenance':{'tool':'E10 e10_intel_record.py','models':[],'human_reviewed':False,'external_model_used':False}}
    return rec
if __name__=='__main__':
    R=Path(__file__).resolve().parent.parent
    vids=[('e04_luma_25s','/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_execution/deliverables/LUMA_E4A_25s_16x9_1920x1080_30fps.mp4'),
          ('e06_s4_pro_5s','/Users/wang/projects/maicut/experiments/EXPERIMENT-06/e6_professional_creative/deliverables/E06_S4_PRO_DynamicBalance_5s.mp4'),
          ('syn05_fastmotion_trap','/Users/wang/projects/maicut/experiments/EXPERIMENT-10/e10_video_intelligence/evidence/synthetic/syn05.mp4')]
    out={}
    for vid,p in vids:
        out[vid]=build(p,vid); print(vid,'shots',len(out[vid]['ShotAnalysis']),'dur',out[vid]['duration_s'],'bpm',(out[vid]['ObservableFacts']['audio'] or {}).get('bpm_estimate'),flush=True)
    (R/'qa/E10_intel_records.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
    for vid,r in out.items():
        print('\n',vid); 
        for s in r['ShotAnalysis']: print('  shot',s['shot'],s['t0'],s['t1'],'bright',s['mean_brightness_0_1'],s['camera_motion'].get('label'),s['camera_motion'].get('scale_pct_per_s'),s['camera_motion'].get('tx_pct_per_s'),s['camera_motion'].get('ty_pct_per_s'))
