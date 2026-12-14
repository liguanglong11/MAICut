/**
 * 单帧预览（编辑器用）
 *
 * 调 remotion/scripts/render-still.ts 出真帧，按「文档版本 + 帧号」缓存；
 * 串行执行，避免多个浏览器实例抢资源。
 *
 * 预取（P5，2026-12-14）：每次出完一帧，后台把后面 STILL_PREFETCH_N 帧也渲进同一份缓存。
 * 编辑器按 30fps 步进播放头时下一次请求直接命中缓存（M1 上实测 1.7–2.1s → 0.05s 级）。
 * 规则：**只在没有前台请求排队时**才跑预取；前台一来就把预取让出去，绝不挡真实请求。
 * 关掉：`STILL_PREFETCH=0`；深度：`STILL_PREFETCH_N`（默认 2，上限 8）。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getDoc, type Entry } from './store.js';

const ROOT = resolve(import.meta.dirname, '../..');
const DIR = join(ROOT, 'build/stills');
const TSX = join(ROOT, 'node_modules/.bin/tsx');

let chain: Promise<unknown> = Promise.resolve();
let worker: { proc: any; ready: boolean } | null = null;
const PORT = Number(process.env.STILL_PORT ?? 8910);
/** 渲染器视觉版本：改 renderItem/Card2/HUD 时递增，避免真实帧命中旧缓存。 */
const CACHE = process.env.MAICUT_STILL_CACHE_VERSION ?? 'card2-20261207-5';
const BASE = `http://127.0.0.1:${PORT}`;

