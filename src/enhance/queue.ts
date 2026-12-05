/**
 * 增强任务存储/协调后端：默认共享文件；配置 ENHANCE_REDIS_URL（或 REDIS_URL）切换 Redis。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataRoot } from '../assets/store.js';
import type { EnhanceJob } from './types.js';

export type QueueStats = {
  backend: 'file' | 'redis';
  streamLength: number | null;
  pending: number;
  consumers?: Array<{ name: string; pending: number }>;
  messages?: Array<{ id: string; consumer: string; idleMs: number; deliveries: number }>;
};

export type EnhanceStore = {
  save(job: EnhanceJob): Promise<void>;
  get(id: string): Promise<EnhanceJob | null>;
  list(): Promise<EnhanceJob[]>;
  enqueue(id: string): Promise<void>;
  /** Redis Stream 消费组：取一批新任务（不 ack；文件后端不实现） */
  pollQueue?(consumer: string, count?: number): Promise<Array<{ jobId: string; messageId: string }>>;
  /** 任务终态后确认；messageId 由 pollQueue 返回 */
  ack?(jobId: string, messageId: string): Promise<void>;
  stats?(): Promise<QueueStats>;
  claim(id: string, instance: string): Promise<boolean>;
  heartbeat(id: string, instance: string): Promise<void>;
  release(id: string): Promise<void>;
  cancel(id: string): Promise<void>;
  isCanceled(id: string): Promise<boolean>;
  lockDoc(docId: string, jobId: string, instance: string): Promise<boolean>;
  heartbeatDoc(docId: string, jobId: string, instance: string): Promise<void>;
  unlockDoc(docId: string, jobId: string, instance: string): Promise<void>;
  close?(): Promise<void>;
};

const STALE_MS = Math.max(5000, Number(process.env.ENHANCE_CLAIM_STALE_MS ?? 60_000));

/** 共享文件后端（当前默认） */
export class FileEnhanceStore implements EnhanceStore {
  private dir = () => join(dataRoot(), 'enhance-jobs');
  private jobFile = (id: string) => join(this.dir(), `${id}.json`);
  private claimFile = (id: string) => join(this.dir(), `${id}.claim`);
  private cancelFile = (id: string) => join(this.dir(), `${id}.cancel`);
  private docFile = (docId: string) => join(dataRoot(), 'enhance-docs', `${createHash('sha1').update(docId).digest('hex').slice(0, 16)}.lock`);
  private ensure() { mkdirSync(this.dir(), { recursive: true }); }
  async save(job: EnhanceJob) {
    this.ensure(); const p = this.jobFile(job.id); writeFileSync(`${p}.tmp`, JSON.stringify(job, null, 2)); renameSync(`${p}.tmp`, p);
  }
  async get(id: string) { try { const p = this.jobFile(id); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; } catch { return null; } }
  async list() {
    try {
      this.ensure();
      return readdirSync(this.dir()).filter((f) => f.endsWith('.json')).map((f) => { try { return JSON.parse(readFileSync(join(this.dir(), f), 'utf8')); } catch { return null; } }).filter(Boolean) as EnhanceJob[];
    } catch { return []; }
  }
  async enqueue(_id: string) { /* 文件队列在进程内 */ }
  async claim(id: string, _instance: string) {
    this.ensure(); const p = this.claimFile(id);
    const body = JSON.stringify({ instance: _instance, pid: process.pid, heartbeatAt: new Date().toISOString() });
    try { writeFileSync(p, body, { flag: 'wx' }); return true; } catch {
      try { if (Date.now() - statSync(p).mtimeMs > STALE_MS) { rmSync(p, { force: true }); writeFileSync(p, body, { flag: 'wx' }); return true; } } catch { /* race */ }
      return false;
    }
  }
  async heartbeat(id: string, instance: string) { try { const p = this.claimFile(id); if (existsSync(p)) writeFileSync(p, JSON.stringify({ instance, pid: process.pid, heartbeatAt: new Date().toISOString() })); } catch { /* ignore */ } }
  async release(id: string) { try { rmSync(this.claimFile(id), { force: true }); } catch { /* ignore */ } }
  async cancel(id: string) { this.ensure(); writeFileSync(this.cancelFile(id), '1'); }
  async isCanceled(id: string) { return existsSync(this.cancelFile(id)); }
  async lockDoc(docId: string, jobId: string, instance: string) {
    const p = this.docFile(docId); mkdirSync(join(dataRoot(), 'enhance-docs'), { recursive: true });
    const body = JSON.stringify({ instance, pid: process.pid, jobId, heartbeatAt: new Date().toISOString() });
    try { writeFileSync(p, body, { flag: 'wx' }); return true; } catch {
      try { const cur = JSON.parse(readFileSync(p, 'utf8')); if (cur?.jobId === jobId && cur?.instance === instance) return true; if (Date.now() - statSync(p).mtimeMs > STALE_MS) { rmSync(p, { force: true }); writeFileSync(p, body, { flag: 'wx' }); return true; } } catch { /* race */ }
      return false;
    }
  }
  async heartbeatDoc(docId: string, jobId: string, instance: string) { try { const p = this.docFile(docId); const cur = JSON.parse(readFileSync(p, 'utf8')); if (cur?.jobId === jobId && cur?.instance === instance) writeFileSync(p, JSON.stringify({ ...cur, heartbeatAt: new Date().toISOString() })); } catch { /* ignore */ } }
  async unlockDoc(docId: string, jobId: string, instance: string) { try { const p = this.docFile(docId); const cur = JSON.parse(readFileSync(p, 'utf8')); if (cur?.jobId === jobId && cur?.instance === instance) rmSync(p, { force: true }); } catch { /* ignore */ } }
  async stats(): Promise<QueueStats> { return { backend: 'file', streamLength: null, pending: 0 }; }
}

