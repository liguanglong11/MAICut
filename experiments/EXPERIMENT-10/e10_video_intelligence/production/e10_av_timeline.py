#!/usr/bin/env python3
"""Unified audio-video timeline: shots (R8) + ASR word timing (from current ingest doc) + beats + silence.
Also re-verifies the historical ingest tail truncation (audit11) on these two videos.
"""
import sys, json, subprocess
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
import e10_detectors as D, e10_route8 as R8, e10_intel_record as M
R=Path(__file__).resolve().parent.parent
def words_from_doc(p):
    w=json.load(open(p)); d=w.get('doc',w); out=[]
    for it in d.get('items',[]):
        if it.get('type')!='caption': continue
        for cue in it.get('cues',[]):
            base=it.get('from',0)/ (d.get('project',{}).get('fps') or 30)
            for wd in cue.get('words',[]) or []:
                out.append({'w':wd.get('w') or wd.get('text'),'t0':round(base+wd.get('from',0),3),'t1':round(base+wd.get('to',0),3),'sentence':it.get('id')})
    return out,d
def build(vid,path,docpath):
    f=D.feats(path); f['frames']=D.load(path)
    shots,_=R8.detect_r8(f,6,min_ratio=1.5); bounds=[0.0]+[round(s,3) for s in shots]+[round(float(f['dur']),3)]
    words,doc=words_from_doc(docpath); au=M.audio(path)
    fps=doc.get('project',{}).get('fps') or 30
    doc_end=max((it.get('from',0)+it.get('durationInFrames',0)) for it in doc.get('items',[]))/fps
    src_dur=float(f['dur'])
    shot_list=[]
    for i in range(len(bounds)-1):
        t0,t1=bounds[i],bounds[i+1]
        ws=[w for w in words if t0<=w['t0']<t1]
        shot_list.append({'shot':i+1,'t0':t0,'t1':t1,'dur':round(t1-t0,3),'speech_words':len(ws),'speech_text':' '.join(w['w'] for w in ws)[:80],'speech_coverage':round(sum(w['t1']-w['t0'] for w in ws)/max(1e-6,t1-t0),3)})
    beats=au.get('beats_first10',[]); bpm=au.get('bpm_estimate')
    # beat alignment needs full beat list; recompute quickly from audio()
    cut_beat=[]
    if bpm:
        period=60.0/bpm
        for c in shots:
            # nearest beat assuming phase from first beat estimate
            ph=beats[0] if beats else 0.0
            k=round((c-ph)/period); cut_beat.append(round(c-(ph+k*period),3))
    rec={'video_id':vid,'source_duration_s':round(src_dur,3),'ingest_doc_timeline_end_s':round(doc_end,3),'tail_lost_s':round(src_dur-doc_end,3),
         'asr_sentences':len({w['sentence'] for w in words}),'asr_words':len(words),'detected_shots':len(shot_list),
         'shot_vs_sentence_note':'shots are visual boundaries; ASR sentences are speech units; they are NOT interchangeable',
         'audio':{k:au.get(k) for k in ['integrated_lufs','peak_dbfs','lra_lu','bpm_estimate','beat_count','silence_segments']},
         'timeline':shot_list,'cut_to_beat_offset_s':cut_beat,'words_sample':words[:12],
         'provenance':{'shots':'R8 frozen k=6,min_ratio=1.5','asr':'current /api/ingest/video paraformer-realtime-v2 word timings','audio':'ebur128/silencedetect/numpy onset tempo','human_reviewed':False}}
    return rec
if __name__=='__main__':
    out={}
    out['e04_luma_25s']=build('e04_luma_25s','/Users/wang/projects/maicut/experiments/EXPERIMENT-04/e4a_execution/deliverables/LUMA_E4A_25s_16x9_1920x1080_30fps.mp4','evidence/doc_1.json')
    out['e02_xhs_61p8']=build('e02_xhs_61p8','/Users/wang/projects/maicut/experiments/EXPERIMENT-02/DELIVERABLES/MAICUT_EXPERIMENT-02_XIAOHONGSHU_1080x1440_61.8s.mp4','evidence/doc_2.json')
    (R/'qa/E10_av_timeline.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
    for k,v in out.items():
        print('\n==',k,'src',v['source_duration_s'],'doc_end',v['ingest_doc_timeline_end_s'],'tail_lost',v['tail_lost_s'],'shots',v['detected_shots'],'asr_sent',v['asr_sentences'],'bpm',v['audio']['bpm_estimate'])
        for s in v['timeline'][:8]: print('  shot',s['shot'],s['t0'],s['t1'],'words',s['speech_words'],'cov',s['speech_coverage'],repr(s['speech_text'][:50]))
        print('  cut_to_beat',v['cut_to_beat_offset_s'][:8])
