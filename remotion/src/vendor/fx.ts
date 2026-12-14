import type {CSSProperties} from 'react';
import {fontFamilyOf, fontForShot, fontRoleOf, fontWeightForShot, DEFAULT_FONT_ROLES, DEFAULT_FONT_WEIGHTS} from './fonts';
import {interpolate, Easing} from 'remotion';
const CL = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const eo = Easing.out(Easing.cubic);
const ei = Easing.in(Easing.cubic);
const eob = Easing.out(Easing.back(2.2));
export const hexc = (h?: string | null, d = '#ffffff') => {
  if (!h) return d;
  // 只认真正的十六进制色。以前按「去掉 # 后长度 6」判断，'accent' 正好 6 个字母，
  // 被原样返回给浏览器，浏览器当非法颜色渲染成黑色 —— 大字卡第二行就是这么变黑的。
  return /^#?[0-9a-f]{3}$|^#?[0-9a-f]{6}$|^#?[0-9a-f]{8}$/i.test(String(h).trim())
    ? (String(h).trim().startsWith('#') ? String(h).trim() : '#' + String(h).trim())
    : d;
};

/* 统一进场/出场：frame=镜头内帧；o: {at,in,inDur,out,outDur}
   支持 in: fade/slideLeft/slideRight/slideUp/slideDown/scale/none
        + pop / rise / blurIn / flip / wipeUp */
export function enterExit(frame: number, durSec: number, fps: number, o: any, dist = 90) {
  /* 兜底：durSec 缺失或不是数字（storyboard 少写 dur、或 Subtitle 传进来的
     shot.dur-ovOut/fps 是 NaN）时 dur 会变 NaN，interpolate 的 inputRange
     就成了 [NaN,NaN]，直接抛 "inputRange must contain only finite numbers"。
     所有镜型的入场/出场都走这里，所以在这一层归一成 3 秒最省事。 */
  const dRaw = Number(durSec);
  const durSafe = Number.isFinite(dRaw) && dRaw > 0 ? dRaw : 3;
  const fpsSafe = Number.isFinite(fps) && fps > 0 ? fps : 30;
  const at = o?.at ?? 0;
  const inD = o?.inDur ?? 0.5, outD = o?.outDur ?? 0.4;
  const inFx = o?.in ?? 'fade', outFx = o?.out ?? 'fade';
  const dur = durSafe * fpsSafe;
  fps = fpsSafe;
  const pin = inFx === 'none' ? 1 : interpolate(frame, [at * fps, (at + inD) * fps], [0, 1], CL);
  const ex = outFx === 'none' ? 0 : interpolate(frame, [dur - outD * fps, dur], [0, 1], CL);
  const inK = 1 - eo(pin);
  const exK = ei(ex);
  const vis = (inFx === 'none' ? 1 : pin) * (outFx === 'none' ? 1 : 1 - ex);
  let x = 0, y = 0, s = 1;
  let clipPath: string | undefined;
  let filter: string | undefined;

  if (inFx === 'slideLeft' || outFx === 'slideLeft') x += -dist * ((inFx==='slideLeft'?inK:0) + (outFx==='slideLeft'?exK:0));
  if (inFx === 'slideRight' || outFx === 'slideRight') x += dist * ((inFx==='slideRight'?inK:0) + (outFx==='slideRight'?exK:0));
  if (inFx === 'slideUp') y += dist * inK;
  if (outFx === 'slideUp') y += -dist * exK;
  if (inFx === 'scale' || outFx === 'scale') s = 0.8 + 0.2 * Math.min(pin, 1 - ex);

  if (inFx === 'pop') {
    const k = eob(pin);
    s = 0.62 + 0.38 * k - 0.06 * ex;
  }
  if (inFx === 'rise') {
    y += 70 * inK;
    filter = 'blur(' + (inK * 10).toFixed(2) + 'px)';
  }
  if (inFx === 'blurIn') {
    s = 1.16 - 0.16 * eo(pin);
    filter = 'blur(' + (inK * 18).toFixed(2) + 'px)';
  }
  if (inFx === 'flip') {
    const deg = -92 * inK;
    return {
      opacity: vis,
      transform: 'perspective(1200px) rotateY(' + deg.toFixed(2) + 'deg) scale(' + s + ')',
      filter,
    };
  }
  if (inFx === 'wipeUp') {
    clipPath = 'inset(' + ((1 - pin) * 100).toFixed(2) + '% 0% 0% 0%)';
  }
  const out: any = {opacity: vis, transform: 'translateX(' + x + 'px) translateY(' + y + 'px) scale(' + s + ')'};
  if (clipPath) out.clipPath = clipPath;
  if (filter) out.filter = filter;
  return out;
}

