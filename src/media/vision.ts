/**
 * 视觉说话人检测（face-api + 嘴部开合度）
 *
 * 对每段素材按时间采样帧，检测人脸 68 点，计算嘴部开合度（MAR）的波动。
 * 嘴部动作越大 → 该机位越可能是「正在说话的人」。
 *
 * 依赖较大的视觉包（tfjs-node + face-api），放在 vendor/face，不进仓库；
 * 安装：cd vendor/face && npm i @tensorflow/tfjs-node @vladmandic/face-api
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const DEPS = process.env.FACE_DEPS ?? join(ROOT, 'vendor/face');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';

let api: any = null;
let tf: any = null;

function load() {
  if (api) return { api, tf };
  const pkg = join(DEPS, 'package.json');
  if (!existsSync(pkg)) throw new Error(`视觉依赖未安装（${DEPS}）`);
  const req = createRequire(pkg);
  tf = req('@tensorflow/tfjs-node');
  api = req('@vladmandic/face-api/dist/face-api.node.js');
  return { api, tf };
}

export async function initVision(): Promise<void> {
  const { api: fa } = load();
  const modelDir = join(DEPS, 'node_modules/@vladmandic/face-api/model');
  await fa.nets.tinyFaceDetector.loadFromDisk(modelDir);
  await fa.nets.faceLandmark68Net.loadFromDisk(modelDir);
}

function mar(pts: any[]): number | null {
  if (!pts || pts.length < 68) return null;
  const up = pts[62], low = pts[66];
  const w = Math.hypot(pts[48].x - pts[54].x, pts[48].y - pts[54].y);
  if (!w) return null;
  return Math.hypot(up.x - low.x, up.y - low.y) / w;
}

export type MouthActivity = { samples: number; detected: number; activity: number; marMean: number; marRange: number };

/** 统计一段素材里的嘴部动作（activity = MAR 标准差） */
export async function mouthActivity(file: string, startSec: number, durSec: number, opts: { samples?: number; scale?: [number, number] } = {}): Promise<MouthActivity> {
  const { api: fa, tf: tfjs } = load();
  const n = Math.max(2, Math.min(12, opts.samples ?? 6));
  const [W, H] = opts.scale ?? [480, 854];
  const values: number[] = [];
  let detected = 0;

  for (let i = 0; i < n; i++) {
    const t = startSec + (durSec * i) / Math.max(1, n - 1);
    let raw: Buffer;
    try {
      raw = execFileSync(FFMPEG, ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 64 * 1024 * 1024 });
    } catch {
      continue;
    }
    if (raw.length < W * H * 3) continue;
    const tensor = tfjs.tensor3d(new Uint8Array(raw), [H, W, 3]);
    try {
      const res = await fa.detectAllFaces(tensor, new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.3 })).withFaceLandmarks();
      if (res.length) {
        detected += 1;
        const m = mar(res[0].landmarks.positions);
        if (m != null) values.push(m);
      }
    } finally {
      tensor.dispose();
    }
  }

  const mean = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const varr = values.length ? values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length : 0;
  const range = values.length ? Math.max(...values) - Math.min(...values) : 0;
  return { samples: n, detected, activity: +Math.sqrt(varr).toFixed(4), marMean: +mean.toFixed(4), marRange: +range.toFixed(4) };
}

/** 从多个机位里选嘴部动作最明显的；样本太少返回 null */
export function pickSpeaker(scores: Array<{ id: string; activity: number; detected: number }>, minDetected = 2): { id: string; activity: number } | null {
  const ok = scores.filter((s) => s.detected >= minDetected);
  if (!ok.length) return null;
  ok.sort((a, b) => b.activity - a.activity);
  return { id: ok[0].id, activity: ok[0].activity };
}
