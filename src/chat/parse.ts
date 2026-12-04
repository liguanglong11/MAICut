/**
 * P6 自然语言 → 受控意图。
 *
 * 两段式：
 *   1. 规则解析：常见中文指令（第 N 镜/句、删/切/改镜型/字幕/转场…）直接命中，确定、零成本。
 *   2. LLM 兜底：规则没命中或更像自然语言时，让 qwen 只输出 Intent JSON；低置信度反问。
 */
import type { DocumentT } from '../schema/document.js';
import { Intent, INTENT_CATALOG, type IntentT } from './intents.js';
import { llmIntent } from './llm.js';

const KNOWN_KINDS: Record<string, string> = {
  标题: 'title', 大字: 'bigword', 大字报: 'bigword', 文字卡: 'bigword', 卡文: 'bigword',
  数据卡: 'datacard', 图表: 'chart', 柱状图: 'chart', 折线图: 'chart', 对比: 'compare',
  时间线: 'timeline', 步骤: 'slide', 清单: 'slide', 公式: 'formula',
  动效: 'kinetic', 动态字: 'kinetic', 新闻: 'bignews', 快讯: 'bignews',
  口播: 'talking', 画中画: 'pip', 'b-roll': 'broll', broll: 'broll', 素材: 'broll',
};

const KNOWN_TRANSITIONS: Record<string, string> = {
  淡入: 'fade', 叠化: 'fade', 淡出: 'fade',
  左滑: 'slideLeft', 右滑: 'slideRight', 上滑: 'slideUp', 下滑: 'slideDown',
  左擦: 'wipeLeft', 右擦: 'wipeRight', 上擦: 'wipeUp', 下擦: 'wipeDown',
  翻转: 'flip', 时钟: 'clockWipe', 圆形: 'circleWipe', 缩放: 'zoomIn', 放大: 'zoomIn', 缩小: 'zoomOut',
  故障: 'glitch', 像素: 'pixelize',
};

const CN: Record<string, number> = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

export function cnNumber(s: string): number | null {
  const t = String(s ?? '').trim();
  if (/^\d+$/.test(t)) return Number(t);
  if (!t) return null;
  if (t === '十') return 10;
  if (t === '百') return 100;
  const m = t.match(/^([一二两三四五六七八九])?十([一二三四五六七八九])?$/);
  if (m) return (m[1] ? CN[m[1]] : 1) * 10 + (m[2] ? CN[m[2]] : 0);
  if (t.length === 1 && CN[t] != null) return CN[t];
  // 二十三 / 一百零五（够 1–999）
  let total = 0;
  let section = 0;
  let seen = false;
  for (const ch of t) {
    if (CN[ch] != null) { section = CN[ch]; seen = true; }
    else if (ch === '十') { total += (section || 1) * 10; section = 0; seen = true; }
    else if (ch === '百') { total += (section || 1) * 100; section = 0; seen = true; }
    else return null;
  }
  return seen ? total + section : null;
}

const shotsOf = (doc: DocumentT) => (doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);

function shotIndex(text: string, doc: DocumentT, currentShotId?: string): number | null {
  const shots = shotsOf(doc);
  const m = text.match(/第\s*([0-9零一二两三四五六七八九十百]+)\s*(?:个)?\s*(?:镜头|镜|句|条|段)/);
  if (m) return cnNumber(m[1]);
  if (/倒数第\s*([0-9零一二两三四五六七八九十百]+)/.test(text)) {
    const n = cnNumber((text.match(/倒数第\s*([0-9零一二两三四五六七八九十百]+)/) ?? [])[1] ?? '');
    return n ? shots.length - n + 1 : null;
  }
  if (/当前|这个|这镜|这一镜|选中/.test(text) && currentShotId) {
    const idx = shots.findIndex((s) => s.id === currentShotId);
    return idx >= 0 ? idx + 1 : null;
  }
  if (/最后(?:一)?(?:镜|句)|末尾/.test(text)) return shots.length;
  if (/第一(?:镜|句)|开头/.test(text)) return 1;
  return null;
}

const seconds = (text: string): number | null => {
  const m = text.match(/(\d+(?:\.\d+)?)\s*秒/);
  return m ? Number(m[1]) : null;
};

