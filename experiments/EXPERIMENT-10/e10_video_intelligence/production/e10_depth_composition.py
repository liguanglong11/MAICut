#!/usr/bin/env python3
"""Objective composition facts from Depth-Anything-V2-Small (locally cached, no download, no payment).
Measures per keyframe: foreground/mid/background depth-band proportions, near-subject area %, visual centre,
negative space. This is a MEASUREMENT, not semantics; subject identity is NOT inferred here.
"""
import json, os, sys
from pathlib import Path
import numpy as np
from PIL import Image
os.environ.setdefault('HF_HUB_OFFLINE','1'); os.environ.setdefault('TRANSFORMERS_OFFLINE','1')
from transformers import pipeline
R=Path(__file__).resolve().parent.parent
rec=json.load(open(R/'qa/E10_intel_records.json'))
pipe=pipeline('depth-estimation',model='depth-anything/Depth-Anything-V2-Small-hf',device=-1)
def analyse(img_path):
    im=Image.open(img_path).convert('RGB'); out=pipe(im); d=np.array(out['depth']).astype(np.float32)
    d=(d-d.min())/(d.max()-d.min()+1e-9)  # 1 = near (Depth-Anything convention: larger = closer)
    h,w=d.shape
    # absolute thresholds on per-image normalised inverse depth (a quantile split would make the areas
    # tautologically constant -- E10 self-audit finding; thresholds are still relative to each image)
    fg=float((d>=0.60).mean()); mid=float(((d<0.60)&(d>=0.30)).mean()); bg=float((d<0.30).mean())
    near=d>=0.60
    ys,xs=np.nonzero(near)
    area=float(near.mean())
    cx=float(xs.mean()/w) if len(xs) else None; cy=float(ys.mean()/h) if len(ys) else None
    # largest row/col span of near region as a crude subject box
    bbox=[int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())] if len(xs) else None
    edge_near=float(np.concatenate([near[:, :w//12].ravel(),near[:, -w//12:].ravel()]).mean())
    return {'fg_pct':round(fg*100,1),'mid_pct':round(mid*100,1),'bg_pct':round(bg*100,1),'near_subject_area_pct':round(area*100,1),'visual_centre_xy':[round(cx,3),round(cy,3)] if cx is not None else None,'near_bbox':bbox,'near_at_side_edges_pct':round(edge_near*100,1),'depth_model':'depth-anything/Depth-Anything-V2-Small-hf (local cache, offline)'}
res={}
for vid in ['e04_luma_25s','e06_s4_pro_5s']:
    res[vid]=[]
    for s in rec[vid]['ShotAnalysis']:
        a=analyse(R/s['keyframe']); a.update({'shot':s['shot'],'t0':s['t0'],'t1':s['t1'],'keyframe':s['keyframe']}); res[vid].append(a)
        print(vid,'shot',s['shot'],a['near_subject_area_pct'],a['fg_pct'],a['mid_pct'],a['bg_pct'],a['visual_centre_xy'],flush=True)
(R/'qa/E10_depth_composition.json').write_text(json.dumps({'note':'objective depth-based composition measurements; subject identity/semantics NOT inferred; no VLM available (external timeout, no local VLM cached)','results':res},ensure_ascii=False,indent=2))
