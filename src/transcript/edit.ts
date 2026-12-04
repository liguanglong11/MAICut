/**
 * 转写编辑（P1-8）：删句 / 删词 / 改字，全部返回新文档，由调用方校验、落盘、可撤销。
 *
 * 口径：
 *   - 删句：把该句的镜头、原声、字幕作为一束波纹删除，后面内容左移。
 *   - 删词：在词的起止边界把 talking 镜头 + 原声 + 字幕切成左/中/右三段，
 *           再波纹删除中段——画面与声音都跳过该词，形成跳剪；不是只改字幕。
 *   - 改字：只改字幕文本（不改原声）；文本与逐词时间不再一致时清掉 words，
 *           避免卡拉 OK 显示旧词。
 */
import type { DocumentT } from '../schema/document.js';
import { rippleDelete, splitCues, uniqueId } from '../timeline/edit.js';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export type TranscriptWord = { w: string; from: number; to: number; cueIndex: number; wordIndex: number; cue: any };

export type TranscriptInfo = { shot: any; caption: any; cue: any; words: TranscriptWord[] };

function items(doc: DocumentT): any[] {
  return doc.items as any[];
}

/** 找镜头对应的转写字幕（同起点）与展平后的词表 */
export function findTranscript(doc: DocumentT, shotId: string): TranscriptInfo {
  const shot = items(doc).find((i) => i.id === shotId && i.type === 'composite');
  if (!shot) throw new Error(`找不到镜头 ${shotId}`);
  const caption = items(doc).find((i) => i.type === 'caption' && i.from === shot.from);
  if (!caption) throw new Error('该镜头没有转写字幕');
  const words: TranscriptWord[] = [];
  (caption.cues ?? []).forEach((cue: any, cueIndex: number) => {
    (cue.words ?? []).forEach((w: any, wordIndex: number) => {
      words.push({ w: String(w.w ?? ''), from: Number(w.from ?? 0), to: Number(w.to ?? 0), cueIndex, wordIndex, cue });
    });
  });
  return { shot, caption, cue: (caption.cues ?? [])[0], words };
}

/**
 * 在句内局部第 localFrame 帧切开：镜头、t_voice 原声、同起点字幕一起切。
 * 右段会同步调整 `params.startFromSec` 与音频 `trimIn`，保证切完不回到句首。
 */
export function splitTranscriptAt(doc: DocumentT, shotId: string, localFrame: number): { doc: DocumentT; changed: string[]; rightShotId: string } {
  const d = clone(doc);
  const shot = items(d).find((i) => i.id === shotId);
  if (!shot || shot.type !== 'composite') throw new Error(`找不到镜头 ${shotId}`);
  const dur = shot.durationInFrames;
  if (!Number.isInteger(localFrame) || localFrame <= 0 || localFrame >= dur) {
    throw new Error(`切点 ${localFrame} 超出范围（1..${dur - 1}）`);
  }
  const fps = d.project.fps;
  const atSec = +(localFrame / fps).toFixed(3);

  // 先取快照，避免边 push 边遍历到新右段
  const voices = items(d).filter((i) => i.type === 'audio' && i.track === 't_voice' && i.from === shot.from);
  const caps = items(d).filter((i) => i.type === 'caption' && i.from === shot.from);
  if (!caps.length) throw new Error('该镜头没有转写字幕，无法按词裁剪');

  const changed: string[] = [shot.id];
  const rightShot: any = { ...clone(shot), id: uniqueId(d, shot.id), from: shot.from + localFrame, durationInFrames: dur - localFrame };
  if (rightShot.params) {
    if (typeof rightShot.params.startFromSec === 'number') rightShot.params.startFromSec = +(rightShot.params.startFromSec + atSec).toFixed(3);
    if (typeof rightShot.params.sourceInSec === 'number') rightShot.params.sourceInSec = +(rightShot.params.sourceInSec + atSec).toFixed(3);
  }
  shot.durationInFrames = localFrame;
  items(d).push(rightShot);
  changed.push(rightShot.id);

  for (const a of voices) {
    if (a.durationInFrames <= localFrame) continue;
    const right: any = {
      ...clone(a),
      id: uniqueId(d, a.id),
      from: a.from + localFrame,
      durationInFrames: a.durationInFrames - localFrame,
      trimIn: +((a.trimIn ?? 0) + atSec).toFixed(3),
    };
    a.durationInFrames = localFrame;
    items(d).push(right);
    changed.push(a.id, right.id);
  }

  let splitCaption = false;
  for (const c of caps) {
    const origDur = c.durationInFrames;
    const { left, right } = splitCues(c.cues ?? [], atSec);
    if (!left.length || !right.length) continue; // 切点不在该字幕覆盖范围
    c.cues = left;
    c.durationInFrames = localFrame;
    const rc: any = { ...clone(c), id: uniqueId(d, c.id), from: c.from + localFrame, durationInFrames: origDur - localFrame, cues: right };
    items(d).push(rc);
    changed.push(c.id, rc.id);
    splitCaption = true;
  }
  if (!splitCaption) throw new Error('切点不在转写字幕范围内');
  return { doc: d, changed, rightShotId: rightShot.id };
}