const PREFETCH = process.env.STILL_PREFETCH !== '0';
const PREFETCH_N = PREFETCH ? Math.max(0, Math.min(8, Number(process.env.STILL_PREFETCH_N ?? 2) || 0)) : 0;
/** 每个文档最多留多少张缓存帧（旧版本 / 旧帧按 mtime 淘汰）。 */
const MAX_STILLS = Math.max(20, Number(process.env.STILL_MAX_FILES ?? 600) || 600);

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
  // 之前确认过健康、现在不健康了（进程还在但不响应）→ 杀掉重拉，别干等 90s 启动超时
  if (worker?.ready) killWorker();
  if (!worker) {
    const proc = spawn(TSX, ['remotion/scripts/still-server.ts'], {
      cwd: ROOT,
      env: { ...process.env, STILL_PORT: String(PORT) },
      stdio: ['ignore', 'pipe', 'pipe'],
      // 独立进程组：超时/僵死时能连 tsx 包装进程带出来的 node 子进程一起杀干净
      // （只 pkill tsx 父进程会留下一个还在监听 8910、但 /render 卡死的孤儿）
      detached: true,
    });
    proc.stdout.on('data', (b) => process.stdout.write(`[still-server] ${b}`));
    proc.stderr.on('data', (b) => process.stderr.write(`[still-server] ${b}`));
    proc.on('exit', () => { if (worker?.proc === proc) worker = null; });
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

/** 杀掉当前 worker（整组）并清空引用：下次 ensureWorker 会重新拉起。 */
function killWorker(): void {
  const w = worker;
  worker = null;
  if (!w) return;
  try {
    if (w.proc.pid) process.kill(-w.proc.pid, 'SIGKILL');
    else w.proc.kill('SIGKILL');
  } catch {
    try { w.proc.kill('SIGKILL'); } catch { /* 已经退出 */ }
  }
}

async function renderViaWorker(docPath: string, frame: number, out: string, scale: number): Promise<void> {
  await ensureWorker();
  let r: Response;
  try {
    r = await fetch(`${BASE}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ docPath, frame, out, scale }),
      // 30s 没回就认为 worker 不可用（正常 2–10s）→ 立刻走一次性渲染回退，不等 90s
      signal: AbortSignal.timeout(Math.max(5000, Number(process.env.STILL_WORKER_TIMEOUT_MS ?? 30_000) || 30_000)),
    });
  } catch (err: any) {
    // 超时 = worker 僵了（常见于它的浏览器死了）：杀掉整组，下次重新起
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') killWorker();
    throw err;
  }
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

/** 预取哪些帧：从当前帧往后数 n 帧，不越界。纯函数，方便测。 */
export function prefetchFrames(frame: number, total: number, n = PREFETCH_N): number[] {
  const out: number[] = [];
  for (let k = 1; k <= n; k++) {
    const f = frame + k;
    if (f >= 0 && f < total) out.push(f);
  }
  return out;
}

function cachePath(docId: string, version: number, frame: number, scale: number): string {
  return join(DIR, `${docId}_v${version}_${CACHE}_f${frame}_s${scale}.png`);
}

/** 真出这一帧（写缓存）。失败时回退一次性渲染脚本。 */
async function renderOne(e: Entry, frame: number, scale: number, docPath: string, out: string): Promise<string> {
  writeFileSync(docPath, JSON.stringify(e.doc));
  try {
    await renderViaWorker(docPath, frame, out, scale);
  } catch (err: any) {
    if (worker) worker.ready = false; // 下一次先重新探活/重启 worker
    console.warn(`[still] worker 失败，回退一次性渲染：${err?.message ?? err}`);
    await run([
      'remotion/scripts/render-still.ts',
      '--doc', docPath,
      '--frame', String(frame),
      '--out', out,
      '--scale', String(scale),
    ]);
  }
  return out;
}

/* ── 预取状态 ─────────────────────────────────────────── */
type Target = { docId: string; version: number; next: number; end: number; scale: number };
let prefetchTarget: Target | null = null;
let prefetchRunning = false;
/** 前台请求数：>0 时预取让路（不排新帧）。 */
let realWaiting = 0;

function schedulePrefetch(docId: string, version: number, frame: number, total: number, scale: number): void {
  if (!PREFETCH || PREFETCH_N <= 0) return;
  const frames = prefetchFrames(frame, total, PREFETCH_N);
  if (!frames.length) return;
  prefetchTarget = { docId, version, next: frames[0], end: frames[frames.length - 1], scale };
  void prefetchPump();
}

async function prefetchPump(): Promise<void> {
  if (prefetchRunning) return;
  prefetchRunning = true;
  try {
    while (prefetchTarget && realWaiting === 0) {
      const t = prefetchTarget;
      const e = getDoc(t.docId);
      if (!e || e.version !== t.version) { prefetchTarget = null; break; }
      if (t.next > t.end) { prefetchTarget = null; break; }
      const f = t.next;
      const out = cachePath(t.docId, t.version, f, t.scale);
      if (existsSync(out)) { t.next += 1; continue; }
      const docPath = join(DIR, `${t.docId}_v${t.version}.json`);
      const job = chain.then(async () => {
        if (existsSync(out)) return out;
        return renderOne(e, f, t.scale, docPath, out);
      });
      chain = job.catch(() => {});
      try {
        await job;
      } catch { /* 预取失败不冒泡：下一帧照旧 */ }
      t.next += 1;
    }
  } finally {
    prefetchRunning = false;
  }
}

/** 缓存太多时按 mtime 淘汰本文件最旧的帧（含旧版本的）。 */
function pruneStills(docId: string): void {
  try {
    const prefix = `${docId}_v`;
    const files = readdirSync(DIR).filter((f) => f.startsWith(prefix) && f.endsWith('.png'));
    if (files.length <= MAX_STILLS) return;
    const timed = files
      .map((f) => { try { return { f, t: statSync(join(DIR, f)).mtimeMs }; } catch { return null; } })
      .filter((x): x is { f: string; t: number } => !!x)
      .sort((a, b) => a.t - b.t);
    for (const x of timed.slice(0, timed.length - MAX_STILLS)) {
      try { unlinkSync(join(DIR, x.f)); } catch { /* 已经被删 */ }
    }
  } catch { /* 目录不可读就跳过 */ }
}

export async function renderDocStill(docId: string, frame: number, opts: { scale?: number } = {}): Promise<string> {
  const e = getDoc(docId);
  if (!e) throw Object.assign(new Error('文档不存在'), { code: 'DOC_NOT_FOUND', http: 404 });
  const total = totalFrames(e.doc);
  if (total <= 0) throw Object.assign(new Error('文档没有内容帧'), { code: 'DOC_EMPTY', http: 422 });
  const f = Math.max(0, Math.min(Math.round(frame), total - 1));
  mkdirSync(DIR, { recursive: true });

  const scale = opts.scale ?? 0.4;
  const docPath = join(DIR, `${docId}_v${e.version}.json`);
  const out = cachePath(docId, e.version, f, scale);
  if (!existsSync(out)) {
    realWaiting += 1;
    try {
      const job = chain.then(async () => {
        if (existsSync(out)) return out;
        return renderOne(e, f, scale, docPath, out);
      });
      chain = job.catch(() => {});
      await job;
    } finally {
      realWaiting -= 1;
    }
  }
  // 前台帧（哪怕是命中的）出来后，把后面几帧排上；不 await，不阻塞响应
  schedulePrefetch(docId, e.version, f, total, scale);
  pruneStills(docId);
  return out;
}

/** 测试/诊断用：当前预取状态快照。 */
export function __stillPrefetchState() {
  return { prefetch: PREFETCH, n: PREFETCH_N, target: prefetchTarget, running: prefetchRunning, realWaiting };
}

/** 测试用：清掉预取目标（不影响正在跑的那一帧）。 */
export function __stopPrefetch() {
  prefetchTarget = null;
}

/** API 退出时调用：杀掉常驻出帧 worker（整组），并停掉预取。 */
export function shutdownStillWorker(): void {
  prefetchTarget = null;
  killWorker();
}
