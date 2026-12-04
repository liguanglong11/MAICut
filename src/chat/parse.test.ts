import { describe, expect, it } from 'vitest';
import { parseChatMessage, parseRule } from './parse.js';

const doc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }],
  assets: {},
  items: Array.from({ length: 6 }, (_, i) => ({
    id: `s${i + 1}`,
    type: 'composite',
    track: 't_video',
    from: i * 30,
    durationInFrames: 30,
    kind: 'bigword',
    params: { lines: [{ text: `第${i + 1}镜` }] },
  })),
});

/** 30 条中文指令回归集（规则解析；LLM 兜底不参与） */
const CASES: Array<[string, string, Record<string, unknown>]> = [
  ['删除第2镜', 'delete_shot', { shot: 2 }],
  ['删掉第3个镜头', 'delete_shot', { shot: 3 }],
  ['删除第1到第2镜', 'delete_shots', { from: 1, to: 2 }],
  ['复制第2镜', 'duplicate_shot', { shot: 2 }],
  ['把第2镜移到第4位', 'move_shot', { shot: 2, to: 4 }],
  ['把第3镜排到最前面', 'move_shot', { shot: 3, to: 1 }],
  ['在1.5秒切开第2镜', 'split_shot', { shot: 2, atSec: 1.5 }],
  ['第2镜切一刀', 'split_shot', { shot: 2 }],
  ['第2镜改成标题', 'set_kind', { shot: 2, kind: 'title' }],
  ['第1镜换成柱状图', 'set_kind', { shot: 1, kind: 'chart' }],
  ['第3镜改为数据卡', 'set_kind', { shot: 3, kind: 'datacard' }],
  ['把第2句字幕改成「新的一句话」', 'set_caption_text', { shot: 2, text: '新的一句话' }],
  ['第1镜加淡入转场', 'set_transition', { shot: 1, type: 'fade' }],
  ['第2镜转场改成左滑 0.6秒', 'set_transition', { shot: 2, type: 'slideLeft', dur: 0.6 }],
  ['第2句开双语', 'toggle_bilingual', { shot: 2, on: true }],
  ['第2句关双语', 'toggle_bilingual', { shot: 2, on: false }],
  ['全片开双语', 'set_bilingual_batch', { mode: 'all' }],
  ['全部关闭双语', 'set_bilingual_batch', { mode: 'none' }],
  ['仅标题句双语', 'set_bilingual_batch', { mode: 'titles' }],
  ['打开卡拉OK', 'toggle_karaoke', { on: true }],
  ['关掉卡拉OK', 'toggle_karaoke', { on: false }],
  ['数字高亮', 'apply_highlights', { mode: 'numbers' }],
  ['取消高亮', 'apply_highlights', { mode: 'reset' }],
  ['标题句高亮', 'apply_sentence_styles', { preset: 'title-accent' }],
  ['字幕淡入', 'apply_caption_animation', { inAnim: 'fade' }],
  ['J-cut 0.3秒', 'apply_jcut', { sec: 0.3 }],
  ['加片头', 'add_template', { position: 'head' }],
  ['加片尾，标题「谢谢观看」', 'add_template', { position: 'tail', title: '谢谢观看' }],
  ['加配乐', 'add_bgm', {}],
  ['加转场音', 'add_transition_sfx', {}],
  ['撤销', 'undo', {}],
  ['出片', 'render', {}],
];

describe('P6 中文指令回归集（30+）', () => {
  it('规则解析命中 ≥30 条且关键参数正确', () => {
    let pass = 0;
    const misses: string[] = [];
    for (const [text, action, fields] of CASES) {
      const it = parseRule(text, doc());
      if (it?.action === action && Object.entries(fields).every(([k, v]) => (it as any)[k] === v)) pass += 1;
      else misses.push(`${text} → ${JSON.stringify(it)}`);
    }
    expect(misses).toEqual([]);
    expect(pass).toBeGreaterThanOrEqual(30);
  });

  it('“当前镜”用 selected shot', () => {
    const it = parseRule('删除当前镜', doc(), { currentShotId: 's3' });
    expect(it).toMatchObject({ action: 'delete_shot', shot: 3 });
  });

  it('听不懂时反问（关闭 LLM）', async () => {
    const r = await parseChatMessage('帮我随便弄好看一点', doc(), { llm: false });
    expect(r.kind).toBe('clarify');
  });
});