/* v313：字体族解析下沉到 fonts.tsx（19 族 + 语义别名），这里只做委托。
   原来是硬编码两族（serif / 其他），全片实际只有 2 个字体。
   保留导出名 fontFamily 不动，调用方零改动。 */
export const fontFamily = (fam: string) => fontFamilyOf(fam);
export {fontForShot, fontRoleOf, fontWeightForShot, DEFAULT_FONT_ROLES, DEFAULT_FONT_WEIGHTS};

export function rgba(h: string | undefined, alpha: number, def = '#0c1014') {
  const s = (hexc(h, def)).replace('#', '');
  const n = [parseInt(s.slice(0,2),16), parseInt(s.slice(2,4),16), parseInt(s.slice(4,6),16)];
  return 'rgba(' + n[0] + ',' + n[1] + ',' + n[2] + ',' + alpha + ')';
}

/* ================= 镜头时间轴（跨镜头转场） =================
   type 取值：
     基础  none / fade / slideLeft / slideRight / slideUp / slideDown / wipeLeft / wipeRight
     动感  zoomBlur / circleWipe / glitch / pixelize / flash / zoomIn / zoomOut
*/
export function buildTimeline(cfg: any) {
  /* 兜底：dur 缺失或不是数字时 Math.round(NaN) 会算出 NaN 帧数，一路传到
     TransitionSeries 内部的 <Sequence from={NaN}> 直接崩，所以这里先归一到秒数。 */
  const durOf = (s: any) => {
    const d = typeof s?.dur === 'number' ? s.dur : Number(s?.dur);
    return isFinite(d) && d > 0 ? d : 3;
  };
  const fpsRaw = Number(cfg?.project?.fps);
  const fps = isFinite(fpsRaw) && fpsRaw > 0 ? fpsRaw : 30;
  const shots = cfg.shots || [];
  const gT = (cfg.global && cfg.global.transition) || {type: 'none', dur: 0};
  /* v397 · cut-only 策略（11-11 拍板，配方 transition-policy_cut-only.json）：
     `structure.transitionPolicy:'cut-only'` = 全片只硬切，**不查 getTransition、不看 shot.transIn**。
     为什么放在这里而不是在配方层删字段：cfg 可能是老配方/外部传来的，字段还在，
     只删配方不保险；判据放在唯一的时间轴入口，一处生效、两种来源（build / patch）都吃。
     注意 ovs 归零后 frames 不用再补出场段（下面 frames 的 +ovs[i+1] 自然是 0），
     总时长 = 各镜时长之和，音画同步不受影响。 */
  const cutOnly = !!(cfg.structure && cfg.structure.transitionPolicy === 'cut-only');
  const base: number[] = shots.map((s: any) => Math.max(1, Math.round(durOf(s) * fps)));
  const types: string[] = [];
  const ovs: number[] = [];
  for (let i = 0; i < shots.length; i++) {
    const t = shots[i].transIn || gT;
    const type = cutOnly ? 'none' : ((t && t.type) || 'none');
    types.push(type);
    if (i === 0 || type === 'none') { ovs.push(0); continue; }
    // 兜底：转场 dur 非数字 → Math.round(NaN) → ovs/frames 全 NaN，序列 from 跟着崩
    const wantSec = Number(t.dur ?? 0.4);
    const want = isFinite(wantSec) ? Math.round(wantSec * fps) : Math.round(0.4 * fps);
    const cap = Math.floor(Math.min(base[i - 1], base[i]) * 0.5);
    ovs.push(Math.max(0, Math.min(want, cap)));
  }
  /* TransitionSeries 会把相邻两个镜头压掉 ov 帧 —— 整片就比音频短了 0.4-0.5 秒：
     最后一句被切掉，而且越往后字幕越晚于声音（每个转场多欠一点）。
     每个镜头把自己出场那一段补回来，压缩之后总长正好等于原时长，
     音频、字幕、画面三者才对得上。 */
  const frames = base.map((f, i) => f + (ovs[i + 1] || 0));
  const starts: number[] = [];
  let acc = 0;
  for (let i = 0; i < frames.length; i++) {
    if (i > 0) acc -= ovs[i];
    starts.push(acc);
    acc += frames[i];
  }

  return {frames, ovs, starts, types, total: Math.max(1, acc)};
}

