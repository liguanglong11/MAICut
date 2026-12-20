import json
from pathlib import Path
root=Path(__file__).resolve().parent
out=root.parent/'deliverables'; out.mkdir(exist_ok=True)
def tc(s):
    h=0; m=int(s//60); sec=s-m*60; ss=int(sec); ms=round((sec-ss)*1000)
    return f"{h:02d}:{m:02d}:{ss:02d},{ms:03d}"
def breaks(text):
    if len(text)<=24: return text
    for sep in ['。','；','，']:
        i=text.find(sep)
        if i>=0 and i+1<len(text)-1: return text[:i+1]+'\n'+text[i+1:]
    return text
for fmt in ['h','v']:
    j=json.loads((root/'audio_src'/f'voice_{fmt}_timeline.json').read_text())
    blocks=[]; idx=1
    for k,v in j.items():
        blocks.append(f"{idx}\n{tc(v['speech_onset'])} --> {tc(v['speech_end'])}\n{breaks(v['text'])}\n"); idx+=1
    (out/f'LUMA_E4A_{"25s_16x9" if fmt=="h" else "15s_9x16"}_zh.srt').write_text('\n'.join(blocks),encoding='utf-8')
print('srt written')
