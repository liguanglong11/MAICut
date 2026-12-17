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
import { randomUUID } from 'node:crypto';
import { constants as fsConstants, copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { dataRoot } from '../assets/store.js';
import { publishRender } from './output.js';

const ROOT = resolve(import.meta.dirname, '../..');
const TSX = join(ROOT, 'node_modules/.bin/tsx');

/** Default stays build/jobs; tests / isolated runs may point this at a temp directory. */
function jobsDir(): string {
  return resolve(process.env.MAICUT_JOBS_DIR ?? join(ROOT, 'build/jobs'));
}
function jobStateFile(): string {
  return join(dataRoot(), 'render-jobs.json');
}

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
  /** Set when a persisted queued/rendering task was found after restart. */
  recoveryNeeded?: boolean;
  renderOptions?: { voDir?: string; withoutCaptions?: boolean; scale?: number };
};

const jobs = new Map<string, RenderJob>();
type QueueItem = { id: string; docPath: string; voDir?: string; withoutCaptions?: boolean; scale?: number; film?: boolean; filmDoc?: any; priority?: number; order?: number };
const queue: QueueItem[] = [];
let running = false;
let currentJobId: string | null = null;
let runningChild: import('node:child_process').ChildProcess | null = null;
let seq = 0;
let loadedStateFile: string | null = null;
let stateLoadError: string | null = null;

type PersistedJobs = { version: 1; nextSeq: number; jobs: RenderJob[] };

export class JobStateError extends Error {
  readonly code = 'JOB_STATE_UNAVAILABLE';
  readonly http = 503;

  constructor(message: string) {
    super(message);
    this.name = 'JobStateError';
  }
}

function jobSeqOf(id: string): number {
  const m = /^job_(\d+)$/.exec(id);
  return m ? Number(m[1]) : 0;
}

