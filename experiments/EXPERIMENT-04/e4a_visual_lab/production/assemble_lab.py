import subprocess,json,os,math
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cards=os.path.join(root,'production','cards'); out=os.path.join(root,'evidence','outputs'); td=os.path.join(root,'production','segments'); os.makedirs(td,exist_ok=True)
segs=[('title',3.2),('input',3.8),('baseline',3.0),('3dclip',4.041667),('direct',3.2),('aiclip',2.041667),('compare',3.8),('walls',5.0),('other',4.0),('value',4.4),('end',4.0)]
def run(cmd): subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
files=[]
for i,(name,d) in enumerate(segs):
    op=os.path.join(td,f'{i:02d}_{name}.mp4')
    if name=='3dclip':
        cmd=[FF,'-y','-v','error','-i',os.path.join(out,'3d_base_unfold_1920x1080_24fps.mp4'),'-an','-vf',f'fps=30,format=yuv420p,fade=t=in:st=0:d=0.25,fade=t=out:st={d-0.25:.4f}:d=0.25','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p',op]
    elif name=='aiclip':
        cmd=[FF,'-y','-v','error','-i',os.path.join(out,'direct_ai_ltx25_unfold.mp4'),'-an','-vf',f'fps=30,scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,format=yuv420p,fade=t=in:st=0:d=0.22,fade=t=out:st={d-0.22:.4f}:d=0.22','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p',op]
    else:
        img=os.path.join(cards,f'card_{name}.png')
        cmd=[FF,'-y','-v','error','-loop','1','-framerate','30','-i',img,'-t',str(d),'-r','30','-vf',f'format=yuv420p,fade=t=in:st=0:d=0.22,fade=t=out:st={d-0.22:.4f}:d=0.22','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-an',op]
    run(cmd); files.append(op)
# probe actual durations
for f in files:
    r=subprocess.run([FP,'-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True,check=True); print(os.path.basename(f),r.stdout.strip())
lst=os.path.join(td,'list.txt')
open(lst,'w').write(''.join("file '"+f.replace("'","'\\''")+"'\n" for f in files))
concat=os.path.join(td,'concat_video.mp4')
run([FF,'-y','-v','error','-f','concat','-safe','0','-i',lst,'-c','copy',concat])
r=subprocess.run([FP,'-v','error','-show_entries','format=duration','-of','csv=p=0',concat],capture_output=True,text=True,check=True); dur=float(r.stdout.strip()); print('CONCAT DURATION',dur)
json.dump({'segments':segs,'actual_concat_duration':dur},open(os.path.join(out,'lab_timeline.json'),'w'),ensure_ascii=False,indent=2)
