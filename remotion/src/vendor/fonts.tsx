/* 生产链字体层（v313）
   ─────────────────────────────────────────────────────────────────────────
   之前：`fx.ts::fontFamily()` 只认 serif / 其他两族，全片实际只有 2 个字体
   （Noto Sans CJK + Noto Serif CJK 随包 ttc 的 fallback）。Martin 说
   「字体都没体现」——不是没字体，是**管线里只接了 2 个**。

   本文件做三件事：
   1) FONT_DEFS：可用字体族清单（每个都经过文件完整性 + cmap 覆盖检查）
   2) fontFamilyOf(name)：纯函数，语义名/族名 → CSS font-family 串（含 fallback 链）
   3) useFontsReady()：delayRender 等所有字体加载完；**加载失败要记账**，
      不许静默 fallback（字体静默 fallback = 配了字体出来是默认字体，不报错结果错）

   ⚠️ 2026-11-12 实测：public/assets/fonts 里 4 个文件是**截断的**（下载中断），
   表目录 offset+length 超出文件大小：
     LongCang-Regular.ttf      缺 671KB
     MaShanZheng-Regular.ttf   缺 989KB
     ZCOOL-XiaoWei.ttf         缺 5.0MB（只剩 2%）
     NotoColorEmoji.ttf        缺 19MB
   截断字体**能加载、能显示前段有的字、缺字静默 fallback**——比加载失败更危险，
   所以这 4 个不进 FONT_DEFS。完整性闸门见 scripts/font_gate.cjs。
   ───────────────────────────────────────────────────────────────────────── */
import React from 'react';
import {continueRender, delayRender, staticFile} from 'remotion';

export type FontDef = {family: string; path: string; weight: string; fallback: string; cn?: boolean};

/* 19 族（10 中文 + 9 英文），全部通过完整性 + cmap 检查 */
export const FONT_DEFS: FontDef[] = [
  /* 中文 · Noto Sans CJK SC 六个字重（44810 glyph，常用字 140/140 覆盖） */
  {family: 'CnThin', path: 'assets/fonts/NotoSansSC-Thin.otf', weight: '100', fallback: 'sans-serif', cn: true},
  {family: 'CnLight', path: 'assets/fonts/NotoSansSC-Light.otf', weight: '300', fallback: 'sans-serif', cn: true},
  {family: 'CnReg', path: 'assets/fonts/NotoSansSC-Regular.otf', weight: '400', fallback: 'sans-serif', cn: true},
  {family: 'CnMed', path: 'assets/fonts/NotoSansSC-Medium.otf', weight: '500', fallback: 'sans-serif', cn: true},
  {family: 'CnBold', path: 'assets/fonts/NotoSansSC-Bold.otf', weight: '700', fallback: 'sans-serif', cn: true},
  {family: 'CnBlack', path: 'assets/fonts/NotoSansSC-Black.otf', weight: '900', fallback: 'sans-serif', cn: true},
  /* 中文 · 衬线 */
  {family: 'CnSerifBlack', path: 'assets/fonts/NotoSerifSC-Black.otf', weight: '900', fallback: 'serif', cn: true},
  /* 中文 · 站酷两款（圆润 / 厚重），手写体 ZhiMangXing */
  {family: 'CnKuaiLe', path: 'assets/fonts/ZCOOL-KuaiLe.ttf', weight: '400', fallback: 'sans-serif', cn: true},
  {family: 'CnQingKe', path: 'assets/fonts/ZCOOL-QingKeHuangYou.ttf', weight: '400', fallback: 'sans-serif', cn: true},
  {family: 'CnHand', path: 'assets/fonts/ZhiMangXing-Regular.ttf', weight: '400', fallback: 'cursive', cn: true},
  /* 英文 · 压缩体（大标题冲击力） */
  {family: 'EnCompressed', path: 'assets/fonts/Anton-Regular.ttf', weight: '400', fallback: 'Impact', cn: false},
  {family: 'EnArchivo', path: 'assets/fonts/ArchivoBlack-Regular.ttf', weight: '400', fallback: 'Impact', cn: false},
  {family: 'EnBebas', path: 'assets/fonts/BebasNeue-Regular.ttf', weight: '400', fallback: 'Impact', cn: false},
  /* 英文 · Montserrat 三档（Black/ExtraBold 是子集版，family 名带 "Thin" 是官方命名，
     自定义 FontFace 名不受影响；见下 note） */
  {family: 'EnBlack', path: 'assets/fonts/Montserrat-Black.ttf', weight: '900', fallback: 'Arial Black', cn: false},
  {family: 'EnExtraBold', path: 'assets/fonts/Montserrat-ExtraBold.ttf', weight: '800', fallback: 'Arial Black', cn: false},
  {family: 'EnBold', path: 'assets/fonts/Montserrat-Bold.ttf', weight: '700', fallback: 'Arial', cn: false},
  {family: 'EnManrope', path: 'assets/fonts/Manrope-Bold.ttf', weight: '700', fallback: 'Arial', cn: false},
  {family: 'EnOswald', path: 'assets/fonts/Oswald-Bold.ttf', weight: '700', fallback: 'Arial Narrow', cn: false},
  {family: 'EnRoboto', path: 'assets/fonts/Roboto-Black.ttf', weight: '900', fallback: 'Arial', cn: false},
];

