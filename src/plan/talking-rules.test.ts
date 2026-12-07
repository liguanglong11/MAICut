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
    expect(doc.items.filter((i: any) => i.type === 'caption').length).toBe(1);
  });

  it('跨句“第 N 点”两句归并成一张 slide', () => {
    const { doc, changes } = planTalkingShots(docWith([
      '第一个就是我们免费送的门店设计。',
      '第二个就是我们的流量赋能。',
    ]));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    expect(shots[0].kind).toBe('slide');
    expect(shots[0].params.items.map((x: any) => x.title)).toEqual(['我们免费送的门店设计', '我们的流量赋能']);
    expect(shots[1].kind).toBe('talking');
    expect(shots[1].card).toBeUndefined();
    expect(changes).toHaveLength(1);
  });

  it('3 个以上“第 N 点”归并成 reveal', () => {
    const { doc } = planTalkingShots(docWith([
      '第二个就是北方气候。',
      '第三个就是商场对立。',
      '第四个就是商业配套少。',
    ]));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    expect(shots[0].kind).toBe('reveal');
    expect(shots[0].params.items).toHaveLength(3);
  });

  it('半年/半年这类时间长度句落 timeline', () => {
    const { doc } = planTalkingShots(docWith([
      '然后休半年，挣半年的钱，这个情况很不好。',
    ]));
    const shot = doc.items.find((i: any) => i.type === 'composite');
    expect(shot.kind).toBe('timeline');
  });

  it('跨句多指标归并为 datacard', () => {
    const { doc } = planTalkingShots(docWith([
      '园区有2400平的创业空间。',
      '我们投500万造这个场景。',
    ]));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    expect(shots[0].kind).toBe('datacard');
    expect(shots[0].params.items).toHaveLength(2);
    expect(shots[0].params.items.map((x: any) => x.label)).toEqual(['空间', '投入']);
  });

  it('增长/占比语义的多数值归并为 chart', () => {
    const { doc } = planTalkingShots(docWith([
      '去年增长10%，今年增长20%，明年增长30%。',
    ]));
    const shot = doc.items.find((i: any) => i.type === 'composite');
    expect(shot.kind).toBe('chart');
    expect(shot.params.series).toHaveLength(3);
  });

  it('指标组从真正的簇开始，不被前段单个数字带偏', () => {
    const texts = ['他们可能是35岁、40岁。'];
    for (let i = 0; i < 20; i++) texts.push('中间过渡一句。');
    texts.push('园区有2400平空间。');
    texts.push('我们投500万造场景。');
    const { doc } = planTalkingShots(docWith(texts));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    expect(shots[texts.length - 2].kind).toBe('datacard');
    expect(shots[texts.length - 1].kind).toBe('talking');
  });

  it('要点组附近出现“维度”时生成 diagram', () => {
    const { doc } = planTalkingShots(docWith([
      '第二个就是气候。',
      '第三个就是商场对立。',
      '第四个就是配套少。',
      '这个赋能总共四个维度来体现。',
    ]));
    const shot = doc.items.find((i: any) => i.type === 'composite' && i.kind === 'diagram');
    expect(shot).toBeTruthy();
    expect(shot.params.nodes).toHaveLength(3);
  });

  it('以维度句为锚点反查邻近要点生成 diagram', () => {
    const { doc } = planTalkingShots(docWith([
      '第一个就是门店设计。',
      '第二个就是流量赋能。',
      '这个赋能总共四个维度来体现。',
      '第三个就是电商体系。',
    ]));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    const diag = shots.find((x: any) => x.kind === 'diagram');
    expect(diag).toBeTruthy();
    expect(diag.params.nodes).toHaveLength(3);
  });

  it('强钩子短句落 kinetic，新闻句落 bignews', () => {
    const { doc } = planTalkingShots(docWith([
      '一定要做自己的品牌。',
      '最新消息，项目正式启动。',
    ]));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    expect(shots[0].kind).toBe('kinetic');
    expect(shots[1].kind).toBe('bignews');
  });

  it('公式/字体/波形/节奏句分别落对应镜型', () => {
    const { doc } = planTalkingShots(docWith([
      '这个公式等于流量乘以转化。',
      '字体和字号要统一。',
      '声音波形要稳。',
      '这段节奏要快一点。',
    ]));
    expect(doc.items.filter((i: any) => i.type === 'composite').map((x: any) => x.kind)).toEqual(['formula', 'fontspec', 'wavespec', 'rhythm']);
  });

  it('slide 组会丢弃“个呃/个”碎片，清洗后不足两条不转换', () => {
    const { doc } = planTalkingShots(docWith([
      '第一个就是门店设计。',
      '第二个就是呃个然后。',
      '第三个就是我们流量赋能。',
    ]));
    const shots = doc.items.filter((i: any) => i.type === 'composite');
    const slide = shots.find((x: any) => x.kind === 'slide' || x.kind === 'reveal');
    expect(slide?.params?.items?.every((x: any) => String(x.title ?? x).length >= 3)).toBe(true);
  });

  it('长 overlay 句降级为 overlay_tag，避免大字裁切', () => {
    const { doc } = planTalkingShots(docWith([
      '第五个就是传统商场和商户天然的是一种对立的状。',
    ]));
    const shot = doc.items.find((i: any) => i.type === 'composite');
    expect(shot.card?.layout).toBe('overlay_tag');
  });
});
