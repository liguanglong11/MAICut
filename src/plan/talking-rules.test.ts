import { describe, expect, it } from 'vitest';
import { planTalkingShots } from './talking-rules.js';

function docWith(texts: string[]) {
  const doc: any = {
    version: '1.0', source: { type: 'video' },
    project: { aspect: '9:16', width: 1080, height: 1920, fps: 30, background: '#000', colorSpace: 'bt709' },
    tracks: [{ id: 't_video', type: 'video', z: 0, hidden: false, muted: false }],
    assets: {}, items: [], meta: { title: 'test' },
  };
  texts.forEach((text, i) => {
    const from = i * 90;
    doc.items.push({ id: `s${i + 1}`, type: 'composite', track: 't_video', from, durationInFrames: 90, kind: 'talking', params: { src: 'assets/upload/a.mp4', startFromSec: from / 30 } });
    doc.items.push({ id: `cap${i + 1}`, type: 'caption', track: 't_sub', from, durationInFrames: 90, cues: [{ from: 0, to: 3, text }] });
  });
  return doc;
}

describe('planTalkingShots', () => {
  it('序数/枚举/时间/数字/主题/案例分别落镜型', () => {
    const texts = [
      '第一，先定结构。第二，再换素材。第三，最后调色。',
      '三个要点：结构、素材、节奏。',
      '过去靠运气，现在靠结构，未来靠系统。',
      '他们可能是35岁、40岁被迫失业的中年群体。',
      '重点讲文旅行业。',
      '比如00后，他们平时经常刷自媒体。',
    ];
    const { doc, changes } = planTalkingShots(docWith(texts));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    expect(shots.map((s: any) => s.kind)).toEqual(['slide', 'reveal', 'timeline', 'stat', 'title', 'talking']);
    expect(shots[5].card?.layout).toBe('overlay_tag');
    expect(changes.map((c) => c.kind)).toEqual(['slide', 'reveal', 'timeline', 'stat', 'title', 'overlay_tag']);
    // 切到整镜卡型的镜头不再保留 caption；talking 叠卡保留
    expect(doc.items.filter((i: any) => i.type === 'caption').length).toBe(1);
  });

  it('跨句“第 N 点”归并成一张 slide，其余点不再叠卡', () => {
    const { doc, changes } = planTalkingShots(docWith([
      '第一个就是我们免费送的门店设计。',
      '第二个就是我们的流量赋能。',
    ]));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    expect(shots[0].kind).toBe('slide');
    expect(shots[0].params.items.map((x: any) => x.title)).toEqual(['就是我们免费送的门店设计', '就是我们的流量赋能']);
    expect(shots[1].kind).toBe('talking');
    expect(shots[1].card).toBeUndefined();
    expect(changes).toHaveLength(1);
  });

  it('乱序“第二个/第一个”归并时，不把已汇总镜重新加回叠卡', () => {
    const { doc, changes } = planTalkingShots(docWith([
      '第二个就是我们的流量赋能。',
      '第一个就是我们免费送的门店设计。',
    ]));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    expect(shots[0].kind).toBe('slide');
    expect(shots[1].card).toBeUndefined();
    expect(changes).toHaveLength(1);
  });
});
