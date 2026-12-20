import numpy as np, wave, json, os
from pathlib import Path
root=Path(__file__).resolve().parent.parent
dur=json.load(open(root/'evidence/outputs/lab_timeline.json'))['actual_concat_duration']
sr=48000; N=int(round(dur*sr)); t=np.arange(N)/sr
out=np.zeros(N,dtype=np.float64)
chords=[(0,7,[146.83,220.0,329.63,369.99,554.37]),(7,14,[123.47,196.0,220.0,293.66,329.63]),(14,21,[98.0,196.0,246.94,293.66,369.99]),(21,28,[110.0,220.0,277.18,329.63,369.99]),(28,35,[123.47,196.0,220.0,293.66,329.63]),(35,dur,[146.83,220.0,329.63,369.99,554.37])]
for a,b,fs in chords:
    u=np.clip((t-a)/max(1e-9,b-a),0,1); env=np.minimum(1,u*5)*np.minimum(1,(1-u)*5); env=np.clip(env,0,1)**1.6
    for j,f in enumerate(fs):
        ph=2*np.pi*f*t + 0.7*np.sin(2*np.pi*0.11*t+j)
        out += env*(0.052/(1+j*.35))*np.sin(ph)*(1+0.22*np.sin(2*np.pi*(.07+j*.013)*t+j*1.7))
    out += env*0.065*np.sin(2*np.pi*(fs[0]/2)*t)+env*0.045*np.sin(2*np.pi*(fs[0]/2*.5)*t)
# chapter bells at boundaries (soft felt-bell)
for k,tt in enumerate([.15,3.3,7.1,10.1,14.15,17.35,19.35,23.15,28.15,32.15,36.55]):
    dt=t-tt; m=(dt>=0)&(dt<2.2); d=dt[m]; f=[587.33,659.25,739.99,880.0,587.33,739.99,659.25,880.0,587.33,659.25,587.33][k]
    bell=np.exp(-d*2.8)*(1-np.exp(-d*120))*np.sin(2*np.pi*f*d) + .35*np.exp(-d*4.0)*np.sin(2*np.pi*f*2.01*d)
    out[m]+=0.045*bell
# subtle transition air
for tt in [3.2,7.0,10.0,14.033,17.233,19.267,23.067,28.067,32.067,36.467]:
    d=t-tt; m=(d>=-.05)&(d<.45); x=np.clip((d[m]+.05)/.5,0,1); env=np.sin(np.pi*x)**2
    out[m]+=0.012*env*np.sin(2*np.pi*(520+900*x)*d[m])*np.exp(-x*2)
# gentle master fade
out[:int(.5*sr)]*=np.linspace(0,1,int(.5*sr)); out[-int(1.2*sr):]*=np.linspace(1,0,int(1.2*sr))
peak=np.max(np.abs(out)); out=out/peak*0.20
# stereo: slightly detuned right copy for width
right=np.mean(out)
# use tiny delay/width from harmonic mean and panning: copy left slightly high, right low with microdelay
L=out.copy(); R=np.concatenate([np.zeros(330),out[:-330]])*0.92
# add a little side-content by phase-shifted pad is already mono; leave tiny difference via delay
st=np.stack([L,R],axis=1)
st=np.clip(st,-.95,.95)
wav=root/'evidence/outputs/lab_audio_raw.wav'
with wave.open(str(wav),'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((st*32767).astype('<i2').tobytes())
print('wav',wav,'dur',dur,'peak',np.max(np.abs(st)))
