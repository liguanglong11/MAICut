#!/usr/bin/env python3
import os, sys, json, time, hashlib, subprocess, shutil, datetime
from pathlib import Path
R=Path(__file__).resolve().parent.parent
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
DEL=R/'deliverables'; QA=R/'qa'
def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def run(cmd,timeout=600):
    t=time.time(); p=subprocess.run(cmd,capture_output=True,text=True,timeout=timeout)
    return {'cmd':[str(x) for x in cmd],'rc':p.returncode,'seconds':round(time.time()-t,2),'stderr_tail':p.stderr[-1200:]}
def inspect_video(p):
    j=json.loads(subprocess.check_output([FP,'-v','error','-show_streams','-show_format','-of','json',str(p)],text=True))
    v=next(s for s in j['streams'] if s['codec_type']=='video'); au=next((s for s in j['streams'] if s['codec_type']=='audio'),None)
    d=subprocess.run([FF,'-v','error','-i',str(p),'-f','null','-'],capture_output=True,text=True)
    bl=subprocess.run([FF,'-hide_banner','-nostats','-i',str(p),'-vf','blackdetect=d=0.08:pix_th=0.10','-an','-f','null','-'],capture_output=True,text=True)
    return {'path':str(p.relative_to(R)),'bytes':Path(p).stat().st_size,'duration_s':round(float(j['format']['duration']),4),'width':v['width'],'height':v['height'],'nb_frames':int(v['nb_frames']),'fps':v['r_frame_rate'],'codec':v['codec_name'],'pix_fmt':v.get('pix_fmt'),'has_audio':bool(au),'decode_errors_bytes':len(d.stderr),'black_hits':bl.stderr.count('black_start'),'sha256':sha(p)}
def main():
    t0=time.time(); rep={'started':datetime.datetime.now().isoformat(),'stages':{},'checks':{}}
    # PRE-FLIGHT (fail-closed; can be deliberately perturbed via env for recovery test)
    t=time.time(); missing=[]
    req=[R/'evidence/a_env_seedream_studio.png',R/'evidence/a_env_seedream_space.png',R/'evidence/b_luma_window_matte_1600x900.png',R/'evidence/b_fusion_seedream_luma.png',R/'evidence/constraints/luma_open.glb',R/'production/build_scene_clips.py',Path(FF),Path(FP)]
    for q in req:
        if not q.exists() or (os.environ.get('E5_TEST_MISSING')=='1' and q.name=='a_env_seedream_studio.png'): missing.append(str(q))
    if missing:
        rep['status']='BLOCKED_PREFLIGHT_MISSING_INPUT'; rep['missing']=missing; rep['seconds']=round(time.time()-t,2)
        (QA/'agent_failure_recovery_test.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2)); print(json.dumps(rep)[:800]); sys.exit(2)
    rep['stages']['preflight']={'seconds':round(time.time()-t,2),'files':len(req),'ok':True}
    # expected content guard for original product GLB
    h=sha(R/'evidence/constraints/luma_open.glb'); rep['checks']['product_glb_sha256']=h
    if h!='64b2609b0b4c80de252a762ea2fc88273f1f62ced5201228206225a3f252396b':
        rep['status']='BLOCKED_PRODUCT_HASH_MISMATCH'; (QA/'agent_failure_recovery_test.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2)); print(rep); sys.exit(3)
    # ASSEMBLE: deterministic rebuild of clips and reel from saved renders using Pillow/ffmpeg
    r=run([sys.executable,str(R/'production/build_scene_clips.py')],timeout=600); rep['stages']['assemble']=r
    if r['rc']!=0:
        rep['status']='FAILED_ASSEMBLE'; (QA/'agent_run_failure.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2)); print(r); sys.exit(r['rc'])
    # QA all deliverables
    names=['scene1_product_ad_3s.mp4','scene2_commercial_space_2p5s.mp4','scene3_furniture_home_mybuild_2s.mp4','scene4_dynamic_product_2s.mp4','EXPERIMENT-05_four_scene_reel_approx12s.mp4']
    vids=[inspect_video(DEL/n) for n in names]; rep['videos']=vids
    expected={'scene1_product_ad_3s.mp4':(3.0,1920,1080,72),'scene2_commercial_space_2p5s.mp4':(2.5,1920,1080,60),'scene3_furniture_home_mybuild_2s.mp4':(2.0,1920,1080,48),'scene4_dynamic_product_2s.mp4':(2.0,1920,1080,48)}
    ok=True
    for v in vids:
        if v['decode_errors_bytes'] or v['black_hits']: ok=False
        if v['path'].split('/')[-1] in expected:
            e=expected[v['path'].split('/')[-1]]
            if (abs(v['duration_s']-e[0])>.01 or v['width']!=e[1] or v['height']!=e[2] or v['nb_frames']!=e[3]): ok=False
    rep['checks']['qa_pass']=ok
    rep['status']='QA_PASS' if ok else 'QA_FAIL'
    rep['stages']['qa']={'seconds':round(time.time()-t0,2)}
    rep['total_seconds']=round(time.time()-t0,2); rep['ended']=datetime.datetime.now().isoformat()
    (QA/'agent_run_summary.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2))
    print(json.dumps({'status':rep['status'],'total_seconds':rep['total_seconds'],'qa_pass':ok,'video_count':len(vids)}))
if __name__=='__main__': main()
