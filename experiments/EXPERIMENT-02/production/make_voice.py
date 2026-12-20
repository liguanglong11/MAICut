from pathlib import Path
import json, numpy as np, subprocess, wave
ROOT=Path(__file__).resolve().parent.parent
START={'douyin':[0.15,2.75,7.55,11.09,15.49,19.80,23.84,26.70,31.01],
       'xiaohongshu':[0.10,4.28,11.94,19.27,31.16,38.56,47.11,56.89]}
TOTAL={'douyin':33.80,'xiaohongshu':61.80}
BOUND={'douyin':[0,2.68,7.50,11.00,15.40,19.74,23.78,26.63,30.93,33.80],
       'xiaohongshu':[0,4.20,11.85,19.17,31.08,38.49,46.94,56.73,61.80]}
SR=48000
for name in ['douyin','xiaohongshu']:
    probe=json.load(open(ROOT/'production'/'audio_tests'/f'{name}_probe.json'))
    assert len(probe['lines'])==len(START[name])
    track=np.zeros(round(TOTAL[name]*SR),dtype=np.float32); meta=[]
    prev_end=0
    for i,(rec,st) in enumerate(zip(probe['lines'],START[name])):
        p=ROOT/rec['file']; assert p.exists(), p
        raw=subprocess.run(['/Users/wang/.local/bin/ffmpeg','-v','error','-i',str(p),'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True,check=True).stdout
        a=np.frombuffer(raw,dtype=np.float32).copy(); s=round(st*SR); e=s+len(a)
        assert s>=prev_end, (name,i,'overlap')
        assert e<=len(track), (name,i,'overrun')
        track[s:e]+=a; prev_end=e
        meta.append({'line':i+1,'text':rec['text'],'voice_start':st,'voice_end':round(e/SR,3),'file':rec['file']})
    out=ROOT/'production'/f'voice_{name}.wav'
    with wave.open(str(out),'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(track,-1,1)*32767).astype('<i2').tobytes())
    (ROOT/'production'/f'voice_timeline_{name}.json').write_text(json.dumps({'voice':probe['voice'],'rate':probe['rate'],'total':TOTAL[name],'shots':BOUND[name],'lines':meta},ensure_ascii=False,indent=2))
    print(name,'voice length',round(len(track)/SR,2),'last voice end',round(prev_end/SR,2),'bytes',out.stat().st_size)
