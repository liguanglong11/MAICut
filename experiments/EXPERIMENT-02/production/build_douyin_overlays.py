from pathlib import Path
from PIL import Image, ImageDraw
from overlay_utils import *
ROOT=Path(__file__).parent.parent; OUT=ROOT/'production'/'douyin'/'overlays'; OUT.mkdir(parents=True,exist_ok=True)
W,H=1080,1920
TOTAL=9

def base(idx):
    l=Image.new('RGBA',(W,H),(0,0,0,0)); l.alpha_composite(scrim(W,H)); header(l,idx,TOTAL); return l

def footer(l,text):
    d=ImageDraw.Draw(l); f=font(F_MID,22); d.text((66,1774),text,font=f,fill=(243,245,226,210))

def save(l,idx):
    p=OUT/f'douyin_{idx:02d}.png'; l.save(p); print(p.name)

# 01 hook
l=base(1); shadow_text(l,(68,1000),'去万宁',font(F_HEAVY,96),WHITE);
shadow_runs(l,(62,1100),[('别只',WHITE),('冲浪',LIME)],font(F_BLACK,200),blur=23,dy=9)
# underline hand accent
d=ImageDraw.Draw(l); d.rectangle((70,1385,490,1398),fill=LIME)
d.text((70,1450),'NOT JUST SURF',font=font(F_LATIN,34),fill=WHITE)
footer(l,'画面 Pexels · 资料 万宁市政府 / 海南日报 2026.08–10'); save(l,1)

# 02 numbers
l=base(2); shadow_text(l,(68,770),'日月湾 · 桨板俱乐部',font(F_HEAVY,62),WHITE)
shadow_runs(l,(62,860),[('3',WHITE),(' → ',LIME),('13',LIME)],font(F_BLACK,286),blur=24,dy=10)
shadow_text(l,(70,1210),'一年之间',font(F_HEAVY,88),WHITE)
d=ImageDraw.Draw(l); d.rectangle((70,1365,1010,1374),fill=(244,247,226,160))
d.text((70,1400),'据海南日报 2026.08 · 受访教练口径',font=font(F_MID,34),fill=(244,247,226,235))
footer(l,'2026.08 报道：去年 3 家 → 今年 13 家'); save(l,2)

# 03 hundred people
l=base(3); shadow_text(l,(68,810),'一个下午，',font(F_HEAVY,72),WHITE)
shadow_text(l,(60,900),'上百人',font(F_BLACK,236),LIME)
shadow_text(l,(68,1180),'划进 · 田新河',font(F_HEAVY,92),WHITE)
d=ImageDraw.Draw(l); d.text((70,1340),'据海南日报 2026.08.07 记者见闻',font=font(F_MID,34),fill=(244,247,226,230))
footer(l,'一个下午的河面，不是全年每日客流'); save(l,3)

# 04 first time safety
l=base(4); shadow_text(l,(68,790),'第一次玩？',font(F_HEAVY,92),WHITE)
shadow_text(l,(64,900),'先讲安全',font(F_HEAVY,118),WHITE)
shadow_text(l,(64,1040),'再扶你上板',font(F_HEAVY,118),LIME)
d=ImageDraw.Draw(l); d.text((70,1230),'救生衣 · 教练陪同',font=font(F_HEAVY,55),fill=WHITE)
d.text((70,1335),'据海南日报 2026.10.04',font=font(F_MID,32),fill=(244,247,226,230))
footer(l,'“教练先细致讲解安全须知，再逐一扶游客上板”'); save(l,4)

# 05 7-year-old
l=base(5); d=ImageDraw.Draw(l); d.text((70,730),'记者还看到',font=font(F_HEAVY,58),fill=(244,247,226,235))
shadow_runs(l,(58,800),[('7',LIME),(' 岁',WHITE)],font(F_BLACK,300),blur=26,dy=10)
shadow_text(l,(68,1205),'坐在板上，跟爸妈一起划',font(F_HEAVY,72),WHITE)
d.text((70,1330),'据海南日报 2026.10.04 · 记者目击',font=font(F_MID,32),fill=(244,247,226,230))
footer(l,'这是现场目击，不是商家年龄报名标准'); save(l,5)

# 06 shade/rain
l=base(6); d=ImageDraw.Draw(l);
# draw thin rain streaks on right side
import random; rng=random.Random(7)
for i in range(90):
 x=rng.randint(710,1045); y=rng.randint(200,780); ln=rng.randint(25,80); d.line((x,y,x-ln*0.28,y+ln),fill=(225,245,245,rng.randint(30,85)),width=2)
shadow_text(l,(68,850),'树荫遮着太阳',font(F_HEAVY,86),WHITE)
shadow_text(l,(62,965),'下雨，反而凉快',font(F_HEAVY,108),LIME)
d.text((70,1170),'受访教练：很多人专门挑雨天来',font=font(F_MID,46),fill=(244,247,226,235))
d.text((70,1265),'雨天是否开放，听商家安全安排',font=font(F_HEAVY,44),fill=CORAL)
d.text((70,1370),'据万宁市政府 / 海南日报 2026.08',font=font(F_MID,30),fill=(244,247,226,210))
footer(l,'雨天更凉快 ≠ 所有雨天都能下水'); save(l,6)

# 07 rest
l=base(7); shadow_text(l,(68,840),'划累了',font(F_HEAVY,100),WHITE)
shadow_text(l,(62,960),'就躺下看云',font(F_HEAVY,132),LIME)
d=ImageDraw.Draw(l); d.text((70,1170),'游客说，可以什么都不做，就浮在水面上',font=font(F_MID,40),fill=(244,247,226,235))
footer(l,'海南日报 2026.08 受访游客的形容'); save(l,7)

# 08 next holiday
l=base(8); shadow_text(l,(68,730),'下个假期',font(F_HEAVY,78),WHITE)
shadow_text(l,(60,820),'去万宁',font(F_BLACK,238),LIME)
shadow_text(l,(64,1120),'把一条河',font(F_HEAVY,84),WHITE)
shadow_text(l,(64,1225),'划成你的路',font(F_HEAVY,84),WHITE)
d=ImageDraw.Draw(l); d.text((70,1390),'日月湾 · 田新河',font=font(F_MID,44),fill=(244,247,226,230))
footer(l,'具体班次 / 价格 / 安全安排，以商家确认为准'); save(l,8)

# 09 end CTA
l=base(9);
shadow_runs(l,(62,830),[('晴天',WHITE),(' 还是 ',WHITE)],font(F_HEAVY,116),blur=20,dy=8)
shadow_text(l,(58,980),'雨天？',font(F_BLACK,290),LIME)
d=ImageDraw.Draw(l); d.rounded_rectangle((66,1335,1010,1475),radius=28,fill=(10,25,20,180)); d.text((96,1362),'你选哪个？评论区说。',font=font(F_HEAVY,64),fill=WHITE)
d.text((70,1570),'资料：万宁市人民政府 海南日报 2026.08–10',font=font(F_MID,25),fill=(244,247,226,220))
d.text((70,1610),'画面：Pexels（示意，非万宁实景） · 音乐：Coverr',font=font(F_MID,25),fill=(244,247,226,220))
d.text((70,1650),'具体班次 / 价格 / 安全政策以商家确认为准',font=font(F_MID,25),fill=(244,247,226,220))
footer(l,'概念验证版 · 发布前请替换为授权实拍'); save(l,9)
