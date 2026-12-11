import { describe, expect, it } from 'vitest';
import { batchIsTerminal, batchSummary } from './archive.js';

const mk = (items: any[]) => ({ id: 'b', createdAt: '', total: 1, items }) as any;
describe('batch 汇总', () => {
  it('统计完成/失败/缺产物', () => {
    const s = batchSummary(mk([{ status: 'done', output: '/x.mp4' }, { status: 'failed' }, { status: 'done' }]));
    expect(s).toMatchObject({ total: 3, done: 2, failed: 1, missingOutput: 1 });
    expect(s.groups.default.total).toBe(3);
  });
  it('终态判断', () => {
    expect(batchIsTerminal(mk([{ status: 'done' }, { status: 'failed' }]))).toBe(true);
    expect(batchIsTerminal(mk([{ status: 'queued' }]))).toBe(false);
  });
});
