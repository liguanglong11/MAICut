# MAICUT — P0.5-04 G1 Production Safety — Independent Code-Review Extraction

**Read-only extraction.** Every code block below was read with `git show db5612c…:<path>` at the target commit. No source/test file, index, branch, or Git history was changed while extracting. Tests were not re-run. Leading numbers in code blocks are the original target line numbers (the vertical bar and numbers are not source text); the code otherwise preserves the target bytes.

- Repository: `liguanglong11/MAICut`
- Target commit: `db5612c471315613a5d74a585605f70d90f8c7f6`
- Parent: `be24efa5261b88ae700072608dd5da3eddfc460a`
- Tree: `556cc6a6fddabc679a16c4296009d91e3814af10`
- Target message: `MAICUT: G1 Production Safety fixes on complete master baseline`
- This is the full-master-baseline commit (666 tracked files), not a sparse review snapshot.

## File inventory and SHA-256 (target commit bytes)

| File | Lines | SHA-256 |
|---|---:|---|
| `src/server/render.ts` | 422 | `99a44c8ad57447b9b2f00f247f87c2e621929a03674e7c04f49fc4be887b2266` |
| `src/server/output.ts` | 52 | `253e3abbe246f83fb014123892a65b8d88f884e273dfa3514b86fad7bc36fc86` |
| `src/assets/store.ts` | 114 | `a10bcae0194b5237673a194feb87edcb09a0aac913a8ac7bbef1a051d6857a84` |
| `src/server/render.test.ts` | 249 | `285bfc6e58045ab9ad4a558b369712206d5f62ea6a1bb74d3e8136f1c79165a7` |
| `src/server/output.test.ts` | 40 | `75c7da5b71ec5e47689c6903ecc3d319d459e10593715ca5589bb5d20915fd1e` |
| `src/assets/store.test.ts` | 59 | `851ef868a5b14e1cf858eb6a3ea7bd4c364917c79d06866938eab9299a3037c1` |
| `remotion/scripts/render-document.ts` | 101 | `f7b8da9731a6e6dfdf3049c0e946f893b1c1dc09a0d7033cbbb22e01daec0e75` |
| `remotion/scripts/render-incremental.ts` | 264 | `655cc426f77eda0222ba8c88591ea57ac8fca4f51274d13981204b67b01da36b` |
| `remotion/scripts/render-segmented.ts` | 74 | `4b7ed5308ef751b45d43ec9f1c5376aaced1a6205763565846f239b8968c4469` |
| `remotion/scripts/render-still.ts` | 35 | `13d4598d566d2d1b747baf828ba7f684c105953be221d4e767d784729127bb7f` |
| `remotion/scripts/still-server.ts` | 60 | `9300ffc4dabba5d2d050ec8903e01313312e68e54731ce4a99ad6c1ebec52472` |

## 1. `src/server/render.ts` — complete target file (lines 1–422)

This complete file contains the persistence state, load/validation, atomic save, ID allocation, enqueue/cancel transitions, pump/commit/failure paths, and child process handling requested for review.

### Key anchors

| Function / state | Target lines |
|---|---:|
| path helpers `jobsDir` / `jobStateFile` | 21–27 |
| `RenderStage` / `RenderJob` / in-memory state | 29–60 |
| `JobStateError` | 62–70 |
| `jobSeqOf` / `maxFiledJobSeq` / `parsePersistedJobs` | 72–101 |
| `ensureLoaded` (direct read, ENOENT-only absent, fail-closed recovery) | 108–149 |
| `saveJobs` (tmp + rename) | 151–164 |
| `nextJobId` | 165–178 |
| `commitRenderedOutput` (link / COPYFILE_EXCL fallback / cleanup) | 180–201 |
| `getJob` / `listJobs` / `jobFile` | 203–217 |
| `enqueueRender` | 219–265 |
| `cancelJob` | 267–296 |
| `pump` (render status/commit/publish/failure/recovery) | 298–392 |
| `runChild` | 394–422 |

#### `src/server/render.ts:1-422`

