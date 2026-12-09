import { describe, expect, it } from 'vitest';
import { retimeFps } from './retime.js';
describe('retimeFps', () => {
  it('59.808 → 30fps 帧数减半，秒级字段不变', () => {
    const d: any = { project: { fps: 59.808 }, items: [{ from: 0, durationInFrames: 598, transitionIn: { type: 'fade', dur: 0.35 } }, { from: 598, durationInFrames: 598 }] };
    const r: any = retimeFps(d, 30);
    expect(r.project.fps).toBe(30);
    expect(r.items[0].durationInFrames).toBe(300);
    expect(r.items[1].from).toBe(300);
    expect(r.items[0].transitionIn.dur).toBe(0.35);
  });
});
