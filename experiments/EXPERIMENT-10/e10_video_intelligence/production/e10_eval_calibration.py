#!/usr/bin/env python3
"""Calibration set with KNOWN defects + an objective automatic evaluator.
Defects: black frames, frozen frames, audio dropout, too dark, text outside safe area, letterbox bars.
Control: unmodified clip. The evaluator must flag the defect it is designed for and not flag the control.
"""
import json, subprocess, re
from pathlib import Path
import numpy as np
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
R=Path(__file__).resolve().parent.parent; out=R/'evidence'/'calibration'; out.mkdir(parents=True,exist_ok=True)
SRC='/Users/wang/projects/maicut/experiments/EXPERIMENT-06/e6_professional_creative/deliverables/E06_S1_PRO_QuietFocus_6s.mp4'
font='/tmp/e10font.ttc'
def mk(name,vf=None,af=None):
    p=out/f'{name}.mp4'; a=[FF,'-y','-v','error','-i',SRC]
    if vf and '[0:v]' in vf: a+=['-filter_complex',vf]
    elif vf: a+=['-vf',vf]
    if af: a+=['-af',af]
    if vf and '[v]' in vf: a+=['-map','[v]']
    a+=['-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-shortest',str(p)]
    subprocess.run(a,check=True); return p
subprocess.run(['cp','/System/Library/Fonts/STHeiti Medium.ttc',font],check=True)
cases={
 'control':dict(expect=[],path=mk('control')),
 'black_frames':dict(expect=['black_frames'],path=mk('black_frames',"drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='between(t,2,3.5)'")),
 'frozen_frames':dict(expect=['frozen_frames'],path=mk('frozen_frames',"[0:v]trim=0:2,setpts=PTS-STARTPTS[a];[0:v]trim=2:2.04,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=2[b];[0:v]trim=4:6,setpts=PTS-STARTPTS[c];[a][b][c]concat=n=3:v=1[v]")),
 'audio_dropout':dict(expect=['audio_dropout'],path=mk('audio_dropout',None,"volume=enable='between(t,2,4)':volume=0")),
 'too_dark':dict(expect=['too_dark'],path=mk('too_dark',"eq=brightness=-0.35:contrast=0.8")),
 'text_outside_safe_area':dict(expect=['text_outside_safe_area'],path=mk('text_outside_safe_area',f"drawtext=fontfile={font}:text='这是一个超出安全区的超长字幕测试文字用于验证检测器是否能够发现文字越界问题':fontsize=44:fontcolor=white:x=10:y=8")),
 'letterbox_bars':dict(expect=['letterbox_bars'],path=mk('letterbox_bars',"scale=1920:800,pad=1920:1080:0:140:color=black")),
}
def evaluate(p):
    res={}
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',str(p),'-vf','blackdetect=d=0.2:pix_th=0.10','-an','-f','null','-'],capture_output=True,text=True).stderr
    res['black_segments']=re.findall(r'black_start:([0-9.]+) black_end:([0-9.]+)',s)
    dur=float(subprocess.check_output([FP,'-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)],text=True).strip())
    res['duration_s']=round(dur,3)
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',str(p),'-vf','freezedetect=n=0.001:d=0.7','-an','-f','null','-'],capture_output=True,text=True).stderr
    res['freeze_starts']=re.findall(r'freeze_start: ([0-9.]+)',s)
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',str(p),'-filter_complex','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
    m=re.findall(r'I:\s+(-?[0-9.]+) LUFS',s); res['lufs']=float(m[-1]) if m else None
    s=subprocess.run([FF,'-hide_banner','-nostats','-i',str(p),'-af','silencedetect=noise=-45dB:d=0.8','-f','null','-'],capture_output=True,text=True).stderr
    res['silence']=re.findall(r'silence_start: ([0-9.]+)',s)
    b=subprocess.check_output([FF,'-v','error','-i',str(p),'-vf','fps=4,scale=64:64','-f','rawvideo','-pix_fmt','rgb24','-']); fr=np.frombuffer(b,dtype=np.uint8).reshape(-1,64,64,3).astype(np.float32)/255
    res['mean_brightness']=round(float(fr.mean()),3)
    top=fr[:,:4,:,:].mean(axis=(1,2,3)); bot=fr[:,-4:,:,:].mean(axis=(1,2,3))
    res['bars_top_bottom_ratio']=[round(float(top.mean()),3),round(float(bot.mean()),3)]
    # text near frame edge: high-frequency bright pixels in the outer 6% band of the first frames
    # sample a frame after the fade-in (t~2s) at higher resolution for the edge text check
    b2=subprocess.check_output([FF,'-v','error','-ss','2','-i',str(p),'-frames:v','1','-vf','scale=640:360','-f','rawvideo','-pix_fmt','gray','-']); g2=np.frombuffer(b2,dtype=np.uint8).reshape(360,640).astype(np.float32)/255
    band=np.concatenate([g2[:18].ravel(),g2[-18:].ravel(),g2[:,:18].ravel(),g2[:,-18:].ravel()])  # outer 5%
    res['edge_bright_ratio']=round(float((band>0.75).mean()),4)
    mid=g2[90:270,160:480]; res['centre_bright_ratio']=round(float((mid>0.75).mean()),4)
    # per-frame brightness to separate an inserted black block from a globally dark video
    frb=fr.mean(axis=(1,2,3)); res['median_frame_brightness']=round(float(np.median(frb)),3)
    dark_runs=[]; run=0
    for i,v in enumerate(frb):
        if v<0.02: run+=1
        else:
            if run>=2: dark_runs.append([round((i-run)/4,2),round(i/4,2)])
            run=0
    if run>=2: dark_runs.append([round((len(frb)-run)/4,2),round(len(frb)/4,2)])
    res['dark_runs_s']=dark_runs
    flags=[]
    dur=res['duration_s']
    inner=[(float(a),float(b)) for a,b in res['black_segments'] if float(a)>0.6 and float(b)<dur-0.6 and (float(b)-float(a))>=0.5]
    globally_dark=res['median_frame_brightness']<0.12
    if inner and not globally_dark: flags.append('black_frames')
    black_spans=[(float(a),float(b)) for a,b in res['black_segments']]
    freeze_spans=[float(x) for x in res['freeze_starts']]
    freeze_keep=[x for x in freeze_spans if not any(a-0.2<=x<=b+0.2 for a,b in black_spans)]
    res['freeze_after_black_suppression']=freeze_keep
    if freeze_keep: flags.append('frozen_frames')
    if res['silence'] and res['lufs'] is not None: flags.append('audio_dropout')
    if res['median_frame_brightness']<0.12: flags.append('too_dark')
    if res['edge_bright_ratio']>0.01 and res['edge_bright_ratio']>3*res['centre_bright_ratio']: flags.append('text_outside_safe_area')
    if max(res['bars_top_bottom_ratio'])<0.03 and res['median_frame_brightness']>0.10: flags.append('letterbox_bars')
    res['flags']=flags
    return res
rows=[]
for name,c in cases.items():
    ev=evaluate(c['path']); ok=set(c['expect'])==set(ev['flags'])
    rows.append({'case':name,'expected':c['expect'],'flagged':ev['flags'],'correct':ok,'measurements':{k:v for k,v in ev.items() if k!='flags'}})
    print(name,'expect',c['expect'],'flagged',ev['flags'],'OK' if ok else 'MISMATCH')
tp=sum(1 for r in rows if r['correct']); print('correct',tp,'/',len(rows))
(R/'qa/E10_evaluator_calibration.json').write_text(json.dumps({'note':'objective automatic evaluator on known-defect clips; calibration of the MACHINE evaluator only (not human/aesthetic). v1 0/7 (head/tail fades counted as black; two cases mis-constructed) -> v2 4/7 (control clean; freeze/audio/dark correct) -> v3 fixes letterbox rule (both bands black), edge-text rule (outer 5% band vs centre) and suppresses freeze inside black spans.','version':'v3','rows':rows,'correct':tp,'total':len(rows)},ensure_ascii=False,indent=2))
