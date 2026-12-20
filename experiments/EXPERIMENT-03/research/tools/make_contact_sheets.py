#!/usr/bin/env python3
"""Make time-labelled contact sheets of a video for actual viewing (research only)."""
import subprocess,sys,os,tempfile,math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
FFMPEG='/Users/wang/.local/bin/ffmpeg'; FFPROBE='/Users/wang/.local/bin/ffprobe'
FONT='/Users/wang/projects/maicut/remotion/public/assets/fonts/SourceHanSansSC-Bold.otf'
def dur(video):
 r=subprocess.run([FFPROBE,'-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',video],capture_output=True,text=True); return float(r.stdout.strip())
def main(video,outdir,step=2.0,cols=4,rows=3,thumb_w=360):
 os.makedirs(outdir,exist_ok=True); D=dur(video); times=[]; t=0.0
 while t<max(D-.05,0.1): times.append(round(t,2)); t+=step
 if not times or times[-1]<D-0.5: times.append(round(max(0,D-.2),2))
 font=ImageFont.truetype(FONT,24); tmp=tempfile.mkdtemp(prefix='e03sheet-')
 sheets=[]; n=cols*rows
 for si in range(0,len(times),n):
  chunk=times[si:si+n]; cols2=min(cols,len(chunk)); rows2=math.ceil(len(chunk)/cols2)
  cells=[]
  for i,tm in enumerate(chunk):
   out=os.path.join(tmp,f'{si+i}.jpg')
   r=subprocess.run([FFMPEG,'-v','error','-y','-ss',str(tm),'-i',video,'-frames:v','1','-vf',f'scale={thumb_w}:-2','-q:v','3',out],capture_output=True)
   if not os.path.exists(out): continue
   im=Image.open(out).convert('RGB'); cells.append((tm,im.copy()))
  if not cells: continue
  th=max(c[1].height for c in cells); tw=thumb_w; labelh=34
  sheet=Image.new('RGB',(cols2*tw,rows2*(th+labelh)),(15,15,15)); dr=ImageDraw.Draw(sheet)
  for i,(tm,im) in enumerate(cells):
   x=(i%cols2)*tw; y=(i//cols2)*(th+labelh); sheet.paste(im,(x,y+labelh)); dr.text((x+6,y+3),f'{tm:06.2f}s',font=font,fill=(255,255,255))
  p=os.path.join(outdir,f'{Path(video).stem}_sheet_{si//n+1}.jpg'); sheet.save(p,quality=88); sheets.append(p); print(p,sheet.size)
 return sheets
if __name__=='__main__':
 main(sys.argv[1],sys.argv[2],float(sys.argv[3]) if len(sys.argv)>3 else 2.0, int(sys.argv[4]) if len(sys.argv)>4 else 4, int(sys.argv[5]) if len(sys.argv)>5 else 3)
