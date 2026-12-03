#!/usr/bin/env tsx
/**
 * B-roll 匹配评测（30 句，作者草拟标注，待人工校正）
 *
 * 每条：句子 + 期望素材关键词（命中任一即算对）
 * 同时统计：语义裸文本 / 语义扩展 / 词面扩展 / 组合策略
 */
import { readFileSync } from 'node:fs';
import { loadCatalog, type CatalogItem } from '../src/assets/catalog.js';
import { semanticMatch, type EmbeddingCache } from '../src/assets/semantic.js';
import { matchAsset } from '../src/assets/match.js';
import { expandText } from '../src/assets/synonyms.js';
import { embed } from '../src/assets/embed.js';

type Case = { text: string; want: string[] };

const cases: Case[] = [
  { text: '今天带你看咖啡馆的办公区', want: ['咖啡', '办公', '电脑'] },
  { text: '成本结构到底怎么拆', want: ['办公', '电脑', '桌面', '数据'] },
  { text: '员工加班到凌晨', want: ['办公', '电脑', '疲惫'] },
  { text: '门店客流下滑严重', want: ['购物', '咖啡', '餐厅', '城市'] },
  { text: '教你拍一条短视频', want: ['相机', '手机', '镜头'] },
  { text: '团队开会讨论方案', want: ['会议', '办公', '笔记本'] },
  { text: '出差在机场候机', want: ['城市', '户外'] },
  { text: '健身增肌怎么吃', want: ['健身', '户外'] },
  { text: '庆祝签约成功', want: ['庆祝', '微笑', '握手'] },
  { text: '整理办公桌提高效率', want: ['桌面', '办公', '键盘'] },
  { text: '在咖啡馆写代码', want: ['咖啡', '笔记本', '电脑'] },
  { text: '手冲咖啡的仪式感', want: ['咖啡'] },
  { text: '餐厅后厨的真实一天', want: ['餐厅', '厨房', '美食'] },
  { text: '便利店收银员的日常', want: ['购物', '顾客'] },
  { text: '职场女性如何平衡工作', want: ['职场', '女性', '办公'] },
  { text: '面试官最看重什么', want: ['职场', '会议', '办公'] },
  { text: '用手机记录生活', want: ['手机', '相机'] },
  { text: '城市夜景延时摄影', want: ['城市', '户外', '夜景'] },
  { text: '周末去户外徒步', want: ['户外', '城市'] },
  { text: '孩子写作业磨蹭怎么办', want: ['儿童', '阅读', '孩子'] },
  { text: '一个人也要好好吃饭', want: ['餐厅', '美食', '咖啡'] },
  { text: '键盘敲击声很解压', want: ['键盘', '办公'] },
  { text: '设计师的桌面长什么样', want: ['桌面', '办公', '电脑'] },
  { text: '读一本书的安静下午', want: ['书', '阅读', '室内'] },
  { text: '健身房里的自律', want: ['健身', '运动', '户外'] },
  { text: '和客户握手成交', want: ['握手', '商务', '微笑'] },
  { text: '深夜办公室只剩键盘声', want: ['办公', '键盘', '电脑'] },
  { text: '咖啡馆里谈合作', want: ['咖啡', '商务', '会议'] },
  { text: '打包发货的仓库日常', want: ['仓库', '物流', '货物'] },
  { text: '街头采访路人的反应', want: ['城市', '相机', '麦克风', '街'] },
];

const cat = await loadCatalog();
const cache: EmbeddingCache = JSON.parse(readFileSync('build/broll-embedding.json', 'utf8'));
const hit = (it: CatalogItem | null | undefined, want: string[]) =>
  !!it && want.some((w) => it.topics.some((t) => t.includes(w)) || it.description.includes(w));

type Strat = { name: string; pick: (text: string) => Promise<CatalogItem | null> };

const strategies: Strat[] = [
  { name: '语义-裸文本', pick: async (text) => semanticMatch((await embed([text]))[0], cat.items, cache, { text, minCos: 0.40 })?.item ?? null },
  { name: '语义-扩展', pick: async (text) => { const q = expandText(text).expanded; return semanticMatch((await embed([q]))[0], cat.items, cache, { text: q, minCos: 0.35 })?.item ?? null; } },
  { name: '词面-扩展', pick: async (text) => matchAsset({ text: expandText(text).expanded }, cat.items)?.item ?? null },
  {
    name: '组合策略',
    pick: async (text) => {
      const q = expandText(text).expanded;
      const lex = matchAsset({ text: q }, cat.items);
      if (lex && lex.score >= 3) return lex.item;
      const sem = semanticMatch((await embed([q]))[0], cat.items, cache, { text: q, minCos: 0.35 });
      if (sem) return sem.item;
      return lex && lex.score > 0 ? lex.item : null;
    },
  },
];

for (const st of strategies) {
  const fails: string[] = [];
  let ok = 0;
  for (const c of cases) {
    const it = await st.pick(c.text);
    if (hit(it, c.want)) ok += 1;
    else fails.push(`${c.text} → ${it ? it.topics.slice(0, 3).join('/') : 'null'}（期望 ${c.want.slice(0, 3).join('/')}）`);
  }
  console.log(`\n${st.name}: ${ok}/${cases.length}`);
  for (const f of fails.slice(0, 6)) console.log('  ✗', f);
}
