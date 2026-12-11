/**
 * 渲染任务（P2 接口化）
 *
 * 思路：**不把 Remotion 塞进服务进程**，而是把 doc 落盘后调子进程
 * `remotion/scripts/render-incremental.ts` 渲染。好处：
 *   - 崩溃隔离（渲染挂掉不拖垮 API）
 *   - 不依赖 root 的 node_modules 里有 @remotion/*
 *
 * 队列串行：同一时刻只跑一个渲染（两个进程抢 .bundle 会互相破坏，已踩过）。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { publishRender } from './output.js';

const ROOT = resolve(import.meta.dirname, '../..');
const JOBS = join(ROOT, 'build/jobs');
const TSX = join(ROOT, 'node_modules/.bin/tsx');

export type RenderStage = { key: string; state: 'pending' | 'running' | 'done' | 'failed'; detail?: string };
export type RenderJob = {
  id: string;
  docId: string;
  version: number;
  status: 'queued' | 'rendering' | 'done' | 'failed' | 'canceled';
  canceled?: boolean;
  progress: number;
  stages: RenderStage[];
  output: { file: string; sizeMB?: number } | null;
  published?: string | null;
  error?: string;
  createdAt: string;
  startedAt?: string;
  doneAt?: string;
  priority?: number;
};

const jobs = new Map<string, RenderJob>();
type QueueItem = { id: string; docPath: string; voDir?: string; withoutCaptions?: boolean; scale?: number; film?: boolean; filmDoc?: any; priority?: number; order?: number };
const queue: QueueItem[] = [];
let running = false;
let currentJobId: string | null = null;
let runningChild: import('node:child_process').ChildProcess | null = null;
let seq = 0;

export function getJob(id: string): RenderJob | undefined {
  return jobs.get(id);
}

export function listJobs(): RenderJob[] {
  return [...jobs.values()];
}

export function jobFile(id: string): string | null {
  const j = jobs.get(id);
  return j?.output?.file && existsSync(j.output.file) ? j.output.file : null;
}

export function enqueueRender(docId: string, version: number, doc: unknown, opts: { voDir?: string; withoutCaptions?: boolean; scale?: number; priority?: number } = {}): RenderJob {
  mkdirSync(JOBS, { recursive: true });
  const disabled = process.env.RENDER_DISABLED === '1';
  const id = `job_${++seq}`;
  const job: RenderJob = {
    id,
    docId,
    version,
    status: 'queued',
    progress: 0,
    priority: opts.priority ?? 0,
    stages: [
      { key: 'clips', state: 'pending' },
      { key: 'assemble', state: 'pending' },
      { key: 'qc', state: 'pending' },
      { key: 'done', state: 'pending' },
    ],
    output: null,
    createdAt: new Date().toISOString(),
  };
  jobs.set(id, job);

  if (disabled) {
    job.stages[0].state = 'pending';
    job.stages[0].detail = 'RENDER_DISABLED=1（测试模式，不真渲）';
    return job;
  }
  const docPath = join(JOBS, `${id}.json`);
  writeFileSync(docPath, JSON.stringify(doc, null, 2));
  /** HUD 只在 Film 合成层存在；ShotClip 不含 HUD。启用 HUD 的项目必须整片渲染。 */
  const film = !!(doc as any)?.project?.hud?.on;
  queue.push({ id, docPath, voDir: opts.voDir, withoutCaptions: !!(opts as any).withoutCaptions, scale: opts.scale, film, filmDoc: doc, priority: opts.priority ?? 0, order: seq });
  queue.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || (a.order ?? 0) - (b.order ?? 0));
  void pump();
  return job;
}

export function cancelJob(id: string): boolean {
  const job = jobs.get(id);
  if (!job) return false;
  if (job.status === 'queued') {
    const i = queue.findIndex((q) => q.id === id);
    if (i >= 0) queue.splice(i, 1);
    job.status = 'canceled';
    job.canceled = true;
    job.error = '已取消（排队中）';
    job.doneAt = new Date().toISOString();
    return true;
  }
  if (job.status === 'rendering' && currentJobId === id && runningChild) {
    job.status = 'canceled';
    job.canceled = true;
    job.error = '已取消（渲染中）';
    // 杀整个进程组：只杀 tsx 包装进程会留下 remotion/ffmpeg 孙进程，队列卡死
    try {
      if (runningChild.pid) process.kill(-runningChild.pid, 'SIGKILL');
      else runningChild.kill('SIGKILL');
    } catch {
      try { runningChild.kill('SIGKILL'); } catch { /* ignore */ }
    }
    return true;
  }
  return false;
}

