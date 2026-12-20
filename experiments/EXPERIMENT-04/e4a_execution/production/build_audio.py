#!/usr/bin/env python3
"""E4-A LUMA — original procedural score + TTS mix. No paid music/samples."""
from pathlib import Path
import numpy as np, subprocess, json, wave, math
from numpy.fft import rfft, irfft

ROOT = Path(__file__).resolve().parent
SR = 48000
rng = np.random.default_rng(20261221)
FFMPEG='/Users/wang/.local/bin/ffmpeg'

def decode(path):
    raw=subprocess.run([FFMPEG,'-v','error','-i',str(path),'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True,check=True).stdout
    return np.frombuffer(raw,dtype=np.float32).astype(np.float64).copy()

def write_wav(path, a):
    a=np.clip(a,-1,1)
    if a.ndim==1: a=np.column_stack([a,a])
    pcm=(a*32767).astype('<i2')
    with wave.open(str(path),'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())

def midi(n): return 440.0 * 2**((n-69)/12)

def fconv(a,b):
    n=1 << (len(a)+len(b)-2).bit_length()
    return np.fft.irfft(np.fft.rfft(a,n)*np.fft.rfft(b,n),n)[:len(a)+len(b)-1]

def lp_noise(x, cutoff):
    X=rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X[f>cutoff]=0
    return irfft(X,len(x))

def smoothstep(x): return x*x*(3-2*x)

def add(buf, sig, start, pan=0.0, gain=1.0):
    n=len(buf); s=max(0,int(round(start*SR))); m=min(len(sig), n-s)
    if m<=0: return
    # constant-power pan; small pan only, keep centre intelligible
    a=(pan+1)*math.pi/4
    buf[s:s+m,0]+=sig[:m]*gain*math.cos(a)
    buf[s:s+m,1]+=sig[:m]*gain*math.sin(a)

def pad_note(f, dur, amp):
    n=int(dur*SR); t=np.arange(n)/SR
    env=np.clip(t/.9,0,1)*np.clip((dur-t)/.9,0,1)
    # soft detuned choral pad
    v=0.55*np.sin(2*np.pi*f*0.9993*t+0.3)+0.45*np.sin(2*np.pi*f*1.0007*t+1.1)
    v+=.13*np.sin(2*np.pi*2*f*t+0.5)+.05*np.sin(2*np.pi*3*f*t+.7)
    return amp*env*v

def piano(f, amp=0.1, dur=2.1, bright=1.0):
    n=int(dur*SR); t=np.arange(n)/SR
    # felt-piano-ish additive partials, slightly inharmonic; soft hammer onset
    att=.004+.012*bright
    env=(1-np.exp(-t/att))*np.exp(-t*1.35)*(1/(1+.6*t))
    v=np.zeros(n)
    for k,a,stretch in [(1,1.0,0),(2,.28,0.002),(3,.12,.004),(4,.055,.007),(5,.03,.01),(6,.018,.013)]:
        v+=a*np.exp(-t*k*.40)*np.sin(2*np.pi*f*k*(1+stretch)*t+.2*k)
    # tiny soft hammer noise
    v+=.012*np.random.default_rng(int(f*7)).standard_normal(n)*np.exp(-t*55)
    return amp*env*v

def bell(f, amp=.04, dur=2.0):
    n=int(dur*SR); t=np.arange(n)/SR
    env=(1-np.exp(-t/.004))*np.exp(-t*3.1)
    return amp*env*(np.sin(2*np.pi*f*t)+.24*np.sin(2*np.pi*2.01*f*t)+.1*np.sin(2*np.pi*3.02*f*t))

def noise_whoosh(dur, amp=.04, lo=300, hi=2500):
    n=int(dur*SR); t=np.arange(n)/SR
    x=np.random.default_rng(20261221).standard_normal(n)
    x=lp_noise(x,hi)
    x=x-lp_noise(x,lo)
    env=np.sin(np.pi*np.clip(t/dur,0,1))**1.45
    return amp*env*x

def click(amp=.11, f=1600):
    n=int(.1*SR); t=np.arange(n)/SR
    env=np.exp(-t*55)*(1-np.exp(-t*600))
    return amp*env*(np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*.5*t)+.12*np.random.default_rng(int(f)).standard_normal(n))

def make_ir(seed, length=2.6, rate=2.4):
    n=int(length*SR); t=np.arange(n)/SR
    r=np.random.default_rng(seed)
    x=r.standard_normal(n)
    x=lp_noise(x,4800)
    ir=x*np.exp(-t*rate)*(1-np.exp(-t*90))
    ir[:int(.012*SR)]*=np.linspace(0,1,int(.012*SR))
    ir/=np.sqrt(np.sum(ir*ir))
    return ir

IRL,IRR=make_ir(101),make_ir(202)

def reverb(sig):
    # true stereo approximate; return L/R
    return fconv(sig,IRL), fconv(sig,IRR)

# timings are file-start times (TTS has ~0.17s lead-in); voice energy is what matters.
H_VOICE={
 'hL1':(.55,'夜，有时候很长。'), 'hL2':(4.15,'打开。一小片黄昏，落在桌上。'),
 'hL3':(9.45,'三档光。'), 'hL4':(12.70,'四段折叠。USB-C 充电，最长八小时。'),
 'hL5':(18.20,'合上，带走。'), 'hL6':(20.80,'LUMA 露玛。把黄昏，带在身边。')
}
V_VOICE={
 'v1':(.30,'夜，很长。'), 'v2':(2.95,'打开。一小片黄昏。'),
 'v3':(6.40,'三档光，四段折叠。'), 'v4':(9.40,'USB-C，最长八小时。'),
 'v5':(12.85,'LUMA 露玛。')
}
TEXTS=H_VOICE|V_VOICE

def build(dur, fmt, voice_map, pad_events, piano_events, bell_events, sfx):
    n=int(dur*SR); music=np.zeros((n,2)); voice=np.zeros(n); vmeta={}
    for key,(start,text) in voice_map.items():
        a=decode(ROOT/'audio_src'/f'{key}.mp3')
        s=int(round(start*SR)); m=min(len(a),n-s); voice[s:s+m]+=a[:m]*.83
        e=np.abs(a); idx=np.where(e>max(e.max()*.006,.0015))[0]
        vmeta[key]={'text':text,'file_start':start,'speech_onset':round(start+idx[0]/SR,3),'speech_end':round(start+idx[-1]/SR,3)}
    # pads
    for k,(t0,d,notes,amp) in enumerate(pad_events):
        for j,mi in enumerate(notes):
            sig=pad_note(midi(mi),d,amp/(1+(j*.16)))
            add(music,sig,t0,pan=.28*math.sin(j*1.7+k),gain=1)
    # bass: root one octave below; subtle
    for k,(t0,d,notes,amp) in enumerate(pad_events):
        add(music,np.sin(2*np.pi*midi(notes[0]-12)*np.arange(int(d*SR))/SR)*amp*.45*np.clip(np.arange(int(d*SR))/SR/1.4,0,1)*np.clip((d-np.arange(int(d*SR))/SR)/1.4,0,1),t0,pan=0)
    # piano with pan (left/right hand)
    for idx,(t0,notes,amp) in enumerate(piano_events):
        for j,mi in enumerate(notes):
            sig=piano(midi(mi),amp/(1+.12*j),dur=min(2.4, max(.9, dur-t0)))
            add(music,sig,t0+j*.018,pan=-.16+.12*j,gain=.92)
    # bells
    for i,(t0,mi,amp) in enumerate(bell_events):
        add(music,bell(midi(mi),amp),t0,pan=.18 if i%2 else -.16,gain=.9)
    # SFX
    for (t0,sig,pan,gain) in sfx:
        add(music,sig,t0,pan=pan,gain=gain)
    # original reverb for music bus (wet only)
    dry=music.copy()
    for ch,ir in [(0,IRL),(1,IRR)]:
        music[:,ch]=dry[:,ch]*.72 + fconv(dry[:,ch],ir)[:n]*.28
    # soft air/room bed
    air=lp_noise(rng.standard_normal(n),700)*.0065
    air*=np.sin(np.pi*np.clip(np.arange(n)/SR/max(dur,.01),0,1))**.6
    music[:,0]+=air; music[:,1]+=np.roll(air,19)
    # gentle ducking from voice energy
    env=np.convolve(np.abs(voice),np.ones(int(.10*SR))/(int(.10*SR)),mode='same')
    active=np.clip(env/(.035+1e-9),0,1)
    music*= (1-.30*active)[:,None]
    print(fmt,'rms voice',round(float(np.sqrt(np.mean(voice*voice))),4),'rms music after duck',round(float(np.sqrt(np.mean(music*music))),4))
    # overall fade in/out
    tt=np.arange(n)/SR
    fin=np.clip(tt/.55,0,1); fout=np.clip((dur-tt)/.55,0,1)
    fade=fin*fout
    mix=music + voice[:,None]*.90
    mix*=fade[:,None]
    # trim/normalize conservatively before loudnorm
    peak=np.abs(mix).max(); mix*= (.87/max(peak,1e-9))
    write_wav(ROOT/'audio_src'/f'mix_{fmt}_pre.wav',mix)
    # render voice-only timing metadata
    (ROOT/'audio_src'/f'voice_{fmt}_timeline.json').write_text(json.dumps(vmeta,ensure_ascii=False,indent=2))
    return vmeta

def hudur_events():
    pads=[(0.0,4.9,[50,57,64,69,76],.055),
          (4.2,4.8,[43,50,57,62,66,69],.052),
          (8.5,4.6,[50,57,61,64,69,73],.050),
          (12.7,4.6,[47,54,57,62,66,69],.050),
          (17.2,4.2,[43,50,57,62,67,69],.050),
          (20.8,4.2,[50,57,64,66,69,76],.056)]
    piano=[(.55,[62],.095),(1.55,[69],.065),(2.55,[66],.055),(3.25,[64],.05),
            (4.05,[62],.075),(4.45,[66],.07),(4.85,[69],.07),(5.25,[74],.07),(5.65,[76],.068),(6.05,[78],.07),
            (6.45,[69,74,78],.085),(7.25,[73],.06),(7.85,[76],.058),(8.6,[74],.060),(9.35,[73],.055),
            (9.95,[69],.052),(10.55,[71],.052),(11.05,[73],.055),(11.6,[76],.055),(12.15,[69],.05),
            (12.75,[73],.06),(13.2,[69],.052),(13.65,[66],.052),(14.1,[64],.052),(14.55,[62],.055),
            (15.0,[66],.047),(15.45,[64],.047),(15.9,[62],.05),(16.35,[57],.05),(17.05,[62],.045),
            (18.15,[64],.05),(18.9,[57],.04),(19.5,[62],.045),(20.0,[69],.045),
            (20.82,[62,66,69,74,78],.078),(22.0,[69],.04),(23.0,[73],.03)]
    bells=[(6.43,81,.040),(9.42,78,.028),(9.95,81,.03),(10.95,86,.025),(17.7,81,.023),(20.8,86,.03),(23.0,93,.018)]
    sfx=[(3.93,click(.085,1900).astype(float),-.12,1.0),
         (4.02,noise_whoosh(2.25,.037),0,1),
         (6.44,noise_whoosh(.65,.025,500,3500),.1,1),
         (14.18,click(.06,1300),.12,1),(14.95,click(.055,1150),-.15,1),
         (15.72,click(.052,1050),.1,1),(16.48,click(.05,950),-.1,1),
         (18.05,click(.06,1600),0,1),
         (20.62,noise_whoosh(.85,.026),0,1)]
    return pads,piano,bells,sfx

def vdur_events():
    pads=[(0.0,3.8,[50,57,64,69,76],.054),(3.0,3.8,[43,50,57,62,66],.050),
          (6.4,3.4,[50,57,61,64,69],.050),(9.4,3.4,[47,54,57,62,66],.049),(12.6,2.4,[50,57,64,66,69,76],.054)]
    piano=[(.25,[62],.085),(1.15,[69],.055),(2.1,[66],.05),
           (2.95,[62],.065),(3.3,[66],.06),(3.7,[69],.06),(4.1,[74],.062),(4.55,[76],.06),
           (6.4,[69,74,78],.075),(7.1,[73],.055),(7.6,[76],.052),(8.2,[74],.05),
           (9.4,[73],.055),(9.8,[69],.048),(10.2,[66],.048),(10.65,[64],.048),(11.05,[62],.05),
           (12.8,[62,66,69,74,78],.072),(13.7,[69],.035)]
    bells=[(4.4,81,.035),(6.4,78,.025),(6.9,81,.024),(7.4,86,.022),(8.4,81,.025),(12.65,86,.03)]
    sfx=[(2.88,click(.08,1800),-.1,1),(3.0,noise_whoosh(2.2,.034),0,1),
         (6.42,noise_whoosh(.6,.025,500,3500),.1,1),
         (10.06,click(.055,1200),.1,1),(10.75,click(.05,1050),-.15,1),
         (11.45,click(.05,950),.1,1),
         (12.58,noise_whoosh(.75,.026),0,1)]
    return pads,piano,bells,sfx

def run():
    hm=build(25.0,'h',H_VOICE,*hudur_events())
    vm=build(15.0,'v',V_VOICE,*vdur_events())
    print('built pre mix h/v; voice timings:',len(hm),len(vm))

if __name__=='__main__':
    run()
