import numpy as np, wave, os
R='/Users/wang/projects/maicut/experiments/EXPERIMENT-06/e6_professional_creative'
sr=48000; dur=22.0; n=int(sr*dur); t=np.arange(n)/sr
# 4 quiet chords, 5s each (same sonic motif used across pro cuts)
chords=[[220.0,277.18,329.63],[185.0,220.0,277.18],[146.83,185.0,220.0],[164.81,207.65,246.94]]
out=np.zeros((n,2),dtype=np.float64)
for k,ch in enumerate(chords):
    start=k*5; seg=slice(int(start*sr),min(n,int((start+5)*sr)))
    tt=t[seg]-start; env=np.sin(np.pi*np.clip(tt/5,0,1))**1.5
    for j,f in enumerate(ch):
        w=np.sin(2*np.pi*f*t[seg]+0.3*j)
        w2=np.sin(2*np.pi*f*1.002*t[seg]+0.6*j)
        out[seg,0]+=env*w*.018/(1+j*.35)
        out[seg,1]+=env*w2*.018/(1+j*.35)
# soft bell/pluck motif, sparse, original synth
for at,f in [(0.7,880.0),(2.7,659.25),(5.6,880.0),(8.2,739.99),(11.0,659.25),(13.6,880.0),(16.0,587.33),(18.7,659.25)]:
    i=int(at*sr); ln=int(1.4*sr); tt=np.arange(min(ln,n-i))/sr
    e=np.exp(-tt*4)*np.minimum(1,tt*120)
    sig=e*(np.sin(2*np.pi*f*tt)+.35*np.sin(2*np.pi*f*2*tt))*0.035
    out[i:i+len(sig),0]+=sig; out[i:i+len(sig),1]+=np.roll(sig, int(0.002*sr))
# fade in/out and modest headroom
env=np.ones(n); env[:int(.5*sr)]=np.linspace(0,1,int(.5*sr)); env[-int(1.0*sr):]=np.linspace(1,0,int(1.0*sr)); out*=env[:,None]
out=np.clip(out,-.18,.18); pcm=(out*32767).astype('<i2')
with wave.open(R+'/evidence/e6_ambient_original.wav','wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())
print('wrote',dur,'sec',pcm.shape,'peak',float(np.max(np.abs(out))))