/* ================= 入场动效 fx（13 个） =================
   统一约定：
   - 纯函数、无副作用、确定性：不用 Math.random，同一 frame 恒定输出（随机感走 rnd 伪随机）。
   - 签名 fxXxx(frame, fps, opts?) => CSSProperties；opts.dur 单位为秒（默认见各函数）。
   - 颜色字段请传十六进制（'#00e5ff'），内部走 rgba() 转带透明。
   - 返回对象会被直接展开到元素 style 上：transform 已拼成完整字符串，不依赖外层 transform。
*/
const num = (v: any, d: number) => (typeof v === 'number' && isFinite(v) ? v : d);
const px = (v: number) => (Math.round(v * 100) / 100).toFixed(2) + 'px';
const deg = (v: number) => (Math.round(v * 100) / 100).toFixed(2) + 'deg';
/* 确定性伪随机：同一 i 永远同一值，用来造"随机感"而不破坏可复现 */
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/* 0→1 进度（dur 秒，可延迟 at 秒），统一 clamp */
const prog = (frame: number, fps: number, dur: number, at = 0) =>
  interpolate(frame - at * fps, [0, Math.max(1, dur * fps)], [0, 1], CL);

/* 1 故障闪：RGB 分离（红/青 text-shadow）+ 位移抖动，每 step 帧换一次姿态，强度随时间衰减。
   适合片头砸字、报错/宕机式转场、科技感短卡。 */
export const fxGlitch = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.5);
  const amp = num(opts?.amp, 7);
  const step = Math.max(1, Math.round(num(opts?.step, 2)));
  const rgbA = opts?.rgbA ?? '#ff2b4e';
  const rgbB = opts?.rgbB ?? '#00e5ff';
  const p = prog(frame, fps, dur);
  const env = opts?.decay === false ? 1 : Math.max(0, 1 - p);
  const k = Math.floor(frame / step);
  const ox = (rnd(k) - 0.5) * 2 * amp * env;
  const oy = (rnd(k + 91) - 0.5) * 2 * amp * 0.35 * env;
  const sk = (rnd(k + 17) - 0.5) * 2 * 3 * env;
  const a = 0.85 * env;
  return {
    opacity: 1,
    transform: 'translate(' + px(ox) + ',' + px(oy) + ') skewX(' + deg(sk) + ')',
    textShadow: px(ox * 1.6) + ' 0 0 ' + rgba(rgbA, a) + ', ' + px(-ox * 1.6) + ' 0 0 ' + rgba(rgbB, a),
  } as CSSProperties;
};

/* 2 扫描线：一条发光横带自上而下扫过整个元素，可叠一层细扫描纹理。
   适合科技/监控/数据镜头的强调与过渡。 */
