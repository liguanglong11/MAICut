/* ★批3 第4项 · cornerInset：四角 HUD 避让区（2026-11-29 落码，渲染器开发Agent）
 *
 * 病灶：HUD（`components.tsx` 的 `Hud`，知识口播皮肤）是**绝对定位压在最上层**的四角固定元素，
 *   而卡片 / 图形 / 大字各按自己的几何摆，谁也不知道四角已经被占了 ⇒
 *   卡或图形压到角落就会和 HUD 文字叠在一起（批2 sh11 黑金卡的「现场运营团队」副行就贴到过 TC 行）。
 *
 * 口径：**只从 Hud 的实现里量**，不自己编。Hud 的定位全是百分比 + 固定字号：
 *   - 左上：`left 4.2% / top 3.4%`，brand 15px（ls 2.4）+ 可选 chapter 18px（marginTop 6）
 *   - 右上：`right 4.2% / top 3.4%`，author 17px + MOTION 12px（ls 2.6）+ 可选头像 36px（gap 10）
 *   - 左下：`left 4.2% / bottom 3.0%`，TC 15px 等宽（ls 1.6）
 *   - 右下：`right 4.2% / bottom 3.0%`，tag 14px（ls 1.5）+ 13px 方框（gap 8）
 *   - 顶栏：`progress` 2px 通栏（`h.progress !== false`）
 *   `mixBlendMode: difference` 让 HUD 在任何底上都能看，所以**叠上去不是「看不清」而是「脏」**，
 *   必须靠几何避让解决，不能靠对比度。
 *
 * 用法：
 *   const ins = cornerInset(W, H, {brand: h.brand, author: h.author, chapter: h.chapter});
 *   const hit = cornerHits(rect, ins);              // ['bl'] —— 谁被压了
 *   const r2  = nudgeOutOfCorners(rect, ins);       // 上下推出去（角在上下边缘，竖向推最自然）
 */

export type Rect = { x0: number; y0: number; x1: number; y1: number };
export type CornerInsets = { tl: Rect; tr: Rect; bl: Rect; br: Rect; bar: Rect; pad: number };

export type CornerInsetOpts = {
  pad?: number;          /* 安全边距，默认 12px */
  brand?: string;        /* 左上主标文案（量宽用），默认 'AI 导演 — AI EDIT GUIDE' */
  chapter?: string;      /* 左上章节号，给了才把高度算到第二行 */
  author?: string;       /* 右上署名 */
  avatar?: boolean;      /* 右上是否带头像（36px） */
  tag?: string;          /* 右下标签 */
  progress?: boolean;    /* 顶部进度条，默认 true */
  hudOn?: boolean;       /* h.on === false ⇒ 返回全零（HUD 不画就没有避让区） */
};

/* 估算文本宽：CJK 按 1.0em，其余按 0.62em（等宽/无衬线经验值），再加字距。
   只用于「避让区」这种宁可大一点的地方 —— 估小了会漏，估大了只是多留白。 */