function maxFiledJobSeq(): number {
  try {
    return readdirSync(jobsDir()).reduce((max, name) => {
      const m = /^job_(\d+)\.(?:json|mp4)$/.exec(name);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
  } catch {
    return 0;
  }
}

function parsePersistedJobs(raw: string): PersistedJobs {
  const parsed: any = JSON.parse(raw);
  if (!parsed || parsed.version !== 1 || !Number.isInteger(parsed.nextSeq) || parsed.nextSeq < 1 || !Array.isArray(parsed.jobs)) {
    throw new Error('render-jobs.json 结构无效');
  }
  const statuses = ['queued', 'rendering', 'done', 'failed', 'canceled'];
  for (const job of parsed.jobs) {
    if (!job || typeof job.id !== 'string' || !/^job_\d+$/.test(job.id)
      || typeof job.status !== 'string' || !statuses.includes(job.status) || !Array.isArray(job.stages)) {
      throw new Error('render-jobs.json 包含无效的 job 记录');
    }
  }
  return parsed as PersistedJobs;
}

/**
 * Load once per process (or after a test changes MAICUT_DATA).
 * A queued/rendering job left by a crashed process is never treated as successful:
 * it is marked failed with recoveryNeeded so a human can inspect/resubmit it.
 */
function ensureLoaded(): void {
  const file = jobStateFile();
  if (loadedStateFile === file) {
    if (stateLoadError) throw new JobStateError(stateLoadError);
    return;
  }
  loadedStateFile = file;
  stateLoadError = null;
  jobs.clear();
  seq = 0;
  let changed = false;
  try {
    const saved = parsePersistedJobs(readFileSync(file, 'utf8'));
    for (const job of saved.jobs) {
      jobs.set(job.id, job);
      seq = Math.max(seq, jobSeqOf(job.id));
    }
    seq = Math.max(seq, Math.max(0, Number(saved.nextSeq ?? 1) - 1));
  } catch (e: any) {
    if (e?.code === 'ENOENT') {
      // First start: only an explicit ENOENT means the state file does not exist yet.
    } else {
      jobs.clear();
      seq = 0;
      stateLoadError = `任务状态恢复失败：无法读取或验证 ${file}（${String(e?.message ?? e)}）。原文件未改动，请人工检查后重试`;
      throw new JobStateError(stateLoadError);
    }
  }
  seq = Math.max(seq, maxFiledJobSeq());
  for (const job of jobs.values()) {
    if (job.status !== 'queued' && job.status !== 'rendering') continue;
    job.status = 'failed';
    job.recoveryNeeded = true;
    job.error = '服务重启时任务未完成，需要人工检查或重新提交';
    job.doneAt = new Date().toISOString();
    for (const stage of job.stages ?? []) {
      if (stage.state === 'pending' || stage.state === 'running') stage.state = 'failed';
    }
    changed = true;
  }
  if (changed) saveJobs();
}

function saveJobs(): void {
  if (stateLoadError) throw new JobStateError(stateLoadError);
  const file = jobStateFile();
  const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try {
    mkdirSync(dirname(file), { recursive: true });
    stateWriteFs.writeFileSync(tmp, JSON.stringify({ version: 1, nextSeq: seq + 1, jobs: [...jobs.values()] } satisfies PersistedJobs, null, 2));
    stateWriteFs.renameSync(tmp, file);
  } catch (e: any) {
    try { rmSync(tmp, { force: true }); } catch { /* ignore */ }
    stateLoadError = `任务状态持久化失败：无法写入 ${file}（${String(e?.message ?? e)}）。已停止 Job 操作，请检查文件系统后重启`;
    throw new JobStateError(stateLoadError);
  }
}

function nextJobId(): string {
  let n = seq + 1;
  while (existsSync(join(jobsDir(), `job_${n}.json`)) || existsSync(join(jobsDir(), `job_${n}.mp4`))) n++;
  seq = n;
  return `job_${n}`;
}

type CommitFs = {
  linkSync: typeof linkSync;
  copyFileSync: typeof copyFileSync;
  rmSync: typeof rmSync;
  existsSync: typeof existsSync;
};


/** Test-only state write/rename fault injection; production uses node:fs. */
type StateWriteFs = { writeFileSync: typeof writeFileSync; renameSync: typeof renameSync };
let stateWriteFs: StateWriteFs = { writeFileSync, renameSync };
/** Test-only state write/rename fault injection; call with {} to restore defaults. */
export function __setStateWriteFsForTests(overrides: Partial<StateWriteFs> = {}): void {
  stateWriteFs = { writeFileSync, renameSync, ...overrides };
}
/** Test-only runtime snapshot for asserting finally-reset behavior. */
export function __getRenderRuntimeForTests() { return { running, queueLength: queue.length, stateLoadError }; }

let runChildOverride: typeof runChild | null = null;
/** Test-only runner injection for pump tests. */
export function __setRunChildForTests(fn: typeof runChild | null = null): void { runChildOverride = fn; }

/** Atomically expose a completed render under its final name without ever overwriting a file. */
export function commitRenderedOutput(tempOutFile: string, outFile: string, fsOps: Partial<CommitFs> = {}): void {
  const ops = { linkSync, copyFileSync, rmSync, existsSync, ...fsOps };
  try {
    ops.linkSync(tempOutFile, outFile);
  } catch (e: any) {
    if (e?.code === 'EEXIST') throw new Error(`输出文件已存在，拒绝覆盖: ${outFile}`);
    if (e?.code !== 'EXDEV' && e?.code !== 'EPERM' && e?.code !== 'ENOTSUP') throw e;
    const existedBefore = ops.existsSync(outFile);
    try {
      ops.copyFileSync(tempOutFile, outFile, fsConstants.COPYFILE_EXCL);
    } catch (copyError: any) {
      // COPYFILE_EXCL refuses a pre-existing destination. Only remove a partial file if
      // this call saw no destination before starting, so existing outputs are never touched.
      if (copyError?.code === 'EEXIST') throw new Error(`输出文件已存在，拒绝覆盖: ${outFile}`);
      if (!existedBefore && ops.existsSync(outFile)) {
        try { ops.rmSync(outFile, { force: true }); } catch { /* ignore */ }
      }
      throw copyError;
    }
  }
  ops.rmSync(tempOutFile, { force: true });
}

export function getJob(id: string): RenderJob | undefined {
  ensureLoaded();
  return jobs.get(id);
}

export function listJobs(): RenderJob[] {
  ensureLoaded();
  return [...jobs.values()];
}

export function jobFile(id: string): string | null {
  ensureLoaded();
  const j = jobs.get(id);
  return j?.output?.file && existsSync(j.output.file) ? j.output.file : null;
}

export function enqueueRender(docId: string, version: number, doc: unknown, opts: { voDir?: string; withoutCaptions?: boolean; scale?: number; priority?: number } = {}): RenderJob {
  ensureLoaded();
  mkdirSync(jobsDir(), { recursive: true });
  const disabled = process.env.RENDER_DISABLED === '1';
  const previousSeq = seq;
  const id = nextJobId();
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
    renderOptions: { ...(opts.voDir !== undefined ? { voDir: opts.voDir } : {}), ...(opts.withoutCaptions !== undefined ? { withoutCaptions: opts.withoutCaptions } : {}), ...(opts.scale !== undefined ? { scale: opts.scale } : {}) },
  };
  const docPath = join(jobsDir(), `${id}.json`);
  let docCreated = false;
  try {
    if (!disabled) {
      writeFileSync(docPath, JSON.stringify(doc, null, 2), { flag: 'wx' });
      docCreated = true;
    }
    if (disabled) {
      job.stages[0].state = 'pending';
      job.stages[0].detail = 'RENDER_DISABLED=1（测试模式，不真渲）';
    }
    jobs.set(id, job);
    if (!disabled) {
      /** HUD 只在 Film 合成层存在；ShotClip 不含 HUD。启用 HUD 的项目必须整片渲染。 */
      const film = !!(doc as any)?.project?.hud?.on;
      queue.push({ id, docPath, voDir: opts.voDir, withoutCaptions: !!(opts as any).withoutCaptions, scale: opts.scale, film, filmDoc: doc, priority: opts.priority ?? 0, order: seq });
      queue.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || (a.order ?? 0) - (b.order ?? 0));
    }
    saveJobs();
    if (!disabled) void pump();
    return job;
  } catch (e) {
    jobs.delete(id);
    seq = previousSeq;
    const qi = queue.findIndex((x) => x.id === id);
    if (qi >= 0) queue.splice(qi, 1);
    if (docCreated) { try { rmSync(docPath, { force: true }); } catch { /* ignore */ } }
    throw e;
  }
}