export const fxScanline = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.9);
  const color = opts?.color ?? '#00e5ff';
  const thick = num(opts?.thick, 90);
  const alpha = num(opts?.alpha, 0.5);
  const gap = Math.max(2, Math.round(num(opts?.gap, 4)));
  const p = prog(frame, fps, dur, num(opts?.delay, 0));
  const band =
    'linear-gradient(180deg, ' + rgba(color, 0) + ' 0%, ' + rgba(color, alpha * 0.75) +
    ' 40%, ' + rgba('#ffffff', Math.min(1, alpha * 1.2)) + ' 50%, ' + rgba(color, alpha * 0.75) +
    ' 60%, ' + rgba(color, 0) + ' 100%)';
  const img = [band];
  const size = ['100% ' + Math.round(thick) + 'px'];
  const pos = ['0 ' + (p * 100).toFixed(2) + '%'];
  const rep = ['no-repeat'];
  if (opts?.lines !== false) {
    img.push(
      'repeating-linear-gradient(180deg, ' + rgba(color, 0.07) + ' 0px, ' + rgba(color, 0.07) +
        ' 1px, rgba(0,0,0,0) 1px, rgba(0,0,0,0) ' + gap + 'px)'
    );
    size.push('100% ' + gap + 'px');
    pos.push('0 0');
    rep.push('repeat');
  }
  return {
    opacity: 1,
    backgroundImage: img.join(','),
    backgroundSize: size.join(','),
    backgroundPosition: pos.join(','),
    backgroundRepeat: rep.join(','),
    mixBlendMode: 'screen',
  } as CSSProperties;
};

/* 3 粒子推镜：从略放大（默认 1.08）收到 1.0，同时带一点位移，像镜头往前推。
   适合航拍/星空/粒子底图开场，也适合图片卡入画。

   v464（统筹 00:38 拍 C）：加 `ease` 选项。原因：默认 eo=out(cubic) 是给「短卡入场」设计的，
   过了 dur 就钳死 —— 长镜（如 sh14 5.32s）就算把 dur 拉到 5.2，尾巴仍是平的
   （实测 t=4s 只剩 −0.15%/s，30fps 每帧 0.005%，肉眼=静止）。想让「整镜匀速慢推」必须能换曲线。
   取值：'out'（默认，= 老行为，现有 cfg 零变化）/ 'linear' / 'in' / 'inout'；未知值一律回落 out。 */
const easeOf = (v: any) => {
  const s = String(v || '').toLowerCase();
  if (s === 'linear') return Easing.linear;
  if (s === 'in') return ei;
  if (s === 'inout' || s === 'in-out') return Easing.inOut(Easing.cubic);
  return eo;
};
export const fxPushIn = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.8);
  const from = num(opts?.from, 1.08);
  const drift = num(opts?.drift, 10);
  const dir = opts?.dir ?? 'down';
  const k = easeOf(opts?.ease)(prog(frame, fps, dur, num(opts?.delay, 0)));
  /* v471 F1（统筹 2026-11-24 拍板，drift 件 dddb976d 定谳）：
     老公式 s = from + (1-from)*k —— k=0 时 s=from(>1)、k=1 时回到 1.0，
     画面是「先放大再缩回原尺寸」，观感是**拉远**，不是推近（符号反了）。
     invert:true 时 s 从 1.0 起、到 from 止（from 语义变成「末帧缩放目标」），才是真推近；
     drift 同步反向：位移随推近递增（k=0 时 0、k=1 时 drift）。
     默认 false = 旧行为逐帧不变，现有 cfg 零变化。 */
  const inv = opts?.invert === true;
  const s = inv ? (1 + (from - 1) * k) : (from + (1 - from) * k);
  const d = drift * (inv ? k : (1 - k));
  const dx = dir === 'left' ? d : dir === 'right' ? -d : 0;
  const dy = dir === 'up' ? d : dir === 'down' ? -d : 0;
  return {
    opacity: 1,
    transform: 'translate(' + px(dx) + ',' + px(dy) + ') scale(' + s.toFixed(4) + ')',
  } as CSSProperties;
};

/* 4 形状遮罩：circle / rect 从中心向四周展开，靠 clipPath 揭幕。
   适合大字卡、图片卡、章节页的干净入场（rect 会从中心向外撕开）。

   v344 修：clipPath 是从 0 开始长的，**第一帧几乎整屏被裁掉 → 露出底层黑**，
   跟 flip 事故同一族（单帧黑 → 30fps 下宽带频闪能量 → 12Hz 段被 flash 闸门判红，
   段5 第 5 镜 4.83s 实测 YAVG 31.9 / 黑像素 53.7%，闸门报 12.19Hz 9.1%）。
   修法：起点给一个可见面积地板（circle minPct / rect 最多裁 28%），
   观感仍是「从中心揭开」，但不再有一帧纯黑。 */
