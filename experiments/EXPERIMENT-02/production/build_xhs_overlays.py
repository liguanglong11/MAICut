from pathlib import Path
from PIL import Image, ImageDraw
from overlay_utils import *
ROOT=Path(__file__).parent.parent; OUT=ROOT/'production'/'xiaohongshu'/'overlays'; OUT.mkdir(parents=True,exist_ok=True)
W,H=1080,1440
CREAM=(249,244,229,252); GREEN=(21,70,57,255); DEEP=(15,48,40,255); ORANGE=(203,91,67,255); SAGE=(218,231,199,255); PALE=(234,230,204,255)

def bg(idx, panel_top=640, top_frac=.30, top_alpha=195):
    l=Image.new('RGBA',(W,H),(0,0,0,0)); l.alpha_composite(scrim(W,H,top_frac=top_frac,bottom_start=.45,bottom_alpha=140,top_alpha=top_alpha))
    d=ImageDraw.Draw(l)
    d.rectangle((66,68,97,76),fill=LIME); tracked(d,(112,46),'WANNING · SUP NOTES',font(F_LATIN,24),WHITE,3)
    d.text((66,91),'万宁雨林桨板 · 行前笔记',font=font(F_MID,27),fill=WHITE)
    t='资料示意 · 非万宁实景'; f=font(F_MID,23); tw=d.textlength(t,font=f); pill(l,(W-66-tw-32,42,W-66,88),t,f,fill=(10,24,19,150))
    d.rounded_rectangle((0,panel_top,W,H),radius=56,corners=(True,True,False,False),fill=CREAM)
    d.rectangle((64,panel_top+48,154,panel_top+56),fill=(208,104,70,255))
    return l,panel_top

def save(l,idx):
    p=OUT/f'xhs_{idx:02d}.png'; l.save(p); print(p.name)

def src(l,text,y=1370,x=66,fs=23):
    d=ImageDraw.Draw(l); d.text((x,y),text,font=font(F_MID,fs),fill=(66,78,64,255))

def qhead(l,y,q,kicker,title,size=118):
    d=ImageDraw.Draw(l)
    d.text((66,y),f'Q{q} / 6',font=font(F_LATIN,34),fill=ORANGE)
    d.text((66,y+42),kicker,font=font(F_MID,26),fill=(95,111,94,255))
    f=fit(title,F_HEAVY,size,930); shadow_text(l,(62,y+82),title,f,DEEP,blur=3,dy=3)

# X1 intro: top photo headline; card with promise
l,pt=bg(1, panel_top=650, top_alpha=160)
shadow_text(l,(64,210),'第一次去',font(F_HEAVY,78),WHITE,blur=18)
shadow_text(l,(60,300),'万宁雨林桨板',font(F_BLACK,104),WHITE,blur=20)
d=ImageDraw.Draw(l); d.text((66,pt+78),'先问清这 6 件事',font=fit('先问清这 6 件事',F_HEAVY,118,940),fill=DEEP)
# six tags
chips=['① 在哪','② 多久','③ 安全','④ 穿带','⑤ 雨天','⑥ 价格']; f=font(F_HEAVY,41); x=66; y=pt+250
for i,t in enumerate(chips):
    tw=d.textlength(t,font=f); d.rounded_rectangle((x,y,x+tw+44,y+80),radius=24,fill=(228,234,197,255) if i%2==0 else (236,220,202,255)); d.text((x+22,y+13),t,font=f,fill=GREEN); x+=tw+56
    if i==2: x=66; y+=98
d.text((66,pt+480),'公开信息整理，不是商家承诺。',font=font(F_HEAVY,42),fill=ORANGE)
d.text((66,pt+555),'先收藏，预约前逐条问清。',font=font(F_HEAVY,48),fill=GREEN)
src(l,'据万宁市政府 / 海南日报 2026.08–10 与公开平台 · 具体以商家确认为准',1326,66,23)
save(l,1)

