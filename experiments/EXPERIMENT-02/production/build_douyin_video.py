from pathlib import Path
import subprocess, json, time, os
ROOT=Path(__file__).resolve().parent.parent; P=ROOT/'production'; OUT=P/'douyin'; OUT.mkdir(parents=True,exist_ok=True)
SH=OUT/'shots'; SH.mkdir(exist_ok=True)
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
E1=ROOT.parent/'EXPERIMENT-01'
B=ROOT/'source_candidates'/'pexels_extra'
OLD=E1/'source_candidates'/'pexels'; OLDP=E1/'source_candidates'/'pexels_photos'
FR=[80,151,111,138,136,127,92,135,92] # sum 1062 - 8*6 overlaps = 1014 =33.8s
TOTAL=33.8; XF=0.2
# frame-based boundary starts
BOUND=[0]
for f in FR: BOUND.append(BOUND[-1]+f-6) if len(BOUND)>1 else BOUND.append(f)
# first boundary=80; subsequent = prev+frames-6
BOUND=BOUND[:1]+[80]
for f in FR[1:]: BOUND.append(BOUND[-1]+f-6)
BOUND_SEC=[round(x/30,4) for x in BOUND]
print('boundaries',BOUND_SEC, 'sum',sum(FR)-6*8)
shots=[
 dict(n=1,kind='video',src=B/'pexels_video_35594933.mp4',start=1.2,pre='scale=1080:1920:flags=lanczos',grade='eq=contrast=1.09:saturation=1.12:gamma=0.97:brightness=-0.008'),
 dict(n=2,kind='still',src=OLDP/'lush_river_34997040.jpg',pre='crop=675:1200:462:0,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.06:saturation=1.15:gamma=1.01:brightness=0.005',zoom=.06),
 dict(n=3,kind='video',src=OLD/'paddle_lake_33916655.mp4',start=0.0,pre="crop=810:1440:x='1470+90*t/3.7':y=360,scale=1080:1920:flags=lanczos",grade='eq=contrast=1.06:saturation=1.2:gamma=1.08:brightness=0.008'),
 dict(n=4,kind='still',src=B/'pexels_photo_28436192.jpg',pre='crop=600:1067:500:0,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.05:saturation=1.12:gamma=1.02',zoom=.04),
 dict(n=5,kind='still',src=B/'pexels_photo_31737466.jpg',pre='crop=600:1067:500:0,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.05:saturation=1.12:gamma=1.02',zoom=.03),
 dict(n=6,kind='video',src=OLD/'river_forest_29158867.mp4',start=1.0,pre='scale=1080:1920:flags=lanczos',grade='eq=contrast=1.07:saturation=1.12:gamma=0.98:brightness=0.005'),
 dict(n=7,kind='video',src=OLD/'paddle_aerial_36862413.mp4',start=15.0,pre='crop=1215:2160:1312:0,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.06:saturation=1.08:gamma=1.02'),
 dict(n=8,kind='still',src=OLDP/'forest_stream_9516471.jpg',pre='crop=675:1200:462:0,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.06:saturation=1.13:gamma=1.0',zoom=.06),
 dict(n=9,kind='video',src=OLD/'misty_forest_29792616.mp4',start=3.0,pre="scale=1160:2062:flags=lanczos,crop=1080:1920:x='40+30*t/3.07':y='60+30*t/3.07'",grade='eq=contrast=1.08:saturation=1.02:gamma=0.92:brightness=-0.04'),
]
def run(cmd,log):
 t=time.time(); r=subprocess.run(cmd,capture_output=True,text=True); dt=time.time()-t
 with open(log,'a') as f: f.write('\n### '+ ' '.join(str(x) for x in cmd)+'\n'); f.write(r.stderr[-2000:])
 if r.returncode: print(r.stderr[-3000:]); raise SystemExit(r.returncode)
 return round(dt,2)
log=P/'douyin'/'build.log'; log.write_text('')
for i,s in enumerate(shots):
 n=s['n']; fr=FR[i]; dur=fr/30; ov=OUT/'overlays'/f'douyin_{n:02d}.png'
 cmd=[FF,'-y','-v','error']
 if s['kind']=='video': cmd += ['-ss',str(s['start']),'-t',str(dur),'-i',str(s['src'])]
 else: cmd += ['-i',str(s['src'])]
 cmd += ['-loop','1','-framerate','30','-t',str(dur),'-i',str(ov)]
 if s['kind']=='video':
  base=f"[0:v]setpts=PTS-STARTPTS,fps=30,{s['pre']},{s['grade']}[base]"
 else:
  base=f"[0:v]{s['pre']},zoompan=z='1+{s['zoom']}*on/{fr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={fr}:s=1080x1920:fps=30,{s['grade']}[base]"
 fi=0.02 if n==1 else .20; fo=max(0.1,round(dur-.48,2))
 txt=f"[1:v]format=rgba,fade=t=in:st={fi}:d=0.18:alpha=1,fade=t=out:st={fo}:d=0.20:alpha=1[txt]"
 fc=base+';'+txt+f';[base][txt]overlay=0:0:shortest=1,format=yuv420p[v]'
 out=SH/f'douyin_{n:02d}.mp4'
 if os.environ.get('SKIP_SHOTS')=='1' and out.exists():
     print('skip existing shot',n); continue
 cmd += ['-filter_complex',fc,'-map','[v]','-frames:v',str(fr),'-r','30','-an','-c:v','libx264','-preset','fast','-crf','16',str(out)]
 dt=run(cmd,log); print('shot',n,'frames',fr,'secs',dur,dt)
# xfade master
cmd=[FF,'-y','-v','error']
for i in range(9): cmd += ['-i',str(SH/f'douyin_{i+1:02d}.mp4')]
cmd += ['-i',str(P/'audio_mix_douyin.wav')]
fc=[]; cur='[0:v]'
for i in range(1,9):
 outl=f'[vx{i}]' if i<8 else '[vq]'; off=round(BOUND[i]/30-XF,5)
 fc.append(f"{cur}[{i}:v]xfade=transition=fade:duration={XF}:offset={off}{outl}"); cur=outl
fc.append(f"{cur}vignette=PI/5,fade=t=in:st=0:d=0.12,fade=t=out:st=33.50:d=0.30,format=yuv420p[v]")
final=OUT/'MAICUT_EXPERIMENT-02_DOUYIN_1080x1920_33.8s.mp4'
cmd += ['-filter_complex',';'.join(fc),'-map','[v]','-map','9:a','-t','33.8','-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-profile:v','high','-level','4.2','-r','30','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart','-metadata','title=去万宁，别只冲浪｜万宁雨林桨板 抖音版','-metadata','comment=MAICUT EXPERIMENT-02 concept film; illustrative Pexels footage, not Wanning on-site','-shortest',str(final)]
dt=run(cmd,log); print('master',dt,final)
(OUT/'timeline.json').write_text(json.dumps({'title':'去万宁，别只冲浪 (抖音版)','video':final.name,'fps':30,'duration':TOTAL,'shots_frames':FR,'boundaries_sec':BOUND_SEC,'xfade':XF,'voice':json.loads((P/'voice_timeline_douyin.json').read_text())},ensure_ascii=False,indent=2))
print('duration probe:',subprocess.run([FP,'-v','error','-show_entries','format=duration,size:stream=width,height,r_frame_rate,nb_frames','-of','json',str(final)],capture_output=True,text=True).stdout[:500])
