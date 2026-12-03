import { describe, expect, it } from 'vitest';
import { detectShape, parseItems, parseNumbers, planByShape } from './shape.js';

describe('句子形态识别', () => {
  it('两个数字 → numbers', () => {
    expect(detectShape('房租占60%，人工30%，耗材10%')).toBe('numbers');
  });

  it('一个数字 → stat', () => {
    expect(detectShape('回本周期是8个月')).toBe('stat');
  });

  it('不是…而是… → compare', () => {
    expect(detectShape('不是房租贵而是选址错了')).toBe('compare');
  });

  it('含等号 → formula', () => {
    expect(detectShape('总成本 = 房租 + 人工')).toBe('formula');
  });

  it('步骤词 → timeline', () => {
    expect(detectShape('第一步算清成本，第二步定路径，第三步复盘')).toBe('timeline');
  });

  it('序数枚举 → slide', () => {
    expect(detectShape('第一算成本，第二定路径，第三做复盘')).toBe('slide');
  });

  it('普通句子 → text', () => {
    expect(detectShape('大家好今天讲三个要点')).toBe('text');
  });
});

describe('数字与条目抽取', () => {
  it('抽取标签/数值/单位', () => {
    const nums = parseNumbers('房租占60%，人工30%，耗材10%');
    expect(nums).toHaveLength(3);
    expect(nums[0]).toMatchObject({ label: '房租', value: 60, unit: '%' });
  });

  it('中文数字也能抽', () => {
    const nums = parseNumbers('房租占了百分之六十');
    expect(nums[0].value).toBe(60);
  });

  it('序数条目去掉前缀', () => {
    expect(parseItems('第一算成本，第二定路径')).toEqual(['算成本', '定路径']);
  });
});

describe('形态 → 镜型', () => {
  it('numbers → chart（带 series）', () => {
    const p = planByShape('房租占60%，人工30%', '成本结构');
    expect(p?.kind).toBe('chart');
    expect((p!.params as any).series).toHaveLength(2);
  });

  it('steps → timeline', () => {
    const p = planByShape('第一步算清成本，第二步定路径', '计划');
    expect(p?.kind).toBe('timeline');
  });

  it('formula → formula（不叠字幕）', () => {
    const p = planByShape('总成本 = 房租 + 人工', '公式');
    expect(p?.kind).toBe('formula');
    expect(p?.hideCaption).toBe(true);
  });

  it('text → null（交给角色默认）', () => {
    expect(planByShape('大家好今天讲三个要点', '要点')).toBeNull();
  });
});