# X2 Q1 place
l,pt=bg(2)
d=ImageDraw.Draw(l); shadow_text(l,(62,250),'Q1',font(F_BLACK,180),WHITE,blur=20,dy=8); d.text((380,400),'位置',font=font(F_HEAVY,56),fill=WHITE)
qhead(l,pt+65,1,'LOCATION · 先问集合点','在哪？',122)
d=ImageDraw.Draw(l); d.text((66,pt+305),'万宁 · 日月湾',font=font(F_HEAVY,84),fill=DEEP); d.text((66,pt+408),'礼纪镇 · 田新河',font=font(F_HEAVY,78),fill=GREEN)
d.text((66,pt+530),'具体集合点 / 停车 / 接送',font=font(F_HEAVY,48),fill=ORANGE); d.text((66,pt+597),'→ 先问商家',font=font(F_HEAVY,64),fill=DEEP)
src(l,'公开报道：万宁市政府/海南日报 2026.08；平台地址只是参考，不是统一集合点。'); save(l,2)

# X3 Q2 duration
l,pt=bg(3)
d=ImageDraw.Draw(l); shadow_text(l,(62,250),'Q2',font(F_BLACK,180),WHITE,blur=20,dy=8); d.text((380,400),'时间',font=font(F_HEAVY,56),fill=WHITE)
qhead(l,pt+65,2,'TIME · 别默认天天一样','多久？',122)
d=ImageDraw.Draw(l); d.text((66,pt+310),'1–2 h',font=fit('1–2 h',F_BLACK,170,440),fill=DEEP); d.text((535,pt+310),'3 班/天*',font=fit('3 班/天*',F_BLACK,102,480),fill=ORANGE)
d.text((66,pt+520),'* 某俱乐部受访口径；不同商家、季节不同',font=font(F_MID,33),fill=(80,95,82,255))
d.text((66,pt+584),'想少晒：问早场或傍晚',font=font(F_HEAVY,50),fill=GREEN)
src(l,'据海南日报 2026.10.04 受访者；公开笔记也曾列不同时段，以当天确认为准。'); save(l,3)

# X4 Q3 safety
l,pt=bg(4)
d=ImageDraw.Draw(l); shadow_text(l,(62,250),'Q3',font(F_BLACK,180),WHITE,blur=20,dy=8); d.text((380,400),'安全',font=font(F_HEAVY,56),fill=WHITE)
qhead(l,pt+65,3,'SAFETY · 先讲清楚，不是吓唬','新手安全吗？',108)
d=ImageDraw.Draw(l)
rows=[('①','教练先讲安全'),('②','扶游客上板'),('③','7 岁孩子坐板同划*')]; y=pt+290
for i,(num,txt) in enumerate(rows):
    d.text((66,y),num,font=font(F_HEAVY,56),fill=ORANGE); shadow_text(l,(140,y),txt,font(F_HEAVY,55),DEEP,blur=2,dy=2); y+=85
d.rounded_rectangle((66,pt+570,1014,pt+690),radius=24,fill=(238,221,197,255))
d.text((92,pt+590),'但：水深浅不一',font=font(F_HEAVY,45),fill=ORANGE); d.text((92,pt+642),'穿好救生衣 · 全程听教练',font=font(F_HEAVY,50),fill=DEEP)
src(l,'*记者目击，不是年龄报名标准；报道见海南日报 2026.10.04、万宁市政府 2026.08。'); save(l,4)

