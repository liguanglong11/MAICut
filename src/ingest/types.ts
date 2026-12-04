/** 词级时间戳（秒，相对音频起点） */
export type Word = { w: string; from: number; to: number; confidence?: number };

/** 一句 = 一镜，startAt 用首词时间 */
export type Sentence = { text: string; from: number; to: number; words: Word[] };

export type AsrAdapter = {
  name: string;
  /** 输入音频/视频路径，输出词级时间戳 */
  transcribe(file: string): Promise<Word[]>;
};