/* 语义名 → 族名。配方/look 里写 'title'/'hand' 这种语义名，比写具体族名稳
   （换字体只改这张表，不用改全部配方）。 */
export const FONT_ALIAS: Record<string, string> = {
  title: 'CnBlack',
  'title-cn': 'CnBlack',
  body: 'CnReg',
  'body-cn': 'CnReg',
  light: 'CnLight',
  thin: 'CnThin',
  medium: 'CnMed',
  bold: 'CnBold',
  'serif-cn': 'CnSerifBlack',
  hand: 'CnHand',
  'hand-cn': 'CnHand',
  cute: 'CnKuaiLe',
  heavy: 'CnQingKe',
  impact: 'EnCompressed',
  'impact-en': 'EnCompressed',
  black: 'EnBlack',
  compressed: 'EnCompressed',
  bebas: 'EnBebas',
  oswald: 'EnOswald',
  roboto: 'EnRoboto',
  manrope: 'EnManrope',
  archivo: 'EnArchivo',
  /* 文件内真实 family 名（配方里有人直接写这些；浏览器只认我们注册的 CnXxx/EnXxx
     自定义名，所以必须显式转一道，否则等于没配） */
  Anton: 'EnCompressed',
  'Archivo Black': 'EnArchivo',
  'Bebas Neue': 'EnBebas',
  Oswald: 'EnOswald',
  Roboto: 'EnRoboto',
  Manrope: 'EnManrope',
  Montserrat: 'EnBold',
  'ZCOOL KuaiLe': 'CnKuaiLe',
  'ZCOOL QingKe HuangYou': 'CnQingKe',
  'Zhi Mang Xing': 'CnHand',
};

const BY_FAMILY: Record<string, FontDef> = {};
for (const d of FONT_DEFS) BY_FAMILY[d.family] = d;

/** 族名/语义名 → 定义（v347）。要**真字重**时用它，别写死 fontWeight：
 *  Noto Sans 六档是六个独立 FontFace，对 CnThin 写 900 会被浏览器合成假粗，
 *  六个字重看起来一样（字体段就白渲了）。 */