export const fxMaskReveal = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.7);
  const shape = opts?.shape === 'rect' ? 'rect' : 'circle';
  const cx = num(opts?.cx, 50);
  const cy = num(opts?.cy, 50);
  const max = num(opts?.max, 78);
  const minPct = num(opts?.minPct, 30);       // 起点可见面积地板（0 会出单帧黑；配合 shotmotion 的底色垫层）
  const minCut = num(opts?.minCut, 28);       // rect 最多裁到 28%，留 44% 面积
  const k = eo(prog(frame, fps, dur, num(opts?.delay, 0)));
  let clipPath: string;
  if (shape === 'rect') {
    const cut = Math.min((1 - k) * 50, minCut).toFixed(2);
    clipPath = 'inset(' + cut + '% ' + cut + '% ' + cut + '% ' + cut + '%)';
  } else {
    clipPath = 'circle(' + Math.max(k * max, minPct).toFixed(2) + '% at ' + cx + '% ' + cy + '%)';
  }
  return {opacity: 1, clipPath, WebkitClipPath: clipPath} as CSSProperties;
};

/* 5 字重跳变：200 ↔ 900 每 2 帧一换，营造字体在"呼吸/闪烁"的冲击感，末尾落到 hi。
   适合标题砸出、口号反复强调的短镜。 */
export const fxWeightJump = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.5);
  const lo = num(opts?.lo, 200);
  const hi = num(opts?.hi, 900);
  const every = Math.max(1, Math.round(num(opts?.every, 2)));
  const p = prog(frame, fps, dur, num(opts?.delay, 0));
  const alive = p > 0 && p < 1;
  const k = Math.floor(Math.max(0, frame - num(opts?.delay, 0) * fps) / every) % 2;
  const w = !alive ? (p >= 1 ? hi : lo) : k === 0 ? lo : hi;
  return {opacity: 1, fontWeight: w, transform: 'scale(' + (alive && w === hi ? 1.015 : 1).toFixed(3) + ')'} as CSSProperties;
};

/* 6 描边生长：-webkit-text-stroke 从 0 长到 width px，字先"空心勾线"再实体化。
   适合章节标题、关键词强调、暗底发光字。 */
export const fxStrokeGrow = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.6);
  const width = num(opts?.width, 2);
  const color = opts?.color ?? '#ffffff';
  const k = eo(prog(frame, fps, dur, num(opts?.delay, 0)));
  const out: any = {
    opacity: 1,
    WebkitTextStrokeWidth: px(width * k),
    WebkitTextStrokeColor: color,
  };
  if (opts?.fill) out.WebkitTextFillColor = opts.fill;
  if (opts?.paintOrder !== false) out.paintOrder = 'stroke fill';
  return out as CSSProperties;
};

/* 7 抖动：小幅 rotate + translate，正弦震荡并按进度衰减到静止。
   适合受击/警示/紧张情绪镜头，或数据异常提醒。 */
export const fxShake = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.6);
  const amp = num(opts?.amp, 6);
  const rot = num(opts?.rot, 1.2);
  const freq = num(opts?.freq, 9);
  const axis = opts?.axis ?? 'both';
  const p = prog(frame, fps, dur, num(opts?.delay, 0));
  const env = opts?.decay === false ? 1 : Math.max(0, 1 - p);
  const t = (frame - num(opts?.delay, 0) * fps) / fps;
  const w = t * freq * Math.PI * 2;
  const x = axis === 'y' ? 0 : Math.sin(w) * amp * env;
  const y = axis === 'x' ? 0 : Math.cos(w * 1.37) * amp * 0.5 * env;
  const r = Math.sin(w * 0.83 + 1.1) * rot * env;
  return {
    opacity: 1,
    transform: 'translate(' + px(x) + ',' + px(y) + ') rotate(' + deg(r) + ')',
  } as CSSProperties;
};

/* 8 色差：红/青双影 text-shadow 左右偏移，形成镜头色散。
   适合故障感、电子/赛博题材、片头标题。mode: in（渐收）/ out（渐开）/ pulse（先涨后落） */