async function pump() {
  if (running) return;
  const item = queue.shift();
  if (!item) return;
  running = true;
  currentJobId = item.id;
  const { id, docPath, voDir, withoutCaptions, scale, film, filmDoc } = item;
  const job = jobs.get(id)!;
  job.status = 'rendering';
  job.startedAt = new Date().toISOString();
  job.stages[0].state = 'running';
  job.stages[0].detail = film ? '整片渲染（HUD）' : '计算指纹 / 查缓存';

  const outFile = join(JOBS, `${id}.mp4`);
  const args = film
    ? ['remotion/scripts/render-document.ts', '--doc', docPath, '--out', outFile]
    : ['remotion/scripts/render-incremental.ts', '--doc', docPath, '--out', outFile, '--cache', join(ROOT, 'build/cache')];
  if (voDir) args.push('--vo', voDir);
  if (withoutCaptions) args.push('--no-captions');
  if (scale && scale !== 1) args.push('--scale', String(scale));

  try {
    await runChild(args, (line) => {
      const m = line.match(/render\s+(s\d+)\s+([\d.]+)s/);
      if (m) {
        job.stages[0].detail = `渲染 ${m[1]}`;
        job.progress = Math.min(0.85, job.progress + 0.2);
        return;
      }
      if (/拼装/.test(line)) {
        job.stages[0].state = 'done';
        job.stages[1].state = 'running';
        job.progress = 0.9;
      }
      if (/loudnorm/.test(line)) {
        job.stages[1].detail = line.trim();
        job.progress = 0.95;
      }
      if (/^QC (pass|FAIL)/.test(line)) {
        const qc = job.stages.find((s) => s.key === 'qc');
        if (qc) {
          qc.state = 'running';
          qc.detail = line.trim();
        }
      }
      if (/QC fallback/.test(line)) {
        const qc = job.stages.find((s) => s.key === 'qc');
        if (qc) qc.state = 'failed';
      }
      if (/^QC pass$/.test(line.trim())) {
        const qc = job.stages.find((s) => s.key === 'qc');
        if (qc) qc.state = 'done';
        job.progress = 0.99;
      }
    });

    if (!existsSync(outFile)) throw new Error('渲染结束但未产出文件');
    job.stages[0].state = 'done';
    job.stages[1].state = 'done';
    if (job.stages[2].state !== 'failed') job.stages[2].state = 'done';
    job.stages[3].state = 'done';
    job.status = 'done';
    job.progress = 1;
    job.output = { file: outFile };
    try { job.published = publishRender(outFile, { doc: filmDoc, jobId: job.id }); } catch { job.published = null; }
    job.doneAt = new Date().toISOString();
  } catch (e: any) {
    if (!job.canceled) {
      job.status = 'failed';
      job.error = String(e?.message ?? e).slice(0, 500);
    }
    job.stages.forEach((s) => {
      if (s.state === 'running' || s.state === 'pending') s.state = 'failed';
    });
    job.doneAt = new Date().toISOString();
  } finally {
    running = false;
    currentJobId = null;
    runningChild = null;
    if (queue.length) void pump();
  }
}

function runChild(args: string[], onLine: (line: string) => void): Promise<void> {
  return new Promise((resolveP, rejectP) => {
    // detached：让子进程成为独立进程组，取消时可整组杀掉
    const child = spawn(TSX, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    runningChild = child;
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      rejectP(new Error('渲染超时（30 分钟）'));
    }, 30 * 60 * 1000);

    const handle = (buf: Buffer) => {
      for (const line of buf.toString('utf8').split('\n')) {
        if (line.trim()) onLine(line);
      }
    };
    child.stdout.on('data', handle);
    child.stderr.on('data', handle);

    child.on('error', (e) => {
      clearTimeout(timer);
      rejectP(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolveP();
      else rejectP(new Error(`渲染子进程退出码 ${code}`));
    });
  });
}
