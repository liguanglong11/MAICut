/** 素材槽位 + 组合矩阵：确定性采样 + JSON ops 应用。 */
export type BatchOp = { op: 'set' | 'remove'; path: string; value?: unknown };
export type BatchVariant = { id: string; label?: string; ops?: BatchOp[] };
export type BatchSlot = { id: string; label?: string; variants: BatchVariant[] };
export type BatchSpec = { count?: number; seed?: number; slots: BatchSlot[] };
export type MatrixChoice = { slotId: string; variantId: string; label?: string };
export type MatrixVariant = { key: string; choices: MatrixChoice[]; ops: BatchOp[] };

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function matrixSize(slots: BatchSlot[]): number {
  return slots.reduce((a, s) => a * Math.max(0, s.variants.length), 1);
}

/** 全组合 → 确定性 seed 洗牌 → 取前 count；不产生重复组合。 */
export function planMatrix(spec: BatchSpec): { variants: MatrixVariant[]; total: number } {
  const slots = spec.slots.filter((s) => s.variants.length);
  if (!slots.length) return { variants: [], total: 0 };
  let combos: MatrixChoice[][] = [[]];
  for (const slot of slots) {
    const next: MatrixChoice[][] = [];
    for (const c of combos) for (const v of slot.variants) next.push([...c, { slotId: slot.id, variantId: v.id, label: v.label }]);
    combos = next;
    if (combos.length > 20000) break;
  }
  const random = rng(spec.seed ?? 42);
  for (let i = combos.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [combos[i], combos[j]] = [combos[j], combos[i]]; }
  const count = Math.max(1, Math.min(Number(spec.count ?? combos.length), combos.length));
  const selected = combos.slice(0, count);
  const byId = new Map(slots.map((s) => [s.id, s]));
  const variants = selected.map((choices) => {
    const key = choices.map((c) => `${c.slotId}:${c.variantId}`).join('|');
    const ops = choices.flatMap((c) => byId.get(c.slotId)?.variants.find((v) => v.id === c.variantId)?.ops ?? []);
    return { key, choices, ops };
  });
  return { variants, total: combos.length };
}

function getPath(root: any, path: string): any {
  return path.split('/').slice(1).reduce((o, k) => (o == null ? undefined : o[k]), root);
}
function setPath(root: any, path: string, value: unknown): void {
  const parts = path.split('/').slice(1);
  let o = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    o = o[k];
  }
  o[parts[parts.length - 1]] = value;
}
function removePath(root: any, path: string): void {
  const parts = path.split('/').slice(1);
  const parent = parts.slice(0, -1).reduce((o, k) => (o == null ? undefined : o[k]), root);
  if (parent && typeof parent === 'object') delete parent[parts[parts.length - 1]];
}

export function applyOps(doc: any, ops: BatchOp[]): any {
  const d = JSON.parse(JSON.stringify(doc));
  for (const op of ops) {
    if (op.op === 'remove') removePath(d, op.path);
    else setPath(d, op.path, op.value);
  }
  return d;
}

export function materializeMatrix(baseDoc: any, variants: MatrixVariant[]): Array<{ key: string; doc: any; choices: MatrixChoice[] }> {
  return variants.map((v) => ({ key: v.key, doc: applyOps(baseDoc, v.ops), choices: v.choices }));
}
