/* cards2.tsx — 12 版式 / 7 配色 / 5 动效的展示卡组件
 *
 * 源实现：AI拆片助手/tools/u11_card_draw.py（ffmpeg drawtext 版）
 * 移植原则：
 *   1. 坐标全部照搬 py 的比例式（W*0.08 这种），不改成固定像素，竖屏横屏都能用；
 *   2. 字号照搬 _fit(text, maxpx, cap, floor)：中文 1.0em / ASCII 0.55em / 空格 0.5em；
 *   3. 压屏三族（overlay_*）不画全屏底色，保持透明，直接压在视频画面上；
 *   4. 深色族用半透明黑遮罩而不是纯黑，让底下画面还能透出来。
 *
 * 与 py 的两处有意差异（reports/cards2_layouts.md 里写明）：
 *   · gauge 的填充条：py 因 ffmpeg 性能做成 4 段阶梯，这里做连续插值；
 *   · 5 种动效：py 实际只有 slide_left / pop 有区别，这里做成 5 种真正不同的效果，
 *     roll 是数值逐位落位（py 里没实现）。
 *
 * 安全区（竖版 1080×1920）：文字不进右上人物窗（y<660 且 x>736），不进字幕带
 * （y∈[1450,1560]）。safeBox() 做兜底，优先左移、其次下移。
 */
import React from 'react';
import {cornerInset, nudgeOutOfCorners} from './cornerInset';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, interpolate, Easing} from 'remotion';
import {hexc, enterExit, fontFamily, rgba} from './fx';
/* v463：字幕带让位（measureSub/cardShift 真源在 rs_build/subband.js，与 Subtitle 同一份） */
import {measureSub, cardShift, ZERO_SHIFT, LAYOUT_SUB} from './subband';

const CLP = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/* 亮度 0-1。用来做对比兜底：配色和版式是自由组合的，深底配浅字配色
   （saas_light 的墨色是 #101010）会直接看不见，这里按底色极性纠一次。 */
const luma = (h: string) => {
  const s = String(h || '').replace('#', '');
  const n = s.length === 3 ? s.split('').map((x) => x + x).join('') : s.slice(0, 6);
  const r = parseInt(n.slice(0, 2), 16) || 0;
  const g = parseInt(n.slice(2, 4), 16) || 0;
  const b = parseInt(n.slice(4, 6), 16) || 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};
const onColor = (bg: string) => (luma(bg) > 0.45 ? '#0A0A0A' : '#FFFFFF');
/* 往白里混，把过暗的强调色提到深底上能看见。只动 accent 的明度，不改色相方向。 */
const lift = (h: string) => {
  const s = String(h || '').replace('#', '');
  const n = s.length === 3 ? s.split('').map((x) => x + x).join('') : s.slice(0, 6);
  return '#' + [0, 2, 4].map((i) => {
    const v = parseInt(n.slice(i, i + 2), 16) || 0;
    return Math.round(v + (255 - v) * 0.58).toString(16).padStart(2, '0');
  }).join('');
};

/* 画面本身是暗底的版式：配到浅底配色时把字翻亮，别出隐形字。 */
const DARK_BG = new Set(['big_dark', 'vs_split', 'quote_dark', 'gauge', 'collage',
  'overlay_giant', 'overlay_title', 'overlay_tag']);
const PAPER_BG = new Set(['paper_big', 'paper_note']);
function contrastFix(layout: string, P: {accent: string; ink: string; sub: string}) {
  const out = {...P};
  if (DARK_BG.has(layout) && luma(out.accent) < 0.28) out.accent = lift(out.accent);
  if (DARK_BG.has(layout) && luma(out.ink) < 0.45) { out.ink = '#FFFFFF'; out.sub = '#C8CDD4'; }
  if (PAPER_BG.has(layout) && luma(out.ink) > 0.72) { out.ink = '#1A1A1A'; out.sub = '#5A5A5A'; }
  /* v459（2026-11-20）：纸底版式的 accent 也要压 —— 原来这条只修 ink/sub，
     而 paper_big 的 title 画在 rgba(242,236,224,0.98) 米白全屏底上、取色 P.accent。
     T118 全局 accent=#f5e9a8（luma≈0.90，为紫底 popcard 设计的浅金）压米白底实测
     WCAG 1.002:1（字 RGB 245,233,168 亮度 0.8052 / 底 237,231,220 亮度 0.8032）
     —— 同亮度，肉眼不可辨。只对纸底版式 + 高亮度 accent 生效，深底版式与深 accent 零影响。
     压到 #B03A1A：对米白底 5.15:1（正文级 AA 达标）；开发01 建议的 #D94F2B 只有 3.5:1（仅大字号 AA），
     留一档余量，免得纸底版式换成更浅的底就又不达标。 */
  if (PAPER_BG.has(layout) && luma(out.accent) > 0.55) out.accent = '#B03A1A';
  return out;
}
const SANS = 'var(--card-font)';
const EASE_OUT = Easing.out(Easing.cubic);

/* ───────────────────────── 配色 ───────────────────────── */
export const PALETTES2: Record<string, {accent: string; ink: string; sub: string}> = {
  gold: {accent: '#E8A33D', ink: '#FFFFFF', sub: '#C8CDD4'},
  mint: {accent: '#39D3A3', ink: '#FFFFFF', sub: '#B8D8CE'},
  blue: {accent: '#5B8CFF', ink: '#FFFFFF', sub: '#B9C6E8'},
  pink: {accent: '#FF5C7A', ink: '#FFFFFF', sub: '#E8BCC4'},
  neon: {accent: '#CCFF00', ink: '#0A0A0A', sub: '#2A2A2A'},
  paper: {accent: '#D94F2B', ink: '#1A1A1A', sub: '#5A5A5A'},
  saas_light: {accent: '#002000', ink: '#101010', sub: '#5A5A5A'},
};

/* 拆片实测字号档（min(W,H) 的倍数），来源 motion_studio_163/spec.json */
const TIER: Record<string, number> = {giant: 0.1815, large: 0.1361, small: 0.0361};
const tierPx = (t: string, W: number, H: number, floor = 28) =>
  Math.max(floor, Math.round((TIER[t] || 0) * Math.min(W, H)));

/* ───────────────────────── 度量 ───────────────────────── */
const charW = (s: string) => {
  let n = 0;
  for (const ch of String(s || '')) {
    const code = ch.charCodeAt(0);
    n += code > 127 ? 1 : ch === ' ' ? 0.5 : 0.55;
  }
  return Math.max(n, 1);
};
const fitSize = (text: string, maxPx: number, cap = 250, floor = 52) =>
  Math.max(floor, Math.min(cap, Math.round(maxPx / charW(text))));

/* ───────────────── items 版式（2026-12-02，统筹 13:13 单） ─────────────────
   为什么开：v6 那 7 张卡没有一张带 items，全是「一句话 + 副行」。补图只解决「有没有画面」，
   不解决「画面里有没有信息」—— 0.50H–0.72H 一直零内容。Martin 11-30 00:24 说的
   「字段不够、层级不够」就是这条。
   区带：**0.50H – 0.63H**。上界理由 = wb 字块 top 0.651H（v6 实测 1250px）；
   下界理由 = 不能压 subtitle 带（0.755H 起）和 sub 行。
   截断：无 val 最多 3 条，有 val 最多 2 条（大字卡本来就满）。**超了必须打日志**，不许静默丢。
   字号：按带高反解 —— n*fs*1.14 + (n-1)*fs*0.42 <= 带高，再被「最长那条不超 W*0.84」收一次。 */
const ITEMS_TOP = 0.50;
const ITEMS_BOT = 0.63;
const ITEMS_LH = 1.14;   /* 与 T 的默认 lineHeight 同源 */
const ITEMS_GAPK = 0.42; /* 条间距 / 字号 */
const _IT_LOG = new Set<string>();

function cardItems(c: any, family: string, hasVal: boolean): string[] {
  const raw: any[] = Array.isArray(c && c.items) ? c.items : [];
  let items = raw.map((s) => String(s ?? '').trim()).filter(Boolean);
  const cap = hasVal ? 2 : 3;
  if (items.length > cap) {
    const dropped = items.slice(cap);
    const key = family + '|' + items.join('\u0001');
    if (!_IT_LOG.has(key)) {
      _IT_LOG.add(key);
      console.log('[cards] ' + family + ' items 截断 ' + items.length + '→' + cap
        + (hasVal ? '（有 val，上限 2 条）' : '（上限 3 条）')
        + '，丢弃：' + JSON.stringify(dropped));
    }
    items = items.slice(0, cap);
  }
  return items;
}

/* 返回 {fs, step, y0}；n=0 时返回全 0，调用方不画。
   botK 可覆盖下界：quote_dark 有副行时副行要留在 items 之下、下横线之上，
   items 带得收到 0.575H，否则 2 条会把副行挤出画面（实测 0.68H 那版直接压住 wb 字块）。 */
function itemsGeom(n: number, hasVal: boolean, items: string[], W: number, H: number, botK?: number) {
  if (!n) return {fs: 0, step: 0, y0: 0};
  const bot = Number.isFinite(botK) && (botK as number) > ITEMS_TOP ? (botK as number) : ITEMS_BOT;
  const top = H * ITEMS_TOP;
  const avail = H * (bot - ITEMS_TOP);
  const denom = ITEMS_LH * n + ITEMS_GAPK * (n - 1);
  const capByBand = avail / denom;
  /* 有 val 时字号降一档（0.036H → 0.028H）—— 大字卡上下都要让位 */
  const capBySize = hasVal ? H * 0.028 : H * 0.036;
  const maxCharW = Math.max.apply(null, items.map((s) => charW(s)).concat([1]));
  const capByWidth = (W * 0.84) / maxCharW;
  const fs = Math.max(24, Math.floor(Math.min(capByBand, capBySize, capByWidth)));
  const lh = fs * ITEMS_LH;
  const gap = fs * ITEMS_GAPK;
  const step = lh + gap;
  const blockH = n * lh + (n - 1) * gap;
  /* 块在带内垂直居中：2 条时不该被撑到带的两端 */
  const y0 = top + Math.max(0, (avail - blockH) / 2);
  return {fs, step, y0};
}

/* ───────────────────────── 安全区 ─────────────────────────
   禁区按 1080×1920 实测比例换算，只在竖版生效。横屏/方屏版式本来就不会
   撞到人物窗，不做二次位移。 */
const PIP_X = 736 / 1080;
const PIP_Y = 660 / 1920;
const SUB_TOP = 1450 / 1920;
const SUB_BOT = 1560 / 1920;

function safeBox(x: number, y: number, w: number, h: number, W: number, H: number) {
  if (H <= W) return {x, y};
  const px = PIP_X * W;
  const py = PIP_Y * H;
  const st = SUB_TOP * H;
  const sb = SUB_BOT * H;
  let nx = x;
  let ny = y;
  if (ny < py && nx + w > px) {
    // 撞右上人物窗：左移和下移哪个动得少选哪个
    const left = nx + w - px;
    const down = py - ny;
    if (left <= down) nx = px - w;
    else ny = py;
  }
  if (ny + h > st && ny < sb) ny = st - h - 6;
  return {x: Math.max(0, nx), y: Math.max(0, ny)};
}

/* ───────────────────────── 动效 ─────────────────────────
   fade_up / slide_left / pop 走 fx.ts 的 enterExit；
   wipe 和 roll 自己实现（enterExit 没有横向擦出，也没有逐字落位）。 */
/* v466 · C 档（T-143 参数单）：fade_up 的位移与时长可**按版式覆盖**。
   ★默认值一字不动（62px / 0.5s）—— big_dark / vs_split / paper_big / quote_dark
   四个版式继续吃旧口径，只有 L_list_line 显式传 opts（见 LL_MOTION）。
   为什么要可覆盖：list_line 每条只有「6px 竖线 + 一行字」，62px/0.5s 的淡入实测卡区
   入场峰只有 1.4–2.1（硬切是 8–15），观感是「文字淡入」不是「卡片落下」。 */