export function cancelJob(id: string): boolean {
  ensureLoaded();
  const job = jobs.get(id);
  if (!job) return false;
  if (job.status === 'queued') {
    const i = queue.findIndex((q) => q.id === id);
    if (i >= 0) queue.splice(i, 1);
    job.status = 'canceled';
    job.canceled = true;
    job.error = '已取消（排队中）';
    job.doneAt = new Date().toISOString();
    saveJobs();
    return true;
  }
  if (job.status === 'rendering' && currentJobId === id && runningChild) {
    job.status = 'canceled';
    job.canceled = true;
    job.error = '已取消（渲染中）';
    killRenderProcessGroup(runningChild);
    saveJobs();
    return true;
  }
  return false;
}

// 杀整个进程组：只杀 tsx 包装进程会留下 remotion/ffmpeg 孙进程，队列卡死
function killRenderProcessGroup(child: import('node:child_process').ChildProcess): void {
  try {
    if (child.pid) process.kill(-child.pid, 'SIGKILL');
    else child.kill('SIGKILL');
  } catch {
    try { child.kill('SIGKILL'); } catch { /* ignore */ }
  }
}

async function pump() {
  if (running || stateLoadError) return;
  const item = queue.shift();
  if (!item) return;
  running = true;
  currentJobId = item.id;
  const { id, docPath, voDir, withoutCaptions, scale, film, filmDoc } = item;
  const job = jobs.get(id);
  let outFile = '';
  let tempOutFile = '';
  let finalCommitted = false;
  let completionPersisted = false;
  try {
    if (!job) throw new Error(`队列任务不存在: ${id}`);
    ensureLoaded();
    job.status = 'rendering';
    job.startedAt = new Date().toISOString();
    job.stages[0].state = 'running';
    job.stages[0].detail = film ? '整片渲染（HUD）' : '计算指纹 / 查缓存';
    saveJobs();

    outFile = join(jobsDir(), `${id}.mp4`);
    tempOutFile = join(jobsDir(), `${id}.tmp-${randomUUID()}.mp4`);
    const args = film
      ? ['remotion/scripts/render-document.ts', '--doc', docPath, '--out', tempOutFile]
      : ['remotion/scripts/render-incremental.ts', '--doc', docPath, '--out', tempOutFile, '--cache', join(ROOT, 'build/cache')];
    if (voDir) args.push('--vo', voDir);
    if (withoutCaptions) args.push('--no-captions');
    if (scale && scale !== 1) args.push('--scale', String(scale));

    if (existsSync(outFile)) throw new Error(`输出文件已存在，拒绝覆盖: ${outFile}`);
    const runner = runChildOverride ?? runChild;
    await runner(args, (line) => {
      const m = line.match(/render\s+(s\d+)\s+([\d.]+)s/);
      if (m) {
        job.stages[0].detail = `渲染 ${m[1]}`;
        job.progress = Math.min(0.85, job.progress + 0.2);
        saveJobs();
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
      saveJobs();
    });

    if (!existsSync(tempOutFile)) throw new Error('渲染结束但未产出临时文件');
    if (statSync(tempOutFile).size === 0) throw new Error('渲染临时输出为空');
    // Commit only the completed temp file. Never overwrite a pre-existing final output.
    commitRenderedOutput(tempOutFile, outFile);
    finalCommitted = true;
    job.stages[0].state = 'done';
    job.stages[1].state = 'done';
    if (job.stages[2].state !== 'failed') job.stages[2].state = 'done';
    job.stages[3].state = 'done';
    job.status = 'done';
    job.progress = 1;
    job.output = { file: outFile };
    job.doneAt = new Date().toISOString();
    // 完成态必须先持久化；归档是可选的后续副作用，不能先于权威 job 状态发生。
    saveJobs();
    completionPersisted = true;
    try { job.published = publishRender(outFile, { doc: filmDoc, jobId: job.id }); } catch { job.published = null; }
    saveJobs();
  } catch (e: any) {
    if (finalCommitted && !completionPersisted) {
      // 完成态没有落盘；删除本次刚提交、尚未被权威状态登记的 final，避免孤儿产物。
      try { rmSync(outFile, { force: true }); } catch { /* ignore */ }
    }
    if (stateLoadError) {
      // State is no longer trustworthy. Never persist guessed success/failure or run more jobs.
      if (tempOutFile) { try { rmSync(tempOutFile, { force: true }); } catch { /* ignore */ } }
      console.error(`[render] job ${id} stopped because job state is unavailable: ${stateLoadError}`);
    } else {
      try { rmSync(tempOutFile, { force: true }); } catch { /* ignore */ }
      if (job) {
        if (!job.canceled) {
          job.status = 'failed';
          job.output = null;
          job.error = String(e?.message ?? e).slice(0, 500);
        }
        job.stages.forEach((s) => {
          if (s.state === 'running' || s.state === 'pending') s.state = 'failed';
        });
        job.doneAt = new Date().toISOString();
        try { saveJobs(); } catch (saveError: any) {
          console.error(`[render] job ${id} could not persist its failure state: ${String(saveError?.message ?? saveError)}`);
        }
      }
    }
  } finally {
    running = false;
    currentJobId = null;
    runningChild = null;
    if (queue.length && !stateLoadError) void pump();
  }
}

export function runChild(args: string[], onLine: (line: string) => void): Promise<void> {
  return new Promise((resolveP, rejectP) => {
    // detached：让子进程成为独立进程组，取消时可整组杀掉
    const child = spawn(TSX, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    runningChild = child;
    let settled = false;
    const settle = (fn: (value: any) => void, value: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const fail = (e: any) => {
      if (settled) return;
      killRenderProcessGroup(child);
      settle(rejectP, e);
    };
    const timer = setTimeout(() => fail(new Error('渲染超时（30 分钟）')), 30 * 60 * 1000);

    const handle = (buf: Buffer) => {
      if (settled) return;
      for (const line of buf.toString('utf8').split('\n')) {
        if (!line.trim()) continue;
        try { onLine(line); } catch (e) { fail(e); return; }
      }
    };
    child.stdout.on('data', handle);
    child.stderr.on('data', handle);

    child.on('error', (e) => fail(e));
    child.on('close', (code) => {
      if (settled) return;
      if (code === 0) settle(resolveP, undefined);
      else settle(rejectP, new Error(`渲染子进程退出码 ${code}`));
    });
  });
}
