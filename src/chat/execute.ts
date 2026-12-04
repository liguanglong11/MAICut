/**
 * P6 意图执行：把受控 Intent 落到现有纯函数/命令上。
 * 不接触任意 ops；返回新文档 + 变更 id + 影响区间，由调用方校验/落盘/撤销。
 */
import type { DocumentT } from '../schema/document.js';
import { batchDelete, duplicateShot, reorderShots, rippleDelete, splitAt } from '../timeline/edit.js';
import { changeKind } from '../timeline/kind.js';
import { setTransition } from '../timeline/transition.js';
import { addTransitionSfx } from '../timeline/transition-sfx.js';
import { applyJCut } from '../timeline/audio-cuts.js';
import { addTemplate } from '../templates/title.js';
import { applyTemplate } from '../templates/library.js';
import { findCueAt, setBilingualBatch, setCueBilingual } from '../text/bilingual.js';
import { applySentenceStyles } from '../text/styles.js';
import { applyHighlights } from '../text/highlight.js';
import { setKaraoke } from '../text/karaoke.js';
import { applyCaptionAnimation } from '../text/animation.js';
import { deleteSentence, deleteWord, updateTranscriptText } from '../transcript/edit.js';
import { addBgm, ensureBgmFile, getMusicCatalog } from '../audio/bgm.js';
import type { IntentT } from './intents.js';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const shotsOf = (doc: DocumentT) => (doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);

function shotOf(doc: DocumentT, n: number): any {
  const shots = shotsOf(doc);
  const s = shots[n - 1];
  if (!s) throw new Error(`没有第 ${n} 镜（共 ${shots.length} 镜）`);
  return s;
}

function mergeRanges(spans: Array<{ from: number; to: number }>): Array<{ from: number; to: number }> {
  const sorted = spans.filter((s) => s.to >= s.from).sort((a, b) => a.from - b.from);
  const out: Array<{ from: number; to: number }> = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && s.from <= last.to + 1) last.to = Math.max(last.to, s.to);
    else out.push({ ...s });
  }
  return out;
}

function rangesOf(doc: DocumentT, changed: string[], fallback: Array<{ from: number; to: number }> = []) {
  const ids = new Set(changed);
  const spans = (doc.items as any[]).filter((i) => ids.has(i.id)).map((i) => ({ from: i.from, to: i.from + i.durationInFrames - 1 }));
  const merged = mergeRanges([...spans, ...fallback]);
  return merged.length ? merged : fallback;
}

export type ExecuteOutcome = {
  doc: DocumentT;
  changed: string[];
  summary: string;
  affected: Array<{ from: number; to: number }>;
  sideEffect?: boolean;
};

export type ExecuteOptions = { dryRun?: boolean };