function motionOf(motion: string, f: number, fps: number, at: number, durSec: number,
  opts?: {dy?: number; inDur?: number}) {
  const dy = opts && Number.isFinite(Number(opts.dy)) ? Number(opts.dy) : 62;
  const inD = opts && Number.isFinite(Number(opts.inDur)) ? Number(opts.inDur) : 0.5;
  switch (motion) {
    case 'slide_left':
      return enterExit(f, durSec, fps, {at, in: 'slideLeft', inDur: 0.5, out: 'none'}, 130);
    case 'pop':
      return enterExit(f, durSec, fps, {at, in: 'pop', inDur: 0.45, out: 'none'});
    case 'wipe': {
      const p = interpolate(f, [at * fps, (at + 0.45) * fps], [0, 1], CLP);
      return {clipPath: `inset(0 ${((1 - p) * 100).toFixed(2)}% 0 0)`, opacity: p > 0 ? 1 : 0};
    }
    case 'fade_up':
    default: {
      const p = interpolate(f, [at * fps, (at + inD) * fps], [0, 1], CLP);
      const e = EASE_OUT(p);
      return {opacity: p, transform: `translateY(${((1 - e) * dy).toFixed(1)}px)`};
    }
  }
}

/* ───────────────────────── 基础元件 ───────────────────────── */
const Box: React.FC<{
  x: number; y: number; w: number; h: number; c: string; op?: number;
  anim?: React.CSSProperties; style?: React.CSSProperties;
}> = ({x, y, w, h, c, op = 1, anim, style}) => {
  // 入场动画里的 opacity 是进度（0→1），要和色块自身的透明度相乘，
  // 否则 0.9 的色块一入场就变成不透明，跟 py 的 color@0.9 对不上。
  const prog = anim && typeof anim.opacity === 'number' ? anim.opacity : 1;
  const a: any = {...(anim || {})};
  delete a.opacity;
  return <div style={{position: 'absolute', left: x, top: y, width: w, height: h,
    background: c, opacity: op * prog, ...a, ...(style || {})}} />;
};

type TProps = {
  t: string; fs: number; color: string; y: number; x?: number; center?: boolean;
  W: number; H: number; weight?: number; ls?: number; op?: number;
  stroke?: number; strokeColor?: string; anim?: React.CSSProperties;
  lineH?: number; right?: boolean;
};

/* 所有文字都过这里，安全区兜底只在一个地方做 */
const T: React.FC<TProps> = ({t, fs, color, y, x = 0, center, W, H, weight = 700,
  ls = -0.5, op = 1, stroke, strokeColor = '#101010', anim, lineH = 1.14, right}) => {
  const txt = String(t ?? '');
  if (!txt) return null;
  const w = charW(txt) * fs;
  const bx = center ? (W - w) / 2 : right ? x - w : x;
  const pos = safeBox(bx, y, w, fs * lineH, W, H);
  // 居中优先用 textAlign：估算宽度和浏览器实际排字有零点几 em 的误差，
  // 靠 left=(W-w)/2 会左右偏几像素。只有安全区把块推开时才退回 left 定位。
  const moved = Math.abs(pos.x - bx) > 0.5;
  const useCenter = !!center && !moved;
  const st: React.CSSProperties = {
    position: 'absolute', left: useCenter ? 0 : pos.x, top: pos.y,
    width: useCenter ? W : undefined, textAlign: useCenter ? 'center' : undefined,
    fontSize: `calc(${fs}px * var(--card-font-scale, 1))` as any, fontWeight: `var(--card-font-weight, ${weight})` as any,
    color: `var(--card-ink, ${color})` as any, letterSpacing: ls, lineHeight: lineH, whiteSpace: 'nowrap', opacity: op,
    fontFamily: SANS, ...(anim || {}),
  };
  if (stroke) {
    (st as any).WebkitTextStroke = `${stroke}px ${strokeColor}`;
    (st as any).paintOrder = 'stroke fill';
  }
  return <div style={st}>{txt}</div>;
};

/* roll 专用：逐字从上方落位。数值用，非数值元素退回 fade_up。 */
const Roll: React.FC<{t: string; fs: number; color: string; y: number; W: number; H: number;
  f: number; fps: number; weight?: number; stroke?: number; step?: number}> = (
  {t, fs, color, y, W, H, f, fps, weight = 700, stroke, step = 2}) => {
  const chars = Array.from(String(t ?? ''));
  if (!chars.length) return null;
  const total = charW(t) * fs;
  const x0 = (W - total) / 2;
  const pos = safeBox(x0, y, total, fs * 1.14, W, H);
  const moved = Math.abs(pos.x - x0) > 0.5;
  return (
    <div style={{position: 'absolute', left: moved ? pos.x : 0, top: pos.y,
      width: moved ? undefined : W, textAlign: moved ? undefined : 'center',
      height: fs * 1.14, overflow: 'hidden', whiteSpace: 'nowrap', fontFamily: SANS, ['--card-font-scale' as any]: 'var(--card-font-scale, 1)'}}>
      {chars.map((ch, i) => {
        const d = i * step;
        const p = interpolate(f, [d, d + Math.round(fps * 0.32)], [0, 1], CLP);
        const e = Easing.out(Easing.back(1.9))(p);
        const cst: any = {display: 'inline-block', fontSize: `calc(${fs}px * var(--card-font-scale, 1))`, fontWeight: `var(--card-font-weight, ${weight})`,
          color: `var(--card-ink, ${color})`, lineHeight: 1.14, transform: `translateY(${((1 - e) * -100).toFixed(2)}%)`,
          opacity: p > 0 ? 1 : 0};
        if (stroke) { cst.WebkitTextStroke = `${stroke}px #101010`; cst.paintOrder = 'stroke fill'; }
        return <span key={i} style={cst}>{ch === ' ' ? '\u00A0' : ch}</span>;
      })}
    </div>
  );
};

type LArgs = {c: any; P: {accent: string; ink: string; sub: string}; W: number; H: number;
  f: number; fps: number; dur: number; mo: string;
  /* v463：该镜字幕带（由 Card2 算好透传）。undefined = 不让位（pip 内层/无字幕）。
     故意叫 subBand 不叫 sub —— 各版式内已有 `const sub = String(c.sub ?? '')`，同名会遮蔽。 */
  subBand?: any};

/* ───────────────────────── 1 big_dark ───────────────────────── */
/* ★2026-11-26 动效升级配套：具象名词 SVG（Martin 四条原则之 3「具象名词→SVG 或代码绘制」）。
   本版只为验证「Remotion 侧能不能渲手写 path + 描边生长」，图形是简版，明早精修。
   ★描边生长不用算 path 长度：SVG 的 pathLength={1} 把总长归一化成 1，
     strokeDasharray="1" 即全长，strokeDashoffset 从 1 走到 0 就是「一笔画出来」。
     这条是链路能力的关键判据——若 Remotion/Chrome 不认 pathLength，就得退回手算长度。 */
/* ★2026-11-26 夜·图形库原语（第二版）：从「一条 path」升级到「多 path 分层」。
   三层能力：①每条 part 独立笔宽（梗细、果身粗、热气更细）②每条 part 独立时序窗（梗先、果身后）
   ③每条 part 独立抖动种子。这是「像不像」的关键 —— 一条 path 用一个笔宽画，梗会跟果身一样粗，
   视觉上就不像苹果。分层的代价只是多几个 <path>，dash 各自算，互不影响。 */
/* 抖动参数化：同一条 path，jitter=0 是纯几何、jitter>0 是手绘感。种子固定（按 key 哈希），
   整段不变 —— 手绘的「线条在呼吸」若逐帧变会闪，真实白板动画是「一次定稿、只有 dash 在走」。 */
