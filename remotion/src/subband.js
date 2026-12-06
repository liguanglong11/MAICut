/* v463 subband：字幕带几何 + 卡片让位位移 —— **唯一实现**（CommonJS，零依赖，不 import React）。
 *
 * 为什么放在 rs_build 根而不是 src/ 里：
 *   同一套几何有两处消费者 —— ①渲染侧（Remotion/webpack，src/*.tsx）
 *   ②出片报告侧（node 服务，算 sub_dropped 字段）。放 src/ 里 node 吃不到，
 *   抄一份到根目录必然漂移（v461 设计稿 §2 根因③就是这个病：字幕几何两份实现）。
 *   所以真源在这里，src/subband.ts 只做类型壳，components.tsx 的 Subtitle 也调这里。
 *
 * 口径铁律（v461 设计稿 §6 ④）：
 *   subInkBottom 用**墨迹底**（系数 0.985），不是盒底（fs*1.14）。
 *   用盒底的话双行字幕会被算出 3.5px 位移，零影响直接破功。勿改回盒底。
 *
 * 版式知识只有一处：下面的 LAYOUT_SUB 表（副行 y/fs 单一真源）。
 * cards2.tsx 各 Drawer **读表**、不再写字面值；报表侧 scanSubBand 也读同一张表。
 * v463 收口②（统筹 17:08 拍）：表里表达不了的版式（overlay_title 的 y=ty+fs+26 依赖
 * 标题块几何）显式标 support:'layout_unsupported' —— 报表里写明，不静默当 0。
 */

/* 几何参数：与 components.tsx 的 Subtitle 逐行同口径（这是从它抽出来的，不是重写） */
function subGeom(shot, sub, W, H) {
  shot = shot || {};
  sub = sub || {};
  const lk = shot.look || {};
  const sizeBase = (typeof lk.subtitlePctH === 'number')
    ? Math.round(H * lk.subtitlePctH / 100)
    : (sub.size != null ? sub.size : 34);
  const size0 = (sub.size != null) ? sub.size : sizeBase;
  const wrap = sub.wrap !== false;
  const subBgKind = lk.subtitleBg || sub.bgStyle || '半透明黑';
  const bgStroke = /描边|stroke/i.test(subBgKind);
  /* padding：描边模式 6px 4px（上下 6），其余 10px 18px（上下 10） */
  const vpad = bgStroke ? 6 : 10;

  let bottom = (sub.bottomNorm != null) ? sub.bottomNorm : 0.06;
  const p = shot.person;
  if (p && sub.avoidPerson !== false) {
    const need = 1 - (p.y != null ? p.y : 0.844) + ((p.r != null ? p.r : 92) / H) + 0.015;
    bottom = Math.min(0.75, Math.max(bottom, need));
  }

  const availW = W * 0.9 - 36;
  const perLine = Math.max(6, Math.floor(availW / size0));
  const maxLines = (sub.maxLines != null) ? sub.maxLines : 3;
  const shrinkOn = wrap && sub.autoShrink !== false;
  return {size0: size0, wrap: wrap, vpad: vpad, bottom: bottom, bottomPx: bottom * H,
    availW: availW, perLine: perLine, maxLines: maxLines, shrinkOn: shrinkOn};
}

/* 单条 cue 的折行/缩放：Subtitle 逐帧用它算当前 cue，measureSub 用它算每镜最大块高 */
function cueFit(raw, g) {
  const len = String(raw || '').length;
  const lines = Math.ceil(len / g.perLine);
  const size = (g.shrinkOn && lines > g.maxLines)
    ? Math.max(Math.round(g.size0 * 0.62), Math.floor(g.size0 * g.maxLines / lines))
    : g.size0;
  const eff = g.shrinkOn ? Math.min(lines, g.maxLines) : lines;
  return {lines: lines, size: size, eff: eff, blockH: 2 * g.vpad + eff * size * 1.3};
}

