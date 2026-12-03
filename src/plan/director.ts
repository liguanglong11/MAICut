import { createHash } from 'node:crypto';
import type { DocumentT } from '../schema/document.js';
import { relativeWords } from '../ingest/sentences.js';
import type { Sentence } from '../ingest/types.js';
import { detectRole, pickNumber, type Role } from './roles.js';
import { condense } from './copy.js';
import { checkDocument, type GateResult } from '../compliance/gate.js';
import { stripFillers } from '../text/fillers.js';

/** 角色 → 镜型（P1 只实现 3 种；其余 15 种后续按需迁入） */
export const ROLE_TO_KIND: Record<Role, string> = {
  hook: 'bigword',
  point: 'bigword',
  evidence: 'stat',
  contrast: 'compare',
  transition: 'title',
  cta: 'bigword',
};

const stripPunct = (s: string) => s.replace(/[。！？；，、,.!?;：:]+$/g, '').trim();

export type PlanOptions = {
  fps?: number;
  width?: number;
  height?: number;
  aspect?: '9:16' | '16:9' | '1:1' | '4:5';
  /** 对比句拆两行时的分隔符，默认「而是」 */
  contrastSplit?: string;
  /** 字幕层去气口（默认开，不动时间轴） */
  stripFillers?: boolean;
  /** 生成时做合规体检（默认开） */
  compliance?: boolean;
};

export type PlanResult = {
  doc: DocumentT;
  decisions: Array<{ id: string; role: Role; kind: string; reason: string }>;
  /** 合规体检（blocked=true 时渲染闸门会拦） */
  compliance?: GateResult;
};

/**
 * 句子 → document（规则排镜，确定性）。
 *
 * 约束：
 *   - 时间轴时长 = 句长（与音频对齐，不做压缩）
 *   - 一镜一卡：只有 evidence 上数据卡；其余默认不上卡（避免卡片抄字幕）
 *   - 每镜写 reason，便于审计
 */
export function planDocument(sentences: Sentence[], opts: PlanOptions = {}): PlanResult {
  if (!sentences.length) throw new Error('没有句子可排');
  const fps = opts.fps ?? 30;
  const width = opts.width ?? 1080;
  const height = opts.height ?? 1920;
  const aspect = opts.aspect ?? (height > width ? '9:16' : '16:9');
  const splitWord = opts.contrastSplit ?? '而是';

  const items: any[] = [];
  const decisions: PlanResult['decisions'] = [];
  let cursor = 0;

  sentences.forEach((s, i) => {
    // 字幕层去气口：只改显示文本，from/to 仍用原句（时间轴不变）
    const capWords = opts.stripFillers === false ? s.words : stripFillers(s.words).words;
    const capText = capWords.length ? capWords.map((w) => w.w).join('') : s.text;
    const { role, reason } = detectRole(capText, i);
    const isCompare = role === 'contrast' && capText.includes(splitWord);
    const kind = isCompare ? 'compare' : ROLE_TO_KIND[role];
    const durFrames = Math.max(1, Math.round((s.to - s.from) * fps));
    const id = `s${i + 1}`;
    const text = stripPunct(capText);

    let params: Record<string, unknown>;
    let hideCaption = false;
    let copyReason = '';

    switch (kind) {
      case 'stat': {
        const num = pickNumber(s.text);
        const c = condense(text);
        copyReason = c.reason;
        params = {
          title: c.short,
          value: num?.value ?? '',
          suffix: num?.suffix ?? '',
          format: 'number',
        };
        break;
      }
      case 'title': {
        const c = condense(text);
        copyReason = c.reason;
        params = { kicker: '章节', title: c.short };
        break;
      }
      default: {
        // bigword：对比句拆两行，且不叠字幕（两行已经覆盖整句）
        if (isCompare) {
          const [a, b] = capText.split(splitWord);
          params = {
            left: { label: '不是', text: stripPunct(a) },
            right: { label: splitWord, text: stripPunct(b) },
            vs: 'VS',
          };
          hideCaption = true;
          copyReason = '对比句拆左右';
        } else {
          const c = condense(text);
          copyReason = c.reason;
          params = { lines: [{ text: c.short }] };
        }
      }
    }

    items.push({
      id,
      type: 'composite',
      track: 't_video',
      from: cursor,
      durationInFrames: durFrames,
      kind,
      params,
      reason: `${role}：${reason}；卡文：${copyReason}`,
    });

    // 字幕：带卡的镜也保留字幕（卡片是提炼后的标签，不重复整句）；
    // 唯一的例外是对比句——两行大字已覆盖整句，再叠字幕就是重复。
    if (!hideCaption) {
      items.push({
        id: `c${i + 1}`,
        type: 'caption',
        track: 't_sub',
        from: cursor,
        durationInFrames: durFrames,
        cues: [{ from: 0, to: +Math.max(0.001, s.to - s.from).toFixed(3), text: capText, words: relativeWords({ ...s, words: capWords, text: capText }) }],
      });
    }

    decisions.push({ id, role, kind, reason: hideCaption ? `${reason}（不叠字幕）` : reason });
    cursor += durFrames;
  });

  const src = createHash('sha1').update(JSON.stringify(sentences)).digest('hex').slice(0, 16);

  const doc: DocumentT = {
    version: '1.0',
    source: { type: 'script', refId: `plan_${src}` },
    project: { aspect, width, height, fps, background: '#000000', colorSpace: 'bt709' },
    tracks: [
      { id: 't_video', type: 'video', z: 10, hidden: false, muted: false },
      { id: 't_sub', type: 'caption', z: 40, hidden: false, muted: false },
    ],
    assets: {},
    items: items as any,
  } as DocumentT;

  const compliance = opts.compliance === false ? undefined : checkDocument(doc);
  return { doc, decisions, compliance };
}
