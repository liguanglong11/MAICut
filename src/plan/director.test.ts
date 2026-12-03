import { describe, expect, it } from 'vitest';
import { detectRole, pickNumber } from './roles.js';
import { planDocument } from './director.js';
import { splitSentences } from '../ingest/sentences.js';
import { validateDocument } from '../schema/document.js';
import type { Sentence } from '../ingest/types.js';

const sent = (text: string, from: number, to: number): Sentence => ({
  text,
  from,
  to,
  words: [{ w: text, from, to }],
});

const six: Sentence[] = [
  sent('你可能一直算错了成本。', 0, 2.2),
  sent('第一，先看成本结构。', 2.2, 4.2),
  sent('房租占了总成本的百分之六十。', 4.2, 7.4),
  sent('不是房租贵，而是选址错了。', 7.4, 10.0),
  sent('接下来看执行路径。', 10.0, 11.6),
  sent('想要清单的在评论区打一。', 11.6, 14.0),
];

describe('角色判定', () => {
  it('前两句 → hook', () => {
    expect(detectRole('随便一句', 0).role).toBe('hook');
    expect(detectRole('随便一句', 1).role).toBe('hook');
  });
  it('过渡词 → transition（优先级高于 hook）', () => {
    expect(detectRole('接下来我们看第二部分', 0).role).toBe('transition');
  });
  it('对比句 → contrast', () => {
    expect(detectRole('不是价格问题，而是服务问题', 5).role).toBe('contrast');
  });
  it('数字+单位 → evidence', () => {
    expect(detectRole('增长了三倍', 5).role).toBe('evidence');
  });
  it('行动号召 → cta', () => {
    expect(detectRole('想要的关注一下', 9).role).toBe('cta');
  });
  it('抽数字：百分号与中文数字', () => {
    expect(pickNumber('涨了百分之六十')).toEqual({ value: '六十', suffix: '%' });
    expect(pickNumber('一共 28 万')).toEqual({ value: '28', suffix: '万' });
  });
});

describe('规则排镜', () => {
  it('六句 → 六镜，角色/镜型符合预期', () => {
    const { doc, decisions } = planDocument(six, { fps: 30 });
    expect(decisions.map((d) => d.role)).toEqual(['hook', 'point', 'evidence', 'contrast', 'transition', 'cta']);
    expect(decisions.map((d) => d.kind)).toEqual(['bigword', 'bigword', 'stat', 'compare', 'title', 'bigword']);
    expect(() => validateDocument(doc)).not.toThrow();
  });

  it('时间轴按句长、首尾相接', () => {
    const { doc } = planDocument(six, { fps: 30 });
    const video = (doc.items as any[]).filter((i) => i.track === 't_video');
    expect(video[0].from).toBe(0);
    for (let i = 1; i < video.length; i++) {
      expect(video[i].from).toBe(video[i - 1].from + video[i - 1].durationInFrames);
    }
    expect(video.reduce((a, v) => a + v.durationInFrames, 0)).toBe(Math.round(14 * 30));
  });

  it('只有 evidence 上数据卡，且 value/suffix 正确', () => {
    const { doc } = planDocument(six, { fps: 30 });
    const stats = (doc.items as any[]).filter((i) => i.kind === 'stat');
    expect(stats).toHaveLength(1);
    expect(stats[0].params.value).toBe('60');
    expect(stats[0].params.suffix).toBe('%');
  });

  it('对比句拆成两行，第二行用 accent', () => {
    const { doc } = planDocument(six, { fps: 30 });
    const contrast = (doc.items as any[]).find((i) => i.reason?.startsWith('contrast'));
    expect(contrast.kind).toBe('compare');
    expect(contrast.params.left.text).toBe('不是房租贵');
    expect(contrast.params.right.text).toBe('选址错了');
  });

  it('同输入两次 → 完全一致的 JSON（确定性）', () => {
    const a = planDocument(six).doc;
    const b = planDocument(six).doc;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('每镜都有 reason（可审计）', () => {
    const { doc } = planDocument(six);
    for (const it of (doc.items as any[]).filter((i) => i.type === 'composite')) {
      expect(it.reason).toBeTruthy();
    }
  });

  it('空句子报错', () => {
    expect(() => planDocument([])).toThrow(/没有句子/);
  });
});

describe('按形态选镜型', () => {
  const one = (text: string) => [{ text, from: 0, to: 3, words: [{ w: text, from: 0, to: 3 }] }] as any[];

  it('两个数字 → chart', () => {
    const { decisions } = planDocument(one('房租占60%，人工30%'));
    expect(decisions[0].kind).toBe('chart');
  });

  it('步骤句 → timeline', () => {
    const { decisions } = planDocument(one('第一步算清成本，第二步定路径'));
    expect(decisions[0].kind).toBe('timeline');
  });

  it('序数枚举 → slide', () => {
    const { decisions } = planDocument(one('第一算成本，第二定路径，第三做复盘'));
    expect(decisions[0].kind).toBe('slide');
  });

  it('公式句 → formula', () => {
    const { decisions } = planDocument(one('总成本 = 房租 + 人工'));
    expect(decisions[0].kind).toBe('formula');
  });
});
