import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ingestAudio } from './audio.js';

const FFMPEG = join(process.cwd(), 'bin/ffmpeg');

describe('录音导入', () => {
  it('生成波形底片并交给口播管线', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'maicut-audio-test-'));
    const wav = join(dir, 'voice.wav');
    execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.4', wav]);
    let seen: any = null;
    const result = await ingestAudio(
      { file: wav, filename: 'voice.wav', title: '录音测试', aspect: '9:16' },
      {
        ingestVideo: (async (input: any) => {
          seen = input;
          expect(existsSync(input.file)).toBe(true);
          return { entry: { id: 'doc_x', version: 1, name: '录音测试', doc: { project: { aspect: '9:16' } } }, sentences: 1, probe: { durationSec: 0.4, width: 1080, height: 1920, fps: 30 }, stats: { asrMs: 1, totalMs: 2, chars: 2 }, warnings: [], enhancements: [] } as any;
        }) as any,
      },
    );
    expect(result.entry.id).toBe('doc_x');
    expect(seen.aspect).toBe('9:16');
    expect(seen.title).toBe('录音测试');
    rmSync(dir, { recursive: true, force: true });
  });
});
