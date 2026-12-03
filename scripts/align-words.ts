#!/usr/bin/env tsx
/**
 * 给一段音频打逐词时间戳（实时 ASR）
 * 用法：tsx scripts/align-words.ts build/vo/s01.wav
 */
import { alignWords } from '../src/asr/realtime.js';

const file = process.argv[2];
if (!file) {
  console.error('用法：tsx scripts/align-words.ts <audio.wav>');
  process.exit(1);
}
const words = await alignWords(file);
console.log(JSON.stringify(words, null, 2));
