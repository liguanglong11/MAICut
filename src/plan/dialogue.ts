/**
 * 剧本级说话人识别（无视觉模型）
 *
 * 依据文本线索判断「这句是谁说的」：
 *   - 引号/「」/“” 内的内容 → 对话方 B
 *   - 「我说/我问」→ A；「他说/她说/对方说/问」→ B
 *   - 其余旁白 → A
 * 对话期间说话人保持不变，直到出现旁白切回 A。
 *
 * 真实的人脸/口型说话人检测需要视觉模型，不在本模块范围。
 */
export type SpeakerId = 'A' | 'B' | 'C';

const C_OPEN = /[「“"]/;
const C_CLOSE = /[」”"]/;
const B_HINT = /(他说|她说|对方说|老板说|客户说|问：|问道|回答说|回答说)/;
const A_HINT = /(我说|我问|咱们说|我来讲)/;

export function detectSpeakers(sentences: string[]): SpeakerId[] {
  let cur: SpeakerId = 'A';
  return sentences.map((text) => {
    const quoted = C_OPEN.test(text) && C_CLOSE.test(text);
    if (quoted || B_HINT.test(text)) cur = 'B';
    else if (A_HINT.test(text)) cur = 'A';
    else if (!B_HINT.test(text) && !quoted) cur = 'A';
    return cur;
  });
}

export function speakerStats(speakers: SpeakerId[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of speakers) out[s] = (out[s] ?? 0) + 1;
  return out;
}