const jitterPath = (d: string, amt: number, seedKey: string): string => {
  if (!amt) return d;
  let s = 0;
  for (let i = 0; i < seedKey.length; i++) s = (s * 31 + seedKey.charCodeAt(i)) % 100000;
  let idx = 0;
  return d.replace(/(-?\d+(?:\.\d+)?)/g, (m) => {
    const v = parseFloat(m);
    const r = Math.sin(s + idx * 78.233) * 43758.5453;
    const j = (r - Math.floor(r) - 0.5) * 2 * amt;
    idx++;
    return (v + j).toFixed(1);
  });
};
type NounPart = {d: string; w: number; t0: number; t1: number};
const SVG_NOUNS: Record<string, NounPart[]> = {
  /* 苹果 v2：顶部果窝（起点 160,116 比两侧 108 低 = 凹陷）+ 底部果窝（中间 320 比两侧 336 高 = 凹陷）。
     梗叶细笔 6、果身粗笔 9；梗先起（0-0.30），果身 0.14 接上（重叠 0.16s，像先勾梗再画身）。 */
  apple: [
    {d: 'M160,116 C160,96 159,74 160,56 M160,72 C176,56 196,56 208,64 C198,80 176,82 160,72',
     w: 6, t0: 0.00, t1: 0.30},
    {d: 'M160,116 C140,106 118,110 104,132 C70,158 46,180 46,212 C46,272 88,318 132,332 '
      + 'C146,338 154,330 160,320 C166,330 174,338 188,332 C232,318 274,272 274,212 '
      + 'C274,180 250,158 216,132 C202,110 180,106 160,116 Z',
     w: 9, t0: 0.14, t1: 0.86},
  ],
  /* 梨：上窄下宽，肩在 y≈130，最宽在 y≈270。梗细笔，果身粗笔。 */
  pear: [
    {d: 'M160,34 L158,12 M160,34 C160,44 160,50 160,58', w: 6, t0: 0.00, t1: 0.26},
    {d: 'M160,58 C156,84 150,96 144,112 C128,146 96,168 88,214 C78,274 108,336 160,340 '
      + 'C212,336 242,274 232,214 C224,168 192,146 176,112 C170,96 164,84 160,58 Z',
     w: 9, t0: 0.12, t1: 0.86},
  ],
  /* 包子：顶弧 + 底边 + 三道褶；褶从顶点 160,140 辐射，细笔。 */
  bun: [
    {d: 'M48,300 C48,196 100,140 160,140 C220,140 272,196 272,300 L48,300', w: 9, t0: 0.00, t1: 0.55},
    {d: 'M160,140 C150,192 130,242 118,300 M160,140 L160,300 '
      + 'M160,140 C170,192 190,242 202,300', w: 6, t0: 0.40, t1: 0.88},
  ],
  /* 咖啡杯（★存量语料频次第 3，8 次 —— 本片真能用上的词，不是示意词）。
     杯身梯形 + 杯口椭圆 + 把手 + 托盘 + 三缕热气。热气最细、最先起（冒烟先于杯身成型有违直觉，
     所以热气放最后 0.55 起）。 */
  coffee: [
    {d: 'M104,152 L122,288 C136,300 184,300 198,288 L216,152', w: 9, t0: 0.00, t1: 0.42},
    {d: 'M104,152 C126,136 194,136 216,152 C194,168 126,168 104,152 Z', w: 9, t0: 0.30, t1: 0.58},
    {d: 'M216,186 C248,186 262,202 262,222 C262,244 248,258 216,258', w: 9, t0: 0.46, t1: 0.70},
    {d: 'M92,302 L228,302', w: 9, t0: 0.62, t1: 0.78},
    {d: 'M136,116 C130,100 142,90 136,74 M160,112 C154,94 166,84 160,66 M184,116 C178,100 190,90 184,74',
     w: 4, t0: 0.66, t1: 0.94},
  ],
  /* ── 第一批人造物原语（2026-11-26 夜·第二批）──
     选词依据：几何可表达性 > 频次。人造物有明确识别特征，少量贝塞尔能画到一眼认出；
     生物/食物形态（苹果/梨/包子）实测全部不像，走符号化或不做。 */
  /* 门店：招牌 + 店面框 + 门 + 双橱窗。频次 5（存量语料）。 */
  storefront: [
    {d: 'M76,104 L244,104 L244,150 L76,150 Z', w: 9, t0: 0.00, t1: 0.34},
    {d: 'M76,150 L76,322 L244,322 L244,150', w: 9, t0: 0.24, t1: 0.58},
    {d: 'M140,322 L140,242 C140,230 148,224 160,224 C172,224 180,230 180,242 L180,322', w: 6, t0: 0.48, t1: 0.72},
    {d: 'M92,172 L128,172 L128,224 L92,224 Z M192,172 L228,172 L228,224 L192,224 Z', w: 6, t0: 0.62, t1: 0.92},
  ],
  /* 楼栋：楼体 + 四窗 + 门。频次 3（房子/公寓各 3）。 */
  building: [
    {d: 'M100,322 L100,88 L220,88 L220,322', w: 9, t0: 0.00, t1: 0.40},
    {d: 'M118,114 L146,114 L146,146 L118,146 Z M174,114 L202,114 L202,146 L174,146 Z '
      + 'M118,176 L146,176 L146,208 L118,208 Z M174,176 L202,176 L202,208 L174,208 Z',
     w: 5, t0: 0.34, t1: 0.72},
    {d: 'M146,322 L146,268 L174,268 L174,322', w: 6, t0: 0.64, t1: 0.86},
  ],
  /* 钞票：外框 + 内圆 + 两侧面额区。频次 4（钱/块钱）。 */
  money: [
    {d: 'M64,150 L256,150 L256,290 L64,290 Z', w: 9, t0: 0.00, t1: 0.38},
    {d: 'M122,220 C122,199 139,182 160,182 C181,182 198,199 198,220 C198,241 181,258 160,258 '
      + 'C139,258 122,241 122,220 Z', w: 7, t0: 0.30, t1: 0.66},
    {d: 'M86,176 L106,176 L106,196 M234,176 L214,176 L214,196 M86,264 L106,264 L106,244 '
      + 'M234,264 L214,264 L214,244', w: 5, t0: 0.60, t1: 0.92},
  ],
  /* 手机：外框圆角 + 屏 + Home + 听筒。频次 0，但高频通用物，留作能力件。 */
  phone: [
    {d: 'M116,80 L204,80 C212,80 218,86 218,94 L218,306 C218,314 212,320 204,320 L116,320 '
      + 'C108,320 102,314 102,306 L102,94 C102,86 108,80 116,80 Z', w: 9, t0: 0.00, t1: 0.42},
    {d: 'M116,110 L204,110 L204,286 L116,286 Z', w: 5, t0: 0.34, t1: 0.66},
    {d: 'M144,94 L176,94', w: 4, t0: 0.58, t1: 0.70},
    {d: 'M160,304 C167,304 173,299 173,293 C173,287 167,282 160,282 C153,282 147,287 147,293 '
      + 'C147,299 153,304 160,304', w: 5, t0: 0.66, t1: 0.92},
  ],
  /* 车 v2：侧视，前长后短 + 轮拱缺口 + 大轮（直径≈车身高的 40%）。
     v1 失败原因：对称弧 + 小圆轮 = 甲虫。车不是对称的，识别特征是「引擎盖低于车顶 + 轮拱」。 */
  car: [
    {d: 'M62,266 C64,244 74,234 92,230 L122,226 C130,202 146,192 164,192 L204,192 '
      + 'C222,192 236,204 244,228 L266,234 C280,238 286,250 286,266', w: 9, t0: 0.00, t1: 0.38},
    {d: 'M62,266 L62,288 L108,288 C108,268 118,256 132,256 C146,256 156,268 156,288 '
      + 'L216,288 C216,268 226,256 240,256 C254,256 264,268 264,288 L286,288 L286,266',
     w: 9, t0: 0.28, t1: 0.60},
    {d: 'M112,288 a20,20 0 1,0 40,0 a20,20 0 1,0 -40,0 M220,288 a20,20 0 1,0 40,0 a20,20 0 1,0 -40,0',
     w: 7, t0: 0.52, t1: 0.76},
    {d: 'M128,226 L142,204 L160,204 L160,226 Z M172,204 L200,204 C212,204 222,212 228,226 L172,226 Z',
     w: 5, t0: 0.62, t1: 0.88},
    {d: 'M166,232 L166,282 M174,248 L186,248', w: 4, t0: 0.80, t1: 0.96},
  ],
  /* 商场 v2（★存量语料具象名词频次第 1，14 次）。
     v1 失败原因：4 竖 + 2 横 = 12 格网格，画成了窗格图，看不出是建筑。
     ⇒ 识别特征不是「幕墙分格」，是「**宽扁体型 + 顶部招牌 + 大入口**」。
     宽 208 × 高 170（宽高比 1.22，宽扁），竖分格只留 3 条，入口双开门 + 雨棚。 */
  mall: [
    {d: 'M46,150 L274,150 L274,124 L46,124 Z', w: 9, t0: 0.00, t1: 0.28},
    {d: 'M56,150 L56,322 L264,322 L264,150', w: 9, t0: 0.20, t1: 0.50},
    {d: 'M110,150 L110,322 M160,150 L160,322 M210,150 L210,322', w: 5, t0: 0.42, t1: 0.68},
    {d: 'M132,322 L132,258 L188,258 L188,322 M160,258 L160,322', w: 7, t0: 0.62, t1: 0.84},
    {d: 'M118,258 L202,258', w: 6, t0: 0.80, t1: 0.96},
  ],
  /* 衣服（T 恤，全库去重句数 17，抽检 6/6 真具象；6 原语里唯一缺的那个）。
     ★识别特征（照「识别特征 > 精细度」的原则选）：
       不是「衣身方块」，是「**领口凹陷 + 两侧袖子外伸 + 下摆平直**」这三样同时在场。
       只画方块 = 会被认成纸箱/门；只画轮廓不画领口 = 会被认成裙子。
     肩宽 176（x 72–248），衣身宽 130（x 95–225），袖口下垂到 y≈196。 */
  clothes: [
    // 1) 领口 + 双肩：一条线走完「左肩→领口凹→右肩」
    {d: 'M72,96 L132,96 C138,124 150,134 160,134 C170,134 182,124 188,96 L248,96', w: 9, t0: 0.00, t1: 0.34},
    // 2) 左袖：肩外沿斜下 → 袖口横边 → 回到腋下
    {d: 'M72,96 L44,150 L58,196 L96,182', w: 9, t0: 0.22, t1: 0.52},
    // 3) 右袖：镜像
    {d: 'M248,96 L276,150 L262,196 L224,182', w: 9, t0: 0.34, t1: 0.62},
    // 4) 衣身两侧 + 下摆（一条闭合，收在袖根）
    {d: 'M96,182 L96,318 L224,318 L224,182', w: 9, t0: 0.50, t1: 0.82},
    // 5) 下摆双线（衣服的标志性细节，比任何花纹都管用）
    {d: 'M96,306 L224,306', w: 5, t0: 0.74, t1: 0.94},
  ],
  /* ── 场景类 L2（2026-11-27 批2·沙漠绿洲水系 / 泳池热带雨林）──
     这两条是「地貌必须成对」与「同场景合一」的产物：沙漠/绿洲/水系三个词 0.48s 内挤在一起，
     物理上拆不了三个图形 ⇒ 合一；泳池/热带雨林同理（同一处场景）。
     ★识别特征（照「识别特征 > 精细度」）：
       沙漠不是「三角山」，是「**低振幅长波长的缓沙丘**」——山尖、沙丘圆，这一条定生死；
       绿洲不是「树」，是「**沙丘夹一条水带 + 两株矮植被**」，三样同时在场才读得出；
       泳池不是「方框」，是「**水面 + 扶梯 + 波纹**」；热带雨林不是「树」，是「**羽状棕榈叶**」。 */
  desert_oasis_water: [
    // 1) 沙丘：★只画一条大的、不对称的（缓长迎风坡 + 尖脊 + 短陡背风坡）。
    //    三条平行弧读成波浪线，两条叠太近读成乱线 —— 一条清楚的最像沙丘。
    {d: 'M18,300 C76,252 142,234 194,234 C208,234 212,240 208,248 C202,262 262,294 306,300',
     w: 9, t0: 0.00, t1: 0.38},
    // 2) 水面上沿（宽 216 : 高 28，压扁）
    {d: 'M52,338 C104,324 216,324 268,338', w: 8, t0: 0.46, t1: 0.72},
    // 3) 水面下沿
    {d: 'M52,338 C104,352 216,352 268,338', w: 6, t0: 0.58, t1: 0.80},
    // 4) 水面反光两道
    {d: 'M100,334 L132,334 M172,334 L204,334', w: 4, t0: 0.72, t1: 0.86},
    // 5) 绿洲棕榈（1 株小尺寸，站水带左端，不压沙丘）
    {d: 'M70,338 C70,320 66,306 58,298 M58,298 C48,290 36,288 26,292 '
      + 'M58,298 C58,284 50,272 40,266 M58,298 C68,286 80,284 90,290',
     w: 5, t0: 0.78, t1: 0.96},
    // 6) 羽脉（棕榈 vs 树枝）
    {d: 'M46,292 L38,284 M72,292 L80,284 M40,278 L32,270', w: 3, t0: 0.90, t1: 0.99},
  ],
  pool_rainforest: [
    // 1) 池体外沿
    {d: 'M40,238 L280,238 L280,326 L40,326 Z', w: 9, t0: 0.00, t1: 0.30},
    // 2) 池沿内框（★双框 = 池边厚度；单框读成水泥坑/纸箱）
    {d: 'M52,250 L268,250 L268,314 L52,314 Z', w: 5, t0: 0.20, t1: 0.46},
    // 3) 波纹三道（水面唯一标志）
    {d: 'M176,284 C188,276 200,292 212,284 M216,284 C228,276 240,292 252,284',
     w: 4, t0: 0.34, t1: 0.58},
    // 4) 扶梯：两根斜梁插进水面 + 三踏（★不是竖线加横线，那个像量杯刻度）
    {d: 'M96,238 L80,306 M134,238 L118,306 M92,256 L130,256 M88,274 L126,274 '
      + 'M84,292 L122,292 M96,238 L134,238',
     w: 6, t0: 0.46, t1: 0.68},
    // 5) 棕榈树干（从池右后侧斜出，带一点弯）
    {d: 'M256,238 C250,196 238,158 220,120', w: 9, t0: 0.56, t1: 0.78},
    // 6) 棕榈叶四片扇开（雨林不是一根枝条）
    {d: 'M220,120 C196,106 168,102 142,110 M220,120 C216,94 200,70 176,58 '
      + 'M220,120 C242,98 268,92 294,100 M220,120 C234,94 256,78 282,70 '
      + 'M220,120 C204,88 190,64 186,44',
     w: 7, t0: 0.70, t1: 0.92},
    // 7) 羽状短脉（棕榈 vs 普通树的区别就在这几笔）
    {d: 'M202,110 L190,92 M186,102 L176,84 M158,104 L150,88 '
      + 'M244,104 L250,86 M262,92 L272,76 M232,88 L236,68 M204,74 L206,56',
     w: 4, t0: 0.86, t1: 0.99},
  ],
};
const SvgNoun: React.FC<{k: string; f: number; fps: number; at: number; dur: number;
  color: string; cx: number; cy: number; size: number; jitter?: number; float?: number}> = ({k, f, fps, at, dur, color, cx, cy, size, jitter, float}) => {
  const parts = SVG_NOUNS[k];
  if (!parts) return null;
  const p = interpolate(f, [at * fps, (at + dur) * fps], [0, 1], CLP);
  if (p <= 0) return null;
  const half = size / 2;
  const jit = Number(jitter ?? 0);
  /* ★批3 加急（统筹 17:0x 令：5.82s 镜内「图形要撑住，不是画完就静止」）：
     `float`（0/不写 = 关，逐字节同改造前）—— 画完之后给整组一个**极轻的呼吸**：
     竖向 ±size*1.0% 浮动 + ±0.6% 缩放，周期 2.8s，相位从 f 连续推（不随 at 重置）。
     幅度为什么这么小：这是「还活着」的暗示，不是动效；大了就变成本片风格外的东西。
     只改 transform，不动 path/描边/时序 ⇒ 不影响描边生长那条验收（0.15s 一笔 → 0.80s 全在）。 */
  const fl = Number(float ?? 0);
  const fph = (f / fps) * (2 * Math.PI / 2.8);
  const ftf = fl > 0
    ? `translateY(${(Math.sin(fph) * size * 0.010 * fl).toFixed(2)}px) scale(${(1 + Math.sin(fph) * 0.006 * fl).toFixed(4)})`
    : undefined;
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 320 400"
      style={{position: 'absolute', left: cx - half, top: cy - size * 0.625, overflow: 'visible',
        transform: ftf, transformOrigin: `${half}px ${size * 0.625}px`}}>
      {parts.map((pt, i) => {
        const pp = interpolate(p, [pt.t0, pt.t1], [0, 1], CLP);
        if (pp <= 0) return null;
        const ee = EASE_OUT(pp);
        return (
          <path key={i} d={jitterPath(pt.d, jit, k + i)} pathLength={1} fill="none"
            stroke={color} strokeWidth={pt.w} strokeLinecap="round" strokeLinejoin="round"
            strokeDasharray="1" strokeDashoffset={1 - ee} opacity={0.95} />
        );
      })}
    </svg>
  );
};

