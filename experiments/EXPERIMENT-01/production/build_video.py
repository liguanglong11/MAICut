#!/usr/bin/env python3
from pathlib import Path
import subprocess, json, time, math
ROOT=Path(__file__).resolve().parent.parent
PROD=ROOT/'production'; SHOTS=PROD/'shots'; FINAL=PROD/'final'; PRE=PROD/'preview'
for d in [SHOTS,FINAL,PRE]: d.mkdir(parents=True,exist_ok=True)
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
SRC=ROOT/'source_candidates'/'pexels'
PH=ROOT/'source_candidates'/'pexels_photos'
MUSIC=ROOT.parents[1]/'materials'/'music'/'gO5OUj9XwF.mp3'   # Coverr 'Jungle Expedition'
XF=0.3
BOUND=[0.0,3.6,7.2,12.0,15.6,19.2,22.8,26.4,30.0]
DUR=[3.6,3.9,5.1,3.9,3.9,3.9,3.9,3.9]
# (source is still or video, start, crop/scale pre, grade, zoom)
SHOT_DEFS=[
 dict(n=1,src=SRC/'river_forest_29158867.mp4',kind='video',start=0.0,
      pre='scale=1080:1920:flags=lanczos',grade='eq=contrast=1.05:saturation=1.15:gamma=0.96:brightness=0.012'),
 dict(n=2,src=PH/'jungle_waterfall_36129931.jpg',kind='still',
      pre='crop=675:1200:(iw-675)*0.55:0,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.06:saturation=1.18:gamma=1.04:brightness=0.010',zoom=0.08),
 dict(n=3,src=SRC/'paddle_lake_33916655.mp4',kind='video',start=0.5,
      pre='crop=810:1440:1515:360,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.06:saturation=1.22:gamma=1.10:brightness=0.010'),
 dict(n=4,src=PH/'lush_river_34997040.jpg',kind='still',
      pre='crop=675:1200:462:0,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.05:saturation=1.14:gamma=1.02:brightness=0.004',zoom=0.07),
 dict(n=5,src=PH/'paddleboard_maldives_29359988.jpg',kind='still',
      pre='crop=810:1440:400:850,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.04:saturation=1.12:gamma=0.98:brightness=-0.005',zoom=0.035),
 dict(n=6,src=SRC/'tropical_kayaks_38629994.mp4',kind='video',start=1.0,
      pre='crop=810:1440:1515:360,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.06:saturation=1.15:gamma=1.02:brightness=0.004'),
 dict(n=7,src=PH/'iguazu_falls_30785013.jpg',kind='still',
      pre='crop=596:1060:552:0,scale=1080:1920:flags=lanczos',grade='eq=contrast=1.06:saturation=1.12:gamma=1.00:brightness=-0.005',zoom=0.06),
 dict(n=8,src=SRC/'misty_forest_29792616.mp4',kind='video',start=3.0,
      pre='scale=1080:1920:flags=lanczos',grade='eq=contrast=1.08:saturation=1.06:gamma=0.92:brightness=-0.035'),
]

def probe(p):
    q=subprocess.run([FP,'-v','error','-print_format','json','-show_entries','format=duration,size:stream=width,height,r_frame_rate,nb_frames,codec_name','-of','json',str(p)],capture_output=True,text=True)
    return json.loads(q.stdout) if q.returncode==0 else {}

def run(label,cmd,logf):
    t0=time.time(); p=subprocess.run(cmd,capture_output=True,text=True)
    dt=time.time()-t0
    with open(logf,'a') as f:
        f.write('\n### '+label+' ('+f'{dt:.2f}s)\n'+' '.join(cmd)+'\n')
        if p.returncode: f.write('STDERR:\n'+p.stderr[-5000:]+'\n')
    print(label,'exit',p.returncode,'secs',round(dt,2),flush=True)
    if p.returncode: print(p.stderr[-3000:]); raise SystemExit(p.returncode)
    return dt

logf=PROD/'build_video.log'
if logf.exists(): logf.write_text('')
# 1) per-shot renders
for i,s in enumerate(SHOT_DEFS):
    n=s['n']; d=DUR[i]; frames=round(d*30); ov=PROD/'overlays'/f'overlay_{n:02d}.png'
    base_in = [FF,'-y','-v','error']
    if s['kind']=='video':
        base_in += ['-ss',str(s['start']),'-t',str(d),'-i',str(s['src'])]
    else:
        base_in += ['-i',str(s['src'])]
    cmd=base_in+['-loop','1','-framerate','30','-t',str(d),'-i',str(ov)]
    if s['kind']=='video':
        base=f"[0:v]setpts=PTS-STARTPTS,fps=30,{s['pre']},{s['grade']}[base]"
    else:
        # one still frame -> zoompan outputs frames frames, using on to compute a smooth push-in
        base=f"[0:v]{s['pre']},zoompan=z='1+{s['zoom']}*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1080x1920:fps=30,{s['grade']}[base]"
    txt=f"[1:v]format=rgba,fade=t=in:st=0.40:d=0.30:alpha=1,fade=t=out:st={d-0.65}:d=0.28:alpha=1[txt]"
    fc=base+';'+txt+f';[base][txt]overlay=0:0:shortest=1,format=yuv420p[v]'
    out=SHOTS/f'shot_{n:02d}.mp4'
    cmd += ['-filter_complex',fc,'-map','[v]','-frames:v',str(frames),'-r','30','-an','-c:v','libx264','-preset','fast','-crf','16',str(out)]
    run(f'shot{n:02d}',cmd,logf)
    q=probe(out); print(' ',s['src'].name,'->',q.get('streams',[{}])[0].get('width'),q.get('streams',[{}])[0].get('height'),q.get('format',{}).get('duration'),'frames',q.get('streams',[{}])[0].get('nb_frames'),flush=True)

