import json
from pathlib import Path
R=Path(__file__).resolve().parent.parent
spec=json.loads((R/'pipeline_spec.json').read_text())
# Deterministic rule-based route selection for this isolated experiment (no LLM inside the script).
plans=[]
for sh in spec['shots']:
    sid=sh['id']; nm=sh['name']
    if sid=='S1': lens='50mm intent (A prompt); actual 3D matte VFOV34.5°'; framing='hero medium + shade/joint detail insert'; move='slow push-in 1.00→1.045 / detail 1.00→1.06'; cut='2s hero + 1s detail'
    elif sid=='S2': lens='24mm wide intent (A prompt)'; framing='environment wide, architectural depth'; move='2.5D depth-parallax push-in + slight lateral drift'; cut='single 2.5s'
    elif sid=='S3': lens='existing Vena viewer view'; framing='interior mid-wide, LUMA in context'; move='2D push-in 1.00→1.035'; cut='single 2s'
    else: lens='same original 3D camera as hero'; framing='product medium/turntable'; move='±8° rotation about Z, forward then reverse'; cut='2s palindrome'
    plans.append({'id':sid,'name':nm,'lens_intent':lens,'framing':framing,'camera_motion':move,'duration_s':sh['duration_s'],'route':sh['route'],'preserve_geometry':sh['preserve_geometry'],'selection_reason':'strict geometry → original GLB 3D only; environment-only → Seedream + depth 2.5D; interior context → MyBuild existing scene'})
out={'planner':'deterministic Harness-authored rule script (not an LLM planner)','shots':plans,'edited_by':'agent','review':'Harness self-review; not blind/professional'}
(R/'qa/shot_script.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)); print(json.dumps(out,ensure_ascii=False)[:500])
