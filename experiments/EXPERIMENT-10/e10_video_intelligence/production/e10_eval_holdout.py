#!/usr/bin/env python3
"""Hold-out check for the calibrated objective evaluator: different source video, different defect
magnitudes/positions. Rules are imported unchanged from e10_eval_calibration (no tuning here)."""
import sys, json, subprocess
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import e10_eval_calibration as C
R=Path(__file__).resolve().parent.parent; out=R/'evidence'/'calibration_holdout'; out.mkdir(parents=True,exist_ok=True)
SRC='/Users/wang/projects/maicut/experiments/EXPERIMENT-06/e6_professional_creative/deliverables/E06_S4_PRO_DynamicBalance_5s.mp4'
font='/tmp/e10font.ttc'
def mk(name,vf=None,af=None):
    p=out/f'{name}.mp4'; a=[C.FF,'-y','-v','error','-i',SRC]
    if vf and '[0:v]' in vf: a+=['-filter_complex',vf,'-map','[v]']
    elif vf: a+=['-vf',vf]
    if af: a+=['-af',af]
    a+=['-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-shortest',str(p)]
    subprocess.run(a,check=True); return p
cases={
 'h_control':dict(expect=[],path=mk('h_control')),
 'h_black_early':dict(expect=['black_frames'],path=mk('h_black_early',"drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='between(t,0.8,1.6)'")),
 'h_dark_moderate':dict(expect=['too_dark'],path=mk('h_dark_moderate',"eq=brightness=-0.28:contrast=0.85")),
 'h_letterbox':dict(expect=['letterbox_bars'],path=mk('h_letterbox',"scale=1920:900,pad=1920:1080:0:90:color=black")),
 'h_text_bottom_edge':dict(expect=['text_outside_safe_area'],path=mk('h_text_bottom_edge',f"drawtext=fontfile={font}:text='底部越界字幕测试文字用于验证检测器':fontsize=40:fontcolor=white:x=20:y=h-52")),
 'h_audio_drop_late':dict(expect=['audio_dropout'],path=mk('h_audio_drop_late',None,"volume=enable='between(t,3.5,4.8)':volume=0")),
}
rows=[]
for name,c in cases.items():
    ev=C.evaluate(c['path']); ok=set(c['expect'])==set(ev['flags'])
    rows.append({'case':name,'expected':c['expect'],'flagged':ev['flags'],'correct':ok,'measurements':{k:v for k,v in ev.items() if k!='flags'}})
    print(name,'expect',c['expect'],'flagged',ev['flags'],'OK' if ok else 'MISMATCH')
tp=sum(1 for r in rows if r['correct']); print('holdout correct',tp,'/',len(rows))
(R/'qa/E10_evaluator_holdout.json').write_text(json.dumps({'note':'hold-out: different source clip, different defect magnitude/position; evaluator rules frozen from calibration v3','rows':rows,'correct':tp,'total':len(rows)},ensure_ascii=False,indent=2))
