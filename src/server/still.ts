/**
 * 单帧预览（编辑器用）
 *
 * 调 remotion/scripts/render-still.ts 出真帧，按「文档版本 + 帧号」缓存；
 * 串行执行，避免多个浏览器实例抢资源。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getDoc } from './store.js';

const ROOT = resolve(import.meta.dirname, '../..');
const DIR = join(ROOT, 'build/stills');
const TSX = join(ROOT, 'node_modules/.bin/tsx');

let chain: Promise<unknown> = Promise.resolve();
let worker: { proc: any; ready: boolean } | null = null;
const PORT = Number(process.env.STILL_PORT ?? 8910);
/** 渲染器视觉版本：改 renderItem/Card2/HUD 时递增，避免真实帧命中旧缓存。 */
const CACHE = process.env.MAICUT_STILL_CACHE_VERSION ?? 'card2-20261206-3';
const BASE = `http://127.0.0.1:${PORT}`;

async function workerHealthy(): Promise<boolean> {
  try {
    const r = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(800) });
    return r.ok;
  } catch {
    return false;
  }
}

async function ensureWorker(): Promise<void> {
  if (worker?.ready && (await workerHealthy())) return;
  if (!worker) {
    const proc = spawn(TSX, ['remotion/scripts/still-server.ts'], {
      cwd: ROOT,
      env: { ...process.env, STILL_PORT: String(PORT) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proc.stdout.on('data', (b) => process.stdout.write(`[still-server] ${b}`));
    proc.stderr.on('data', (b) => process.stderr.write(`[still-server] ${b}`));
    proc.on('exit', () => { worker = null; });
    worker = { proc, ready: false };
  }
  const t0 = Date.now();
  while (Date.now() - t0 < 90_000) {
    if (await workerHealthy()) {
      worker.ready = true;
      return;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('常驻出帧服务启动超时');
}

async function renderViaWorker(docPath: string, frame: number, out: string, scale: number): Promise<void> {
  await ensureWorker();
  const r = await fetch(`${BASE}/render`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ docPath, frame, out, scale }),
    signal: AbortSignal.timeout(90_000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error ?? `worker ${r.status}`);
}

function run(args: string[]): Promise<void> {
  return new Promise((ok, fail) => {
    const c = spawn(TSX, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    c.stderr.on('data', (b) => (err += b.toString()));
    const timer = setTimeout(() => {
      c.kill('SIGKILL');
      fail(new Error('单帧渲染超时（90s）'));
    }, 90_000);
    c.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) ok();
      else fail(new Error(`单帧渲染退出码 ${code}：${err.slice(-300)}`));
    });
    c.on('error', (e) => {
      clearTimeout(timer);
      fail(e);
    });
  });
}

export function totalFrames(doc: any): number {
  return (doc.items ?? []).reduce((a: number, it: any) => Math.max(a, it.from + it.durationInFrames), 0);
}

export async function renderDocStill(docId: string, frame: number, opts: { scale?: number } = {}): Promise<string> {
  const e = getDoc(docId);
  if (!e) throw Object.assign(new Error('文档不存在'), { code: 'DOC_NOT_FOUND', http: 404 });
  const total = totalFrames(e.doc);
  const f = Math.max(0, Math.min(Math.round(frame), total - 1));
  mkdirSync(DIR, { recursive: true });

  const scale = opts.scale ?? 0.4;
  const docPath = join(DIR, `${docId}_v${e.version}.json`);
  const out = join(DIR, `${docId}_v${e.version}_${CACHE}_f${f}_s${scale}.png`);
  if (existsSync(out)) return out;

  const job = chain.then(async () => {
    if (existsSync(out)) return out;
    writeFileSync(docPath, JSON.stringify(e.doc));
    try {
      await renderViaWorker(docPath, f, out, scale);
    } catch (err: any) {
      console.warn(`[still] worker 失败，回退一次性渲染：${err?.message ?? err}`);
      await run([
        'remotion/scripts/render-still.ts',
        '--doc', docPath,
        '--frame', String(f),
        '--out', out,
        '--scale', String(scale),
      ]);
    }
    return out;
  });
  chain = job.catch(() => {});
  return job;
}