/** 删整句：镜头/原声/字幕波纹删除，返回被删 id */
export function deleteSentence(doc: DocumentT, shotId: string): { doc: DocumentT; changed: string[]; removed: string[]; text: string } {
  const info = findTranscript(doc, shotId);
  const from = info.shot.from;
  const to = from + info.shot.durationInFrames;
  const r = rippleDelete(doc, from, to);
  const text = (info.caption.cues ?? []).map((c: any) => String(c.text ?? '')).join(' ');
  return { doc: r.doc, changed: r.removed, removed: r.removed, text };
}

/**
 * 删一个词：按词边界切出中段再波纹删除。
 * 覆盖首词（贴句首）、末词（贴句尾）、整句只有一个词三种边界。
 */
export function deleteWord(doc: DocumentT, shotId: string, wordIndex: number): { doc: DocumentT; changed: string[]; removed: string[]; word: string } {
  const info = findTranscript(doc, shotId);
  if (!info.words.length) throw new Error('该句没有逐词时间，无法删词（可改用删整句）');
  const idx = Number(wordIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= info.words.length) {
    throw new Error(`wordIndex ${wordIndex} 超出范围（0..${info.words.length - 1}）`);
  }
  const hasVideo = typeof info.shot.params?.startFromSec === 'number';
  const hasVoice = items(doc).some((i) => i.type === 'audio' && i.track === 't_voice' && i.from === info.shot.from);
  if (!hasVideo || !hasVoice) throw new Error('删词仅支持带原声的口播镜头（talking/pip）');
  const w = info.words[idx];
  const fps = doc.project.fps;
  const dur = info.shot.durationInFrames;
  const startSec = (Number(w.cue.from ?? 0) + w.from) || 0;
  const endSec = (Number(w.cue.from ?? 0) + w.to) || 0;
  const startFrame = Math.max(0, Math.min(dur - 1, Math.round(startSec * fps)));
  const endFrame = Math.min(dur, Math.max(startFrame + 1, Math.round(endSec * fps)));
  if (startFrame === 0 && endFrame === dur) return { ...deleteSentence(doc, shotId), word: w.w };

  let d = doc;
  const changed = new Set<string>();
  let wordShotId = shotId;
  const add = (ids: string[]) => ids.forEach((id) => changed.add(id));

  if (startFrame > 0) {
    const r = splitTranscriptAt(d, shotId, startFrame);
    d = r.doc;
    add(r.changed);
    wordShotId = r.rightShotId;
    if (endFrame < dur) {
      const r2 = splitTranscriptAt(d, wordShotId, endFrame - startFrame);
      d = r2.doc;
      add(r2.changed);
      // 切点左侧仍是 wordShotId，正好是被删词
    }
  } else if (endFrame < dur) {
    const r = splitTranscriptAt(d, shotId, endFrame);
    d = r.doc;
    add(r.changed);
    // 原 shot 截短后就是被删词
  }

  const mid = items(d).find((i) => i.id === wordShotId);
  if (!mid) throw new Error('删词切分失败：找不到词段');
  const r = rippleDelete(d, mid.from, mid.from + mid.durationInFrames);
  add(r.removed);
  return { doc: r.doc, changed: [...changed], removed: r.removed, word: w.w };
}

/** 改写字幕文本（不改原声）；与逐词时间不一致时清 words，避免卡拉 OK 显示旧词 */
export function updateTranscriptText(doc: DocumentT, shotId: string, text: string): { doc: DocumentT; changed: string[] } {
  const d = clone(doc);
  const info = findTranscript(d, shotId);
  const cue = info.cue;
  if (!cue) throw new Error('该镜头没有字幕句');
  const next = String(text ?? '').trim();
  if (!next) throw new Error('字幕文本不能为空');
  if (cue.text === next) return { doc: d, changed: [] };
  cue.text = next;
  if (Array.isArray(cue.words) && cue.words.map((w: any) => String(w.w)).join('') !== next) {
    delete cue.words;
  }
  return { doc: d, changed: [info.caption.id] };
}