```ts
   1 | /**
   2 |  * 渲染任务（P2 接口化）
   3 |  *
   4 |  * 思路：**不把 Remotion 塞进服务进程**，而是把 doc 落盘后调子进程
   5 |  * `remotion/scripts/render-incremental.ts` 渲染。好处：
   6 |  *   - 崩溃隔离（渲染挂掉不拖垮 API）
   7 |  *   - 不依赖 root 的 node_modules 里有 @remotion/*
   8 |  *
   9 |  * 队列串行：同一时刻只跑一个渲染（两个进程抢 .bundle 会互相破坏，已踩过）。
  10 |  */
  11 | import { spawn } from 'node:child_process';
  12 | import { randomUUID } from 'node:crypto';
  13 | import { constants as fsConstants, copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
  14 | import { dirname, join, resolve } from 'node:path';
  15 | import { dataRoot } from '../assets/store.js';
  16 | import { publishRender } from './output.js';
  17 | 
  18 | const ROOT = resolve(import.meta.dirname, '../..');
  19 | const TSX = join(ROOT, 'node_modules/.bin/tsx');
  20 | 
  21 | /** Default stays build/jobs; tests / isolated runs may point this at a temp directory. */
  22 | function jobsDir(): string {
  23 |   return resolve(process.env.MAICUT_JOBS_DIR ?? join(ROOT, 'build/jobs'));
  24 | }
  25 | function jobStateFile(): string {
  26 |   return join(dataRoot(), 'render-jobs.json');
  27 | }
  28 | 
  29 | export type RenderStage = { key: string; state: 'pending' | 'running' | 'done' | 'failed'; detail?: string };
  30 | export type RenderJob = {
  31 |   id: string;
  32 |   docId: string;
  33 |   version: number;
  34 |   status: 'queued' | 'rendering' | 'done' | 'failed' | 'canceled';
  35 |   canceled?: boolean;
  36 |   progress: number;
  37 |   stages: RenderStage[];
  38 |   output: { file: string; sizeMB?: number } | null;
  39 |   published?: string | null;
  40 |   error?: string;
  41 |   createdAt: string;
  42 |   startedAt?: string;
  43 |   doneAt?: string;
  44 |   priority?: number;
  45 |   /** Set when a persisted queued/rendering task was found after restart. */
  46 |   recoveryNeeded?: boolean;
  47 |   renderOptions?: { voDir?: string; withoutCaptions?: boolean; scale?: number };
  48 | };
  49 | 
  50 | const jobs = new Map<string, RenderJob>();
  51 | type QueueItem = { id: string; docPath: string; voDir?: string; withoutCaptions?: boolean; scale?: number; film?: boolean; filmDoc?: any; priority?: number; order?: number };
  52 | const queue: QueueItem[] = [];
  53 | let running = false;
  54 | let currentJobId: string | null = null;
  55 | let runningChild: import('node:child_process').ChildProcess | null = null;
  56 | let seq = 0;
  57 | let loadedStateFile: string | null = null;
  58 | let stateLoadError: string | null = null;
  59 | 
  60 | type PersistedJobs = { version: 1; nextSeq: number; jobs: RenderJob[] };
  61 | 
  62 | export class JobStateError extends Error {
  63 |   readonly code = 'JOB_STATE_UNAVAILABLE';
  64 |   readonly http = 503;
  65 | 
  66 |   constructor(message: string) {
  67 |     super(message);
  68 |     this.name = 'JobStateError';
  69 |   }
  70 | }
  71 | 
  72 | function jobSeqOf(id: string): number {
  73 |   const m = /^job_(\d+)$/.exec(id);
  74 |   return m ? Number(m[1]) : 0;
  75 | }
  76 | 
  77 | function maxFiledJobSeq(): number {
  78 |   try {
  79 |     return readdirSync(jobsDir()).reduce((max, name) => {
  80 |       const m = /^job_(\d+)\.(?:json|mp4)$/.exec(name);
  81 |       return m ? Math.max(max, Number(m[1])) : max;
  82 |     }, 0);
  83 |   } catch {
  84 |     return 0;
  85 |   }
  86 | }
  87 | 
  88 | function parsePersistedJobs(raw: string): PersistedJobs {
  89 |   const parsed: any = JSON.parse(raw);
  90 |   if (!parsed || parsed.version !== 1 || !Number.isInteger(parsed.nextSeq) || parsed.nextSeq < 1 || !Array.isArray(parsed.jobs)) {
  91 |     throw new Error('render-jobs.json 结构无效');
  92 |   }
  93 |   const statuses = ['queued', 'rendering', 'done', 'failed', 'canceled'];
  94 |   for (const job of parsed.jobs) {
  95 |     if (!job || typeof job.id !== 'string' || !/^job_\d+$/.test(job.id)
  96 |       || typeof job.status !== 'string' || !statuses.includes(job.status) || !Array.isArray(job.stages)) {
  97 |       throw new Error('render-jobs.json 包含无效的 job 记录');
  98 |     }
  99 |   }
 100 |   return parsed as PersistedJobs;
 101 | }
 102 | 
 103 | /**
 104 |  * Load once per process (or after a test changes MAICUT_DATA).
 105 |  * A queued/rendering job left by a crashed process is never treated as successful:
 106 |  * it is marked failed with recoveryNeeded so a human can inspect/resubmit it.
 107 |  */
 108 | function ensureLoaded(): void {
 109 |   const file = jobStateFile();
 110 |   if (loadedStateFile === file) {
 111 |     if (stateLoadError) throw new JobStateError(stateLoadError);
 112 |     return;
 113 |   }
 114 |   loadedStateFile = file;
 115 |   stateLoadError = null;
 116 |   jobs.clear();
 117 |   seq = 0;
 118 |   let changed = false;
 119 |   try {
 120 |     const saved = parsePersistedJobs(readFileSync(file, 'utf8'));
 121 |     for (const job of saved.jobs) {
 122 |       jobs.set(job.id, job);
 123 |       seq = Math.max(seq, jobSeqOf(job.id));
 124 |     }
 125 |     seq = Math.max(seq, Math.max(0, Number(saved.nextSeq ?? 1) - 1));
 126 |   } catch (e: any) {
 127 |     if (e?.code === 'ENOENT') {
 128 |       // First start: only an explicit ENOENT means the state file does not exist yet.
 129 |     } else {
 130 |       jobs.clear();
 131 |       seq = 0;
 132 |       stateLoadError = `任务状态恢复失败：无法读取或验证 ${file}（${String(e?.message ?? e)}）。原文件未改动，请人工检查后重试`;
 133 |       throw new JobStateError(stateLoadError);
 134 |     }
 135 |   }
 136 |   seq = Math.max(seq, maxFiledJobSeq());
 137 |   for (const job of jobs.values()) {
 138 |     if (job.status !== 'queued' && job.status !== 'rendering') continue;
 139 |     job.status = 'failed';
 140 |     job.recoveryNeeded = true;
 141 |     job.error = '服务重启时任务未完成，需要人工检查或重新提交';
 142 |     job.doneAt = new Date().toISOString();
 143 |     for (const stage of job.stages ?? []) {
 144 |       if (stage.state === 'pending' || stage.state === 'running') stage.state = 'failed';
 145 |     }
 146 |     changed = true;
 147 |   }
 148 |   if (changed) saveJobs();
 149 | }
 150 | 
 151 | function saveJobs(): void {
 152 |   if (stateLoadError) throw new JobStateError(stateLoadError);
 153 |   const file = jobStateFile();
 154 |   mkdirSync(dirname(file), { recursive: true });
 155 |   const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`;
 156 |   try {
 157 |     writeFileSync(tmp, JSON.stringify({ version: 1, nextSeq: seq + 1, jobs: [...jobs.values()] } satisfies PersistedJobs, null, 2));
 158 |     renameSync(tmp, file);
 159 |   } catch (e) {
 160 |     try { rmSync(tmp, { force: true }); } catch { /* ignore */ }
 161 |     throw e;
 162 |   }
 163 | }
 164 | 
 165 | function nextJobId(): string {
 166 |   let n = seq + 1;
 167 |   while (existsSync(join(jobsDir(), `job_${n}.json`)) || existsSync(join(jobsDir(), `job_${n}.mp4`))) n++;
 168 |   seq = n;
 169 |   return `job_${n}`;
 170 | }
 171 | 
 172 | type CommitFs = {
 173 |   linkSync: typeof linkSync;
 174 |   copyFileSync: typeof copyFileSync;
 175 |   rmSync: typeof rmSync;
 176 |   existsSync: typeof existsSync;
 177 | };
 178 | 
 179 | /** Atomically expose a completed render under its final name without ever overwriting a file. */
 180 | export function commitRenderedOutput(tempOutFile: string, outFile: string, fsOps: Partial<CommitFs> = {}): void {
 181 |   const ops = { linkSync, copyFileSync, rmSync, existsSync, ...fsOps };
 182 |   try {
 183 |     ops.linkSync(tempOutFile, outFile);
 184 |   } catch (e: any) {
 185 |     if (e?.code === 'EEXIST') throw new Error(`输出文件已存在，拒绝覆盖: ${outFile}`);
 186 |     if (e?.code !== 'EXDEV' && e?.code !== 'EPERM' && e?.code !== 'ENOTSUP') throw e;
 187 |     const existedBefore = ops.existsSync(outFile);
 188 |     try {
 189 |       ops.copyFileSync(tempOutFile, outFile, fsConstants.COPYFILE_EXCL);
 190 |     } catch (copyError: any) {
 191 |       // COPYFILE_EXCL refuses a pre-existing destination. Only remove a partial file if
 192 |       // this call saw no destination before starting, so existing outputs are never touched.
 193 |       if (copyError?.code === 'EEXIST') throw new Error(`输出文件已存在，拒绝覆盖: ${outFile}`);
 194 |       if (!existedBefore && ops.existsSync(outFile)) {
 195 |         try { ops.rmSync(outFile, { force: true }); } catch { /* ignore */ }
 196 |       }
 197 |       throw copyError;
 198 |     }
 199 |   }
 200 |   ops.rmSync(tempOutFile, { force: true });
 201 | }
 202 | 
 203 | export function getJob(id: string): RenderJob | undefined {
 204 |   ensureLoaded();
 205 |   return jobs.get(id);
 206 | }
 207 | 
 208 | export function listJobs(): RenderJob[] {
 209 |   ensureLoaded();
 210 |   return [...jobs.values()];
 211 | }
 212 | 
 213 | export function jobFile(id: string): string | null {
 214 |   ensureLoaded();
 215 |   const j = jobs.get(id);
 216 |   return j?.output?.file && existsSync(j.output.file) ? j.output.file : null;
 217 | }
 218 | 
 219 | export function enqueueRender(docId: string, version: number, doc: unknown, opts: { voDir?: string; withoutCaptions?: boolean; scale?: number; priority?: number } = {}): RenderJob {
 220 |   ensureLoaded();
 221 |   mkdirSync(jobsDir(), { recursive: true });
 222 |   const disabled = process.env.RENDER_DISABLED === '1';
 223 |   const id = nextJobId();
 224 |   const job: RenderJob = {
 225 |     id,
 226 |     docId,
 227 |     version,
 228 |     status: 'queued',
 229 |     progress: 0,
 230 |     priority: opts.priority ?? 0,
 231 |     stages: [
 232 |       { key: 'clips', state: 'pending' },
 233 |       { key: 'assemble', state: 'pending' },
 234 |       { key: 'qc', state: 'pending' },
 235 |       { key: 'done', state: 'pending' },
 236 |     ],
 237 |     output: null,
 238 |     createdAt: new Date().toISOString(),
 239 |     renderOptions: { ...(opts.voDir !== undefined ? { voDir: opts.voDir } : {}), ...(opts.withoutCaptions !== undefined ? { withoutCaptions: opts.withoutCaptions } : {}), ...(opts.scale !== undefined ? { scale: opts.scale } : {}) },
 240 |   };
 241 |   jobs.set(id, job);
 242 |   saveJobs();
 243 | 
 244 |   if (disabled) {
 245 |     job.stages[0].state = 'pending';
 246 |     job.stages[0].detail = 'RENDER_DISABLED=1（测试模式，不真渲）';
 247 |     saveJobs();
 248 |     return job;
 249 |   }
 250 |   const docPath = join(jobsDir(), `${id}.json`);
 251 |   try {
 252 |     writeFileSync(docPath, JSON.stringify(doc, null, 2), { flag: 'wx' });
 253 |   } catch (e) {
 254 |     jobs.delete(id);
 255 |     saveJobs();
 256 |     throw e;
 257 |   }
 258 |   /** HUD 只在 Film 合成层存在；ShotClip 不含 HUD。启用 HUD 的项目必须整片渲染。 */
 259 |   const film = !!(doc as any)?.project?.hud?.on;
 260 |   queue.push({ id, docPath, voDir: opts.voDir, withoutCaptions: !!(opts as any).withoutCaptions, scale: opts.scale, film, filmDoc: doc, priority: opts.priority ?? 0, order: seq });
 261 |   queue.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || (a.order ?? 0) - (b.order ?? 0));
 262 |   saveJobs();
 263 |   void pump();
 264 |   return job;
 265 | }
 266 | 
 267 | export function cancelJob(id: string): boolean {
 268 |   ensureLoaded();
 269 |   const job = jobs.get(id);
 270 |   if (!job) return false;
 271 |   if (job.status === 'queued') {
 272 |     const i = queue.findIndex((q) => q.id === id);
 273 |     if (i >= 0) queue.splice(i, 1);
 274 |     job.status = 'canceled';
 275 |     job.canceled = true;
 276 |     job.error = '已取消（排队中）';
 277 |     job.doneAt = new Date().toISOString();
 278 |     saveJobs();
 279 |     return true;
 280 |   }
 281 |   if (job.status === 'rendering' && currentJobId === id && runningChild) {
 282 |     job.status = 'canceled';
 283 |     job.canceled = true;
 284 |     job.error = '已取消（渲染中）';
 285 |     // 杀整个进程组：只杀 tsx 包装进程会留下 remotion/ffmpeg 孙进程，队列卡死
 286 |     try {
 287 |       if (runningChild.pid) process.kill(-runningChild.pid, 'SIGKILL');
 288 |       else runningChild.kill('SIGKILL');
 289 |     } catch {
 290 |       try { runningChild.kill('SIGKILL'); } catch { /* ignore */ }
 291 |     }
 292 |     saveJobs();
 293 |     return true;
 294 |   }
 295 |   return false;
 296 | }
 297 | 
 298 | async function pump() {
 299 |   if (running) return;
 300 |   const item = queue.shift();
 301 |   if (!item) return;
 302 |   ensureLoaded();
 303 |   running = true;
 304 |   currentJobId = item.id;
 305 |   const { id, docPath, voDir, withoutCaptions, scale, film, filmDoc } = item;
 306 |   const job = jobs.get(id)!;
 307 |   job.status = 'rendering';
 308 |   job.startedAt = new Date().toISOString();
 309 |   job.stages[0].state = 'running';
 310 |   job.stages[0].detail = film ? '整片渲染（HUD）' : '计算指纹 / 查缓存';
 311 |   saveJobs();
 312 | 
 313 |   const outFile = join(jobsDir(), `${id}.mp4`);
 314 |   const tempOutFile = join(jobsDir(), `${id}.tmp-${randomUUID()}.mp4`);
 315 |   const args = film
 316 |     ? ['remotion/scripts/render-document.ts', '--doc', docPath, '--out', tempOutFile]
 317 |     : ['remotion/scripts/render-incremental.ts', '--doc', docPath, '--out', tempOutFile, '--cache', join(ROOT, 'build/cache')];
 318 |   if (voDir) args.push('--vo', voDir);
 319 |   if (withoutCaptions) args.push('--no-captions');
 320 |   if (scale && scale !== 1) args.push('--scale', String(scale));
 321 | 
 322 |   try {
 323 |     if (existsSync(outFile)) throw new Error(`输出文件已存在，拒绝覆盖: ${outFile}`);
 324 |     await runChild(args, (line) => {
 325 |       const m = line.match(/render\s+(s\d+)\s+([\d.]+)s/);
 326 |       if (m) {
 327 |         job.stages[0].detail = `渲染 ${m[1]}`;
 328 |         job.progress = Math.min(0.85, job.progress + 0.2);
 329 |         saveJobs();
 330 |         return;
 331 |       }
 332 |       if (/拼装/.test(line)) {
 333 |         job.stages[0].state = 'done';
 334 |         job.stages[1].state = 'running';
 335 |         job.progress = 0.9;
 336 |       }
 337 |       if (/loudnorm/.test(line)) {
 338 |         job.stages[1].detail = line.trim();
 339 |         job.progress = 0.95;
 340 |       }
 341 |       if (/^QC (pass|FAIL)/.test(line)) {
 342 |         const qc = job.stages.find((s) => s.key === 'qc');
 343 |         if (qc) {
 344 |           qc.state = 'running';
 345 |           qc.detail = line.trim();
 346 |         }
 347 |       }
 348 |       if (/QC fallback/.test(line)) {
 349 |         const qc = job.stages.find((s) => s.key === 'qc');
 350 |         if (qc) qc.state = 'failed';
 351 |       }
 352 |       if (/^QC pass$/.test(line.trim())) {
 353 |         const qc = job.stages.find((s) => s.key === 'qc');
 354 |         if (qc) qc.state = 'done';
 355 |         job.progress = 0.99;
 356 |       }
 357 |       saveJobs();
 358 |     });
 359 | 
 360 |     if (!existsSync(tempOutFile)) throw new Error('渲染结束但未产出临时文件');
 361 |     if (statSync(tempOutFile).size === 0) throw new Error('渲染临时输出为空');
 362 |     // Commit only the completed temp file. Never overwrite a pre-existing final output.
 363 |     commitRenderedOutput(tempOutFile, outFile);
 364 |     job.stages[0].state = 'done';
 365 |     job.stages[1].state = 'done';
 366 |     if (job.stages[2].state !== 'failed') job.stages[2].state = 'done';
 367 |     job.stages[3].state = 'done';
 368 |     job.status = 'done';
 369 |     job.progress = 1;
 370 |     job.output = { file: outFile };
 371 |     try { job.published = publishRender(outFile, { doc: filmDoc, jobId: job.id }); } catch { job.published = null; }
 372 |     job.doneAt = new Date().toISOString();
 373 |     saveJobs();
 374 |   } catch (e: any) {
 375 |     try { rmSync(tempOutFile, { force: true }); } catch { /* ignore */ }
 376 |     if (!job.canceled) {
 377 |       job.status = 'failed';
 378 |       job.output = null;
 379 |       job.error = String(e?.message ?? e).slice(0, 500);
 380 |     }
 381 |     job.stages.forEach((s) => {
 382 |       if (s.state === 'running' || s.state === 'pending') s.state = 'failed';
 383 |     });
 384 |     job.doneAt = new Date().toISOString();
 385 |     saveJobs();
 386 |   } finally {
 387 |     running = false;
 388 |     currentJobId = null;
 389 |     runningChild = null;
 390 |     if (queue.length) void pump();
 391 |   }
 392 | }
 393 | 
 394 | function runChild(args: string[], onLine: (line: string) => void): Promise<void> {
 395 |   return new Promise((resolveP, rejectP) => {
 396 |     // detached：让子进程成为独立进程组，取消时可整组杀掉
 397 |     const child = spawn(TSX, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
 398 |     runningChild = child;
 399 |     const timer = setTimeout(() => {
 400 |       child.kill('SIGKILL');
 401 |       rejectP(new Error('渲染超时（30 分钟）'));
 402 |     }, 30 * 60 * 1000);
 403 | 
 404 |     const handle = (buf: Buffer) => {
 405 |       for (const line of buf.toString('utf8').split('\n')) {
 406 |         if (line.trim()) onLine(line);
 407 |       }
 408 |     };
 409 |     child.stdout.on('data', handle);
 410 |     child.stderr.on('data', handle);
 411 | 
 412 |     child.on('error', (e) => {
 413 |       clearTimeout(timer);
 414 |       rejectP(e);
 415 |     });
 416 |     child.on('close', (code) => {
 417 |       clearTimeout(timer);
 418 |       if (code === 0) resolveP();
 419 |       else rejectP(new Error(`渲染子进程退出码 ${code}`));
 420 |     });
 421 |   });
 422 | }
```

## 2. `src/server/output.ts` — complete target file (lines 1–52)

`publishRender` (lines 26–52) tries sequential unique destinations and uses `COPYFILE_EXCL`; the creation site and failure cleanup live in `render.ts` `pump`/`commitRenderedOutput` below.

#### `src/server/output.ts:1-52`

```ts
   1 | /** 生成视频归档：服务渲染完成后复制到用户指定的输出目录（NAS / 本机 均可）。 */
   2 | import { chmodSync, constants as fsConstants, copyFileSync, existsSync, mkdirSync } from 'node:fs';
   3 | import { homedir } from 'node:os';
   4 | import { join } from 'node:path';
   5 | 
   6 | const ROOT = join(import.meta.dirname, '../..');
   7 | 
   8 | /**
   9 |  * 默认归档目录。换机后 `/host` 不存在（Mac），写死会让每次出片都在 `publishRender` 抛 EACCES。
  10 |  * 优先级：`MAICUT_OUTPUT_DIR` → 有 NAS 挂载用 NAS → macOS 落「影片/MAICUT导出」→ 其他落 build/export。
  11 |  */
  12 | export function defaultOutputDir(opts: { platform?: string; hasNasMount?: boolean; home?: string; root?: string } = {}): string {
  13 |   const hasNasMount = opts.hasNasMount ?? existsSync('/host');
  14 |   if (hasNasMount) return '/host/剪辑素材/生成视频素材';
  15 |   const platform = opts.platform ?? process.platform;
  16 |   if (platform === 'darwin') return join(opts.home ?? homedir(), 'Movies', 'MAICUT导出');
  17 |   return join(opts.root ?? ROOT, 'build/export');
  18 | }
  19 | 
  20 | export const DEFAULT_OUTPUT_DIR = process.env.MAICUT_OUTPUT_DIR || defaultOutputDir();
  21 | 
  22 | function safe(s: string): string {
  23 |   return String(s || 'video').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60);
  24 | }
  25 | 
  26 | export function publishRender(srcFile: string, opts: { doc?: any; jobId?: string; suffix?: string; dir?: string } = {}): string | null {
  27 |   if (!existsSync(srcFile)) return null;
  28 |   const dir = opts.dir ?? DEFAULT_OUTPUT_DIR;
  29 |   try {
  30 |     mkdirSync(dir, { recursive: true });
  31 |   } catch {
  32 |     // 归档目录不可写不该让出片算失败：任务产物仍在 build/jobs/<id>.mp4
  33 |     return null;
  34 |   }
  35 |   const title = opts.doc?.project?.title || opts.doc?.meta?.title || 'MAICUT';
  36 |   const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  37 |   const job = opts.jobId ? `_${safe(opts.jobId)}` : '';
  38 |   const suffix = opts.suffix ? `_${safe(opts.suffix)}` : '';
  39 |   const stem = `${safe(title)}${job}${suffix}_${date}`;
  40 |   for (let n = 1; n < 10000; n++) {
  41 |     const dest = join(dir, n === 1 ? `${stem}.mp4` : `${stem}-${n}.mp4`);
  42 |     try {
  43 |       copyFileSync(srcFile, dest, fsConstants.COPYFILE_EXCL);
  44 |       try { chmodSync(dest, 0o644); } catch { /* NAS 可能不支持 chmod */ }
  45 |       return dest;
  46 |     } catch (e: any) {
  47 |       if (e?.code === 'EEXIST') continue;
  48 |       throw e;
  49 |     }
  50 |   }
  51 |   throw new Error('归档文件名冲突过多，拒绝覆盖');
  52 | }
