import sys, subprocess
from pathlib import Path
R=Path('/Users/wang/projects/maicut/experiments/EXPERIMENT-06/e6_professional_creative')
sys.path.insert(0,str(R/'production'))
import make_e6_pro as M
OUT=R/'evidence/pro'; DEL=R/'deliverables'; AUD=R/'evidence/e6_ambient_original.wav'
FF=M.FF
def fin(video,out,d,afade=True):
    fade=f'fade=t=in:st=0:d=0.28,fade=t=out:st={max(0,d-.4):.4f}:d=0.4'
    af='afade=t=in:st=0:d=0.6,afade=t=out:st='+f'{max(0,d-.6):.4f}'+':d=0.6'
    args=['-i',str(video),'-i',str(AUD),'-t',f'{d:.4f}','-vf',fade,'-af',af,'-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',str(out)]
    M.ff(args)
def concat(parts,out):
    fl=OUT/(Path(out).stem+'_list2.txt'); fl.write_text(''.join(f"file '{Path(p).resolve()}'\n" for p in parts)); M.ff(['-f','concat','-safe','0','-i',str(fl),'-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(out)])
# no-fade segments S1
for n in ['s1_q1','s1_q2','s1_q3','s1_q4']: M.encode(OUT/n,OUT/(n+'.mp4'),fade_in=0,fade_out=0,audio=False)
concat([OUT/'s1_q1.mp4',OUT/'s1_q2.mp4',OUT/'s1_q3.mp4',OUT/'s1_q4.mp4'],OUT/'S1_PRO_video2.mp4'); fin(OUT/'S1_PRO_video2.mp4',DEL/'E06_S1_PRO_QuietFocus_6s.mp4',6.0)
# S2
for n in ['s2_q1','s2_q2']: M.encode(OUT/n,OUT/(n+'.mp4'),fade_in=0,fade_out=0,audio=False)
concat([OUT/'s2_q1.mp4',OUT/'s2_q2.mp4'],OUT/'S2_PRO_video2.mp4'); fin(OUT/'S2_PRO_video2.mp4',DEL/'E06_S2_PRO_SpaceUnhurried_3p5s.mp4',3.5)
# S3
for n in ['s3_q1','s3_q2']: M.encode(OUT/n,OUT/(n+'.mp4'),fade_in=0,fade_out=0,audio=False)
concat([OUT/'s3_q1.mp4',OUT/'s3_q2.mp4'],OUT/'S3_PRO_video2.mp4'); fin(OUT/'S3_PRO_video2.mp4',DEL/'E06_S3_PRO_RoomSlow_2p5s.mp4',2.5)
# S4
for n in ['s4_q1','s4_q2','s4_q3']: M.encode(OUT/n,OUT/(n+'.mp4'),fade_in=0,fade_out=0,audio=False)
concat([OUT/'s4_q1.mp4',OUT/'s4_q2.mp4',OUT/'s4_q3.mp4'],OUT/'S4_PRO_video2.mp4'); fin(OUT/'S4_PRO_video2.mp4',DEL/'E06_S4_PRO_DynamicBalance_5s.mp4',5.0)
# Built to Bend: existing segments card1/foot/card2; rebuild concat from mp4's no changes; fin
concat([OUT/'btb_card1.mp4',OUT/'btb_foot.mp4',OUT/'btb_card2.mp4'],OUT/'BTB_video2.mp4'); fin(OUT/'BTB_video2.mp4',DEL/'E06_CONCEPT_BuiltToBend_6s.mp4',6.0)
# comp: intro card + new pro videos in order + end card; re-encode then ambient mux
parts=[OUT/'comp_card0.mp4',DEL/'E06_S2_PRO_SpaceUnhurried_3p5s.mp4',DEL/'E06_S1_PRO_QuietFocus_6s.mp4',DEL/'E06_S4_PRO_DynamicBalance_5s.mp4',DEL/'E06_S3_PRO_RoomSlow_2p5s.mp4',OUT/'comp_card_end.mp4']
fl=OUT/'comp_list2.txt'; fl.write_text(''.join(f"file '{Path(p).resolve()}'\n" for p in parts))
M.ff(['-f','concat','-safe','0','-i',str(fl),'-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(OUT/'comp_video2.mp4')])
d=M.dur_of(OUT/'comp_video2.mp4'); fin(OUT/'comp_video2.mp4',DEL/'E06_COMPREHENSIVE_QuietLight_18s.mp4',d)
print('REFINISH_DONE')