/** 执行一个受控意图；render/undo/clarify 由 HTTP 层处理，不在这里执行 */
export async function executeIntent(doc: DocumentT, intent: IntentT, opts: ExecuteOptions = {}): Promise<ExecuteOutcome> {
  const make = (d: DocumentT, changed: string[], summary: string, fallback?: Array<{ from: number; to: number }>): ExecuteOutcome => ({
    doc: d,
    changed,
    summary,
    affected: rangesOf(d, changed, fallback),
  });

  switch (intent.action) {
    case 'delete_shot': {
      const s = shotOf(doc, intent.shot);
      const r = rippleDelete(doc, s.from, s.from + s.durationInFrames);
      return make(r.doc, r.removed, `删除第 ${intent.shot} 镜，后面内容左移`, [{ from: s.from, to: s.from + s.durationInFrames - 1 }]);
    }
    case 'delete_shots': {
      const shots = shotsOf(doc);
      const a = Math.max(1, Math.min(intent.from, intent.to));
      const b = Math.min(shots.length, Math.max(intent.from, intent.to));
      const ranges = shots.slice(a - 1, b).map((s) => ({ from: s.from, to: s.from + s.durationInFrames - 1 }));
      const r = batchDelete(doc, ranges);
      return make(r.doc, r.removed, `删除第 ${a}–${b} 镜`, ranges);
    }
    case 'split_shot': {
      const s = shotOf(doc, intent.shot);
      const local = Math.round(intent.atSec * doc.project.fps);
      const r = splitAt(doc, s.id, local);
      return make(r.doc, r.changed, `在第 ${intent.shot} 镜 ${intent.atSec}s 处切开`, [{ from: s.from, to: s.from + s.durationInFrames - 1 }]);
    }
    case 'move_shot': {
      const s = shotOf(doc, intent.shot);
      const r = reorderShots(doc, s.id, intent.to - 1);
      return make(r.doc, r.changed, `把第 ${intent.shot} 镜移到第 ${intent.to} 位`);
    }
    case 'duplicate_shot': {
      const s = shotOf(doc, intent.shot);
      const r = duplicateShot(doc, s.id);
      return make(r.doc, r.changed, `复制第 ${intent.shot} 镜`);
    }
    case 'set_kind': {
      const s = shotOf(doc, intent.shot);
      const r = changeKind(doc, s.id, intent.kind, intent.params);
      return make(r.doc, r.changed, `第 ${intent.shot} 镜改为 ${intent.kind}`);
    }
    case 'delete_sentence': {
      const s = shotOf(doc, intent.shot);
      const r = deleteSentence(doc, s.id);
      return make(r.doc, r.changed, `删除第 ${intent.shot} 句（画面/原声/字幕）`, [{ from: s.from, to: s.from + s.durationInFrames - 1 }]);
    }
    case 'delete_word': {
      const s = shotOf(doc, intent.shot);
      const r = deleteWord(doc, s.id, intent.word - 1);
      return make(r.doc, r.changed, `删除第 ${intent.shot} 句第 ${intent.word} 个词「${r.word}」`, [{ from: s.from, to: s.from + s.durationInFrames - 1 }]);
    }
    case 'set_caption_text': {
      const s = shotOf(doc, intent.shot);
      const r = updateTranscriptText(doc, s.id, intent.text);
      return make(r.doc, r.changed, `改写第 ${intent.shot} 句字幕`);
    }
    case 'set_transition': {
      const s = shotOf(doc, intent.shot);
      const r = setTransition(doc, s.id, intent.type, intent.dur ?? 0.4);
      return make(r.doc, r.changed, `第 ${intent.shot} 镜转场 ${intent.type}${intent.dur != null ? ` ${intent.dur}s` : ''}`);
    }
    case 'toggle_bilingual': {
      const s = shotOf(doc, intent.shot);
      const hit = findCueAt(doc, s.from);
      if (!hit) throw new Error(`第 ${intent.shot} 镜没有字幕句`);
      const r = setCueBilingual(doc, hit.captionId, hit.cueIndex, intent.on);
      return make(r.doc, r.changed, `第 ${intent.shot} 句双语${intent.on ? '开' : '关'}`);
    }
    case 'set_bilingual_batch': {
      const r = setBilingualBatch(doc, intent.mode);
      const label = { all: '全部开', none: '全部关', titles: '仅标题句', first: '每条首句' }[intent.mode];
      return make(r.doc, r.changed, `批量双语：${label}（${r.count} 句）`);
    }
    case 'toggle_karaoke': {
      const r = setKaraoke(doc, intent.on);
      return make(r.doc, r.changed, `卡拉 OK 逐字${intent.on ? '开' : '关'}`);
    }
    case 'apply_highlights': {
      const r = applyHighlights(doc, intent.mode);
      return make(r.doc, r.changed, intent.mode === 'reset' ? '取消关键词高亮' : `数字高亮（${r.count} 句）`);
    }
    case 'apply_sentence_styles': {
      const r = applySentenceStyles(doc, intent.preset);
      return make(r.doc, r.changed, intent.preset === 'reset' ? '重置逐句样式' : `标题句高亮样式（${r.count} 句）`);
    }
    case 'apply_caption_animation': {
      const r = applyCaptionAnimation(doc, intent.inAnim, intent.outAnim ?? 'fade');
      return make(r.doc, r.changed, `字幕入场动画：${intent.inAnim}`);
    }
    case 'apply_jcut': {
      const r = applyJCut(doc, intent.sec);
      return make(r.doc, r.changed, `J-cut 旁白提前 ${intent.sec}s`);
    }
    case 'add_template': {
      const r = addTemplate(doc, intent.position, intent.title ? { title: intent.title } : {});
      return make(r.doc, r.changed, `加${intent.position === 'head' ? '片头' : '片尾'}${intent.title ? `「${intent.title}」` : ''}`);
    }
    case 'apply_template': {
      const r = applyTemplate(doc, intent.templateId, intent.title);
      return make(r.doc, r.changed, `应用模板 ${intent.templateId}`);
    }
    case 'add_transition_sfx': {
      const r = addTransitionSfx(doc, { volume: intent.volume });
      return make(r.doc, r.changed, `加切点转场音（${r.added} 处）`);
    }
    case 'add_bgm': {
      if (opts.dryRun) {
        return { doc: clone(doc), changed: [], summary: `将添加背景音乐${intent.volume != null ? `（音量 ${intent.volume}）` : ''}，确认后下载`, affected: [], sideEffect: true };
      }
      const cat = await getMusicCatalog();
      const track = (intent.trackId ? cat.find((t) => t.id === intent.trackId) : undefined) ?? cat[0];
      if (!track) throw new Error('素材库没有可用音乐');
      const file = await ensureBgmFile(track);
      const r = addBgm(doc, { id: track.id, src: file.src, durationSec: file.durationSec }, { volume: intent.volume });
      return make(r.doc, r.changed, `加背景音乐「${track.title}」`);
    }
    case 'render':
    case 'undo':
    case 'clarify':
      throw new Error(`动作 ${intent.action} 由 HTTP 层处理`);
  }
}
