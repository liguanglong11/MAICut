/**
 * 手动切换镜型
 *
 * 换 kind 时旧参数（lines/title…）往往不满足新镜型的 schema，
 * 所以这里按「当前卡文」推导一组合法默认参数，再交给校验。
 * 用户之后仍可在分镜台里改具体数值。
 */
import type { DocumentT } from '../schema/document.js';
import { pickNumber } from '../plan/roles.js';
import { cnToArabic } from '../plan/copy.js';

const clean = (s: string) => String(s ?? '').replace(/[。！？；，、,.!?;：:\s]+/g, '').trim();
const clauses = (s: string) => s.split(/[，,、；;]/).map(clean).filter(Boolean);

export function defaultParamsFor(kind: string, text: string, bgSrc?: string): Record<string, unknown> {
  const t = clean(text);
  const cs = clauses(text);
  const two = cs.length >= 2 ? cs.slice(0, 4) : [t || '条目一', '条目二'];

  switch (kind) {
    case 'bigword':
    case 'kinetic':
      return { lines: [{ text: t || '大字' }] };
    case 'title':
      return { kicker: '章节', title: t || '标题' };
    case 'bignews':
      return { kicker: '快讯', title: t || '标题' };
    case 'reveal':
      return { title: '', items: two, staggerSec: 0.5 };
    case 'slide':
      return { title: t || '清单', items: two.map((x, i) => ({ no: String(i + 1).padStart(2, '0'), title: x })) };
    case 'timeline':
      return { items: two.map((x, i) => ({ time: `第${i + 1}步`, label: x })) };
    case 'datacard':
      return {
        items: [
          { label: t.slice(0, 6) || '指标一', value: 1 },
          { label: '指标二', value: 2 },
        ],
      };
    case 'chart':
      return { title: t || '数据', type: 'bar', series: [{ label: 'A', value: 1 }, { label: 'B', value: 2 }] };
    case 'stat': {
      const n = pickNumber(text);
      return { title: t || '数值', value: n?.value ?? '', suffix: n?.suffix ?? '', format: 'number' };
    }
    case 'formula':
      return { title: '', expression: t || 'A = B + C', terms: [] };
    case 'compare':
      return { left: { label: '不是', text: cs[0] ?? t }, right: { label: '而是', text: cs[1] ?? '对照项' }, vs: 'VS' };
    case 'diagram':
      return { center: t || '中心', nodes: [{ label: '分支一' }, { label: '分支二' }] };
    case 'fontspec':
      return { families: ['PingFang SC', 'serif'], sample: t || '永字八法 Aa 123' };
    case 'wavespec':
      return { title: t || '' , bars: 40 };
    case 'rhythm':
      return { title: t || '节奏对比', rows: [{ label: '慢', beats: 4 }, { label: '快', beats: 8 }] };
    case 'still_kenburns':
      if (!bgSrc) throw new Error('这一镜没有背景图，无法切成静图推拉');
      return { src: bgSrc, zoomFrom: 1, zoomTo: 1.08 };
    default:
      return { lines: [{ text: t || '内容' }] };
  }
}

export function changeKind(
  doc: DocumentT,
  itemId: string,
  kind: string,
  params?: Record<string, unknown>,
): { doc: DocumentT; changed: string[] } {
  const d = JSON.parse(JSON.stringify(doc)) as DocumentT;
  const it = (d.items as any[]).find((i) => i.id === itemId);
  if (!it) throw new Error(`找不到 item ${itemId}`);
  if (it.type !== 'composite') throw new Error('只能切换 composite 镜头');

  const currentText =
    it.params?.lines?.[0]?.text ?? it.params?.title ?? it.params?.expression ?? it.params?.center ?? '';
  const bg = (d.items as any[]).find((i) => i.track === 't_bg' && i.from === it.from && i.src);
  const next = params ?? defaultParamsFor(kind, String(currentText), bg?.src);

  it.kind = kind;
  it.params = next;
  return { doc: d, changed: [it.id] };
}