# X5 Q4 clothes
l,pt=bg(5)
d=ImageDraw.Draw(l); shadow_text(l,(62,250),'Q4',font(F_BLACK,180),WHITE,blur=20,dy=8); d.text((380,400),'装备',font=font(F_HEAVY,56),fill=WHITE)
qhead(l,pt+65,4,'GEAR · 网友经验，不是商家规定','穿什么？',122)
d=ImageDraw.Draw(l); items=['速干衣裤','防滑鞋','换洗衣物','防晒','驱蚊','手机防水袋']; f=font(F_HEAVY,48)
for i,t in enumerate(items):
    x=66+(i%2)*485; y=pt+310+(i//2)*110; d.rounded_rectangle((x,y,x+440,y+86),radius=24,fill=(231,235,203,255) if i%2 else (237,220,198,255)); d.text((x+26,y+14),t,font=f,fill=DEEP)
src(l,'以上为公开笔记里的网友经验；是否提供淋浴/救生衣/装备及具体要求，先问商家。'); save(l,5)

# X6 Q5 rain
l,pt=bg(6, top_alpha=180)
d=ImageDraw.Draw(l);
import random; rng=random.Random(5)
for i in range(85):
 x=rng.randint(620,1040); y=rng.randint(170,620); ln=rng.randint(25,72); d.line((x,y,x-ln*.27,y+ln),fill=(220,245,245,rng.randint(30,80)),width=2)
shadow_text(l,(62,250),'Q5',font(F_BLACK,180),WHITE,blur=20,dy=8); d.text((380,400),'天气',font=font(F_HEAVY,56),fill=WHITE)
qhead(l,pt+65,5,'WEATHER · 不承诺所有雨天','下雨能玩吗？',118)
d=ImageDraw.Draw(l); d.text((66,pt+310),'有人专门挑雨天来',font=font(F_HEAVY,60),fill=GREEN); d.text((66,pt+382),'也有人遇暴雨犹豫',font=font(F_HEAVY,56),fill=ORANGE)
d.text((66,pt+475),'能不能下水：看天气 + 商家安全安排',font=font(F_HEAVY,52),fill=DEEP)
d.text((66,pt+570),'出发前确认天气，别自己下水。',font=font(F_MID,40),fill=(87,99,88,255))
src(l,'据万宁市政府/海南日报 2026.08 采访与公开用户笔记；雨天是否开放由商家按安全判断。'); save(l,6)

# X7 Q6 price
l,pt=bg(7)
d=ImageDraw.Draw(l); shadow_text(l,(62,250),'Q6',font(F_BLACK,180),WHITE,blur=20,dy=8); d.text((380,400),'预算',font=font(F_HEAVY,56),fill=WHITE)
qhead(l,pt+65,6,'BUDGET · 先看含项，不只看总价','多少钱？',122)
d=ImageDraw.Draw(l); d.text((66,pt+300),'¥148–450*',font=fit('¥148–450*',F_BLACK,170,940),fill=DEEP)
for i,t in enumerate(['教练','时长','拍摄','接送']):
 x=66+i*235; d.rounded_rectangle((x,pt+500,x+210,pt+595),radius=22,fill=(229,234,199,255)); d.text((x+45,pt+518),t,font=font(F_HEAVY,44),fill=GREEN)
d.text((66,pt+625),'含项不同 → 逐条问清',font=font(F_HEAVY,56),fill=ORANGE)
src(l,'*公开页面/笔记报价，不是统一价；价格与含项会变动，以商家当天确认为准。'); save(l,7)

# X8 closing
l,pt=bg(8, panel_top=660, top_alpha=150)
d=ImageDraw.Draw(l); shadow_text(l,(62,205),'下一站，万宁。',font(F_BLACK,92),WHITE,blur=20)
shadow_text(l,(62,310),'先收藏，预约前逐条问清。',font(F_HEAVY,62),WHITE,blur=18)
d.text((66,pt+80),'你最卡哪一条？',font=fit('你最卡哪一条？',F_BLACK,110,940),fill=DEEP); d.text((66,pt+225),'评论区说。',font=font(F_HEAVY,96),fill=ORANGE)
d.text((66,pt+375),'收藏这份「行前 6 问」',font=font(F_HEAVY,50),fill=GREEN)
d.line((66,pt+460,1014,pt+460),fill=(160,170,145,255),width=2)
d.text((66,pt+485),'资料来源：万宁市人民政府 2026.08',font=font(F_MID,27),fill=GREEN)
d.text((66,pt+525),'海南日报 2026.08 / 2026.10.04 · 公开平台信息',font=font(F_MID,27),fill=GREEN)
d.text((66,pt+575),'画面：Pexels（示意） · 音乐：Coverr A Beautiful Sunrise',font=font(F_MID,26),fill=GREEN)
d.text((66,pt+625),'资料示意 · 非万宁实景｜班次/价格/安全政策以商家确认为准',font=font(F_HEAVY,26),fill=ORANGE)
save(l,8)
