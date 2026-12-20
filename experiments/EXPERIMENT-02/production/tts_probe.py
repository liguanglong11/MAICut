import asyncio, edge_tts, json, subprocess, os
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
SCRIPTS={
 'douyin': {'voice':'zh-CN-YunjianNeural','rate':'+14%','lines':[
  '去万宁，别只冲浪。',
  '今年，日月湾的桨板俱乐部，从三家涨到了十三家。',
  '一个下午，上百人划进田新河。',
  '第一次玩？教练先讲安全，再扶你上板。',
  '七岁的小朋友，坐在板上，跟着爸妈一起划。',
  '两岸的树遮着太阳；下雨，反而凉快。',
  '划累了，就躺下看云。',
  '下个假期，去万宁，把一条河划成你的路。',
  '晴天，还是雨天？']},
 'xiaohongshu': {'voice':'zh-CN-XiaoxiaoNeural','rate':'+12%','lines':[
  '第一次去万宁雨林桨板，先问清这六件事。',
  '在哪？公开报道说的是日月湾附近的田新河；集合点、停车和接送，先问商家。',
  '多久？报道里一家俱乐部，一趟一到两小时，一天三班；具体班次以当天为准。',
  '新手安全吗？教练先讲安全、扶游客上板；记者还看到七岁孩子坐在板上同划。但水深浅不一，穿好救生衣，全程听教练。',
  '穿什么？速干衣裤、防滑鞋、换洗衣物、防晒和驱蚊；手机套上防水袋。',
  '下雨能玩吗？有人专门挑雨天来，也有人遇暴雨犹豫；能不能下水，看天气和商家的安全安排。',
  '多少钱？公开页面有一百四十八到四百五十的报价；教练、时长、拍摄、接送的含项不同，逐条问清。',
  '先收藏，预约前逐条问清。你最卡哪一条？']}
}

async def main():
 for name,sc in SCRIPTS.items():
  outdir=ROOT/'production'/'audio_tests'/name; outdir.mkdir(parents=True,exist_ok=True)
  meta=[]
  for i,text in enumerate(sc['lines'],1):
   out=outdir/f'line_{i:02d}.mp3'
   if not out.exists() or out.stat().st_size<1000:
    await edge_tts.Communicate(text,sc['voice'],rate=sc['rate']).save(str(out))
   d=subprocess.run(['/Users/wang/.local/bin/ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(out)],capture_output=True,text=True).stdout.strip()
   meta.append({'line':i,'text':text,'file':str(out.relative_to(ROOT)),'duration':float(d)})
   print(name,i,round(float(d),2),text)
  (ROOT/'production'/'audio_tests'/f'{name}_probe.json').write_text(json.dumps({'voice':sc['voice'],'rate':sc['rate'],'lines':meta},ensure_ascii=False,indent=2))
  print(name,'total',round(sum(x['duration'] for x in meta),2))
asyncio.run(main())
