#!/usr/bin/env tsx
/**
 * B-roll 匹配小评测：给定句子与期望关键词，统计命中率
 */
import { readFileSync } from 'node:fs';
import { loadCatalog } from '../src/assets/catalog.js';
import { semanticMatch, type EmbeddingCache } from '../src/assets/semantic.js';
import { matchAsset } from '../src/assets/match.js';
import { expandText } from '../src/assets/synonyms.js';
import { embed } from '../src/assets/embed.js';

const cases: Array<{ text: string; want: string[] }> = [
  { text: '今天带你看咖啡馆的办公区', want: ['咖啡', '办公', '电脑'] },
  { text: '成本结构到底怎么拆', want: ['办公', '电脑', '桌面', '数据'] },
  { text: '员工加班到凌晨', want: ['办公', '电脑', '夜晚', '疲惫'] },
  { text: '门店客流下滑严重', want: ['购物', '咖啡', '餐厅', '城市'] },
  { text: '教你拍一条短视频', want: ['相机', '手机', '镜头'] },
  { text: '团队开会讨论方案', want: ['会议', '办公', '团队'] },
  { text: '出差在机场候机', want: ['城市', '户外'] },
  { text: '健身增肌怎么吃', want: ['健身', '户外', '运动'] },
  { text: '庆祝签约成功', want: ['庆祝', '微笑', '握手'] },
  { text: '整理办公桌提高效率', want: ['桌面', '办公', '键盘'] },
];

const cat = await loadCatalog();
const cache: EmbeddingCache = JSON.parse(readFileSync('build/broll-embedding.json', 'utf8'));

const hit = (topics: string[], desc: string, want: string[]) => want.some((w) => topics.some((t) => t.includes(w)) || desc.includes(w));

async function run(threshold: number, expanded: boolean) {
  let sem = 0, lex = 0, n = 0;
  for (const c of cases) {
    const q = expanded ? expandText(c.text).expanded : c.text;
    const v = (await embed([q]))[0];
    const sm = semanticMatch(v, cat.items, cache, { text: q, minCos: threshold });
    if (sm && hit(sm.item.topics, sm.item.description, c.want)) sem += 1;
    const lm = matchAsset({ text: q }, cat.items);
    if (lm && hit(lm.item.topics, lm.item.description, c.want)) lex += 1;
    n += 1;
  }
  console.log(`cos>=${threshold} expanded=${expanded}  semantic ${sem}/${n}  lexical ${lex}/${n}`);
}

for (const t of [0.35, 0.40, 0.45, 0.50]) {
  await run(t, false);
  await run(t, true);
}

// 组合策略：词面够强就用词面，否则语义（均用扩展文本）
for (const lexMin of [1, 3, 5, 8]) {
  let ok = 0;
  for (const c of cases) {
    const q = expandText(c.text).expanded;
    const lm = matchAsset({ text: q }, cat.items);
    let item: any = null;
    if (lm && lm.score >= lexMin) item = lm.item;
    else {
      const v = (await embed([q]))[0];
      const sm = semanticMatch(v, cat.items, cache, { text: q, minCos: 0.35 });
      item = sm?.item ?? null;
    }
    if (item && hit(item.topics, item.description, c.want)) ok += 1;
  }
  console.log(`combined lexScore>=${lexMin}  ${ok}/${cases.length}`);
}