# 2) master: xfade chain + audio + final grade/fades
cmd=[FF,'-y','-v','error']
for i in range(8): cmd += ['-i',str(SHOTS/f'shot_{i+1:02d}.mp4')]
cmd += ['-t','30','-i',str(MUSIC)]
fc=[]; cur='[0:v]'
for i in range(1,8):
    outl=f'[vx{i}]' if i<7 else '[vq]'
    trans='fadeblack' if i==7 else 'fade'
    fc.append(f"{cur}[{i}:v]xfade=transition={trans}:duration={XF}:offset={BOUND[i]-XF}{outl}")
    cur=outl
fc.append(f"{cur}vignette=PI/5,fade=t=in:st=0:d=0.45,fade=t=out:st=29.45:d=0.50,format=yuv420p[vfinal]")
# audio from music: first 30s, fades, loudness normalized to -14 LUFS
fc.append('[8:a]atrim=start=0:duration=30,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.65,afade=t=out:st=27.5:d=2.5,loudnorm=I=-14:TP=-1.0:LRA=7,aresample=48000,aformat=channel_layouts=stereo[aout]')
final=FINAL/'MAICUT_EXPERIMENT-01_RAINFOREST_SUP_30s_1080x1920.mp4'
cmd += ['-filter_complex',';'.join(fc),'-map','[vfinal]','-map','[aout]','-t','30','-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-profile:v','high','-level','4.2','-r','30','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart','-metadata','title=雨林之上 — Rainforest SUP','-metadata','comment=MAICUT EXPERIMENT-01 concept film; footage Pexels; music Coverr Jungle Expedition',str(final)]
run('master',cmd,logf)
q=probe(final); print('FINAL',json.dumps(q,ensure_ascii=False)[:1000])

# 3) timeline + SRT (reusable)
tl={
 'title':'雨林之上 — Rainforest SUP (MAICUT EXPERIMENT-01)',
 'format':{'aspect':'9:16','resolution':'1080x1920','fps':30,'target_duration':30.0,'video':'H.264 High / yuv420p','audio':'AAC 192k 48k stereo'},
 'timeline':[],
 'music':{'file':'materials/music/gO5OUj9XwF.mp3','title':'Jungle Expedition','source':'Coverr','license':'Coverr License (free commercial use, attribution not required)','start':0.0,'duration':30.0,'loudnorm':'I=-14 TP=-1.0 LRA=7'},
 'transitions':{'type':'xfade/fade; last boundary fadeblack','duration':0.3,'offsets':[round(BOUND[i]-XF,2) for i in range(1,8)]},
 'sources':[]
}
captions={
 1:('你试过\n在雨林里划 SUP 吗？','Have you ever paddled a rainforest river?'),
 2:('把城市，\n留在岸上。','Leave the city on the shore.'),
 3:('划进一片\n会呼吸的绿','Paddle into the living green.'),
 4:('沿着水声\n往深处去','Follow the water.'),
 5:('站起来\n世界就慢了','Stand up. Slow down.'),
 6:('把夏天\n过成一场探险','Turn summer into an adventure.'),
 7:('这个夏天\n去雨林划 SUP','Your rainforest SUP escape.'),
 8:('雨林之上\nRAINFOREST SUP\n去雨林，划进夏天。','Concept film.')
}
for i,s in enumerate(SHOT_DEFS):
    tl['timeline'].append({'shot':s['n'],'start':BOUND[i],'end':BOUND[i+1],'duration':DUR[i],'source':s['src'].name,'kind':s['kind'],'start_in_source':s.get('start',0),'overlay':f'production/overlays/overlay_{s["n"]:02d}.png','caption_zh':captions[s['n']][0],'caption_en':captions[s['n']][1]})
with open(PROD/'timeline.json','w') as f: json.dump(tl,f,ensure_ascii=False,indent=2)
with open(PROD/'MAICUT_EXPERIMENT-01_RAINFOREST_SUP.srt','w') as f:
    for i,s in enumerate(SHOT_DEFS):
        st=BOUND[i]+0.35; en=BOUND[i+1]-0.15
        def tc(sec):
            h=int(sec//3600); m=int(sec%3600//60); s2=sec%60; return f'{h:02d}:{m:02d}:{s2:06.3f}'.replace('.',',')
        f.write(f'{i+1}\n{tc(st)} --> {tc(en)}\n{captions[s["n"]][0]}\n\n')
print('wrote timeline + srt')