/* 该镜的字幕带：取所有 cue 的**最大块高**（卡是静态版式，逐帧变会让整块卡上下抽动） */
function measureSub(shot, sub, W, H) {
  shot = shot || {};
  const g = subGeom(shot, sub, W, H);
  /* cue 源优先级与 Subtitle 一致：relCues（带 words）> subtitleCues > narration 整段 */
  const relCues = (Array.isArray(shot.relCues) && shot.relCues.length) ? shot.relCues : null;
  const subCues = (!relCues && Array.isArray(shot.subtitleCues) && shot.subtitleCues.length) ? shot.subtitleCues : null;
  const cues = relCues || subCues;
  const texts = cues
    ? cues.map((c) => String((c && c.text) || '')).filter((t) => t)
    : [String(shot.narration || '')].filter((t) => t);

  if (!texts.length) {
    return {hasSub: false, lines: 0, size: g.size0, blockH: 0, bandTop: H, bottomPx: g.bottomPx, geom: g};
  }
  let best = null;
  for (let i = 0; i < texts.length; i++) {
    const fit = cueFit(texts[i], g);
    if (!best || fit.blockH > best.blockH) best = fit;
  }
  return {hasSub: true, lines: best.eff, size: best.size, blockH: best.blockH,
    bandTop: H - g.bottomPx - best.blockH, bottomPx: g.bottomPx, geom: g};
}

/* 副行墨迹底（不是盒底！系数 0.985 见文件头铁律） */
function subInkBottom(y, fs) { return y + fs * 0.985; }

/* 卡片让位位移 + 降级梯（统筹 16:31 第③条的顺序，不许调换）：
 *   Δ ≤ 0.20H            → 按 Δ 上移
 *   Δ > 0.20H            → 副行 fs 换 42 **重算** Δ；仍 > 0.20H
 *                        → 上移 0.20H + 副行不出（dropSub=true，日志写 sub_dropped:"overlap"）
 * 先判后改字号会把「降一档就够」误判成不出副行，所以必须先算 42 再判。 */
function cardShift(bandTop, H, subY0, subFs) {
  const gap = Math.max(8, 0.014 * H);
  const cap = 0.20 * H;
  const d0 = Math.max(0, subInkBottom(subY0, subFs) + gap - bandTop);
  if (d0 <= cap) return {dy: d0, subFs: subFs, dropSub: false};
  const F2 = 42;
  const d1 = Math.max(0, subInkBottom(subY0, F2) + gap - bandTop);
  if (d1 <= cap) return {dy: d1, subFs: F2, dropSub: false};
  return {dy: cap, subFs: F2, dropSub: true};
}

const ZERO = {dy: 0, subFs: 0, dropSub: false};

/* ───────────── v463 收口①：卡路由判据（唯一实现，渲染侧与报表侧同吃） ─────────────
 * 为什么抽出来：cards2 的 Card2 只有两个入口 ——
 *   ① kind==='slide' 且 shot.card 存在（kind-render.tsx case 'slide'）
 *   ② shot.cards 里**恰好一张**、有 layout、无 type（ShotCards 路由，T118 84 族全走这条）
 * 报表侧 scanSubBand 原来自己写了一套 layout 取法（不看 length/type），
 * 多卡镜或带 type 的老卡会被算出「渲染侧根本不存在的 Δ」——判据必须同源。
 * 边界照 v459 三条原样保留：单卡 + 有 layout + 无 type；带 type 的老卡走 Card 不路由。 */
function isCardRoute(cards, card) {
  if (card) {
    /* 单卡直传：给了 cards 就必须是单卡数组，否则长度闸被绕过（多卡会被两张 Card2 叠死） */
    if (Array.isArray(cards) && cards.length !== 1) return false;
    return !!(card.layout && !card.type);
  }
  if (!Array.isArray(cards) || cards.length !== 1) return false;
  const c = cards[0];
  return !!(c && c.layout && !c.type);
}

