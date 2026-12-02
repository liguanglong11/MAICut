/**
 * ops 应用 + 指纹（P0-4）
 *
 * 编辑器的唯一写入口：提交 ops（不是整份覆盖），服务端应用后算指纹差，
 * 得到「改了哪几个 item」，再决定重渲范围。
 *
 * 路径语法：JSON Pointer（"/items/2/params/title"），数组下标用数字。
 * 支持的 op：set（有则覆盖，无则创建）/ replace（必须存在）/ remove / append（数组追加）。
 */
import { createHash } from 'node:crypto';
import type { DocumentT } from '../schema/document.js';

export type Op =
  | { op: 'set'; path: string; value: unknown }
  | { op: 'replace'; path: string; value: unknown }
  | { op: 'remove'; path: string }
  | { op: 'append'; path: string; value: unknown };

export type ApplyResult = {
  doc: DocumentT;
  touched: string[];
  changedItems: string[];
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** 解析 "/a/0/b" → ['a','0','b'] */
export function parsePointer(path: string): string[] {
  if (!path.startsWith('/')) throw new Error(`path 必须从 / 开始：${path}`);
  return path
    .slice(1)
    .split('/')
    .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
}

function getParent(root: any, parts: string[]): { parent: any; key: string } {
  let cur = root;
  for (const p of parts.slice(0, -1)) {
    if (!isObj(cur) && !Array.isArray(cur)) throw new Error(`路径不存在：${parts.join('/')}`);
    cur = (cur as any)[p];
    if (cur === undefined) throw new Error(`路径不存在：${parts.join('/')}`);
  }
  return { parent: cur, key: parts[parts.length - 1] };
}

function getTarget(root: any, parts: string[]): any {
  let cur = root;
  for (const p of parts) {
    if (!isObj(cur) && !Array.isArray(cur)) throw new Error(`路径不存在：${parts.join('/')}`);
    cur = (cur as any)[p];
    if (cur === undefined) throw new Error(`路径不存在：${parts.join('/')}`);
  }
  return cur;
}

function applyOne(root: any, op: Op, touched: Set<string>) {
  const parts = parsePointer(op.path);
  if (!parts.length) throw new Error('path 不能为空');

  // append 的路径指向数组本身，不是数组里的某个位置
  if (op.op === 'append') {
    const arr = getTarget(root, parts);
    if (!Array.isArray(arr)) throw new Error(`append 目标不是数组：${op.path}`);
    arr.push(op.value);
    if (parts[0] === 'items' && arr[arr.length - 1]?.id) touched.add(arr[arr.length - 1].id);
    return;
  }

  const { parent, key } = getParent(root, parts);
  const isArr = Array.isArray(parent);
  const idx = Number(key);

  switch (op.op) {
    case 'set':
      if (isArr) {
        if (!Number.isInteger(idx) || idx < 0 || idx > parent.length) throw new Error(`数组下标非法：${key}`);
        parent[idx] = op.value;
      } else {
        parent[key] = op.value;
      }
      break;
    case 'replace':
      if (isArr ? !(idx in parent) : !(key in parent)) throw new Error(`replace 的目标不存在：${op.path}`);
      if (isArr) parent[idx] = op.value;
      else parent[key] = op.value;
      break;
    case 'remove':
      if (isArr) {
        if (!Number.isInteger(idx) || idx < 0 || idx >= parent.length) throw new Error(`数组下标非法：${key}`);
        parent.splice(idx, 1);
      } else {
        if (!(key in parent)) throw new Error(`remove 的目标不存在：${op.path}`);
        delete parent[key];
      }
      break;
  }

  // 记录被触碰的 item id（/items/{i}/...）
  if (parts[0] === 'items') {
    const after = root.items?.[Number(parts[1])];
    if (after?.id) touched.add(after.id);
  }
}

/** 单 item 指纹：排除 reason（不影响像素），其余字段全参与 */
export function itemFingerprint(item: unknown): string {
  const { reason: _reason, ...rest } = (item ?? {}) as any;
  return createHash('sha1').update(JSON.stringify(rest)).digest('hex').slice(0, 16);
}

export function documentFingerprints(doc: DocumentT): Record<string, string> {
  const out: Record<string, string> = {};
  for (const it of doc.items as any[]) out[it.id] = itemFingerprint(it);
  return out;
}

export function applyOps(doc: DocumentT, ops: Op[]): ApplyResult {
  const next = structuredClone(doc) as any;
  const before = documentFingerprints(doc);
  const touched = new Set<string>();

  for (const op of ops) {
    if (!op || typeof op.op !== 'string') throw new Error('op 缺失或非法');
    applyOne(next, op, touched);
  }

  const after = documentFingerprints(next);
  const changedItems = Object.keys(after).filter((id) => before[id] !== after[id]);
  const removed = Object.keys(before).filter((id) => !(id in after));

  return { doc: next as DocumentT, touched: [...touched], changedItems: [...changedItems, ...removed] };
}