function textW(s: string, size: number, ls: number): number {
  let w = 0;
  for (const ch of String(s || '')) {
    w += (/[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1.0 : 0.62) * size + ls;
  }
  return w;
}
const lineH = (size: number) => size * 1.2;

export function cornerInset(cw: number, ch: number, opts?: CornerInsetOpts): CornerInsets {
  const o = opts || {};
  const pad = o.pad === undefined ? 12 : o.pad;
  const zero: Rect = { x0: 0, y0: 0, x1: 0, y1: 0 };
  if (o.hudOn === false) return { tl: zero, tr: zero, bl: zero, br: zero, bar: zero, pad };

  const L = 0.042 * cw, R = cw - 0.042 * cw;
  const T = 0.034 * ch, B = ch - 0.030 * ch;

  /* 左上：brand 15px/ls2.4（默认文案按真实默认量），chapter 18px 另起一行 + marginTop 6 */
  const brand = o.brand === undefined ? 'AI 导演 — AI EDIT GUIDE' : o.brand;
  const brandW = textW(brand, 15, 2.4);
  const chapW = o.chapter ? textW('// ' + o.chapter, 18, 1.2) : 0;
  const tlW = Math.max(brandW, chapW);
  const tlH = lineH(15) + (o.chapter ? 6 + lineH(18) : 0);

  /* 右上：author 17px + MOTION 12px/ls2.6 两行并排，头像 36px（gap 10）取高者 */
  const authorW = textW(o.author || 'Martin', 17, 1.2);
  const motionW = textW('MOTION', 12, 2.6);
  const trTextW = Math.max(authorW, motionW);
  const trTextH = lineH(17) + 2 + lineH(12);
  const trW = trTextW + (o.avatar ? 10 + 36 : 0);
  const trH = Math.max(trTextH, o.avatar ? 36 : 0);

  /* 左下：TC 等宽 15px/ls1.6，最长形态 'TC 00:00:00:00'（14 字符） */
  const blW = textW('TC 00:00:00:00', 15, 1.6);
  const blH = lineH(15);

  /* 右下：tag 14px/ls1.5 + gap 8 + 13px 方框 */
  const brW = textW(o.tag || '知识口播', 14, 1.5) + 8 + 13;
  const brH = lineH(14);

  return {
    tl: { x0: L - pad, y0: T - pad, x1: L + tlW + pad, y1: T + tlH + pad },
    tr: { x0: R - trW - pad, y0: T - pad, x1: R + pad, y1: T + trH + pad },
    bl: { x0: L - pad, y0: B - blH - pad, x1: L + blW + pad, y1: B + pad },
    br: { x0: R - brW - pad, y0: B - brH - pad, x1: R + pad, y1: B + pad },
    bar: { x0: 0, y0: 0, x1: cw, y1: (o.progress === false ? 0 : 2) + pad },
    pad,
  };
}

const KEYS: Array<'tl' | 'tr' | 'bl' | 'br' | 'bar'> = ['tl', 'tr', 'bl', 'br', 'bar'];

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return (w > 0 && h > 0) ? w * h : 0;
}

/* 返回被压到的角（按重叠面积从大到小） */
export function cornerHits(rect: Rect, ins: CornerInsets): Array<'tl' | 'tr' | 'bl' | 'br' | 'bar'> {
  const hits: Array<{ k: 'tl' | 'tr' | 'bl' | 'br' | 'bar'; a: number }> = [];
  for (const k of KEYS) {
    const a = overlap(rect, ins[k]);
    if (a > 0) hits.push({ k, a });
  }
  hits.sort((x, y) => y.a - x.a);
  return hits.map(x => x.k);
}

/* 竖向推出（角都在上下边缘，横向推会把卡挤到画面中间，反而更糟）。
   dir='down' 从上排角往下推、'up' 从下排角往上推；两者都有时取位移小的那个方向。
   推不动（推完还在别的角里）就原样返回，让调用方自己决定 —— 本函数**不改字号、不缩卡**。 */
export function nudgeOutOfCorners(rect: Rect, ins: CornerInsets, opts?: { maxPush?: number }): { rect: Rect; hits: Array<'tl' | 'tr' | 'bl' | 'br' | 'bar'>; pushed: number } {
  const maxPush = (opts && opts.maxPush) || 240;
  const hits = cornerHits(rect, ins);
  if (!hits.length) return { rect, hits, pushed: 0 };
  const topHit = hits.filter(k => k === 'tl' || k === 'tr' || k === 'bar');
  const botHit = hits.filter(k => k === 'bl' || k === 'br');
  const downBy = topHit.length
    ? Math.max(...topHit.map(k => ins[k as 'tl' | 'tr' | 'bar'].y1 - rect.y0)) : Infinity;
  const upBy = botHit.length
    ? Math.max(...botHit.map(k => rect.y1 - ins[k as 'bl' | 'br'].y0)) : Infinity;
  let dy = 0;
  if (downBy <= upBy && downBy !== Infinity) dy = downBy;
  else if (upBy !== Infinity) dy = -upBy;
  if (!dy || Math.abs(dy) > maxPush) return { rect, hits, pushed: 0 };
  const r2: Rect = { x0: rect.x0, y0: rect.y0 + dy, x1: rect.x1, y1: rect.y1 + dy };
  if (cornerHits(r2, ins).length) return { rect, hits, pushed: 0 };
  return { rect: r2, hits, pushed: Math.round(dy * 10) / 10 };
}