/** Redis 后端：任务 JSON + 列表集合 + 队列 list + NX/PX 锁 */
export class RedisEnhanceStore implements EnhanceStore {
  private p = 'maicut:enhance:';
  constructor(private client: any) {}
  private jobKey(id: string) { return `${this.p}job:${id}`; }
  private claimKey(id: string) { return `${this.p}claim:${id}`; }
  private cancelKey(id: string) { return `${this.p}cancel:${id}`; }
  private docKey(docId: string) { return `${this.p}doc:${createHash('sha1').update(docId).digest('hex').slice(0, 16)}`; }
  async save(job: EnhanceJob) { await this.client.set(this.jobKey(job.id), JSON.stringify(job)); await this.client.sadd(`${this.p}jobs`, job.id); }
  async get(id: string) { const s = await this.client.get(this.jobKey(id)); try { return s ? JSON.parse(s) : null; } catch { return null; } }
  async list() { const ids = await this.client.smembers(`${this.p}jobs`); if (!ids.length) return []; const vals = await this.client.mget(ids.map((id: string) => this.jobKey(id))); return vals.map((v: string | null) => { try { return v ? JSON.parse(v) : null; } catch { return null; } }).filter(Boolean) as EnhanceJob[]; }
  async enqueue(id: string) { await this.client.xadd(`${this.p}stream`, '*', 'jobId', id); }
  async pollQueue(consumer: string, count = 20) {
    const stream = `${this.p}stream`, group = `${this.p}group`;
    try { await this.client.xgroup('CREATE', stream, group, '0', 'MKSTREAM'); } catch (e: any) { if (!String(e?.message ?? '').includes('BUSYGROUP')) throw e; }
    const out: Array<{ jobId: string; messageId: string }> = [];
    const parse = (entries: any[]) => {
      for (const [msgId, fields] of entries) {
        const i = (fields as string[]).indexOf('jobId');
        if (i >= 0) out.push({ jobId: fields[i + 1], messageId: msgId });
      }
    };
    // 接管崩溃实例遗留超过 60s 的 pending
    try {
      const claimed: any = await this.client.xautoclaim(stream, group, consumer, 60_000, '0-0', 'COUNT', count);
      if (Array.isArray(claimed?.[1])) parse(claimed[1]);
    } catch { /* Redis <6.2 / mock 不支持 */ }
    const res: any = await this.client.xreadgroup('GROUP', group, consumer, 'COUNT', count, 'STREAMS', stream, '>');
    if (res) for (const [, entries] of res) parse(entries);
    return out;
  }
  async ack(_jobId: string, messageId: string) { await this.client.xack(`${this.p}stream`, `${this.p}group`, messageId); }
  async claim(id: string, instance: string) { await this.client.srem(`${this.p}queued`, id); return (await this.client.set(this.claimKey(id), instance, 'PX', STALE_MS, 'NX')) === 'OK'; }
  async heartbeat(id: string, _instance: string) { await this.client.pexpire(this.claimKey(id), STALE_MS); }
  async release(id: string) { await this.client.del(this.claimKey(id)); }
  async cancel(id: string) { await this.client.set(this.cancelKey(id), '1', 'PX', 24 * 3600 * 1000); }
  async isCanceled(id: string) { return (await this.client.exists(this.cancelKey(id))) === 1; }
  async lockDoc(docId: string, jobId: string, _instance: string) { return (await this.client.set(this.docKey(docId), jobId, 'PX', STALE_MS, 'NX')) === 'OK'; }
  async heartbeatDoc(docId: string, _jobId: string, _instance: string) { await this.client.pexpire(this.docKey(docId), STALE_MS); }
  async unlockDoc(docId: string, jobId: string, _instance: string) { const cur = await this.client.get(this.docKey(docId)); if (cur === jobId) await this.client.del(this.docKey(docId)); }
  async stats(): Promise<QueueStats> {
    const stream = `${this.p}stream`, group = `${this.p}group`;
    let streamLength: number | null = null;
    let pending = 0;
    let consumers: Array<{ name: string; pending: number }> = [];
    let messages: Array<{ id: string; consumer: string; idleMs: number; deliveries: number }> = [];
    try { streamLength = Number(await this.client.xlen(stream)); } catch { /* no stream */ }
    try {
      const p: any = await this.client.xpending(stream, group);
      if (Array.isArray(p)) {
        pending = Number(p[0] ?? 0);
        consumers = Array.isArray(p[3]) ? p[3].map((x: any) => ({ name: String(x[0]), pending: Number(x[1] ?? 0) })) : [];
      }
    } catch { /* no group */ }
    try {
      const rows: any = await this.client.xpending(stream, group, '-', '+', 20);
      if (Array.isArray(rows)) messages = rows.map((r: any) => ({ id: String(r[0]), consumer: String(r[1]), idleMs: Number(r[2] ?? 0), deliveries: Number(r[3] ?? 0) }));
    } catch { /* no pending detail */ }
    return { backend: 'redis', streamLength, pending, consumers, messages };
  }
  async close() { try { await this.client.quit(); } catch { /* ignore */ } }
}

let storePromise: Promise<EnhanceStore> | null = null;
export function setEnhanceStoreForTest(store: EnhanceStore): void { storePromise = Promise.resolve(store); }
export function resetEnhanceStoreForTest(): void { storePromise = null; }
export function getEnhanceStore(): Promise<EnhanceStore> {
  if (!storePromise) {
    const url = process.env.ENHANCE_REDIS_URL ?? process.env.REDIS_URL;
    if (url) {
      storePromise = import('ioredis').then(({ default: Redis }) => new RedisEnhanceStore(new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: false })) as EnhanceStore);
    } else {
      storePromise = Promise.resolve(new FileEnhanceStore());
    }
  }
  return storePromise;
}