/* ★v481（2026-12-02，统筹 09:07 第 1 条）：「暗色全屏卡底部空黑」修复的两个支撑件。
   ── ① DARK_FULL：只有**半透明黑遮罩**的五个族算「暗色全屏卡」。
      不含 paper_big/paper_note（米白纸底，本身不空，铺暗图会毁纸感风格）；
      不含 neon_block/vs_split（自己画满色块）；不含 overlay_* 三族（压屏系，明令禁动）。
   ── ② DRAWER_VEIL：各版式自带黑遮罩的不透明度（真源就是各 Drawer 里那行 backgroundColor）。
      铺底图时要用它反算铺图层 opacity，才能让 `card.imgVeil` 表示「最终压暗程度」而不是「再叠一层」。
      举例：big_dark 自带 0.44，imgVeil=0.60 ⇒ 铺图层只需 1-(0.40/0.56)=0.286 的黑，
            两层叠完正好剩 40% 亮度 —— 否则直接叠 0.60 会变成只剩 22%（字和图一起糊）。 */
const DARK_FULL = ['big_dark', 'list_line', 'quote_dark', 'gauge', 'collage'];
const DRAWER_VEIL: Record<string, number> = {big_dark: 0.44, list_line: 0.50, quote_dark: 0.58, gauge: 0.56, collage: 0.52};

/* v481 · 底部装饰层：`card.bgFill===true` 且本镜**没有** shot.img 时画。
   六层叠起来（顺序即绘制顺序）：①暖深底 ②中部大柔光 ③底部几何装饰带 ④细斜纹+颗粒 ⑤底沿渐深 ⑥顶部补罩。
   设计意图：这族版式只有「图形 + title + sub」三个信息块，撑不满 1920 高，字上面那 0.42H 是满的、
   字下面 0.42H~0.92H 是空的。所以装饰不追求「再加一个内容」，而是把下半屏做成
   「有打光、有纹理、有收口的暗舞台」—— 观感上不再是「一屏黑 + 四行字」。
   `veil` 是 Drawer 自带黑罩值：字块下移后顶部会露出未压暗的一条，要按同值补回去。 */
const BgDeco: React.FC<{c: any; P: any; W: number; H: number; f: number; fps: number; veil: number}> = ({c, P, W, H, f, fps, veil}) => {
  /* ★柔光强度必须按 veil 反算，否则五个族的观感不一致：big_dark veil 0.44 时 0.34 落屏 0.19 刚好，
     但 list_line 0.50 / quote_dark 0.58 / gauge 0.56 会把同一份 0.34 压成 0.17 / 0.14 / 0.15 ——
     list_line 实测中段几乎看不出光（v8 的 fam_cfgH_list 那版就是这个毛病）。
     按 0.44 为基准做等比放大，并封顶 0.55（再高会发灰、抢字）。 */
  const glow = Math.min(0.55, 0.34 * (1 - 0.44) / Math.max(0.05, 1 - veil));
  return (
  <AbsoluteFill style={{overflow: 'hidden'}}>
    {/* ① 底色：不是纯黑，是「有打光的暗舞台」——暖深色打底，避免整屏死黑（纯黑是本次要修的病） */}
    <AbsoluteFill style={{background: '#14100C'}} />
    {/* ② 中部大柔光：把 0.45H~0.88H 这块原本全空的黑区撑起来。
        椭圆中心放 0.78H（不是更靠下）—— 因为字块在 0.06~0.42H、sub 在 0.745H，空的是「sub 以下那一段」，
        光晕必须盖住 0.62~0.88H，压在最底就只是给底部打了个边光，中段还是死黑。
        注意：这层会被 Drawer 自带黑罩再压一次（big_dark 0.44），所以给 0.34 落屏后约 0.19，
        刚好「有光但不抢字」—— 试过 0.22，落屏只剩 0.12，几乎看不出（v2 那版就是这个问题）。 */}
    <AbsoluteFill style={{background:
      `radial-gradient(ellipse 95% 42% at 50% 78%, ${rgba(P.accent, glow)} 0%, ${rgba(P.accent, glow * 0.32)} 46%, rgba(0,0,0,0) 80%)`}} />
    {/* ③ 底部装饰带（几何，不用 svgNoun）。试过两个版本都否掉了：
        · svgNoun 放大到 W*1.5 → sh6 的 storefront 是 1:1 图形，放大后占满下半屏、把 sub 压在图形上；
        · svgNoun 缩到 H*0.22 放底边 → 同屏出现「上方大门店 + 下方小门店」两个相同图标，读起来是重复不是装饰。
        而且 0.92H 是字幕带，装饰只能活在 0.78~0.88H 这 ~190px 里，放不下可辨识的图形。
        所以底部改用「几何装饰带」：两条同心弧 + 中央菱形，跨度全宽、收口在 0.86~0.90H。
        它不承担内容表达，只负责把「空黑」变成「有收口的画面底边」。 */}
    <svg style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%'}}
      viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <path d={`M0 ${(H * 0.865).toFixed(1)} Q ${(W * 0.5).toFixed(1)} ${(H * 0.795).toFixed(1)} ${W} ${(H * 0.865).toFixed(1)}`}
        stroke={rgba(P.accent, 0.20)} strokeWidth={2} fill="none" />
      <path d={`M0 ${(H * 0.905).toFixed(1)} Q ${(W * 0.5).toFixed(1)} ${(H * 0.835).toFixed(1)} ${W} ${(H * 0.905).toFixed(1)}`}
        stroke={rgba(P.accent, 0.10)} strokeWidth={1.5} fill="none" />
      <rect x={W * 0.5 - 7} y={H * 0.808} width={14} height={14}
        transform={`rotate(45 ${W * 0.5} ${H * 0.815})`} fill={rgba(P.accent, 0.34)} />
    </svg>
    {/* ④ 细斜纹 + 颗粒：中段光晕只是「亮」，还缺「质感」。两层极淡的纹理把空黑变成「有印刷感的暗底」，
        比再加一层光更有效 —— 光会让画面发灰，纹理不会。斜纹用 CSS 画（零素材），颗粒用现成 noise-grain。 */}
    <AbsoluteFill style={{background:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, rgba(0,0,0,0) 1px, rgba(0,0,0,0) 7px)'}} />
    {/* ⑤ 底沿渐深：把底边压住，让③不「悬在半空」 */}
    <AbsoluteFill style={{background:
      'linear-gradient(180deg, rgba(0,0,0,0) 54%, rgba(0,0,0,0.28) 84%, rgba(0,0,0,0.52) 100%)'}} />
    {/* ⑥ 顶部补罩：字块下移 H*0.08 后，Drawer 自己的黑罩也跟着下移，顶部那一条会「没被压暗」，
        跟正文区差一档亮度、出现断层。这里补一条等高的同值黑罩（0.44 = big_dark 的 DRAWER_VEIL），
        让 0~0.08H 与正文区暗度一致。paper_ 族 / neon / vs_split 不进本分支，所以只需按暗色族的统一值补。 */}
    <AbsoluteFill style={{top: 0, left: 0, width: '100%', height: H * 0.08,
      backgroundColor: `rgba(0,0,0,${veil})`}} />
  </AbsoluteFill>
  );
};

const L_big_dark: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo, subBand}) => {
  const val = String(c.value ?? '');
  const title = String(c.title ?? '');
  const sub = String(c.sub ?? '');
  /* v459（2026-11-20）：有 sub 时给数值封顶 H*0.19 —— 原来固定 250px，在 1280×720 横版上
     数值底沿到 0.465H+250=0.81H，直接压住副行（T118 sh55 补 sub 实测，见 v459_卡内容修法_自证/ 的 B 帧）。
     v459 二修（线上冒烟 mwojkywgiw640c 抽帧发现）：副行 0.695H+50px 底沿 0.764H 与两行字幕块（0.75H 起）重叠，
     分隔线/副行各上移 0.02H、数值封顶收到 0.175H。竖版 H=1920 时数值仍吃 250 上限、行为不变。
     v461（2026-11-20，统筹拍 A）：封顶 0.175H → 0.145H。依据是像素实测（不是估算）：
       数值墨迹底 = 0.465H + 1.01×fs，分隔线固定在 0.645H → 0.175H 封顶时墨迹底恒在 0.643H，
       与分隔线只差 0.002H（720 实测 2px / 1440 实测 6px，像给数字加了下划线），
       而 H>1428 时 250 绝对值封顶、墨迹底落到 0.597H（1920 实测 92px）——同一版式跨画布观感不一致。
       0.145H 后 720/1440 间隙 ≈0.033H（24px/48px）；1920 仍吃 250 上限（0.0485H/93px），
       那一档是统筹已亲验过的干净观感，本次不动。 */
    /* v461 备注（未落码，等统筹另拍）：720 上「副行 ↔ 字幕黑底」只余 6.4px，三行字幕会重叠
       50.8px（开发01 实测）。这是另一条独立缺陷，0.145H 治不了它，需要按字幕行数动态收 sub 位置。 */
  /* ★items（2026-12-02）：无 items 时 fs / valY 都取原值，四证帧逐位相同。
     有 items 时 val 必须让位：字号封顶从 0.145H 收到 0.072H、top 从 0.465H 提到 0.405H，
     否则 val 墨迹底 0.586H 直接压进 items 带 0.50H。 */
  const hasVal = val.trim().length > 0;
  const items = cardItems(c, 'big_dark', hasVal);
  const _it = itemsGeom(items.length, hasVal, items, W, H);
  const hasItems = items.length > 0;
  const fs = hasItems
    ? fitSize(val, W * 0.86, Math.min(250, H * 0.072), 48)
    : fitSize(val, W * 0.86, sub ? Math.min(250, H * 0.145) : 250, 96);
  const valY = hasItems ? H * 0.405 : H * 0.465;
  /* v463（2026-11-20，统筹 16:22 拍方案 B / 16:31 四陷阱③④）：三行字幕会把黑底上沿抬到
     副行墨底之上（720 上 42.8px）。整块上移 Δ 让位，字号/间距/封顶一寸不动。
     Δ=0 时 y-0 与改造前逐位相同（零影响）；Δ>0.20H 走降级梯（fs 42 重算 → 仍撞才不出副行）。
     subY0 按本版式传 0.665H，不能统一用一个常数（quote_dark 0.560H、overlay_title ty+fs+26）。 */
  /* v463 收口②：副行几何读 LAYOUT_SUB 表（唯一真源），本文件不再写 0.665 / 50 字面值 */
  const _LS = LAYOUT_SUB.big_dark;
  const _sp = (sub && subBand && subBand.hasSub) ? cardShift(subBand.bandTop, H, H * (_LS.y0 as number), _LS.fs as number) : ZERO_SHIFT;
  const dy = _sp.dy;
  const subFs = _sp.subFs || (_LS.fs as number);
  const showSub = !!sub && !_sp.dropSub;
  const aV = motionOf(mo, f, fps, 0.10, dur);
  const aT = motionOf('fade_up', f, fps, 0.0, dur);
  /* ★批3 第4项 · 四角 HUD 避让（2026-11-29）：`c.avoidCorners === true` 才开，**默认关 ⇒ 老 cfg 逐字节不变**。
     图形盒（含 svgLabel）若压到四角 HUD 区，按 `cornerInset()` 量出的避让区竖向推出。
     只推不改尺寸：推不动（超 maxPush 或推完仍压别的角）就原样画，宁可压角也不缩图。 */
  let gSize = W * (Number(c.svgSize) > 0 ? Number(c.svgSize) : 0.44);
  let gCy = H * 0.245;
  let gNudge = 0;
  /* ★批3 加急（统筹 17:0x 第③条：图形下沿 0.399H vs title 顶 0.355H「到底撞不撞」）：
     **撞**。默认几何 gCy=0.245H、gSize=0.44W ⇒ 盒底 0.399H，title 顶 0.355H、字高 58×1.14≈0.034H
     ⇒ 图形压进 title 行 85px（1920 画布），加 svgLabel 再压 52px。
     修法：**同时有 svgNoun 与 title 时**把图形整体收到「顶部安全带 0.06H ↔ title 顶 −10px」之间，
     按可用高度反算尺寸（上限仍是 svgSize/0.44W，只缩不放），盒顶贴 0.06H、水平仍居中。
     只在这一组合下生效 ⇒ 没有 title 的图形镜（13 原语总表那些）几何一个像素不变。 */
  if (c.svgNoun && String(c.title ?? '').trim()) {
    /* 实测校准（18:0x 抽帧量）：按 1.6×fs+8 预留时，标签墨迹底落在 690px（1920 画布），
       与 title 顶 682px 竖向压 8px（横向虽不重叠，但只差 16px 就撞）⇒ 预留再加 20px，
       让标签墨迹底稳定停在 title 顶上方 ~12px。 */
    const _labelH = c.svgLabel ? Math.round(W * 0.036) * 1.6 + 28 : 0;
    const _topLim = H * 0.06;
    const _botLim = H * 0.355 - dy - 10;
    const _avail = Math.max(120, _botLim - _topLim - _labelH);
    const _maxSize = _avail / 1.25;
    if (gSize > _maxSize) gSize = _maxSize;
    gCy = _topLim + gSize * 0.625;
  }
  if (c.avoidCorners) {
    const _ins = cornerInset(W, H, {
      brand: c.hudBrand, author: c.hudAuthor, chapter: c.hudChapter, tag: c.hudTag,
      avatar: !!c.hudAvatar, progress: c.hudProgress !== false, hudOn: c.hudOn !== false,
    });
    const _n = nudgeOutOfCorners({x0: W * 0.5 - gSize / 2, y0: gCy - gSize * 0.625,
      x1: W * 0.5 + gSize / 2, y1: gCy + gSize * 0.625}, _ins);
    if (_n.pushed) { gCy += _n.pushed; gNudge = _n.pushed; }
  }
  return (
    <AbsoluteFill style={{backgroundColor: 'rgba(0,0,0,0.44)'}}>
      {c.svgNoun ? <SvgNoun k={String(c.svgNoun)} f={f} fps={fps} at={0.10} dur={0.85}
        color={P.accent} cx={W * 0.5} cy={gCy} size={gSize}
        jitter={Number(c.svgJitter ?? 0)} float={Number(c.svgFloat ?? 0)} /> : null}
      {/* ★图形管「类别」、标签管「具体是哪个」（2026-11-26 夜结论）：
          建筑类名词（商场/门店/楼栋/银行/园区）画出来彼此难区分 —— 观众看到一栋楼不会知道是商场还是银行。
          所以同类共用一个建筑原语，靠 HTML 层标签区分（不是 SVG <text>，SVG text 不换行）。 */}
      {/* ★2026-11-29 修：标签原在 `cy + size*0.40`（盒内 40%），场景类原语（沙丘/水线/泳池）
          的图形一直画到盒底 ⇒ 标签直接压在图形上（13 原语总表抽帧实测：desert/pool 两镜标签压水线）。
          改到盒底下方 8px（`cy + size*0.625 + 8`），任何原语都不压。 */ }
      {c.svgLabel ? (
        <div style={{position: 'absolute', left: 0, top: gCy + gSize * 0.625 + 8,
          width: W, textAlign: 'center'}}>
          <span style={{fontSize: Math.round(W * 0.036), color: P.accent, letterSpacing: 6,
            opacity: 0.85, fontWeight: 600}}>{String(c.svgLabel)}</span>
        </div>
      ) : null}
      <Box x={W * 0.08} y={H * 0.325 - dy} w={W * 0.15} h={7} c={P.accent}
        anim={{opacity: f >= 3 ? 1 : 0}} />
      <T t={title} fs={58} color={P.accent} x={W * 0.08} y={H * 0.355 - dy} W={W} H={H} weight={700}
        anim={aT} />
      {mo === 'roll'
        ? <Roll t={val} fs={fs} color={P.ink} y={valY - dy} W={W} H={H} f={f} fps={fps} weight={800} />
        : <T t={val} fs={fs} color={P.ink} y={valY - dy} center W={W} H={H} weight={800} ls={-2}
            anim={aV} />}
      {/* ★items 区（0.50H–0.63H）：sub 之前、wb 字块之上。0 条时整块不渲染。 */}
      {hasItems ? items.map((it, i) => (
        <T key={'it' + i} t={it} fs={_it.fs} color="#E8E8E8" y={_it.y0 + i * _it.step}
          center W={W} H={H} weight={500} ls={0}
          anim={motionOf('fade_up', f, fps, 0.34 + i * 0.08, dur)} />
      )) : null}
      {showSub ? <>
        <Box x={W * 0.30} y={H * 0.645 - dy} w={W * 0.40} h={3} c={P.accent} op={0.5}
          anim={{opacity: f >= 18 ? 0.5 : 0}} />
        <T t={sub} fs={subFs} color="#DDDDDD" y={H * (_LS.y0 as number) - dy} center W={W} H={H} weight={400}
          anim={motionOf('fade_up', f, fps, 0.62, dur)} />
      </> : null}
    </AbsoluteFill>
  );
};

