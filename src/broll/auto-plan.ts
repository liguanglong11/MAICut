/** 自动 B-roll 编排：只生成提案，不自动改片。 */
import { loadCatalog } from '../assets/catalog.js';
import { brollCandidates } from './candidates.js';

export type BrollProposal = {
  shotId: string;
  from: number;
  text: string;
  candidateId: string;
  topics: string[];
  description: string;
  thumb: string;
  preview: string;
  cos: number;
  confidence: 'high' | 'medium' | 'low';
};

export async function planAutoBroll(doc: any, opts: { max?: number; minCos?: number } = {}): Promise<BrollProposal[]> {
  const items = doc?.items ?? [];
  const caps = items.filter((i: any) => i.type === 'caption');
  const talking = items.filter((i: any) => i.type === 'composite' && i.kind === 'talking');
  const max = Math.max(1, Math.min(6, opts.max ?? 4));
  const minCos = opts.minCos ?? 0.28;
  if (talking.length < 3) return [];
  const step = Math.max(2, Math.floor(talking.length / max));
  const picks: any[] = [];
  for (let i = 1; i < talking.length - 1 && picks.length < max; i += step) picks.push(talking[i]);
  const out: BrollProposal[] = [];
  for (const shot of picks) {
    const cap = caps.find((c: any) => c.from === shot.from);
    const text = String(cap?.cues?.[0]?.text ?? '').trim();
    if (text.length < 4) continue;
    const cs = await brollCandidates(text, 1);
    const c = cs[0];
    if (!c || c.cos < minCos) continue;
    const confidence = c.cos >= 0.45 ? 'high' : c.cos >= 0.35 ? 'medium' : 'low';
    out.push({ shotId: shot.id, from: shot.from, text, candidateId: c.id, topics: c.topics, description: c.description, thumb: c.thumb, preview: c.preview, cos: c.cos, confidence });
  }
  return out;
}
