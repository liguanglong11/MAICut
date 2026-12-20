import subprocess, json, os
from pathlib import Path

FF='/Users/wang/.local/bin/ffmpeg'
FP='/Users/wang/.local/bin/ffprobe'
root=Path(__file__).resolve().parent.parent
cards=root/'production'/'cards'
out=root/'evidence'/'outputs'
td=root/'production'/'segments'
td.mkdir(parents=True, exist_ok=True)

segs=[
    ('title',3.0),
    ('context',4.0),
    ('ground',4.0),
    ('motion',2.4),
    ('3dclip',4.033333),
    ('cn1',4.6),
    ('cn2',4.0),
    ('multi',3.0),
    ('failures',3.6),
    ('lookdev',4.6),
    ('verdict',4.4),
    ('end',2.5),
]

def run(cmd):
    p=subprocess.run(cmd,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,text=True)
    if p.returncode: raise RuntimeError(p.stderr[-2000:])

files=[]
for i,(name,d) in enumerate(segs):
    op=td/f'{i:02d}_{name}.mp4'
    fade=f'fade=t=in:st=0:d=0.20,fade=t=out:st={d-0.20:.4f}:d=0.20'
    if name=='3dclip':
        src=root/'evidence'/'inputs'/'3d_baseline_unfold.mp4'
        cmd=[FF,'-y','-v','error','-i',str(src),'-an','-vf',f'fps=30,scale=1920:1080,format=yuv420p,{fade}',
             '-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p',str(op)]
    else:
        img=cards/f'card_{name}.png'
        cmd=[FF,'-y','-v','error','-loop','1','-framerate','30','-i',str(img),'-t',str(d),'-r','30',
             '-vf',f'format=yuv420p,{fade}','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-an',str(op)]
    run(cmd); files.append(str(op))
    r=subprocess.run([FP,'-v','error','-show_entries','format=duration','-of','csv=p=0',str(op)],capture_output=True,text=True,check=True)
    print(os.path.basename(op),r.stdout.strip())

lst=td/'list.txt'
lst.write_text(''.join("file '"+f.replace("'","'\\''")+"'\n" for f in files))
concat=td/'concat_video.mp4'
run([FF,'-y','-v','error','-f','concat','-safe','0','-i',str(lst),'-c','copy',str(concat)])
dur=float(subprocess.run([FP,'-v','error','-show_entries','format=duration','-of','csv=p=0',str(concat)],capture_output=True,text=True,check=True).stdout.strip())
print('CONCAT DURATION',dur)
json.dump({'segs':segs,'actual_concat_duration':dur},open(out/'geometry_lock_timeline.json','w'),ensure_ascii=False,indent=2)