/* ───────────────────────── 2 vs_split ───────────────────────── */
const L_vs_split: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo}) => {
  /* v463 窗 A1（统筹 20:59）：补 title 位。
     背景：第一枪 sh11 对比卡「问题三」编号断链——别的卡都标了问题一二四，就它没地方挂，
     拆片一线核实 vs_split 只读 left/right 四字段、cfg 无解，只能动版式。
     落位：**卡头顶部细条区**（y≈0.030H），不挤动下面任何一行 —— 左右两半的 label/value
     坐标一个字没改，所以「卡没有 title」的存量镜逐像素不变（6 例像素回归已验证）。
     字号跟着画布走并设下限 30px：1920 竖版 56px、720 横版 30px，顶部净高 0.140H 都放得下。 */
  const title = String(c.title ?? '');
  const tFs = fitSize(title, W * 0.60, 56, 30);
  /* HUD 安全区：四角 HUD 占用顶部时，整块上半区下移，避免标题压住品牌/章节。 */
  const hudShift = c.avoidCorners ? H * 0.075 : 0;
  const ll = String(c.leftLabel ?? 'A');
  const lv = String(c.left ?? '');
  const rl = String(c.rightLabel ?? 'B');
  const rv = String(c.right ?? '');
  const x = W * 0.085;
  const mw = W * 0.56;
  const lf = fitSize(lv, mw, 148, 58);
  const rf = fitSize(rv, mw, 148, 58);
  return (
    <AbsoluteFill style={{backgroundColor: 'transparent'}}>
      <Box x={0} y={0} w={W} h={H / 2 - 3} c="rgba(0,0,0,0.80)" />
      {title ? <>
        <Box x={x} y={H * 0.030 + hudShift + tFs * 0.18} w={Math.max(5, Math.round(tFs * 0.11))} h={tFs * 0.72} c={P.accent}
          anim={{opacity: f >= 2 ? 1 : 0}} />
        <T t={title} fs={tFs} color={P.accent} x={x + Math.max(5, Math.round(tFs * 0.11)) + 18} y={H * 0.030 + hudShift}
          W={W} H={H} weight={700} anim={motionOf('fade_up', f, fps, 0.0, dur)} />
      </> : null}
      <Box x={0} y={H / 2 + 3} w={W} h={H / 2} c={P.accent} op={0.95} />
      <Box x={0} y={H / 2 - 3} w={W} h={6} c="rgba(255,255,255,0.9)" />
      <T t={ll} fs={46} color="#9AA3AD" x={x} y={H * 0.140 + hudShift} W={W} H={H} weight={400}
        anim={motionOf('fade_up', f, fps, 0.0, dur)} />
      <T t={lv} fs={lf} color={P.ink} x={x} y={H * 0.195 + hudShift} W={W} H={H} weight={800}
        anim={mo === 'roll' ? motionOf('fade_up', f, fps, 0.06, dur) : motionOf(mo, f, fps, 0.06, dur)} />
      <T t={rl} fs={46} color={onColor(P.accent) === '#0A0A0A' ? 'rgba(26,18,8,0.78)' : 'rgba(255,255,255,0.72)'} x={x} y={H * 0.575} W={W} H={H} weight={400}
        anim={motionOf('fade_up', f, fps, 0.46, dur)} />
      <T t={rv} fs={rf} color={onColor(P.accent)} x={x} y={H * 0.630} W={W} H={H} weight={800}
        anim={motionOf(mo, f, fps, 0.50, dur)} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── 3 list_line ───────────────────────── */
/* v466 · C 档（T-143 参数单 四条）：本片 13 张卡全走 Card2，其中 list_line 8 张；
   实测卡区入场峰 1.4–2.1（硬切 8–15），观感是「文字淡入」不是「卡片逐条落下」。
   根因是面积：每条只有「6px 竖线 + 一行字」≈ 全画布 3.2%，淡入中途再打半折。
   四条改法（全部只作用于本版式，motionOf 全局默认不动）：
     ①`c.stagger:'spread'` → 步长按镜长摊开（不写 = 旧 0.34 定值，逐字节同现状）
     ②每条整行底衬色块（主菜：位移面积 3.2% → ~25%）
     ③竖线 tick 改跟同动效（原来是 `f>=st*fps` 单帧 0→0.85 硬跳，和文字不同步）
     ④位移 62→120px、时长 0.5→0.62s（LL_MOTION）
   ★一个字段整体回退：`c.listLineFlat:true` = 完全回到改造前（无底衬/tick 硬切/62px/0.34）。
   为什么留这个开关：②③④ 是默认生效的观感改动，老 cfg 再渲一次会不一样，
   要逐字节复现旧片就打开它。 */
const LL_MOTION = {dy: 120, inDur: 0.62};

const L_list_line: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo}) => {
  const title = String(c.title ?? '');
  /* ★v466 · `slice(0,3)` → `slice(0,6)`：参数单前置（sh39/sh48 各有 4 条，第 4 条原被静默丢）。
     3 条及以下行为逐字节不变（行距/字号公式对 nIt<=3 原样保留）。 */
  const items: string[] = (Array.isArray(c.items) ? c.items : []).slice(0, 6).map((s: any) => String(s));
  const flat = !!c.listLineFlat;
  const spread = String(c.stagger ?? '') === 'spread';
  const nIt = Math.max(1, items.length);
  /* 摊开口径（一线 2175c9f2 最小改法）：0.55×镜长 均分给 n 条，夹在 [0.34, 1.8]。
     不写 stagger 时仍走 0.34 定值 —— 这是老 cfg 的时间轴，不动。 */
  const step = spread ? Math.min(1.8, Math.max(0.34, (dur * 0.55) / nIt)) : 0.34;
  let top = H * 0.330;
  const rows: React.ReactNode[] = [];
  if (title) {
    rows.push(<Box key="tl" x={W * 0.085} y={top} w={8} h={H * 0.050} c={P.accent}
      anim={{opacity: f >= 2 ? 1 : 0}} />);
    rows.push(<T key="tt" t={title} fs={64} color={P.accent} x={W * 0.085 + 30} y={top - 6}
      W={W} H={H} weight={700} anim={motionOf('fade_up', f, fps, 0.0, dur)} />);
    top += H * 0.090;
  }
  /* 4 条以上的可用行距：在循环外一次算好（循环内 top 会变，逐次除会把间距压成递减） */
  const rowAvail = nIt > 3 ? (H * 0.88 - top) / nIt : 0;
  items.forEach((it, i) => {
    const st = 0.40 + i * step;
    /* 4 条以上收字号（94→78），避免 4–6 行时行高与底衬互相压 */
    const fs = fitSize(it, W * 0.74, nIt > 3 ? 78 : 94, 48);
    const moI = mo === 'roll' ? 'fade_up' : mo;
    const animI = motionOf(moI, f, fps, st, dur, flat ? undefined
      : {dy: LL_MOTION.dy, inDur: Number(c.llInDur) > 0 ? Number(c.llInDur) : LL_MOTION.inDur});
    /* ②整行底衬：宽度按画布 0.86、高度按本行字号 1.35，插在竖线之前（在它下层）。
       透明度 0.08：卡本身已有 rgba(0,0,0,.50) 深底，底衬只做「一块面在落下」的存在感，
       再高就抢字。 */
    /* 底衬透明度可调（`c.rowBandOp`，夹 0.04–1）。为什么给旋钮：
       0.08 是参数单给的起点，但本地逐帧实测（探针 Card2Probe）它只把卡区入场峰
       从 1.99 抬到 2.74 —— 面积上去了、对比度太低，离「硬切 8–15」还差 3–4 倍。
       ★实测结论：MAE 峰 ≈ 面积 × 对比 × (1/入场帧数)。整行面积只有 5.6%，
       平滑淡入（0.62s=18 帧）数学上封顶在 1 上下；要进 8–15 必须「高对比 + 短入场」
       （op≥0.9 + 0.14s，实测 6.9–9），或者换整卡滑入。
       实测曲线见 `01_渲染器/listline_复核_20261123/`。 */
    const bandOp = Math.max(0.04, Math.min(1, Number.isFinite(Number(c.rowBandOp)) ? Number(c.rowBandOp) : 0.08));
    if (!flat) {
      rows.push(<Box key={`band${i}`} x={W * 0.085} y={top - fs * 0.17} w={W * 0.86} h={fs * 1.35}
        c={P.accent} op={bandOp} anim={animI} />);
    }
    /* 实色条（op≥0.5）上白字会糊，自动换反色 —— 只在给了高不透明底衬时才生效，
       默认 0.08 走原字色，逐字节不动。 */
    const itColor = (!flat && bandOp >= 0.5) ? onColor(P.accent) : P.ink;
    rows.push(<Box key={`bl${i}`} x={W * 0.10} y={top + 10} w={6} h={Math.max(H * 0.030, fs * 0.34)} c={P.accent} op={0.85}
      anim={flat ? {opacity: f >= st * fps ? 0.85 : 0} : animI} />);
    rows.push(<T key={`it${i}`} t={it} fs={fs} color={itColor} x={W * 0.10 + 28} y={top}
      W={W} H={H} weight={700} anim={animI} />);
    /* 行距不能只按画面高度比例给：横版 H=1080 时 H*0.092=99px，而字号上限是 94px、
       行高 1.14 就是 107px，第二行必然压在第一行上。取 max 让竖版（176px）保持原样。 */
    /* 4 条以上再按可用高度收行距（顶部 0.420H 起、底留 0.12H）；3 条及以下走原公式 */
    let rowGap = Math.max(H * 0.092, fs * 1.45);
    if (nIt > 3) rowGap = Math.min(rowGap, Math.max(H * 0.048, rowAvail));
    top += rowGap;
  });
  return <AbsoluteFill style={{backgroundColor: 'rgba(0,0,0,0.50)'}}>{rows}</AbsoluteFill>;
};

