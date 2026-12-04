/**
 * P6 对话式编辑：受控意图（白名单）。
 *
 * 只允许这里的动作；LLM 只负责把自然语言翻成这些 JSON，不能执行任意脚本/ops。
 */
import { z } from 'zod';
import { SHOT_KINDS } from '../schema/document.js';
import { TRANSITION_TYPES } from '../timeline/transition.js';

const Shot = z.number().int().min(1).max(999);
const Sec = z.number().min(0).max(600);

export const SHOT_KIND_ENUM = z.enum(SHOT_KINDS);
export const TRANSITION_ENUM = z.enum(TRANSITION_TYPES);

const base = { confidence: z.number().min(0).max(1).optional() };

export const Intent = z.discriminatedUnion('action', [
  z.object({ action: z.literal('delete_shot'), shot: Shot, ...base }),
  z.object({ action: z.literal('delete_shots'), from: Shot, to: Shot, ...base }),
  z.object({ action: z.literal('split_shot'), shot: Shot, atSec: Sec, ...base }),
  z.object({ action: z.literal('move_shot'), shot: Shot, to: Shot, ...base }),
  z.object({ action: z.literal('duplicate_shot'), shot: Shot, ...base }),
  z.object({ action: z.literal('set_kind'), shot: Shot, kind: SHOT_KIND_ENUM, params: z.record(z.unknown()).optional(), ...base }),
  z.object({ action: z.literal('delete_sentence'), shot: Shot, ...base }),
  z.object({ action: z.literal('delete_word'), shot: Shot, word: z.number().int().min(1).max(999), ...base }),
  z.object({ action: z.literal('set_caption_text'), shot: Shot, text: z.string().min(1).max(400), ...base }),
  z.object({ action: z.literal('set_transition'), shot: Shot, type: TRANSITION_ENUM, dur: z.number().min(0).max(1.5).optional(), ...base }),
  z.object({ action: z.literal('toggle_bilingual'), shot: Shot, on: z.boolean(), ...base }),
  z.object({ action: z.literal('set_bilingual_batch'), mode: z.enum(['all', 'none', 'titles', 'first']), ...base }),
  z.object({ action: z.literal('toggle_karaoke'), on: z.boolean(), ...base }),
  z.object({ action: z.literal('apply_highlights'), mode: z.enum(['numbers', 'reset']), ...base }),
  z.object({ action: z.literal('apply_sentence_styles'), preset: z.enum(['title-accent', 'reset']), ...base }),
  z.object({ action: z.literal('apply_caption_animation'), inAnim: z.enum(['fade', 'slideUp', 'slideDown', 'pop']), outAnim: z.enum(['fade', 'none']).optional(), ...base }),
  z.object({ action: z.literal('apply_jcut'), sec: z.number().min(0).max(2), ...base }),
  z.object({ action: z.literal('add_template'), position: z.enum(['head', 'tail']), title: z.string().max(80).optional(), ...base }),
  z.object({ action: z.literal('apply_template'), templateId: z.string().min(1), title: z.string().max(80).optional(), ...base }),
  z.object({ action: z.literal('add_bgm'), trackId: z.string().optional(), volume: z.number().min(0).max(1).optional(), ...base }),
  z.object({ action: z.literal('add_transition_sfx'), volume: z.number().min(0).max(1).optional(), ...base }),
  z.object({ action: z.literal('render'), withoutCaptions: z.boolean().optional(), ...base }),
  z.object({ action: z.literal('undo'), ...base }),
  z.object({ action: z.literal('clarify'), question: z.string().min(1).max(300), ...base }),
]);

export type IntentT = z.infer<typeof Intent>;

/** 给 LLM 的动作目录（也是人可读的 24 条白名单） */
export const INTENT_CATALOG: Array<{ action: string; params: string; desc: string }> = [
  { action: 'delete_shot', params: 'shot', desc: '删除第 N 镜（波纹左移）' },
  { action: 'delete_shots', params: 'from,to', desc: '删除第 from 到第 to 镜' },
  { action: 'split_shot', params: 'shot,atSec', desc: '在第 N 镜内 atSec 秒处切开' },
  { action: 'move_shot', params: 'shot,to', desc: '把第 N 镜移到第 to 位' },
  { action: 'duplicate_shot', params: 'shot', desc: '复制第 N 镜' },
  { action: 'set_kind', params: 'shot,kind', desc: '切换第 N 镜镜型' },
  { action: 'delete_sentence', params: 'shot', desc: '删除第 N 句（镜头+原声+字幕）' },
  { action: 'delete_word', params: 'shot,word', desc: '删除第 N 句第 word 个词（跳剪）' },
  { action: 'set_caption_text', params: 'shot,text', desc: '改写第 N 句字幕文本' },
  { action: 'set_transition', params: 'shot,type,dur?', desc: '设置第 N 镜入场转场' },
  { action: 'toggle_bilingual', params: 'shot,on', desc: '第 N 句双语开/关' },
  { action: 'set_bilingual_batch', params: 'mode: all|none|titles|first', desc: '批量双语' },
  { action: 'toggle_karaoke', params: 'on', desc: '卡拉 OK 逐字开/关' },
  { action: 'apply_highlights', params: 'mode: numbers|reset', desc: '数字高亮/取消' },
  { action: 'apply_sentence_styles', params: 'preset: title-accent|reset', desc: '标题句高亮样式' },
  { action: 'apply_caption_animation', params: 'inAnim: fade|slideUp|slideDown|pop', desc: '字幕入场动画' },
  { action: 'apply_jcut', params: 'sec', desc: 'J-cut 旁白提前秒数' },
  { action: 'add_template', params: 'position: head|tail,title?', desc: '加片头/片尾' },
  { action: 'apply_template', params: 'templateId,title?', desc: '应用指定模板' },
  { action: 'add_bgm', params: 'trackId?,volume?', desc: '加背景音乐' },
  { action: 'add_transition_sfx', params: 'volume?', desc: '加切点转场音' },
  { action: 'render', params: 'withoutCaptions?', desc: '开始出片' },
  { action: 'undo', params: '', desc: '撤销上一步' },
  { action: 'clarify', params: 'question', desc: '听不懂/缺信息时反问' },
];
