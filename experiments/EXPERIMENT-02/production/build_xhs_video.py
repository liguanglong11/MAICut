from pathlib import Path
import subprocess,json,time,os
ROOT=Path(__file__).resolve().parent.parent; P=ROOT/'production'; OUT=P/'xiaohongshu'; OUT.mkdir(parents=True,exist_ok=True); SH=OUT/'shots'; SH.mkdir(exist_ok=True)
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'; E1=ROOT.parent/'EXPERIMENT-01'; B=ROOT/'source_candidates'/'pexels_extra'; OLD=E1/'source_candidates'/'pexels'; OLDP=E1/'source_candidates'/'pexels_photos'
FR=[126,236,225,363,229,259,300,158]; TOTAL=61.8; XF=.2
BOUND=[0,126,356,575,932,1155,1408,1702,1854]; BOUND_SEC=[round(x/30,4) for x in BOUND]
shots=[
 dict(n=1,kind='still',src=OLDP/'lush_river_34997040.jpg',pre='crop=900:1200:350:0,scale=1080:1440:flags=lanczos',grade='eq=contrast=1.05:saturation=1.14:gamma=1.0:brightness=.004',zoom=.05),
 dict(n=2,kind='video',src=OLD/'river_forest_29158867.mp4',start=.5,pre='crop=2160:2880:0:0,scale=1080:1440:flags=lanczos',grade='eq=contrast=1.06:saturation=1.13:gamma=.98:brightness=.004'),
 dict(n=3,kind='video',src=OLD/'paddle_lake_33916655.mp4',start=0,pre="crop=1620:2160:x='1050+250*t/7.5':y=0,scale=1080:1440:flags=lanczos",grade='eq=contrast=1.06:saturation=1.18:gamma=1.08:brightness=.007'),
 dict(n=4,kind='still',src=B/'pexels_photo_28436192.jpg',pre='crop=800:1067:400:0,scale=1080:1440:flags=lanczos',grade='eq=contrast=1.05:saturation=1.12:gamma=1.02',zoom=.04),
 dict(n=5,kind='still',src=B/'pexels_photo_35352787.jpg',pre='crop=1600:2133:0:133,scale=1080:1440:flags=lanczos',grade='eq=contrast=1.06:saturation=1.12:gamma=1.0',zoom=.05),
 dict(n=6,kind='still',src=B/'pexels_photo_8191867.jpg',pre='scale=1080:1440:flags=lanczos',grade='eq=contrast=1.08:saturation=1.05:gamma=.92:brightness=-.012',zoom=.05),
 dict(n=7,kind='video',src=OLD/'paddle_lake_33916655.mp4',start=4.5,pre="crop=1620:2160:x='1060+280*t/10':y=0,scale=1080:1440:flags=lanczos",grade='eq=contrast=1.06:saturation=1.18:gamma=1.06:brightness=.005'),
 dict(n=8,kind='video',src=OLD/'misty_forest_29792616.mp4',start=3.0,pre="scale=1200:2133:flags=lanczos,crop=1080:1440:x='0+120*t/5.27':y='300+60*t/5.27'",grade='eq=contrast=1.08:saturation=1.02:gamma=.92:brightness=-.04'),
]
def run(cmd,log):
 t=time.time(); r=subprocess.run(cmd,capture_output=True,text=True); dt=round(time.time()-t,2)
 open(log,'a').write('\n### '+' '.join(str(x) for x in cmd)+'\n'+r.stderr[-1500:])
 if r.returncode: print(r.stderr[-3000:]); raise SystemExit(r.returncode)
 return dt
log=OUT/'build.log'; log.write_text('')
for i,s in enumerate(shots):
 n=s['n']; fr=FR[i]; dur=fr/30; ov=OUT/'overlays'/f'xhs_{n:02d}.png'; out=SH/f'xhs_{n:02d}.mp4'
 if os.environ.get('SKIP_SHOTS')=='1' and out.exists(): print('skip',n); continue
 cmd=[FF,'-y','-v','error']
 if s['kind']=='video': cmd += ['-ss',str(s['start']),'-t',str(dur),'-i',str(s['src'])]
 else: cmd += ['-i',str(s['src'])]
 cmd += ['-loop','1','-framerate','30','-t',str(dur),'-i',str(ov)]
 if s['kind']=='video': base=f"[0:v]setpts=PTS-STARTPTS,fps=30,{s['pre']},{s['grade']}[base]"
 else: base=f"[0:v]{s['pre']},zoompan=z='1+{s['zoom']}*on/{fr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={fr}:s=1080x1440:fps=30,{s['grade']}[base]"
 fi=.02 if n==1 else .24; fo=max(.1,round(dur-.42,2))
 txt=f"[1:v]format=rgba,fade=t=in:st={fi}:d=0.20:alpha=1,fade=t=out:st={fo}:d=0.20:alpha=1[txt]"
 fc=base+';'+txt+f';[base][txt]overlay=0:0:shortest=1,scale=1080:1440:flags=lanczos:out_range=limited,format=yuv420p,setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709[v]'
 cmd += ['-filter_complex',fc,'-map','[v]','-frames:v',str(fr),'-r','30','-an','-c:v','libx264','-preset','fast','-crf','16',str(out)]
 print('shot',n,run(cmd,log));
cmd=[FF,'-y','-v','error']
for i in range(8): cmd += ['-i',str(SH/f'xhs_{i+1:02d}.mp4')]
cmd += ['-i',str(P/'audio_mix_xhs.wav')]
fc=[]; cur='[0:v]'
for i in range(1,8):
 outl=f'[vx{i}]' if i<7 else '[vq]'; off=round(BOUND[i]/30-XF,5)
 fc.append(f"{cur}[{i}:v]xfade=transition=fade:duration={XF}:offset={off}{outl}"); cur=outl
fc.append(f"{cur}fade=t=in:st=0:d=0.15,fade=t=out:st=61.40:d=0.40,format=yuv420p[v]")
final=OUT/'MAICUT_EXPERIMENT-02_XIAOHONGSHU_1080x1440_61.8s.mp4'
cmd += ['-filter_complex',';'.join(fc),'-map','[v]','-map','8:a','-t','61.8','-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-profile:v','high','-level','4.2','-r','30','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart','-metadata','title=万宁雨林桨板｜第一次去先问清这6件事 小红书版','-metadata','comment=MAICUT EXPERIMENT-02 concept film; illustrative Pexels footage, not Wanning on-site','-shortest',str(final)]
dt=run(cmd,log); print('master',dt,final)
(OUT/'timeline.json').write_text(json.dumps({'title':'万宁雨林桨板｜第一次去先问清这6件事 (小红书版)','video':final.name,'fps':30,'duration':TOTAL,'shots_frames':FR,'boundaries_sec':BOUND_SEC,'xfade':XF,'voice':json.loads((P/'voice_timeline_xiaohongshu.json').read_text())},ensure_ascii=False,indent=2))
print(subprocess.run([FP,'-v','error','-show_entries','format=duration,size:stream=width,height,r_frame_rate,nb_frames','-of','json',str(final)],capture_output=True,text=True).stdout[:500])