/* ───────────────────────── 4 quote_dark ───────────────────────── */
const L_quote_dark: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo, subBand}) => {
  const val = String(c.value || c.title || '');
  const sub = String(c.sub ?? '');
  /* ★items（2026-12-02）：无 items 时 fs/valY/subY 全取原值 ⇒ 逐位相同。
     有 items 时 val 让位（176→0.072H 封顶、0.450H→0.410H），副行从 0.560H 下移到 0.68H
     （原来就在 val 正下方，items 一进来必然压住；0.68H 在下横线 0.650H 之下、字幕带 0.755H 之上）。 */
  const hasVal = val.trim().length > 0;
  const items = cardItems(c, 'quote_dark', hasVal);
  /* 有副行时 items 带收到 0.575H，副行落 0.595H（items 底 ↔ 副行顶 49px、副行底 ↔ 下横线 63px）。
     最初把副行挪到 0.68H 是错的：那里已经在下横线 0.650H 之下，实测与 wb 字块（top 1250）重叠 107px。 */
  const _hasSubBand = !!sub;
  const _it = itemsGeom(items.length, hasVal, items, W, H, _hasSubBand ? 0.575 : undefined);
  const hasItems = items.length > 0;
  const fs = hasItems
    ? fitSize(val, W * 0.78, Math.min(176, H * 0.072), 48)
    : fitSize(val, W * 0.78, 176, 72);
  const valY = hasItems ? H * 0.410 : H * 0.450;
  const subY = hasItems ? H * 0.595 : null;
  /* v463：本版式副行在 0.560H，余量只有 28.8px（720）—— 当前三画布 Δ 恒 0，纯保险。 */
  const _LS = LAYOUT_SUB.quote_dark;
  const _sp = (sub && subBand && subBand.hasSub) ? cardShift(subBand.bandTop, H, H * (_LS.y0 as number), _LS.fs as number) : ZERO_SHIFT;
  const dy = _sp.dy;
  const subFs = _sp.subFs || (_LS.fs as number);
  const showSub = !!sub && !_sp.dropSub;
  return (
    <AbsoluteFill style={{backgroundColor: 'rgba(0,0,0,0.58)'}}>
      <Box x={W * 0.22} y={H * 0.390 - dy} w={W * 0.56} h={4} c={P.accent} op={0.9}
        anim={{opacity: f >= 3 ? 0.9 : 0}} />
      <Box x={W * 0.22} y={H * 0.650 - dy} w={W * 0.56} h={4} c={P.accent} op={0.9}
        anim={{opacity: f >= 3 ? 0.9 : 0}} />
      {mo === 'roll'
        ? <Roll t={val} fs={fs} color={P.ink} y={valY - dy} W={W} H={H} f={f} fps={fps} weight={800} />
        : <T t={val} fs={fs} color={P.ink} y={valY - dy} center W={W} H={H} weight={800} ls={-2}
            anim={motionOf(mo, f, fps, 0.05, dur)} />}
      {/* ★items 区（0.50H–0.63H），与 big_dark 同一套几何 */}
      {hasItems ? items.map((it, i) => (
        <T key={'it' + i} t={it} fs={_it.fs} color="#E8E8E8" y={_it.y0 + i * _it.step}
          center W={W} H={H} weight={500} ls={0}
          anim={motionOf('fade_up', f, fps, 0.34 + i * 0.08, dur)} />
      )) : null}
      {showSub ? <T t={sub} fs={subFs} color={P.accent}
        y={(subY === null ? H * (_LS.y0 as number) : subY) - dy} center W={W} H={H} weight={400}
        anim={motionOf('fade_up', f, fps, 0.60, dur)} /> : null}
    </AbsoluteFill>
  );
};

/* ───────────────────────── 5 paper_big ───────────────────────── */
const L_paper_big: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo}) => {
  const title = String(c.title ?? '');
  const val = String(c.value ?? '');
  const fs = fitSize(val, W * 0.80, 236, 92);
  return (
    <AbsoluteFill style={{backgroundColor: 'rgba(242,236,224,0.98)'}}>
      <Box x={W * 0.07} y={H * 0.300} w={W * 0.60} h={5} c="rgba(26,26,26,0.85)"
        anim={{opacity: f >= 2 ? 1 : 0}} />
      <Box x={W * 0.07 + 6} y={H * 0.300 + 12} w={W * 0.58} h={3} c="rgba(26,26,26,0.45)"
        anim={{opacity: f >= 4 ? 1 : 0}} />
      <T t={title} fs={56} color={P.accent} x={W * 0.075} y={H * 0.330} W={W} H={H} weight={700}
        anim={motionOf('fade_up', f, fps, 0.0, dur)} />
      {mo === 'roll'
        ? <Roll t={val} fs={fs} color={P.ink} y={H * 0.455} W={W} H={H} f={f} fps={fps} weight={800} />
        : <T t={val} fs={fs} color={P.ink} y={H * 0.455} center W={W} H={H} weight={800} ls={-2}
            anim={motionOf(mo, f, fps, 0.10, dur)} />}
      <Box x={W * 0.62} y={H * 0.690} w={W * 0.28} h={6} c={P.accent} op={0.9}
        anim={{opacity: f >= 19 ? 0.9 : 0}} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── 6 paper_note ───────────────────────── */
const L_paper_note: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo}) => {
  const title = String(c.title ?? '');
  let items: string[] = (Array.isArray(c.items) ? c.items : []).slice(0, 3).map((s: any) => String(s));
  if (!items.length) items = [String(c.value ?? '')].filter(Boolean);
  const notes = ['#1A1A1A', P.accent, '#3A6EA5'];
  const top = H * 0.400;
  return (
    <AbsoluteFill style={{backgroundColor: 'rgba(237,230,216,0.98)'}}>
      <T t={title} fs={60} color={P.ink} x={W * 0.085} y={H * 0.310} W={W} H={H} weight={700}
        anim={motionOf('fade_up', f, fps, 0.0, dur)} />
      {(() => {
        /* 便签高度和字号都得跟 H 走：横版 H=1080 时便签只有 81px，字号上限 86px 直接戳出去。
           bh 取 max(H*0.075, 字号*1.62)，竖版 144px 仍占主导，行为不变。 */
        let y = top;
        return items.map((it, i) => {
          const st = 0.36 + i * 0.36;
          const fs = fitSize(it, W * 0.66, 86, 46);
          const xo = W * 0.10 + (i % 2) * W * 0.045;
          const bh = Math.max(H * 0.075, fs * 1.62);
          const y0 = y;
          y += Math.max(H * 0.105, bh * 1.18);
          return (
            <React.Fragment key={i}>
              <Box x={xo} y={y0} w={W * 0.72} h={bh} c={notes[i % 3]} op={0.95}
                anim={motionOf(mo === 'roll' ? 'pop' : mo, f, fps, st, dur)} />
              <T t={it} fs={fs} color={onColor(notes[i % 3])} x={xo + 28} y={y0 + (bh - fs * 1.14) / 2} W={W} H={H} weight={700}
                anim={motionOf('fade_up', f, fps, st + 0.06, dur)} />
            </React.Fragment>
          );
        });
      })()}
    </AbsoluteFill>
  );
};

/* ───────────────────────── 7 neon_block ───────────────────────── */
const L_neon_block: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo}) => {
  const hasVal = !!c.value;
  const val = String(c.value || c.title || '');
  const title = hasVal ? String(c.title ?? '') : '';
  const fs = fitSize(val, W * 0.82, 240, 90);
  // 底色就是 accent：荧光绿配黑字，换成深色 accent（saas_light）就得翻白
  const onNeon = onColor(P.accent);
  const ruleC = onNeon === '#0A0A0A' ? 'rgba(10,10,10,0.92)' : 'rgba(255,255,255,0.92)';
  return (
    <AbsoluteFill style={{backgroundColor: 'transparent'}}>
      <Box x={0} y={0} w={W} h={H} c={P.accent} op={0.95} />
      <Box x={0} y={H * 0.285} w={W} h={10} c={ruleC}
        anim={{opacity: f >= 2 ? 1 : 0}} />
      <Box x={0} y={H * 0.735} w={W} h={10} c={ruleC}
        anim={{opacity: f >= 2 ? 1 : 0}} />
      <T t={title} fs={54} color={onNeon} x={W * 0.08} y={H * 0.330} W={W} H={H} weight={700}
        anim={motionOf('fade_up', f, fps, 0.0, dur)} />
      {mo === 'roll'
        ? <Roll t={val} fs={fs} color={onNeon} y={H * 0.445} W={W} H={H} f={f} fps={fps} weight={900} />
        : <T t={val} fs={fs} color={onNeon} y={H * 0.445} center W={W} H={H} weight={900} ls={-2}
            anim={motionOf(mo, f, fps, 0.08, dur)} />}
    </AbsoluteFill>
  );
};