```

## 3. `src/assets/store.ts` — staged public helpers and call context

Relevant imports/paths are lines 10–17; `syncAssetsToPublic` is lines 68–91; `stageRenderPublicDir` is lines 93–114. These functions are synchronous; cleanup is returned as a closure and the entrypoints register it on process exit.

#### `src/assets/store.ts:10-17`

```ts
  10 | import { createHash } from 'node:crypto';
  11 | import { closeSync, constants as fsConstants, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
  12 | import { tmpdir } from 'node:os';
  13 | import { join, resolve } from 'node:path';
  14 | 
  15 | export function dataRoot(): string {
  16 |   return resolve(process.env.MAICUT_DATA ?? join(import.meta.dirname, '../..', 'data'));
  17 | }
```

#### `src/assets/store.ts:68-114`

```ts
  68 | /** 渲染前同步：data/assets → <publicDir>/assets */
  69 | export function syncAssetsToPublic(publicDir: string) {
  70 |   const from = assetsDir();
  71 |   if (!existsSync(from)) return 0;
  72 |   const to = join(publicDir, 'assets');
  73 |   mkdirSync(to, { recursive: true });
  74 |   let n = 0;
  75 |   const walk = (dir: string, rel: string) => {
  76 |     for (const entry of readdirSync(dir)) {
  77 |       const src = join(dir, entry);
  78 |       const dst = join(to, rel, entry);
  79 |       if (statSync(src).isDirectory()) {
  80 |         mkdirSync(dst, { recursive: true });
  81 |         walk(src, join(rel, entry));
  82 |       } else {
  83 |         mkdirSync(join(to, rel), { recursive: true });
  84 |         copyFileSync(src, dst);
  85 |         n++;
  86 |       }
  87 |     }
  88 |   };
  89 |   walk(from, '');
  90 |   return n;
  91 | }
  92 | 
  93 | /**
  94 |  * 为一次渲染准备可写的 public 快照，绝不写 remotion/public 的跟踪源素材。
  95 |  * 先复制 public 模板（APFS 等支持时用写时复制），再向该目录同步 data/assets。
  96 |  * cleanup() 只删除本函数创建的临时目录。
  97 |  */
  98 | export function stageRenderPublicDir(sourcePublicDir: string): { dir: string; cleanup: () => void } {
  99 |   const dir = mkdtempSync(join(tmpdir(), 'maicut-render-public-'));
 100 |   const copyTree = (srcDir: string, dstDir: string) => {
 101 |     for (const entry of readdirSync(srcDir)) {
 102 |       const src = join(srcDir, entry);
 103 |       const dst = join(dstDir, entry);
 104 |       if (statSync(src).isDirectory()) {
 105 |         mkdirSync(dst, { recursive: true });
 106 |         copyTree(src, dst);
 107 |       } else {
 108 |         copyFileSync(src, dst, fsConstants.COPYFILE_FICLONE);
 109 |       }
 110 |     }
 111 |   };
 112 |   copyTree(sourcePublicDir, dir);
 113 |   return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
 114 | }
```

## 4. Five Remotion entrypoints — staged publicDir use

Every entrypoint makes a temporary public snapshot from `remotion/public`, registers the exit cleanup via process.once, then syncs `data/assets` into the staged directory and passes that `publicDir` to `ensureBundle` and subsequent reads. No entrypoint passes the original Git-tracked `remotion/public` to a writer.

### `remotion/scripts/render-document.ts`

#### `remotion/scripts/render-document.ts:14-14`

```ts
  14 | import { stageRenderPublicDir, syncAssetsToPublic } from '../../src/assets/store.js';
```

#### `remotion/scripts/render-document.ts:35-51`

```ts
  35 |   // 配音文件：--vo <dir> 里的 wav 拷进 remotion/public/vo/（staticFile 只认 public 目录）
  36 |   const voDir = arg('vo');
  37 |   const { dir: publicDir, cleanup: cleanupPublicDir } = stageRenderPublicDir(join(ROOT, 'remotion/public'));
  38 |   process.once('exit', cleanupPublicDir);
  39 |   if (voDir) {
  40 |     mkdirSync(join(publicDir, 'vo'), { recursive: true });
  41 |     cpSync(resolve(voDir), join(publicDir, 'vo'), {
  42 |       recursive: true,
  43 |       filter: (src) => src.endsWith('.wav') || src.endsWith('.mp3') || src.endsWith('.m4a') || !src.includes('.'),
  44 |     });
  45 |     console.log(`vo -> ${join(publicDir, 'vo')}`);
  46 |   }
  47 | 
  48 |   rmSync(BUNDLE, { recursive: true, force: true });
  49 |   const copied = syncAssetsToPublic(publicDir);
  50 |   if (copied) console.log(`assets: ${copied} 个文件同步到 public`);
  51 |   const { serveUrl } = await ensureBundle({ entryPoint: ENTRY, outDir: BUNDLE, publicDir });
```

### `remotion/scripts/render-incremental.ts`

#### `remotion/scripts/render-incremental.ts:24-24`

```ts
  24 | import { stageRenderPublicDir, syncAssetsToPublic } from '../../src/assets/store.js';
```

#### `remotion/scripts/render-incremental.ts:66-75`

```ts
  66 |   const voDir = arg('vo');
  67 |   const { dir: publicDir, cleanup: cleanupPublicDir } = stageRenderPublicDir(join(ROOT, 'remotion/public'));
  68 |   process.once('exit', cleanupPublicDir);
  69 |   if (voDir) {
  70 |     mkdirSync(join(publicDir, 'vo'), { recursive: true });
  71 |     cpSync(resolve(voDir), join(publicDir, 'vo'), {
  72 |       recursive: true,
  73 |       filter: (src) => !src.includes('.') || /\.(wav|mp3|m4a)$/.test(src),
  74 |     });
  75 |   }
```

#### `remotion/scripts/render-incremental.ts:100-114`

```ts
 100 |   if (missing.length) {
 101 |     const copied = syncAssetsToPublic(publicDir);
 102 |     if (copied) console.log(`assets: ${copied} 个文件同步到 public`);
 103 |     // 必须在 ensureBundle 之前抽帧，否则新增的 public/frames 不会被静态服务看到
 104 |     const frameFor = new Map<string, any>();
 105 |     if (process.env.RENDER_FRAME_SEQ === '1') for (const p of missing) {
 106 |       if (p.shot.kind !== 'talking' || Number(p.shot.params?.speed ?? 1) !== 1 || p.shot.params?.loop) continue;
 107 |       const src = String(p.shot.params?.src ?? '');
 108 |       const fs = prepareTalkingFrames({
 109 |         srcFile: join(publicDir, src), startSec: Number(p.shot.params?.startFromSec ?? p.shot.params?.sourceInSec ?? 0),
 110 |         durSec: p.shot.durationInFrames / fps, fps, width: frameWidth, height: frameHeight, publicDir, key: p.fp + '_' + frameWidth + 'x' + frameHeight,
 111 |       });
 112 |       if (fs) { frameFor.set(p.shot.id, fs); console.log(`  frames ${p.shot.id} ${fs.count} 张 ${(fs.extractedMs / 1000).toFixed(1)}s`); }
 113 |     }
 114 |     const { serveUrl } = await ensureBundle({ entryPoint: ENTRY, outDir: BUNDLE, publicDir });
```

#### `remotion/scripts/render-incremental.ts:160-160`

```ts
 160 |       if (frameDir && process.env.RENDER_KEEP_FRAMES !== '1') cleanupFrames(publicDir, frameDir);
```

#### `remotion/scripts/render-incremental.ts:191-191`

```ts
 191 |       inputs.push('-i', join(publicDir, m.src));
```

### `remotion/scripts/render-segmented.ts`

#### `remotion/scripts/render-segmented.ts:15-15`

```ts
  15 | import { stageRenderPublicDir, syncAssetsToPublic } from '../../src/assets/store.js';
```

#### `remotion/scripts/render-segmented.ts:36-41`

```ts
  36 |   const { dir: publicDir, cleanup: cleanupPublicDir } = stageRenderPublicDir(join(ROOT, 'remotion/public'));
  37 |   process.once('exit', cleanupPublicDir);
  38 |   rmSync(BUNDLE, { recursive: true, force: true });
  39 |   const copied = syncAssetsToPublic(publicDir);
  40 |   if (copied) console.log(`assets: ${copied} 个文件同步到 public`);
  41 |   const { serveUrl } = await ensureBundle({ entryPoint: ENTRY, outDir: BUNDLE, publicDir });
```

### `remotion/scripts/render-still.ts`

#### `remotion/scripts/render-still.ts:5-5`

```ts
   5 | import { stageRenderPublicDir, syncAssetsToPublic } from '../../src/assets/store.js';
```

#### `remotion/scripts/render-still.ts:20-26`

```ts
  20 | const { dir: publicDir, cleanup: cleanupPublicDir } = stageRenderPublicDir(join(ROOT, 'remotion/public'));
  21 | process.once('exit', cleanupPublicDir);
  22 | syncAssetsToPublic(publicDir);
  23 | const { serveUrl, reused } = await ensureBundle({
  24 |   entryPoint: join(ROOT, 'remotion/src/index.ts'),
  25 |   outDir: join(ROOT, 'remotion/.bundle'),
  26 |   publicDir,
```

### `remotion/scripts/still-server.ts`

#### `remotion/scripts/still-server.ts:12-12`

```ts
  12 | import { stageRenderPublicDir, syncAssetsToPublic } from '../../src/assets/store.js';
```

#### `remotion/scripts/still-server.ts:20-26`

```ts
  20 | const { dir: publicDir, cleanup: cleanupPublicDir } = stageRenderPublicDir(join(ROOT, 'remotion/public'));
  21 | process.once('exit', cleanupPublicDir);
  22 | syncAssetsToPublic(publicDir);
  23 | const { serveUrl, reused } = await ensureBundle({
  24 |   entryPoint: join(ROOT, 'remotion/src/index.ts'),
  25 |   outDir: join(ROOT, 'remotion/.bundle'),
  26 |   publicDir,
```

`process.once('exit', cleanupPublicDir)` is present in all five entrypoints at lines 38, 68, 37, 21, 21 respectively. It covers normal exit; the only cleanup path is the closure returned by `stageRenderPublicDir` (recursive `rmSync`).

## 5. Directly relevant automated tests

### 5.1 `src/server/render.test.ts` — complete target test file (13 cases)

#### `src/server/render.test.ts:1-249`

```ts
   1 | import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
   2 | import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
   3 | import { tmpdir } from 'node:os';
   4 | import { join } from 'node:path';
   5 | import type * as RenderModule from './render.js';
   6 | 
   7 | const ORIGINAL_ENV = {
   8 |   MAICUT_DATA: process.env.MAICUT_DATA,
   9 |   MAICUT_JOBS_DIR: process.env.MAICUT_JOBS_DIR,
  10 |   RENDER_DISABLED: process.env.RENDER_DISABLED,
  11 | };
  12 | let tempRoots: string[] = [];
  13 | 
  14 | function setupEnv() {
  15 |   const root = mkdtempSync(join(tmpdir(), 'maicut-render-test-'));
  16 |   tempRoots.push(root);
  17 |   const data = join(root, 'data');
  18 |   const jobs = join(root, 'jobs');
  19 |   mkdirSync(data, { recursive: true });
  20 |   mkdirSync(jobs, { recursive: true });
  21 |   process.env.MAICUT_DATA = data;
  22 |   process.env.MAICUT_JOBS_DIR = jobs;
  23 |   process.env.RENDER_DISABLED = '1';
  24 |   return { root, data, jobs, stateFile: join(data, 'render-jobs.json') };
  25 | }
  26 | 
  27 | async function loadRender(): Promise<typeof RenderModule> {
  28 |   return await import('./render.js') as typeof RenderModule;
  29 | }
  30 | 
  31 | beforeEach(() => {
  32 |   vi.resetModules();
  33 |   tempRoots = [];
  34 | });
  35 | 
  36 | afterEach(() => {
  37 |   for (const d of tempRoots) rmSync(d, { recursive: true, force: true });
  38 |   for (const [k, v] of Object.entries(ORIGINAL_ENV)) {
  39 |     if (v === undefined) delete process.env[k]; else process.env[k] = v;
  40 |   }
  41 |   vi.resetModules();
  42 | });
  43 | 
  44 | describe('render job persistence', () => {
  45 |   it('1. multiple created jobs have unique IDs and distinct planned output paths', async () => {
  46 |     const e = setupEnv();
  47 |     const r = await loadRender();
  48 |     const jobs = await Promise.all([1, 2, 3].map((i) => Promise.resolve().then(() => r.enqueueRender(`doc_${i}`, 1, {}))));
  49 |     expect(new Set(jobs.map((j) => j.id)).size).toBe(3);
  50 |     expect(new Set(jobs.map((j) => join(e.jobs, `${j.id}.mp4`))).size).toBe(3);
  51 |     const saved = JSON.parse(readFileSync(e.stateFile, 'utf8'));
  52 |     expect(saved.jobs).toHaveLength(3);
  53 |     expect(saved.nextSeq).toBe(4);
  54 |   });
  55 | 
  56 |   it('2. after restart new job continues above historical IDs and history is readable', async () => {
  57 |     const e = setupEnv();
  58 |     const r1 = await loadRender();
  59 |     const before = r1.enqueueRender('doc_a', 1, {});
  60 |     expect(before.id).toBe('job_1');
  61 | 
  62 |     vi.resetModules();
  63 |     const r2 = await loadRender();
  64 |     const history = r2.listJobs();
  65 |     expect(history.map((j) => j.id)).toContain('job_1');
  66 |     expect(r2.getJob('job_1')?.docId).toBe('doc_a');
  67 |     const after = r2.enqueueRender('doc_b', 1, {});
  68 |     expect(after.id).not.toBe(before.id);
  69 |     expect(after.id).toBe('job_2');
  70 |   });
  71 | 
  72 |   it('3. unfinished jobs become recovery-needed failures after restart; never success', async () => {
  73 |     const e = setupEnv();
  74 |     const r1 = await loadRender();
  75 |     r1.enqueueRender('doc_a', 1, {});
  76 |     // make the persisted job look like it was mid-render when the process died
  77 |     const saved = JSON.parse(readFileSync(e.stateFile, 'utf8'));
  78 |     saved.jobs[0].status = 'rendering';
  79 |     saved.jobs[0].stages[0].state = 'running';
  80 |     saved.jobs[0].startedAt = new Date().toISOString();
  81 |     writeFileSync(e.stateFile, JSON.stringify(saved));
  82 |     vi.resetModules();
  83 |     const r2 = await loadRender();
  84 |     const j = r2.getJob('job_1')!;
  85 |     expect(j.status).toBe('failed');
  86 |     expect(j.recoveryNeeded).toBe(true);
  87 |     expect(j.error).toContain('人工检查');
  88 |     expect(j.output).toBeNull();
  89 |     expect(j.stages[0].state).toBe('failed');
  90 |   });
  91 | 
  92 |   it('4. completed stays completed, failed stays failed after restart', async () => {
  93 |     const e = setupEnv();
  94 |     const r1 = await loadRender();
  95 |     const a = r1.enqueueRender('doc_done', 1, {});
  96 |     const b = r1.enqueueRender('doc_failed', 1, {});
  97 |     const saved = JSON.parse(readFileSync(e.stateFile, 'utf8'));
  98 |     const jd = saved.jobs.find((x: any) => x.id === a.id);
  99 |     jd.status = 'done'; jd.progress = 1; jd.output = { file: join(e.jobs, `${jd.id}.mp4`) }; jd.doneAt = new Date().toISOString();
 100 |     const jf = saved.jobs.find((x: any) => x.id === b.id);
 101 |     jf.status = 'failed'; jf.error = 'KNOWN FAILURE'; jf.doneAt = new Date().toISOString();
 102 |     writeFileSync(e.stateFile, JSON.stringify(saved));
 103 |     vi.resetModules();
 104 |     const r2 = await loadRender();
 105 |     expect(r2.getJob(a.id)?.status).toBe('done');
 106 |     expect(r2.getJob(a.id)?.recoveryNeeded).toBeUndefined();
 107 |     expect(r2.getJob(b.id)?.status).toBe('failed');
 108 |     expect(r2.getJob(b.id)?.error).toBe('KNOWN FAILURE');
 109 |     expect(r2.getJob(b.id)?.recoveryNeeded).toBeUndefined();
 110 |   });
 111 | 
 112 |   it('5. a pre-existing job output is never overwritten; allocation skips the collision', async () => {
 113 |     const e = setupEnv();
 114 |     const sentinel = join(e.jobs, 'job_1.mp4');
 115 |     writeFileSync(sentinel, 'PRE-EXISTING-OUTPUT');
 116 |     const r = await loadRender();
 117 |     const j = r.enqueueRender('doc_new', 1, {});
 118 |     expect(j.id).not.toBe('job_1');
 119 |     expect(readFileSync(sentinel, 'utf8')).toBe('PRE-EXISTING-OUTPUT');
 120 |   });
 121 | 
 122 |   it('6. commitRenderedOutput refuses to overwrite; successful commit removes temp', async () => {
 123 |     const e = setupEnv();
 124 |     const r = await loadRender();
 125 |     const temp = join(e.jobs, 'candidate.tmp.mp4');
 126 |     const final = join(e.jobs, 'job_9.mp4');
 127 |     writeFileSync(temp, 'NEW-BYTES');
 128 |     writeFileSync(final, 'OLD-BYTES');
 129 |     expect(() => r.commitRenderedOutput(temp, final)).toThrow(/拒绝覆盖/);
 130 |     expect(readFileSync(final, 'utf8')).toBe('OLD-BYTES');
 131 |     expect(existsSync(temp)).toBe(true);
 132 |     rmSync(final);
 133 |     r.commitRenderedOutput(temp, final);
 134 |     expect(readFileSync(final, 'utf8')).toBe('NEW-BYTES');
 135 |     expect(existsSync(temp)).toBe(false);
 136 |   });
 137 | 
 138 |   it('7. corrupt state JSON is reported, blocks writes, and is never overwritten', async () => {
 139 |     const e = setupEnv();
 140 |     const corrupt = '{"version":1,"nextSeq":1,"jobs":[';
 141 |     writeFileSync(e.stateFile, corrupt);
 142 |     const r = await loadRender();
 143 | 
 144 |     let error: any;
 145 |     try { r.listJobs(); } catch (err) { error = err; }
 146 |     expect(error?.code).toBe('JOB_STATE_UNAVAILABLE');
 147 |     expect(error?.http).toBe(503);
 148 |     expect(String(error?.message)).toContain('状态恢复失败');
 149 |     expect(() => r.enqueueRender('doc_new', 1, {})).toThrow(/状态恢复失败/);
 150 |     expect(readFileSync(e.stateFile, 'utf8')).toBe(corrupt);
 151 |     expect(existsSync(join(e.jobs, 'job_1.json'))).toBe(false);
 152 |   });
 153 | 
 154 |   it('8. unreadable state file (EISDIR) is reported and left untouched', async () => {
 155 |     const e = setupEnv();
 156 |     mkdirSync(e.stateFile);
 157 |     writeFileSync(join(e.stateFile, 'marker'), 'KEEP');
 158 |     const r = await loadRender();
 159 | 
 160 |     expect(() => r.listJobs()).toThrow(/状态恢复失败/);
 161 |     expect(() => r.enqueueRender('doc_new', 1, {})).toThrow(/状态恢复失败/);
 162 |     expect(existsSync(e.stateFile)).toBe(true);
 163 |     expect(readFileSync(join(e.stateFile, 'marker'), 'utf8')).toBe('KEEP');
 164 |     expect(existsSync(join(e.jobs, 'job_1.json'))).toBe(false);
 165 |   });
 166 | 
 167 |   it('9. structurally invalid state is reported and not replaced', async () => {
 168 |     const e = setupEnv();
 169 |     const invalid = JSON.stringify({ version: 1, nextSeq: 1, jobs: [{ id: 'bad' }] });
 170 |     writeFileSync(e.stateFile, invalid);
 171 |     const r = await loadRender();
 172 | 
 173 |     expect(() => r.listJobs()).toThrow(/状态恢复失败/);
 174 |     expect(() => r.enqueueRender('doc_new', 1, {})).toThrow(/状态恢复失败/);
 175 |     expect(readFileSync(e.stateFile, 'utf8')).toBe(invalid);
 176 |   });
 177 | 
 178 |   it('10. COPYFILE_EXCL fallback failure removes only the partial file it created', async () => {
 179 |     const e = setupEnv();
 180 |     const r = await loadRender();
 181 |     const temp = join(e.jobs, 'fallback.tmp.mp4');
 182 |     const final = join(e.jobs, 'fallback.mp4');
 183 |     writeFileSync(temp, 'NEW-BYTES');
 184 |     const exdev = Object.assign(new Error('EXDEV'), { code: 'EXDEV' });
 185 |     const enospc = Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' });
 186 | 
 187 |     const err = (() => {
 188 |       try {
 189 |         r.commitRenderedOutput(temp, final, {
 190 |           linkSync: (() => { throw exdev; }) as any,
 191 |           copyFileSync: ((_src: string, dst: string) => {
 192 |             writeFileSync(dst, 'PARTIAL');
 193 |             throw enospc;
 194 |           }) as any,
 195 |         });
 196 |       } catch (caught) { return caught; }
 197 |     })();
 198 | 
 199 |     expect((err as any)?.code).toBe('ENOSPC');
 200 |     expect(existsSync(final)).toBe(false);
 201 |     expect(readFileSync(temp, 'utf8')).toBe('NEW-BYTES');
 202 |   });
 203 | 
 204 |   it('11. COPYFILE_EXCL fallback refuses a pre-existing destination and leaves it intact', async () => {
 205 |     const e = setupEnv();
 206 |     const r = await loadRender();
 207 |     const temp = join(e.jobs, 'fallback.tmp.mp4');
 208 |     const final = join(e.jobs, 'fallback.mp4');
 209 |     writeFileSync(temp, 'NEW-BYTES');
 210 |     writeFileSync(final, 'OLD-BYTES');
 211 |     const exdev = Object.assign(new Error('EXDEV'), { code: 'EXDEV' });
 212 | 
 213 |     expect(() => r.commitRenderedOutput(temp, final, {
 214 |       linkSync: (() => { throw exdev; }) as any,
 215 |     })).toThrow(/拒绝覆盖/);
 216 |     expect(readFileSync(final, 'utf8')).toBe('OLD-BYTES');
 217 |   });
 218 | 
 219 |   it('12. successful COPYFILE_EXCL fallback still commits and removes temp', async () => {
 220 |     const e = setupEnv();
 221 |     const r = await loadRender();
 222 |     const temp = join(e.jobs, 'fallback.tmp.mp4');
 223 |     const final = join(e.jobs, 'fallback.mp4');
 224 |     writeFileSync(temp, 'NEW-BYTES');
 225 |     const exdev = Object.assign(new Error('EXDEV'), { code: 'EXDEV' });
 226 | 
 227 |     r.commitRenderedOutput(temp, final, { linkSync: (() => { throw exdev; }) as any });
 228 |     expect(readFileSync(final, 'utf8')).toBe('NEW-BYTES');
 229 |     expect(existsSync(temp)).toBe(false);
 230 |   });
 231 | 
 232 |   it('13. EACCES behind existsSync=false still fails closed and leaves the state file intact', async () => {
 233 |     const e = setupEnv();
 234 |     const state = JSON.stringify({ version: 1, nextSeq: 1, jobs: [] });
 235 |     writeFileSync(e.stateFile, state);
 236 |     chmodSync(e.data, 0o000);
 237 |     try {
 238 |       // existsSync would silently report false here; direct readFileSync reports EACCES.
 239 |       expect(existsSync(e.stateFile)).toBe(false);
 240 |       const r = await loadRender();
 241 |       expect(() => r.listJobs()).toThrow(/状态恢复失败/);
 242 |       expect(() => r.enqueueRender('doc_new', 1, {})).toThrow(/状态恢复失败/);
 243 |     } finally {
 244 |       chmodSync(e.data, 0o700);
 245 |     }
 246 |     expect(readFileSync(e.stateFile, 'utf8')).toBe(state);
 247 |     expect(existsSync(join(e.jobs, 'job_1.json'))).toBe(false);
 248 |   });
 249 | });
```

### 5.2 `src/server/output.test.ts` — collision/no-overwrite case only (lines 22–39; imports lines 1–5)

#### `src/server/output.test.ts:1-5`

```ts
   1 | import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
   2 | import { tmpdir } from 'node:os';
   3 | import { join } from 'node:path';
   4 | import { describe, expect, it } from 'vitest';
   5 | import { defaultOutputDir, publishRender } from './output.js';
```

#### `src/server/output.test.ts:22-39`

```ts
  22 |   it('publishRender 遇到同名文件自动换名，绝不覆盖', () => {
  23 |     const dir = mkdtempSync(join(tmpdir(), 'maicut-output-test-'));
  24 |     try {
  25 |       const src = join(dir, 'src.mp4');
  26 |       writeFileSync(src, 'SRC-BYTES');
  27 |       const opts = { doc: { project: { title: 'T' } }, jobId: 'job_1', dir };
  28 |       const p1 = publishRender(src, opts);
  29 |       expect(p1).toBeTruthy();
  30 |       expect(readFileSync(p1!, 'utf8')).toBe('SRC-BYTES');
  31 |       const p2 = publishRender(src, opts);
  32 |       expect(p2).toBeTruthy();
  33 |       expect(p2).not.toBe(p1);
  34 |       expect(readFileSync(p1!, 'utf8')).toBe('SRC-BYTES');
  35 |       expect(readFileSync(p2!, 'utf8')).toBe('SRC-BYTES');
  36 |     } finally {
  37 |       rmSync(dir, { recursive: true, force: true });
  38 |     }
  39 |   });
```

### 5.3 `src/assets/store.test.ts` — helpers plus sync/staged-public cases (lines 1–20 and 36–58)

#### `src/assets/store.test.ts:1-20`

```ts
   1 | import { describe, expect, it, beforeEach, afterAll } from 'vitest';
   2 | import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
   3 | import { tmpdir } from 'node:os';
   4 | import { join } from 'node:path';
   5 | import { putStill, putStillFromFile, stageRenderPublicDir, syncAssetsToPublic } from './store.js';
   6 | 
   7 | const dirs: string[] = [];
   8 | let pub: string;
   9 | 
  10 | beforeEach(() => {
  11 |   const d = mkdtempSync(join(tmpdir(), 'maicut-assets-'));
  12 |   dirs.push(d);
  13 |   process.env.MAICUT_DATA = d;
  14 |   pub = mkdtempSync(join(tmpdir(), 'maicut-pub-'));
  15 |   dirs.push(pub);
  16 | });
  17 | 
  18 | afterAll(() => {
  19 |   for (const d of dirs) rmSync(d, { recursive: true, force: true });
  20 | });
```

#### `src/assets/store.test.ts:36-58`

```ts
  36 |   it('syncAssetsToPublic 拷到 public/assets', () => {
  37 |     const { src } = putStill(Buffer.from('x'));
  38 |     const n = syncAssetsToPublic(pub);
  39 |     expect(n).toBe(1);
  40 |     expect(existsSync(join(pub, src))).toBe(true);
  41 |   });
  42 | 
  43 | 
  44 |   it('staged public 不修改源 public（渲染不写 Git 跟踪素材）', () => {
  45 |     const { src } = putStill(Buffer.from('data-version'));
  46 |     const original = join(pub, src);
  47 |     mkdirSync(join(pub, 'assets/still'), { recursive: true });
  48 |     writeFileSync(original, 'TRACKED-ORIGINAL');
  49 |     const stage = stageRenderPublicDir(pub);
  50 |     try {
  51 |       expect(syncAssetsToPublic(stage.dir)).toBe(1);
  52 |       expect(readFileSync(original, 'utf8')).toBe('TRACKED-ORIGINAL');
  53 |       expect(readFileSync(join(stage.dir, src), 'utf8')).toBe('data-version');
  54 |     } finally {
  55 |       stage.cleanup();
  56 |     }
  57 |     expect(existsSync(stage.dir)).toBe(false);
  58 |   });
```

## Test-to-behavior map

| Target test location | Behavior covered |
|---|---|
| `src/server/render.test.ts:45–55` | Concurrent enqueue calls get unique IDs and distinct planned output paths; saved `nextSeq` is 4. |
| `src/server/render.test.ts:56–71` | Reload after module reset reads history and allocates the next ID (`job_2`) rather than reusing old IDs. |
| `src/server/render.test.ts:72–91` | Persisted `rendering` becomes `failed` + `recoveryNeeded`; no success state. |
| `src/server/render.test.ts:92–111` | `done` remains done and `failed` remains failed across reload. |
| `src/server/render.test.ts:112–121` | Existing `job_1.mp4` is not overwritten; allocation skips the collision. |
| `src/server/render.test.ts:122–137` | `commitRenderedOutput` rejects EEXIST; successful commit removes temp. |
| `src/server/render.test.ts:138–153` | Corrupt JSON produces `JobStateError` (`http=503`, `code=JOB_STATE_UNAVAILABLE`), blocks writes, keeps original bytes. |
| `src/server/render.test.ts:154–166` | EISDIR read failure fails closed, marker/state untouched. |
| `src/server/render.test.ts:167–177` | Structurally invalid state fails closed and is not replaced. |
| `src/server/render.test.ts:178–203` | COPYFILE_EXCL fallback ENOSPC removes the partial destination, retains temp. |
| `src/server/render.test.ts:204–218` | Fallback EEXIST keeps a pre-existing destination intact. |
| `src/server/render.test.ts:219–231` | Successful fallback commits and removes temp. |
| `src/server/render.test.ts:232–249` | EACCES where `existsSync` is false: direct read fails closed and state file stays intact. |
| `src/server/output.test.ts:22–39` | `publishRender` same-name archive collision uses a new suffix and leaves the first file unchanged. |
| `src/assets/store.test.ts:36–41` | `syncAssetsToPublic` copies a data asset into a public directory. |
| `src/assets/store.test.ts:44–58` | Staged public snapshot: sync changes only staged dir; original public bytes remain; cleanup removes staging dir. |