/* 该镜实际交给 Card2 的那张卡（没有就 null）。scanSubBand 用它取 layout。
 * ★T-133 件C（2026-11-22）：补 pip 内层路径。
 *   渲染侧 pip 的 inner 是被当**内层 shot 递归**进 renderShotContent 的（kind-render.tsx case 'pip'
 *   → renderInner = renderKind + ShotCards），所以卡挂 inner.card / inner.cards 时渲染正常；
 *   报表侧原来只看顶层 → 第一枪 15 张卡 layout 全空（卡体检全盲）。
 *   只递归一层（inner 里不再看 inner.inner）；判据仍走同一个 isCardRoute 与同一条 kind==='slide' 分支。
 *   ★kinetic 闸同源：渲染侧 ShotCards 对 kind==='kinetic' 直接 return null（不渲 cards），
 *   报表侧若照算，会凭空多出一张渲染侧根本不存在的卡。 */
function cardOfEx(shot) {
  if (!shot) return {card: null, route: ''};
  if (shot.kind === 'slide' && shot.card) return {card: shot.card, route: 'top'};
  if (shot.kind !== 'kinetic' && isCardRoute(shot.cards)) return {card: shot.cards[0], route: 'top'};
  const inner = shot.inner;
  if (inner && typeof inner === 'object') {
    if (inner.kind === 'slide' && inner.card) return {card: inner.card, route: 'inner'};
    if (inner.kind !== 'kinetic' && isCardRoute(inner.cards)) return {card: inner.cards[0], route: 'inner'};
  }
  return {card: null, route: ''};
}

function cardOf(shot) {
  return cardOfEx(shot).card;
}

/* ───────────── v463 收口②：LAYOUT_SUB 单一真源 ─────────────
 * y0 = 副行 y / H（小数）；fs = 副行字号基准 px；support = 让位支持度。
 * cards2.tsx 的三个 Drawer 全部读这张表，不许再写 0.665 / 50 / 0.560 / 54 字面值。
 * 改表 = 改渲染 + 改报表，一处改两处生效（这正是把它放真源里的原因）。 */
const LAYOUT_SUB = {
  big_dark: {y0: 0.665, fs: 50, support: 'supported'},
  quote_dark: {y0: 0.560, fs: 54, support: 'supported'},
  /* 副行 y = ty + fs + 26（跟标题块走）、字号 = tierPx('small') 兜底 —— 静态表表达不了。
     渲染侧照旧自己算（让位照做），报表侧必须标 layout_unsupported，不静默当 0。 */
  overlay_title: {y0: null, fs: null, support: 'layout_unsupported'}
};

/* ───────────── v463 收口④：sub_present 门控（开发02 实测撞出的第 4 个同族坑） ─────────────
 * 同名不同义：measureSub().hasSub 指「**字幕**存在」，卡的 c.sub 指「**卡副行**存在」。
 * 渲染侧 cards2 三个 Drawer 的门控是 `sub && subBand.hasSub`（sub = c.sub）——
 * 卡没有副行就恒 ZERO_SHIFT、一动不动；报表侧原来只看 hasSub，照样算出 52.9 的 Δ，
 * 制造出渲染侧根本不存在的位移。真实数据没爆：第五枪 241 镜 c.sub 非空 = 0，
 * 那 16 镜 dy=0 的真因是「没副行」，不是余量撑住。
 * 所以：Δ 只在 sub_present && support==='supported' 时算，否则记 0，sub_present 单列上报。 */

/* 出片报告侧：扫一份 cfg，出每镜的 subband 账（只读，不改 cfg）。
   layout_support 三态：supported / layout_unsupported（出副行但让位未支持）/ n/a（该版式不出副行）。
   sub_present：该镜交给 Card2 的那张卡是否有副行（c.sub 非空）——没有就恒 dy=0。 */