/* ───────────────────────── 8 gauge ─────────────────────────
   py 用 4 段阶梯模拟填充（ffmpeg 逐帧算宽度太慢）。React 里没有这个限制，
   改成连续插值，语义一致、观感更顺。 */
const L_gauge: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo}) => {
  const title = String(c.title ?? '');
  const val = String(c.value ?? '');
  const barY = H * 0.620;
  const barH = H * 0.022;
  const p = interpolate(f, [0.50 * fps, 1.10 * fps], [0, 1], CLP);
  /* 原来填充条写死满格、右下角写死 100%，跟 value 里的 78% 自相矛盾。
     现在按 value 里的百分比填：有 % 或显式给 c.pct 才当百分比，
     其它（"2 秒" 这种）保持满格——gauge 本来就只该配百分比。 */
  const pctRaw = typeof c.pct === 'number' ? c.pct : parseFloat(val);
  const hasPct = (/%/.test(val) || typeof c.pct === 'number') && Number.isFinite(pctRaw);
  const pct = hasPct ? Math.max(0, Math.min(100, pctRaw)) : 100;
  const fillW = W * 0.80 * (pct / 100) * EASE_OUT(p);
  return (
    <AbsoluteFill style={{backgroundColor: 'rgba(0,0,0,0.56)'}}>
      <T t={title} fs={58} color={P.accent} x={W * 0.085} y={H * 0.330} W={W} H={H} weight={700}
        anim={motionOf('fade_up', f, fps, 0.0, dur)} />
      {mo === 'roll'
        ? <Roll t={val} fs={fitSize(val, W * 0.80, 190, 80)} color={P.ink} y={H * 0.430}
            W={W} H={H} f={f} fps={fps} weight={800} />
        : <T t={val} fs={fitSize(val, W * 0.80, 190, 80)} color={P.ink} y={H * 0.430} center
            W={W} H={H} weight={800} ls={-2} anim={motionOf(mo, f, fps, 0.05, dur)} />}
      <Box x={W * 0.10} y={barY} w={W * 0.80} h={barH} c="rgba(255,255,255,0.14)"
        anim={{opacity: p > 0 ? 1 : 0}} />
      <Box x={W * 0.10} y={barY} w={fillW} h={barH} c={P.accent} />
      <T t={`${pct}%`} fs={52} color={P.accent} x={W * 0.80} y={H * 0.655} W={W} H={H} weight={700}
        anim={motionOf('fade_up', f, fps, 0.86, dur)} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── 9 collage ───────────────────────── */
/* collage 的第 i 块顶部 y：块高随字号变，递进也得跟着累积，不能按固定比例乘 i */
function collageY(i: number, H: number, items: string[]): number {
  let y = H * 0.340;
  for (let k = 0; k < i; k++) {
    const f = fitSize(items[k] ?? '', 1e9, 82, 46); // 只用字号上限，宽度不影响上限
    y += Math.max(H * 0.104, Math.max(H * 0.086, f * 1.62) * 1.2);
  }
  return y;
}

const L_collage: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo}) => {
  const title = String(c.title ?? '');
  let items: string[] = (Array.isArray(c.items) ? c.items : []).slice(0, 3).map((s: any) => String(s));
  if (!items.length) items = [String(c.value ?? '')].filter(Boolean);
  const blocks: [string, number, number][] = [
    ['#FFFFFF', 0.14, 0.86], [P.accent, 0.10, 0.66], ['#2A2A2A', 0.16, 0.94],
  ];
  const used = blocks.slice(0, Math.max(1, items.length));
  return (
    <AbsoluteFill style={{backgroundColor: 'rgba(0,0,0,0.52)'}}>
      {used.map(([col, xr, wr], i) => {
        const st = 0.28 + i * 0.30;
        const fsI = fitSize(items[i] ?? '', W * 0.62, 82, 46);
        const bhI = Math.max(H * 0.086, fsI * 1.62);
        return <Box key={`b${i}`} x={W * xr} y={collageY(i, H, items)} w={W * wr} h={bhI}
          c={col} op={0.9} anim={motionOf('fade_up', f, fps, st, dur)} />;
      })}
      <T t={title} fs={62} color={P.accent} x={W * 0.075} y={H * 0.255} W={W} H={H} weight={700}
        anim={motionOf('fade_up', f, fps, 0.0, dur)} />
      {items.map((it, i) => {
        const st = 0.34 + i * 0.30;
        const fs = fitSize(it, W * 0.62, 82, 46);
        /* 块色是 白/accent/深灰 轮换，字色必须跟着块色走：
           金橙 accent 上压白字对比度只有 1.9:1，实拍画面里根本读不出来 */
        const fg = onColor(blocks[i % 3][0]);
        return <T key={`i${i}`} t={it} fs={fs} color={fg} x={W * (0.14 + 0.02 * i)}
          y={collageY(i, H, items) + (Math.max(H * 0.086, fs * 1.62) - fs * 1.14) / 2} W={W} H={H} weight={700}
          anim={motionOf(mo === 'roll' ? 'fade_up' : mo, f, fps, st, dur)} />;
      })}
    </AbsoluteFill>
  );
};

/* ─────────────── 10 overlay_giant（压屏巨字，透明底）─────────────── */
const L_overlay_giant: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo}) => {
  const val = String(c.value || c.title || '');
  /* v474 ③：原写法 `tierPx('giant',W,H) || fitSize(...)` 是死代码 —— `tierPx` 有 `Math.max(28,…)` 兜底，
   * 永不返回 falsy ⇒ `||` 恒短路，`fitSize` 永远不执行 ⇒ 字号恒为 0.1815×min(W,H)=196px（1080×1920），
   * 6 个中文全宽字 ≈ 1176px > 1080 ⇒ 必然溢出画框被左右裁切（B2 sh10「现场运营团队」实测）。
   * 改成取较小值：tierPx 是「想要多大」，fitSize 是「放得下多大」，取 min 即「尽量大但不越界」。
   * 短文本（≤5 字）fitSize 返回 cap(230) > tierPx(196) ⇒ min 仍取 196，**行为完全不变**；
   * 只有「字数多到 fitSize < tierPx」时才降档 ⇒ 纯修 bug，不改设计意图。 */
  const fs = Math.min(tierPx('giant', W, H), fitSize(val, W * 0.86, 230, 120));
  const bw = Math.max(4, Math.round(fs / 18));
  // py 的 _pip 分支：本段有人物小窗时整块上移，别让巨字压在小窗上
  const pip = !!c.pip;
  const cy = H * (pip ? 0.30 : 0.42);
  const by = H * (pip ? 0.25 : 0.36);
  const bh = H * (pip ? 0.30 : 0.34);
  return (
    <AbsoluteFill style={{backgroundColor: 'transparent'}}>
      <Box x={0} y={by} w={W} h={bh} c="rgba(0,0,0,0.22)"
        anim={motionOf('fade_up', f, fps, 0.0, dur)} />
      {mo === 'roll'
        ? <Roll t={val} fs={fs} color="#FFFFFF" y={cy} W={W} H={H} f={f} fps={fps} weight={800} stroke={bw} />
        : <T t={val} fs={fs} color="#FFFFFF" y={cy} center W={W} H={H} weight={800} ls={-3}
            stroke={bw} anim={motionOf(mo, f, fps, 0.0, dur)} />}
    </AbsoluteFill>
  );
};

/* ─────────────── 11 overlay_title（压屏大字，透明底）─────────────── */
const L_overlay_title: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo, subBand}) => {
  const val = String(c.value || c.title || '');
  const sub = String(c.sub ?? '');
  /* v474 ③：同 overlay_giant，`||` → `Math.min`（tierPx('large')=0.1361×1080=147px 恒真，fitSize 是死代码） */
  const fs = Math.min(tierPx('large', W, H), fitSize(val, W * 0.80, 180, 90));
  const bw = Math.max(3, Math.round(fs / 20));
  // py 的 _pip 分支：小窗占 y0.421~0.576H，标题块上移到小窗上方
  const pip = !!c.pip;
  const ty = H * (pip ? 0.29 : 0.40);
  const by = H * (pip ? 0.24 : 0.30);
  const bh = H * (pip ? 0.34 : 0.46);
  const fss = Math.max(tierPx('small', W, H) || 40, 36);
  /* v463：本版式副行 y = ty + fs + 26（跟着标题块走），不能套 0.665H。当前三画布 Δ 恒 0，纯保险。 */
  /* v463 收口③：本版式副行 y = ty + fs + 26（跟标题块走）、字号走 tierPx('small') 兜底，
     静态表表达不了 → LAYOUT_SUB 显式标 support:'layout_unsupported'。渲染侧照旧自己算
     （让位照做），报表侧 scanSubBand 会打 layout_support:'layout_unsupported'，不静默当 0。 */
  const _LSov = LAYOUT_SUB.overlay_title;
  const _sp = (sub && subBand && subBand.hasSub && _LSov && _LSov.support === 'layout_unsupported')
    ? cardShift(subBand.bandTop, H, ty + fs + 26, fss) : ZERO_SHIFT;
  const dy = _sp.dy;
  const subFs = _sp.subFs || fss;
  const showSub = !!sub && !_sp.dropSub;
  return (
    <AbsoluteFill style={{backgroundColor: 'transparent'}}>
      <Box x={0} y={by} w={W} h={bh} c="rgba(0,0,0,0.30)"
        anim={motionOf('fade_up', f, fps, 0.0, dur)} />
      {mo === 'roll'
        ? <Roll t={val} fs={fs} color="#FFFFFF" y={ty - dy} W={W} H={H} f={f} fps={fps} weight={800} stroke={bw} />
        : <T t={val} fs={fs} color="#FFFFFF" y={ty - dy} center W={W} H={H} weight={800} ls={-2}
            stroke={bw} anim={motionOf(mo, f, fps, 0.0, dur)} />}
      {showSub ? <T t={sub} fs={subFs} color="#EEEEEE" y={ty + fs + 26 - dy} center W={W} H={H} weight={400}
        stroke={Math.max(2, Math.round(subFs / 16))} anim={motionOf('fade_up', f, fps, 0.55, dur)} /> : null}
    </AbsoluteFill>
  );
};

