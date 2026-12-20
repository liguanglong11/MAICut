import numpy as np, wave, json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
out = root / 'evidence' / 'outputs'
tl = json.load(open(out / 'geometry_lock_timeline.json'))
dur = float(tl['actual_concat_duration'])
segs = tl['segs']
sr = 48000
N = int(round(dur * sr))
t = np.arange(N) / sr
outv = np.zeros(N, dtype=np.float64)

bounds = [0.0]
for _, d in segs:
    bounds.append(bounds[-1] + float(d))
chord_bounds = [0, dur/6, dur/3, dur/2, 2*dur/3, 5*dur/6, dur]
chords = [
    [146.83, 220.0, 329.63, 369.99, 554.37],
    [123.47, 196.0, 220.0, 293.66, 329.63],
    [98.0, 196.0, 246.94, 293.66, 369.99],
    [110.0, 220.0, 277.18, 329.63, 369.99],
    [123.47, 196.0, 220.0, 293.66, 329.63],
    [146.83, 220.0, 329.63, 369.99, 554.37],
]
for (a, b), fs in zip(zip(chord_bounds[:-1], chord_bounds[1:]), chords):
    u = np.clip((t-a)/max(1e-9, b-a), 0, 1)
    env = np.clip(np.minimum(1, u*5)*np.minimum(1, (1-u)*5), 0, 1)**1.6
    for j, f in enumerate(fs):
        ph = 2*np.pi*f*t + .7*np.sin(2*np.pi*.11*t+j)
        outv += env*(.052/(1+j*.35))*np.sin(ph)*(1+.22*np.sin(2*np.pi*(.07+j*.013)*t+j*1.7))
    outv += env*.065*np.sin(2*np.pi*(fs[0]/2)*t) + env*.045*np.sin(2*np.pi*(fs[0]/2*.5)*t)

# felt-bell on the starts of the new film's chapters
bell_fs = [587.33, 659.25, 739.99, 880.0, 587.33, 739.99, 659.25, 880.0, 587.33, 659.25]
for tt, f in zip(bounds[:-1], bell_fs):
    tt = max(.15, tt + .06)
    d = t - tt
    m = (d >= 0) & (d < 2.2)
    dm = d[m]
    bell = np.exp(-dm*2.8)*(1-np.exp(-dm*120))*np.sin(2*np.pi*f*dm) + .35*np.exp(-dm*4.0)*np.sin(2*np.pi*f*2.01*dm)
    outv[m] += 0.045*bell

# subtle transition air
for tt in [b for b in bounds[1:] if b < dur - .2]:
    d = t - tt
    m = (d >= -.05) & (d < .45)
    x = np.clip((d[m]+.05)/.5, 0, 1)
    env = np.sin(np.pi*x)**2
    outv[m] += .012*env*np.sin(2*np.pi*(520+900*x)*d[m])*np.exp(-x*2)

outv[:int(.4*sr)] *= np.linspace(0, 1, int(.4*sr))
outv[-int(1.0*sr):] *= np.linspace(1, 0, int(1.0*sr))
outv = outv / np.max(np.abs(outv)) * 0.20
st = np.stack([outv, np.concatenate([np.zeros(330), outv[:-330]])*0.92], axis=1)
st = np.clip(st, -.95, .95)
wav = out / 'geometry_audio.wav'
with wave.open(str(wav), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes((st*32767).astype('<i2').tobytes())
print('wrote', wav, 'duration', dur, 'peak', float(np.max(np.abs(st))))