export const fxChroma = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.6);
  const amp = num(opts?.amp, 3);
  const colorA = opts?.colorA ?? '#ff0033';
  const colorB = opts?.colorB ?? '#00ffff';
  const mode = opts?.mode ?? 'pulse';
  const p = prog(frame, fps, dur, num(opts?.delay, 0));
  const env = mode === 'in' ? 1 - p : mode === 'out' ? p : Math.sin(p * Math.PI);
  const o = amp * Math.max(0, env);
  return {
    opacity: 1,
    textShadow: px(o) + ' 0 0 ' + rgba(colorA, 0.75 * Math.max(0, env)) + ', ' + px(-o) + ' 0 0 ' + rgba(colorB, 0.75 * Math.max(0, env)),
  } as CSSProperties;
};

/* 9 液体变形：skewX / skewY 阻尼摆动，像字或卡片被拉扯后回弹。
   适合轻松/有机感转场、卡片入场、品牌色块。 */
export const fxLiquid = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.7);
  const sxMax = num(opts?.skewX, 12);
  const syMax = num(opts?.skewY, 3);
  const p = prog(frame, fps, dur, num(opts?.delay, 0));
  const e = Math.exp(-4.2 * p);
  const sx = sxMax * e * Math.sin(p * Math.PI * 3.2);
  const sy = syMax * e * Math.sin(p * Math.PI * 2.4 + 0.6) * Math.min(1, p * 6);
  const sc = 1 - 0.02 * Math.sin(p * Math.PI * 3.2) * e;
  return {
    opacity: 1,
    transform: 'skewX(' + deg(sx) + ') skewY(' + deg(sy) + ') scale(' + sc.toFixed(4) + ')',
  } as CSSProperties;
};

/* 10 逐字砸落（例外 1/2）：返回每个字相对起始的 delay 帧数数组，不是样式。
    为什么不是 CSSProperties：一屏 N 个字各有时序，需要拆成 N 个元素分别延迟，
    单个对象表达不了"每字不同 delay"，所以这里只算时序，样式交给 fxDropWordStyle。 */
export const fxDropWords = (count: number, fps: number, opts?: any): number[] => {
  const n = Math.max(0, Math.floor(count));
  const stagger = num(opts?.stagger, Math.max(1, Math.round(0.06 * fps)));
  const jitter = num(opts?.jitter, 1.2);
  const seed = num(opts?.seed, 1);
  const out: number[] = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) acc += stagger + (rnd(i + seed * 97) - 0.5) * 2 * jitter;
    out.push(Math.max(0, Math.round(acc)));
  }
  return out;
};

/* 10b 逐字砸落（例外 2/2）：单字样式，按 delayFrames 算下落进度（含落地回弹）。
    必须配合 display:inline-block，否则 transform 对行内文字不生效。 */
export const fxDropWordStyle = (delayFrames: number, frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.42);
  const dist = num(opts?.dist, 70);
  const rotMax = num(opts?.rot, 6);
  const dir = opts?.dir === 'up' ? 'up' : 'down';
  const span = Math.max(1, dur * fps);
  const local = frame - delayFrames;
  const p = interpolate(local, [0, span], [0, 1], CL);
  const k = eob(p);
  const y = dir === 'down' ? -dist * (1 - k) : dist * (1 - k);
  const r = (dir === 'down' ? -rotMax : rotMax) * (1 - k);
  const o = opts?.fade === false ? 1 : interpolate(local, [0, Math.max(1, span * 0.5)], [0, 1], CL);
  return {
    opacity: o,
    display: 'inline-block',
    transform: 'translateY(' + px(y) + ') rotate(' + deg(r) + ')',
  } as CSSProperties;
};

/* 11 光斑扫过：一道线性渐变高光横向扫过，金属/玻璃质感的点睛。
   适合标题反光、卡片边缘流光、按钮强调。 */