/* ─────────────── 12 overlay_tag（压屏标注，透明底）─────────────── */
const L_overlay_tag: React.FC<LArgs> = ({c, P, W, H, f, fps, dur, mo}) => {
  const v = String(c.value ?? '');
  const s = String(c.sub ?? '');
  const val = v && s && v.indexOf(s) < 0 ? `${v}  ${s}` : (v || s || String(c.title ?? ''));
  const fs = Math.max(34, tierPx('small', W, H) || 39);
  const y0 = H * 0.70;
  return (
    <AbsoluteFill style={{backgroundColor: 'transparent'}}>
      <Box x={W * 0.05} y={y0} w={W * 0.90} h={fs + 34} c="rgba(0,0,0,0.55)"
        anim={motionOf(mo === 'roll' ? 'wipe' : mo, f, fps, 0.0, dur)} />
      <T t={val} fs={fs} color="#FFFFFF" x={W * 0.05 + 22} y={y0 + 17} W={W} H={H} weight={400}
        ls={0} anim={motionOf('fade_up', f, fps, 0.0, dur)} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── 注册表 ───────────────────────── */
export const DRAWERS2: Record<string, React.FC<LArgs>> = {
  big_dark: L_big_dark,
  vs_split: L_vs_split,
  list_line: L_list_line,
  quote_dark: L_quote_dark,
  paper_big: L_paper_big,
  paper_note: L_paper_note,
  neon_block: L_neon_block,
  gauge: L_gauge,
  collage: L_collage,
  overlay_giant: L_overlay_giant,
  overlay_title: L_overlay_title,
  overlay_tag: L_overlay_tag,
};

export const LAYOUTS2: Record<string, string> = {
  big_dark: '深色大字报：一个数铺满屏，最强冲击',
  vs_split: '分屏对比：上半暗下半主题色，左右对照',
  list_line: '清单：左侧竖线，条目逐条落下',
  quote_dark: '金句：全屏大字加上下装饰线',
  paper_big: '纸感大字报：米白纸底墨黑字加手绘框',
  paper_note: '便签墙：米白底上三张错位便签',
  neon_block: '荧光块：整屏荧光色黑字，强刺激',
  gauge: '数据仪表：横条填充动画加百分比',
  collage: '拼贴：多层错位色块加标签',
  overlay_giant: '压屏巨字：白字黑边直接压画面，不打断画面',
  overlay_title: '压屏大字：白字黑边加轻暗化带',
  overlay_tag: '压屏标注：左下角半透明底条小字',
};

export const MOTIONS2 = ['fade_up', 'slide_left', 'pop', 'roll', 'wipe'];

/* ───────────────────────── 主组件 ───────────────────────── */
export const Card2: React.FC<{shot: any; fps: number; accent: string; subCfg?: any; subBandOff?: boolean}> = ({shot, fps, accent, subCfg, subBandOff}) => {
  const fRaw = useCurrentFrame();
  const {width: W, height: H} = useVideoConfig();
  /* ★批3 第4项 · Card2 `at` 门控（2026-11-29 落码；原型 = 开发01 11-27 试验补丁）
     病灶：Card2 原来**不读 `card.at`** ⇒ 卡从镜首常驻，`at` 只是个没人用的字段。
     现在：`at>0` 时把卡内时钟挪到 `at` 起算（`f = fRaw - at*fps`），`at` 之前 `return null` 整卡不画。
     ★兼容：`at` 缺省/0 ⇒ `f = fRaw`，逐字节同改造前（老 cfg 不受影响）。
     ★语义边界：只挪**卡内动画时钟**，不影响 shot 的 wb / 字幕 / 转场（那些各有自己的 at 口径）。 */
  /* ★批3 修正（2026-11-29 21:5x）：门控**默认关**，显式开 —— 与 cardInDur / avoidCorners 同规矩。
     为什么必须关：批2 交付版 5 张卡都带 `at`（sh5 .38 / sh7 .09 / sh8 1.56 / sh10 2.10 / sh11 .30，
     ShotCards 传 shot={...shot, card:c} ⇒ 本组件真会读到），默认开会让这 5 张卡整体后移，
     等于改动已交付片的观感。开关口径：`card.atGate===true` 或 `shot.atGate===true` 才生效；
     不写 ⇒ atD=0 ⇒ f=fRaw，逐字节同改造前（批2/老 cfg 零影响）。 */
  const atGateOn = !!(shot && (shot.atGate === true || (shot.card && shot.card.atGate === true)));
  const atD = atGateOn ? Math.max(0, Number((shot && shot.card && shot.card.at) || 0)) : 0;
  const f = atD > 0 ? fRaw - atD * fps : fRaw;
  if (atD > 0 && f < 0) return null;
  const c0: any = (shot && shot.card) || {};
  /* v459（2026-11-20，统筹拍1「Card2 读数口径」）：卡上缺的字段兜 shot 同名字段。
     T118 的 slide 是 shot.title + card:{layout:'paper_big'}（内容写在 shot 上、版式写在 card 上），
     而 Card2 只读 c.title → 全空 → 只出米白底 + 3 条线。这里只在卡上该字段为空时兜，
     卡上有值一律以卡为准（不改任何已有 layout 的渲染逻辑）。 */
  const c: any = Object.assign({}, c0);
  const _fb = (k: string) => {
    if (String(c[k] ?? '').trim() === '' && shot && shot[k] !== undefined && shot[k] !== null) c[k] = shot[k];
  };
  _fb('title'); _fb('value'); _fb('sub');
  const layout = DRAWERS2[c.layout] ? String(c.layout) : 'big_dark';
  const pal = PALETTES2[c.palette];
  const P0 = pal
    ? {accent: hexc(pal.accent, accent || '#7CFFB2'), ink: hexc(pal.ink, '#FFFFFF'), sub: hexc(pal.sub, '#C8CDD4')}
    : {accent: hexc(accent, '#7CFFB2'), ink: '#FFFFFF', sub: '#C8CDD4'};
  const P = contrastFix(layout, P0);
  const mo = MOTIONS2.indexOf(c.motion) >= 0 ? String(c.motion) : 'fade_up';
  const dur = Math.max(1.6, Number(shot && shot.dur ? shot.dur : 4));
  const Drawer = DRAWERS2[layout];
  /* v463（统筹 16:31 第③条陷阱①）：字幕配置必须吃**合并后**的 sub
     —— Main.tsx:171 是 Object.assign({}, global.subtitle, shot.subtitle||{})，
     只吃全局 sub 遇镜头级覆盖会算错。Main 已经把合并结果塞进 ctx.sub。
     subCfg 缺失（pip 内层、老调用点）→ 不让位，Δ 恒 0，逐字节同改造前。 */
  /* v463 窗⑦：subBandOff（= 服务端 _SUBBAND_OFF 逃生门）为真时整块让位跳过 ——
     band 恒 null，各版式里 `sub && subBand && subBand.hasSub` 全部短路，Δ=0、
     副行 drop 也不发生 = 逐字节回到改造前的画法。 */
  const band = (subCfg && !subBandOff) ? measureSub(shot, subCfg, W, H) : null;
  /* v466 · C 档：整卡入场（`c.cardInDur`，秒；0/不写 = 关，逐字节同改造前）。
     为什么另开这一档：list_line 的逐行动效实测封顶 ~7（整行面积只有画布 5.6%，
     MAE 峰 ≈ 面积 × 对比 × 1/入场帧数），要「卡片落下」量级（8–15）只能让**整张卡**
     带着 50% 面积滑进来。位移 18% 屏高 + 0.35s，实测见 listline_复核件。
     只动卡片自身，不动字幕/人物/叠加层（那些在 Main.tsx 里，本组件看不到）。 */
  const cardInD = Number(c.cardInDur);
  let cardAnim: React.CSSProperties | undefined;
  if (Number.isFinite(cardInD) && cardInD > 0) {
    const cp = Math.max(0, Math.min(1, f / (cardInD * fps)));
    const ce = 1 - Math.pow(1 - cp, 3);
    /* 位移比例可调（`c.cardInDy`，占屏高比例，夹 0.08–0.45，默认 0.18） */
    const cdy = Math.max(0.08, Math.min(0.45, Number.isFinite(Number(c.cardInDy)) ? Number(c.cardInDy) : 0.18));
    cardAnim = {transform: `translateY(${((1 - ce) * H * cdy).toFixed(1)}px)`, opacity: Math.min(1, cp * 2)};
  }
  /* ★★v481（2026-12-02，统筹 09:07 第 1 条）：「全屏字卡镜底部空黑」修复。
     病灶（v6 成片 8.0s 实测）：big_dark 这类 Drawer 只画一层半透明黑遮罩，**底下没有图就是纯黑**
     ⇒ 元素全挤在 y<0.40H，0.42H~0.92H 整片空黑。根因不是配色，是 Card2 从来不铺底。
     两档修法，触发条件都收得很紧（老 cfg 重渲必须零差异）：
       · 有 shot.img 且版式属 DARK_FULL → 铺满 + 黑罩，`card.imgVeil` = **最终压暗程度**（默认 0.60）
         触发：`card.bgFill===true`，或 `bgFill` 未写（此时视为「原为空底的 bug 修复」，只对有图的镜生效）
       · 无 shot.img → 底部装饰 + 字块下移 5%H
         触发：**只认 `card.bgFill===true`**（无图时不可能自动判断「该不该加装饰」，必须显式开）
     兼容口径：
       · `bgFill` 未写 + 无 img          → wantImg=false / wantDeco=false ⇒ 逐字节同改造前
       · `bgFill` 未写 + 有 img + 暗色族 → 自动铺图（原来是一屏黑，属于 bug）
       · `bgFill===false`                → 强制关（连有图也不铺）
       · overlay_* / paper_* / neon / vs_split → isDarkFull=false ⇒ 任何情况都不进本逻辑
     字块为什么下移 5%H 而不是「绝对居中」：本族版式的图形盒占 0.06~0.40H、title 0.355H、sub 0.665H，
     整组重心原本在 0.35H；底部加了装饰后视觉重心才落到 0.45H 附近。硬拉到 0.5H 会让 sub 逼近字幕带
     （0.665+0.135=0.80H vs 字幕 0.92H，只剩 0.12H）。5%H 是「重心居中」和「不碰字幕带」的交点。 */
  const isDarkFull = DARK_FULL.indexOf(layout) >= 0;
  const hasImg = !!(shot && shot.img && shot.bg !== 'none');
  const bgFillRaw = c.bgFill;
  const bgFillOn = bgFillRaw === true;
  const wantImg = isDarkFull && hasImg && (bgFillOn || bgFillRaw === undefined);
  /* ★collage 无图时不加装饰：它的主体就是「拼贴图块」，没有 img 时自己会画一块灰白空占位（实测帧 240
     在 0.42~0.50H 一条灰块），装饰盖不住那块灰、反而让画面更乱。它的空不是「缺背景」，是「缺图」，
     该由 plan 侧保证 collage 镜必须有 img，不该由装饰兜。有 img 时仍走 wantImg 铺图（有效）。 */
  const wantDeco = isDarkFull && bgFillOn && !hasImg && layout !== 'collage';
  const imgVeil = Math.max(0, Math.min(0.95, Number.isFinite(Number(c.imgVeil)) ? Number(c.imgVeil) : 0.60));
  /* 铺图层黑罩反算：1-(1-op)*(1-dv)=veil ⇒ op = 1-(1-veil)/(1-dv) */
  const _dv = DRAWER_VEIL[layout] ?? 0.44;
  const imgOp = Math.max(0, Math.min(1, 1 - (1 - imgVeil) / (1 - _dv)));
  const drawerNode = <Drawer c={c} P={P} W={W} H={H} f={f} fps={fps} dur={dur} mo={mo} subBand={band} />;
  const alignShift = c.align === 'left' ? -0.08 * W : c.align === 'right' ? 0.08 * W : 0;
  const posTransform = `translate(${((Number(c.offsetX ?? 0) * W) + alignShift).toFixed(1)}px, ${(Number(c.offsetY ?? 0) * H).toFixed(1)}px)`;
  const baseAnim = cardAnim?.transform ? `${cardAnim.transform} ` : '';
  return <AbsoluteFill style={{...cardAnim, transform: `${baseAnim}${posTransform}`, ['--card-font' as any]: fontFamily(String(c.font ?? 'CnBlack')), ['--card-font-scale' as any]: String(Number(c.fontScale ?? 1)), ...(c.fontWeight ? {['--card-font-weight' as any]: String(c.fontWeight)} : {}), ...(c.color ? {['--card-ink' as any]: String(c.color)} : {})}}>
    {wantImg ? <AbsoluteFill style={{overflow: 'hidden'}}>
      <Img src={staticFile(shot.img)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%',
        objectFit: 'cover', opacity: Number(shot.imgOpacity) || 1}} />
      <AbsoluteFill style={{background: '#000', opacity: imgOp}} />
    </AbsoluteFill> : null}
    {wantDeco ? <BgDeco c={c} P={P} W={W} H={H} f={f} fps={fps} veil={_dv} /> : null}
    {wantDeco
      ? <div style={{position: 'absolute', inset: 0, transform: `translateY(${(H * 0.08).toFixed(1)}px)`}}>{drawerNode}</div>
      : drawerNode}
  </AbsoluteFill>;
};

export default Card2;