export function fontDefOf(name?: string): FontDef | undefined {
  const raw = String(name || '').trim().replace(/^["']|["']$/g, '');
  if (!raw) return undefined;
  return BY_FAMILY[FONT_ALIAS[raw] || raw];
}

const SANS_CHAIN = '"Noto Sans CJK SC","WenQuanYi Zen Hei","DejaVu Sans",sans-serif';
const SERIF_CHAIN = '"Noto Serif CJK SC","WenQuanYi Zen Hei","AR PL UMing CN",serif';

/** 纯函数：族名/语义名 → CSS font-family。
 *  未知名字原样落到兜底链（不抛错：老配方里可能有任意字符串，抛错会让整片渲不出来）。 */
/* ── 结构段 → 字体角色 → 族名（v313，统筹 15:13 拍板 A）────────────────────
   字体是视觉决策，该跟 look 皮肤走（和 palette 同层），配方层不用懂字体。
   默认映射：hook→CnBlack / body→CnReg / gold→CnHand / data→EnCompressed。
   look 里可用 fontRoles 覆盖任意一项（不用全写，缺的走默认）。 */
export type FontRole = 'hook' | 'body' | 'gold' | 'data';

export const DEFAULT_FONT_ROLES: Record<FontRole, string> = {
  hook: 'CnBlack',
  /* body 用 CnMed（真 500）而不是 CnReg（真 400）：字幕组件字号大，400 太细、
     900 会被浏览器**合成假粗**（真字体配假字重 = 看着糊）。真字重才是接线的意义。 */
  body: 'CnMed',
  gold: 'CnHand',
  data: 'EnCompressed',
};

/** 角色 → 字重：必须和 FONT_DEFS 里该族的真实字重对齐，否则浏览器合成假粗/假细。 */
export const DEFAULT_FONT_WEIGHTS: Record<FontRole, number> = {
  hook: 900, body: 500, gold: 400, data: 400,
};

export function fontWeightForShot(cfg: any, shot?: any): number {
  const g = (cfg && cfg.global) || {};
  const w = Object.assign({}, DEFAULT_FONT_WEIGHTS, g.fontWeights || {});
  return w[fontRoleOf(shot)] || 500;
}

/** 结构段/镜头 → 字体角色。纯函数，单测锁。 */
export function fontRoleOf(shot?: any): FontRole {
  const k = String((shot && shot.kind) || '');
  const r = String((shot && (shot.role || shot.segRole || shot.segment)) || '');
  const tag = (r + ' ' + k).toLowerCase();
  if (/hook|cover|title|开头|钩子/.test(tag)) return 'hook';
  if (/gold|quote|金句|highlight/.test(tag)) return 'gold';
  if (/stat|chart|data|compare|number|数据/.test(tag)) return 'data';
  return 'body';
}

/** 按 cfg（look 落下来的 global.fontRoles）+ 镜头 → 实际族名 */
export function fontForShot(cfg: any, shot?: any): string {
  const g = (cfg && cfg.global) || {};
  const roles = Object.assign({}, DEFAULT_FONT_ROLES, g.fontRoles || {});
  const role = fontRoleOf(shot);
  return roles[role] || g.fontFamily || DEFAULT_FONT_ROLES.body;
}

const GENERIC_PASS = new Set(['monospace', 'cursive', 'fantasy', 'inherit', 'ui-monospace', 'emoji', 'math', 'fangsong']);

export function fontFamilyOf(name?: string): string {
  const raw = String(name || '').trim();
  if (!raw) return SANS_CHAIN;
  if (raw === 'sans' || raw === 'sans-serif' || raw === 'system-ui') return SANS_CHAIN;
  if (raw === 'serif') return SERIF_CHAIN;
  /* 逗号列表（配方里有 'CnBlack, CnBold, system-ui, sans-serif' 这种写法）：
     逐段解析后拼回去，别整串当未知名字丢掉。 */
  if (raw.includes(',')) {
    const parts = raw.split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    const mapped = parts.map((x) => {
      if (x === 'sans-serif' || x === 'system-ui') return SANS_CHAIN;
      if (x === 'serif') return SERIF_CHAIN;
      if (GENERIC_PASS.has(x)) return x;
      const d = BY_FAMILY[FONT_ALIAS[x] || x];
      return d ? `"${d.family}"` : `"${x}"`;
    });
    return mapped.join(',');
  }
  /* 通用族名原样放行（卡片里有 fontFamily:'monospace'，别被兜底成 sans） */
  if (GENERIC_PASS.has(raw)) return raw;
  const fam = FONT_ALIAS[raw] || raw;
  const def = BY_FAMILY[fam];
  if (!def) return SANS_CHAIN;
  /* 自定义 FontFace 名放在最前，后面接系统兜底链——万一加载失败至少不是豆腐块，
     但失败会被 useFontsReady 记进 __fontErrors，不静默。 */
  return `"${def.family}",${def.cn ? SANS_CHAIN : def.fallback}`;
}

/** 该族是否已进清单（配方校验用） */
export function hasFont(name?: string): boolean {
  const raw = String(name || '').trim();
  if (!raw) return true;
  if (['sans', 'sans-serif', 'system-ui', 'serif'].includes(raw)) return true;
  return !!BY_FAMILY[FONT_ALIAS[raw] || raw];
}

/* ── 加载状态（模块级单例，全片只加载一次） ───────────────────────────────
   ⚠️ 2026-11-12 踩坑记录（两次）：
   1) 第一版把 `window.__fontsLoaded` 写在 continueRender **之后** → 放行即截帧，
      读不到；改到之前。
   2) 改完仍 0/19 —— 真正原因不在写入时机，在**读取时机**：探针组件在 body 里读
      window 变量，而 body 的这次渲染发生在 promise resolve 之前；continueRender
      放行后 Remotion **不会重新渲染**，截的是旧 DOM。所以 body 里读 window 永远是空。
   结论：必须走 React state —— promise resolve → setState → commit → 再 continueRender。
   ──────────────────────────────────────────────────────────────────────── */
type FontSnap = {loaded: boolean; ok: string[]; errors: string[]};

let _snap: FontSnap = {loaded: false, ok: [], errors: []};
let _started = false;
let _handle: number | null = null;
const _subs = new Set<(s: FontSnap) => void>();

function _finish(errors: string[], ok: string[]) {
  if (_snap.loaded) return;
  _snap = {loaded: true, ok, errors};
  (window as any).__fontsLoaded = ok.slice();
  (window as any).__fontErrors = errors.slice();
  if (errors.length) console.error('[fonts] 加载失败 ' + errors.length + ' 族：' + errors.join(', '));
  _subs.forEach((f) => f(_snap));
}

function _kickoff() {
  if (_started) return;
  _started = true;
  const ok: string[] = [];
  const errors: string[] = [];
  Promise.all(FONT_DEFS.map((fd) => {
    try {
      const url = staticFile(fd.path);
      const ff = new (window as any).FontFace(fd.family, `url(${url})`, {weight: fd.weight});
      return ff.load()
        .then((f: any) => { (document as any).fonts.add(f); ok.push(fd.family); })
        .catch((e: any) => { errors.push(fd.family + '(' + String((e && e.message) || e).slice(0, 40) + ')'); });
    } catch (e: any) {
      errors.push(fd.family + '(throw)');
      return Promise.resolve();
    }
  })).then(() => _finish(errors, ok)).catch(() => _finish(errors.concat(['promise-reject']), ok));
  /* 超时兜底：字体文件大（Noto 每档 ~16MB，19 族合计 ~200MB 读盘），给 60s。 */
  setTimeout(() => { if (!_snap.loaded) _finish(errors.concat(['timeout(60s)']), ok); }, 60000);
}

/** 等所有字体加载完再渲，并把加载结果以 state 形式返回（探针据此判定）。
 *  失败**记账**（state.errors + window.__fontErrors + console.error），不静默
 *  ——字体静默 fallback 就是「配了字体出来是默认字体」。 */
export function useFontsReady(): FontSnap {
  /* delayRender 在 body 同步建，保证在任何渲染工作之前就挂上闸 */
  if (_handle === null && !_snap.loaded) _handle = delayRender('Loading fonts (v313)');
  const [snap, setSnap] = React.useState<FontSnap>(_snap);
  React.useEffect(() => {
    if (_snap.loaded) { setSnap(_snap); return; }
    _subs.add(setSnap);
    _kickoff();
    return () => { _subs.delete(setSnap); };
  }, []);
  /* 放行时机：React 已把 loaded=true **提交到 DOM 之后**（useEffect 在 commit 后跑），
     这时再 continueRender，截到的帧才是加载后的真实状态。 */
  React.useEffect(() => {
    if (snap.loaded && _handle !== null) { continueRender(_handle); _handle = null; }
  }, [snap]);
  return snap;
}

/** 诊断用：返回已注册的族（渲染后或在探针组件里读） */
export function registeredFamilies(): string[] {
  return _snap.ok.slice();
}