const quoted = (text: string): string | null => {
  const m = text.match(/[「“"']([^」”"']+)[」”"']/);
  if (m) return m[1].trim();
  const m2 = text.match(/(?:改成|改为|换成|写成|写成)\s*[：:]?\s*(.+)$/);
  return m2 ? m2[1].replace(/^[「“"']|[」”"']$/g, '').trim() : null;
};

const onOff = (text: string): boolean | null => {
  if (/关闭|关掉|不要|去掉|取消|禁用|关(?:闭)?/.test(text)) return false;
  if (/打开|开启|启用|开(?:启)?|加上/.test(text)) return true;
  return null;
};

function kindOf(text: string): string | null {
  const keys = Object.keys(KNOWN_KINDS).sort((a, b) => b.length - a.length);
  for (const k of keys) if (text.includes(k)) return KNOWN_KINDS[k];
  return null;
}

function transitionOf(text: string): string | null {
  if (/取消|去掉|不要|移除/.test(text) && /转场/.test(text)) return 'none';
  const keys = Object.keys(KNOWN_TRANSITIONS).sort((a, b) => b.length - a.length);
  for (const k of keys) if (text.includes(k)) return KNOWN_TRANSITIONS[k];
  if (/转场/.test(text) && /默认|淡入|叠化/.test(text)) return 'fade';
  return null;
}

/** 规则解析：命中返回 Intent，未命中返回 null（交给 LLM/反问） */
export function parseRule(text: string, doc: DocumentT, opts: { currentShotId?: string } = {}): IntentT | null {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const shot = shotIndex(t, doc, opts.currentShotId);
  const shots = shotsOf(doc);
  const sec = seconds(t);
  const q = quoted(t);

  const make = (x: any): IntentT | null => {
    const r = Intent.safeParse(x);
    return r.success ? r.data : null;
  };

  // 1) 撤销 / 出片
  if (/^(撤销|回退|上一步|撤回)/.test(t)) return make({ action: 'undo' });
  if (/(出片|导出成片|导出视频|开始渲染|渲染成片)/.test(t)) return make({ action: 'render' });

  // 2) 配乐 / 转场音（先于“加音效”类）
  if (/(背景音乐|配乐|bgm|音乐)/i.test(t) && /(加|添加|配|来点|换|放)/.test(t)) {
    return make({ action: 'add_bgm' });
  }
  if (/(转场音|切点音效|whoosh)/i.test(t) && /(加|添加|来点)/.test(t)) {
    return make({ action: 'add_transition_sfx' });
  }

  // 3) 片头 / 片尾
  if (/(片头|片尾)/.test(t) && /(加|添加|插入|来一个|来段)/.test(t)) {
    return make({ action: 'add_template', position: /片尾/.test(t) ? 'tail' : 'head', ...(q ? { title: q } : {}) });
  }

  // 4) 字幕/全局批量（先于单句/镜型）
  if (/(全片|全部|所有|批量)/.test(t) && /双语/.test(t)) {
    const mode = /关闭|关掉|不要|去掉|全关/.test(t) ? 'none' : /仅标题|标题句/.test(t) ? 'titles' : /首句/.test(t) ? 'first' : 'all';
    return make({ action: 'set_bilingual_batch', mode });
  }
  if (/双语/.test(t) && /(仅标题|标题句)/.test(t)) return make({ action: 'set_bilingual_batch', mode: 'titles' });
  if (/双语/.test(t) && /(首句)/.test(t)) return make({ action: 'set_bilingual_batch', mode: 'first' });

  if (/(标题句|标题镜).*(高亮|样式)|按句样式/.test(t)) {
    return make({ action: 'apply_sentence_styles', preset: /取消|重置|恢复/.test(t) ? 'reset' : 'title-accent' });
  }
  if (/(数字.*高亮|高亮.*数字)/.test(t)) {
    return make({ action: 'apply_highlights', mode: /取消|关闭|去掉|重置/.test(t) ? 'reset' : 'numbers' });
  }
  if (/高亮/.test(t) && /取消|关闭|去掉|重置/.test(t)) return make({ action: 'apply_highlights', mode: 'reset' });
  if (/卡拉\s*ok/i.test(t)) {
    const on = onOff(t);
    if (on != null) return make({ action: 'toggle_karaoke', on });
  }
  if (/(j-?cut|旁白提前)/i.test(t)) return make({ action: 'apply_jcut', sec: sec ?? 0.3 });

  if (/(字幕|字幕条).*(淡入|动画|弹出|上滑|下滑|缩放)|字幕淡入/.test(t)) {
    const inAnim = /上滑/.test(t) ? 'slideUp' : /下滑/.test(t) ? 'slideDown' : /弹出|缩放/.test(t) ? 'pop' : 'fade';
    return make({ action: 'apply_caption_animation', inAnim, outAnim: 'fade' });
  }

  // 5) 转场
  if (/转场/.test(t)) {
    const type = transitionOf(t);
    if (type && shot) return make({ action: 'set_transition', shot, type, ...(sec != null ? { dur: sec } : {}) });
  }

  // 6) 删除整段（范围）
  const range = t.match(/第\s*([0-9零一二两三四五六七八九十百]+)\s*(?:到|至|-|~|—)\s*第?\s*([0-9零一二两三四五六七八九十百]+)\s*(?:镜|句|条)/);
  if (range && /(删除|删掉|去掉|移除)/.test(t)) {
    const a = cnNumber(range[1]);
    const b = cnNumber(range[2]);
    if (a && b) return make({ action: 'delete_shots', from: Math.min(a, b), to: Math.max(a, b) });
  }

  // 7) 删词 / 删句 / 删镜
  if (/(删除|删掉|去掉|移除)/.test(t) && /词/.test(t) && shot) {
    const wm = t.match(/第\s*([0-9零一二两三四五六七八九十百]+)\s*个?词/);
    const word = wm ? cnNumber(wm[1]) : null;
    if (word) return make({ action: 'delete_word', shot, word });
  }
  if (/(删除|删掉|去掉|移除)/.test(t) && /(句|句子)/.test(t) && shot) {
    return make({ action: 'delete_sentence', shot });
  }
  if (/(删除|删掉|去掉|移除)/.test(t) && /(镜|镜头)/.test(t) && shot) {
    return make({ action: 'delete_shot', shot });
  }

  // 8) 移动 / 复制 / 切开
  if (/(移到|挪到|排到|放到|调到)/.test(t) && shot) {
    if (/最前|开头|第一/.test(t)) return make({ action: 'move_shot', shot, to: 1 });
    if (/最后|末尾/.test(t)) return make({ action: 'move_shot', shot, to: shots.length });
    const m = t.match(/(?:移到|挪到|排到|放到|调到)\s*第?\s*([0-9零一二两三四五六七八九十百]+)\s*(?:位|个|镜)?/);
    const to = m ? cnNumber(m[1]) : null;
    if (to) return make({ action: 'move_shot', shot, to });
  }
  if (/(复制|拷贝)/.test(t) && shot) return make({ action: 'duplicate_shot', shot });
  if (/(切开|切一刀|切分|分割)/.test(t) && shot) {
    const target = shots[shot - 1];
    const atSec = sec ?? (target ? +(target.durationInFrames / doc.project.fps / 2).toFixed(2) : null);
    if (atSec != null) return make({ action: 'split_shot', shot, atSec });
  }

  // 9) 改镜型（先于“改字幕”，因为“改成标题”是镜型）
  if (/(改成|换成|变成|改为|设为|转成)/.test(t)) {
    const kind = kindOf(t);
    if (kind && shot) return make({ action: 'set_kind', shot, kind });
  }

  // 10) 改字幕文本
  if (/(字幕|台词|文案|文字)/.test(t) && /(改成|改为|换成|写成)/.test(t) && shot) {
    if (q) return make({ action: 'set_caption_text', shot, text: q });
  }
  if (/(改成|改为|换成|写成)/.test(t) && shot && q && !/(镜型|标题|大字)/.test(t)) {
    return make({ action: 'set_caption_text', shot, text: q });
  }

  // 11) 单句双语（先于批量已处理）
  if (/双语/.test(t) && shot) {
    const on = onOff(t);
    if (on != null) return make({ action: 'toggle_bilingual', shot, on });
  }

  return null;
}

export type ChatParse =
  | { kind: 'intent'; intent: IntentT; confidence: number; source: 'rule' | 'llm' }
  | { kind: 'clarify'; question: string };

/** 对话解析：规则优先，LLM 兜底，失败反问 */
export async function parseChatMessage(
  text: string,
  doc: DocumentT,
  opts: { currentShotId?: string; llm?: boolean; timeoutMs?: number } = {},
): Promise<ChatParse> {
  const rule = parseRule(text, doc, { currentShotId: opts.currentShotId });
  if (rule) return { kind: 'intent', intent: rule, confidence: 1, source: 'rule' };

  if (opts.llm === false) {
    return { kind: 'clarify', question: '没听懂这条指令。可以试试「删除第 2 镜」「第 1 镜改成标题」「全片开双语」「撤销」。' };
  }
  try {
    const r = await llmIntent(text, doc, { timeoutMs: opts.timeoutMs });
    if (r.confidence < 0.55) {
      return { kind: 'clarify', question: r.intent.action === 'clarify' ? r.intent.question : '不太确定你的意思，能说得更具体一点吗？' };
    }
    return { kind: 'intent', intent: r.intent, confidence: r.confidence, source: 'llm' };
  } catch {
    return { kind: 'clarify', question: `没听懂这条指令。可用动作有：${INTENT_CATALOG.slice(0, 8).map((x) => x.desc).join('；')}…` };
  }
}
