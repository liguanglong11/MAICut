import subprocess,json,re,os
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
FF='/Users/wang/.local/bin/ffmpeg'; FP='/Users/wang/.local/bin/ffprobe'
files={'douyin':ROOT/'production/douyin/MAICUT_EXPERIMENT-02_DOUYIN_1080x1920_33.8s.mp4','xiaohongshu':ROOT/'production/xiaohongshu/MAICUT_EXPERIMENT-02_XIAOHONGSHU_1080x1440_61.8s.mp4'}
out={}
for k,f in files.items():
    pr=subprocess.run([FP,'-v','error','-show_entries','format=duration,size,bit_rate:stream=index,codec_name,codec_type,width,height,r_frame_rate,nb_frames,pix_fmt,sample_rate,channels,channel_layout,bit_rate','-of','json',str(f)],capture_output=True,text=True); out[k]={'probe':json.loads(pr.stdout)}
    dec=subprocess.run([FF,'-v','error','-i',str(f),'-f','null','-'],capture_output=True,text=True); out[k]['decode_exit']=dec.returncode; out[k]['decode_stderr_bytes']=len(dec.stderr)
    bd=subprocess.run([FF,'-hide_banner','-nostats','-i',str(f),'-vf','blackdetect=d=0.1:pix_th=0.10','-an','-f','null','-'],capture_output=True,text=True).stderr
    out[k]['blackdetect']=[x for x in bd.splitlines() if 'black_start' in x]
    fr=subprocess.run([FF,'-hide_banner','-nostats','-i',str(f),'-vf','freezedetect=n=0.003:d=0.8','-an','-f','null','-'],capture_output=True,text=True).stderr
    out[k]['freezedetect']=[x for x in fr.splitlines() if 'freeze_start' in x][:20]
    lo=subprocess.run([FF,'-hide_banner','-nostats','-i',str(f),'-af','loudnorm=print_format=json','-vn','-f','null','-'],capture_output=True,text=True).stderr
    out[k]['loudnorm_raw']=[x for x in lo.splitlines() if 'input_i' in x or 'input_tp' in x or 'input_lra' in x][-3:]
    raw=subprocess.run([FF,'-v','error','-i',str(f),'-f','f32le','-ac','1','-ar','48000','-'],capture_output=True).stdout; import numpy as np
    x=np.frombuffer(raw,dtype=np.float32); sr=48000
    out[k]['audio_seconds']=round(len(x)/sr,3); out[k]['rms_first_0.1s']=round(float(np.sqrt(np.mean(x[:4800]**2))),4); out[k]['rms_last_0.1s']=round(float(np.sqrt(np.mean(x[-4800:]**2))),4)
    out[k]['rms_last_1s']=round(float(np.sqrt(np.mean(x[-sr:]**2))),4)
(ROOT/'production/qa/qa_results_v1.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
for k,v in out.items():
 print('\n==',k); print(v['probe']['format']); print([{a:s.get(a) for a in ['codec_name','codec_type','width','height','r_frame_rate','nb_frames','sample_rate','channels','pix_fmt']} for s in v['probe']['streams']]); print('decode',v['decode_exit'],v['decode_stderr_bytes']); print('black',v['blackdetect']); print('freeze',v['freezedetect']); print('loud',v['loudnorm_raw']); print('audio',v['audio_seconds'],'rms',v['rms_first_0.1s'],v['rms_last_0.1s'],v['rms_last_1s'])