function scanSubBand(cfg) {
  const P = (cfg && cfg.project) || {};
  const W = P.width || 1080, H = P.height || 1920;
  const gsub = (cfg && cfg.global && cfg.global.subtitle) || {};
  const shots = (cfg && cfg.shots) || [];
  const out = [];
  let dropped = 0, unsupported = 0, shifted = 0, noSub = 0;
  /* T-133 件C：实测版式分布（layouts 那个字段是版式表键常量，不是分布——别拿它当数） */
  const layoutDist = {};
  let cardN = 0, routeTop = 0, routeInner = 0;
  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i] || {};
    const merged = Object.assign({}, gsub, sh.subtitle || {});
    const band = measureSub(sh, merged, W, H);
    const cx = cardOfEx(sh);
    const c0 = cx.card;
    const layout = (c0 && c0.layout) || '';
    if (c0) {
      cardN++;
      layoutDist[layout || '(no_layout)'] = (layoutDist[layout || '(no_layout)'] || 0) + 1;
      if (cx.route === 'inner') routeInner++; else if (cx.route === 'top') routeTop++;
    }
    /* 与渲染侧同判据：cards2 门控是 `sub && subBand.hasSub`（sub = c.sub），空串/缺省都算没有 */
    const subPresent = !!(c0 && c0.sub);
    const ls = LAYOUT_SUB[layout] || null;
    let plan = {dy: 0, subFs: 0, dropSub: false};
    let support = 'n/a';
    if (ls) {
      support = ls.support || 'supported';
      if (support === 'supported' && subPresent && band.hasSub && typeof ls.y0 === 'number') {
        plan = cardShift(band.bandTop, H, H * ls.y0, ls.fs);
      }
      if (support === 'layout_unsupported') unsupported++;
      if (support === 'supported' && !subPresent) noSub++;
    }
    if (plan.dropSub) dropped++;
    if (plan.dy > 0) shifted++;
    out.push({shot_id: sh.id || ('#' + i), kind: sh.kind || '', layout: layout,
      card_route: cx.route, layout_support: support, sub_present: subPresent,
      lines: band.lines, size: band.size, blockH: Math.round(band.blockH * 10) / 10,
      bandTop: Math.round(band.bandTop * 10) / 10, dy: Math.round(plan.dy * 10) / 10,
      subFs: plan.subFs, sub_dropped: plan.dropSub ? 'overlap' : ''});
  }
  return {W: W, H: H, dropped: dropped, shifted: shifted, unsupported: unsupported,
    no_sub: noSub, cards: cardN, card_route_top: routeTop, card_route_inner: routeInner,
    layout_dist: layoutDist,
    /* 留痕不覆盖：layouts 一直是「版式表键」（恒 3 项），不是实测分布；
       实测分布看 layout_dist（T-133 件C）。老报表读 layouts 的行为一字不变。 */
    layouts: Object.keys(LAYOUT_SUB), shots: out};
}

/* ───────────── v463 窗：sub_dropped 接 job-record 的 slim 条目（统筹 18:03 拍口径） ─────────────
 * 七字段：shot_id / lines / band_top / sub_y0 / cap / delta / sub_dropped。
 *   delta = **实际应用位移**（走完降级梯后的 dy，drop 态也照记实际值，不记 0——
 *           开发02 像素实测：720 person drop 态卡确实动了 144，记 0 会被读成「卡没动」）；
 *   sub_dropped = 布尔（该镜副行是否因撞 cap 不出）；
 *   sub_y0 = 卡副行 y（H*ls.y0；overlay_title 静态表给不出 → null）；
 *   cap = 0.20H。
 * 需求位移消费方可从 band_top / sub_y0 自算，所以不重复给 fs；H 从 job 上下文取。
 * 只记「有事」的镜（有位移 / 有 drop / 版式不支持），1004 镜的 job 不会因此膨胀。 */
function subDropSlim(scan) {
  const H = (scan && scan.H) || 0;
  const cap = Math.round(0.20 * H * 10) / 10;
  const rows = ((scan && scan.shots) || []).filter(function (r) {
    return r && (r.dy > 0 || r.sub_dropped === 'overlap' || r.layout_support === 'layout_unsupported');
  });
  return rows.map(function (r) {
    const ls = LAYOUT_SUB[r.layout] || null;
    const y0 = (ls && typeof ls.y0 === 'number') ? Math.round(H * ls.y0 * 10) / 10 : null;
    return {shot_id: r.shot_id, lines: r.lines, band_top: r.bandTop, sub_y0: y0,
      cap: cap, delta: r.dy, sub_dropped: r.sub_dropped === 'overlap'};
  });
}

export {subGeom, cueFit, measureSub, subInkBottom, cardShift, ZERO, scanSubBand,
  isCardRoute, cardOf, cardOfEx, LAYOUT_SUB, subDropSlim};
