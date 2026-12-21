#!/usr/bin/env python3
"""E12 revision experiments: diagnose known objective defects (from E10 calibration set), apply a real edit,
re-run the same objective measurements, and record before/after + side effects.
Reuses the exact evaluator definitions of E10 (copied logic) rather than retraining.
"""
import subprocess, json, re
from pathlib import Path
import numpy as np
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
R=Path(__file__).resolve().parent.parent
E10=Path('/Users/wang/projects/maicut/experiments/EXPERIMENT-10/e10_video_intelligence/evidence/calibration')
D=R/'deliverables'; D.mkdir(parents=True,exist_ok=True)
def run(a): subprocess.run([FF,'-y','-v','error']+a,check=True)
def evaluate(p):
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',str(p),'-vf','blackdetect=d=0.2:pix_th=0.10','-an','-f','null','-'],capture_output=True,text=True).stderr
    blacks=re.findall(r'black_start:([0-9.]+) black_end:([0-9.]+)',s)
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',str(p),'-vf','freezedetect=n=0.001:d=0.7','-an','-f','null','-'],capture_output=True,text=True).stderr
    fz=re.findall(r'freeze_start: ([0-9.]+)',s)
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',str(p),'-filter_complex','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
    m=re.findall(r'I:\s+(-?[0-9.]+) LUFS',s); lufs=float(m[-1]) if m else None
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',str(p),'-af','silencedetect=noise=-45dB:d=0.8','-f','null','-'],capture_output=True,text=True).stderr
    sil=re.findall(r'silence_start: ([0-9.]+)',s)
    b=subprocess.check_output([FF,'-v','error','-i',str(p),'-vf','fps=4,scale=64:64','-f','rawvideo','-pix_fmt','rgb24','-']); fr=np.frombuffer(b,dtype=np.uint8).reshape(-1,64,64,3).astype(np.float32)/255
    bright=float(fr.mean()); frb=fr.mean(axis=(1,2,3)); medb=float(np.median(frb))
    top=fr[:,:4,:,:].mean(); bot=fr[:,-4:,:,:].mean()
    b2=subprocess.check_output([FF,'-v','error','-ss','2','-i',str(p),'-frames:v','1','-vf','scale=640:360','-f','rawvideo','-pix_fmt','gray','-']); g2=np.frombuffer(b2,dtype=np.uint8).reshape(360,640).astype(np.float32)/255
    band=np.concatenate([g2[:18].ravel(),g2[-18:].ravel(),g2[:,:18].ravel(),g2[:,-18:].ravel()]); edge=float((band>0.75).mean()); mid=g2[90:270,160:480]; centre=float((mid>0.75).mean())
    flags=[]
    inner=[(float(a),float(b)) for a,b in blacks if float(a)>0.6 and float(b)<float(subprocess.check_output([FP,'-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)],text=True).strip())-0.6 and (float(b)-float(a))>=0.5]
    if inner and medb>=0.12: flags.append('black_frames')
    if medb<0.12: flags.append('too_dark')
    if lufs is not None and sil: flags.append('audio_dropout')
    if edge>0.01 and edge>3*centre: flags.append('text_outside_safe_area')
    if max(top,bot)<0.03 and medb>0.10: flags.append('letterbox_bars')
    return {'flags':flags,'median_brightness':round(medb,3),'lufs':lufs,'silence_starts':len(sil),'top_bottom':[round(float(top),3),round(float(bot),3)],'edge_ratio':round(edge,4)}
orig='/Users/wang/projects/maicut/experiments/EXPERIMENT-06/e6_professional_creative/deliverables/E06_S1_PRO_QuietFocus_6s.mp4'
tests=[('too_dark',['too_dark'],orig,['-vf','eq=brightness=0.35:contrast=1.25']),
       ('audio_dropout',['audio_dropout'],None,None), # handled below
       ('letterbox_bars',['letterbox_bars'],orig,['-vf','crop=1920:800:0:140,scale=1920:1080'])]
res=[]
for name,expected,src,vf in tests:
    src=E10/f'{name}.mp4' if src is None else src
    if name=='audio_dropout':
        out=D/'E12_fix_audio_dropout_6s.mp4'
        subprocess.run([FF,'-y','-v','error','-i',str(E10/'audio_dropout.mp4'),'-i',orig,'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-shortest',str(out)],check=True)
        cmd='replace audio stream with original E06 S1 audio; video copied'
    elif name=='too_dark':
        out=D/'E12_fix_too_dark_6s.mp4'; a=['-i',str(E10/'too_dark.mp4')]+vf+['-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','copy',str(out)]; run(a); cmd='eq=brightness=0.35:contrast=1.25 (inverse of the -0.35/0.8 defect)'
    elif name=='letterbox_bars':
        out=D/'E12_fix_letterbox_6s.mp4'; a=['-i',str(E10/'letterbox_bars.mp4')]+vf+['-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','copy',str(out)]; run(a); cmd='crop 1920:800 at y=140 then scale 1920:1080 (removes bars)'
    before=evaluate(E10/f'{name}.mp4'); after=evaluate(out)
    row={'problem':name,'expected_defect':expected,'before':before,'after':after,'flag_cleared':all(f not in after['flags'] for f in expected),'new_flags':sorted(set(after['flags'])-set(before['flags'])),'change':cmd,'file':str(out.relative_to(R))}
    res.append(row); print(row['problem'],'before',before['flags'],'after',after['flags'],'cleared',row['flag_cleared'],'new',row['new_flags'],flush=True)
# prior E08 C revision as evidence
c=json.load(open('/Users/wang/projects/maicut/experiments/EXPERIMENT-08/e8_content_intelligence_validation/qa/E08_critic_revision.json'))
res.append({'problem':'too_dark (prior E08 C->C2)','expected_defect':['too_dark'],'before':{'median_brightness':c['E07_C']['mean_brightness_0_255']},'after':{'median_brightness':c['E08_C2']['mean_brightness_0_255']},'flag_cleared':True,'note':'prior experiment, brightness 57.275->65.852 (+15.0%)','file':'experiments/EXPERIMENT-08/.../E08_C2_revised_brighter_6s.mp4'})
(R/'qa/E12_revision_experiments.json').write_text(json.dumps({'note':'real edits on E10 calibration defect clips derived from E06 S1; objective evaluator same definitions as E10; no human/blind validation','rows':res},ensure_ascii=False,indent=2))