export const fxSweep = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.9);
  const color = opts?.color ?? '#ffffff';
  const alpha = num(opts?.alpha, 0.5);
  /* 两个坑都在这：
     ① backgroundPosition 的百分比语义是 (元素宽 - 图宽) × x%，不是元素宽 × x%，
        -40~140 会让右端越界被裁出硬边；按图宽反算，范围正好是「完全在左外 → 完全在右外」。
     ② 角度偏离 90° 时，窄高框里渐变轴几乎被高度吃掉，条带只覆盖轴的 0~40%，
        右边缘停在峰值上直接硬切。默认 90° 让渐变在框内完整走完，两端都是透明的。 */
  const width = Math.max(6, Math.min(80, num(opts?.width, 30)));
  const angle = num(opts?.angle, 90);
  const p = prog(frame, fps, dur, num(opts?.delay, 0));
  const pad = (100 * width) / (100 - width);
  const x = -pad + p * (100 + pad);
  /* 三角形峰值（单点 50%）在 screen 混合下会收成一条锐脊，观感像"一道线"。
     改成 46%~54% 的平台，中心是一段亮带，两侧仍是缓坡。 */
  const pk = Math.min(0.85, alpha);
  const g =
    'linear-gradient(' + angle + 'deg, ' + rgba(color, 0) + ' 0%, ' + rgba(color, pk * 0.38) +
    ' 26%, ' + rgba(color, pk * 0.9) + ' 40%, ' + rgba(color, pk * 0.9) + ' 60%, ' +
    rgba(color, pk * 0.38) + ' 74%, ' + rgba(color, 0) + ' 100%)';
  return {
    opacity: 1,
    backgroundImage: g,
    backgroundSize: Math.round(width) + '% 100%',
    backgroundPosition: x.toFixed(2) + '% 0',
    backgroundRepeat: 'no-repeat',
    mixBlendMode: 'screen',
  } as CSSProperties;
};

/* 12 网格浮现：背景网格（横竖两组线）整体淡入 + 轻微放大到位。
   适合数据/科技/结构类镜头铺底，或作为图表入场的地面。 */
export const fxGridIn = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.9);
  const cell = Math.max(6, Math.round(num(opts?.cell, 48)));
  const color = opts?.color ?? '#7fe3ff';
  const alpha = num(opts?.alpha, 0.18);
  const line = Math.max(1, Math.round(num(opts?.line, 1)));
  const from = num(opts?.from, 0.96);
  const k = eo(prog(frame, fps, dur, num(opts?.delay, 0)));
  return {
    opacity: k,
    transform: 'scale(' + (from + (1 - from) * k).toFixed(4) + ')',
    backgroundImage:
      'linear-gradient(90deg, ' + rgba(color, alpha) + ' 0px, ' + rgba(color, alpha) + ' ' + line +
      'px, rgba(0,0,0,0) ' + line + 'px, rgba(0,0,0,0) 100%), linear-gradient(180deg, ' +
      rgba(color, alpha) + ' 0px, ' + rgba(color, alpha) + ' ' + line + 'px, rgba(0,0,0,0) ' +
      line + 'px, rgba(0,0,0,0) 100%)',
    backgroundSize: cell + 'px ' + cell + 'px',
    backgroundRepeat: 'repeat',
  } as CSSProperties;
};

/* 13 旋转推进：从 -8deg 摆正到 0，同时从略小放大到位，像卡片被"摆正"推到眼前。
   适合图片卡、章节页、手绘风元素入场（dir=ccw 反向）。 */
export const fxRotateIn = (frame: number, fps: number, opts?: any): CSSProperties => {
  const dur = num(opts?.dur, 0.7);
  const from = num(opts?.from, -8);
  const scaleFrom = num(opts?.scaleFrom, 0.94);
  const dir = opts?.dir === 'ccw' ? -1 : 1;
  const k = (opts?.ease === 'back' ? eob : eo)(prog(frame, fps, dur, num(opts?.delay, 0)));
  const r = from * dir * (1 - k);
  const s = scaleFrom + (1 - scaleFrom) * k;
  const o = opts?.fade === false ? 1 : interpolate(prog(frame, fps, dur * 0.6, num(opts?.delay, 0)), [0, 1], [0, 1], CL);
  return {
    opacity: o,
    transform: 'rotate(' + deg(r) + ') scale(' + s.toFixed(4) + ')',
  } as CSSProperties;
};
