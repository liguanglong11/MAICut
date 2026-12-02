#!/usr/bin/env tsx
/**
 * 给 document 挂 B-roll 背景（画面层）
 *
 * 用法：
 *   tsx scripts/attach-broll.ts --doc build/doc.vo.json --out build/doc.bg.json
 *   tsx scripts/attach-broll.ts --doc ... --catalog build/catalog.json   # 用缓存目录
 *
 * 规则：逐镜用「字幕原文 + 卡文」去匹配素材 topics/description；
 * 竖屏项目优先竖素材；同一素材不重复用。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { loadCatalog, type Catalog } from '../src/assets/catalog.js';
import { matchAsset } from '../src/assets/match.js';
import { buildEmbeddings, semanticMatch, type EmbeddingCache } from '../src/assets/semantic.js';
import { embed } from '../src/assets/embed.js';

/** 角色 → 偏好题材（词面匹配不上时的兜底，确定性规则） */
const ROLE_TOPICS: Record<string, string[]> = {
  hook: ['人物', '女子', '男子', '微笑', '职场'],
  point: ['办公', '工作', '键盘', '电脑', '打字', '桌面'],
  evidence: ['电脑', '办公', '数字', '工作'],
  contrast: ['分屏', '对比', '办公'],
  transition: ['室内', '城市', '窗外', '街景'],
  cta: ['微笑', '人物', '女孩', '男子', '职场'],
};

function roleOf(shot: any): string {
  const r = String(shot.reason ?? '');
  const idx = r.indexOf('：');
  return idx > 0 ? r.slice(0, idx) : 'point';
}

function fallbackPick(items: any[], role: string, used: Set<string>) {
  const prefer = ROLE_TOPICS[role] ?? ROLE_TOPICS.point;
  let best: any = null;
  let bestScore = -1;
  for (const it of items) {
    if (used.has(it.id)) continue;
    let sc = 0;
    for (const t of it.topics) if (prefer.includes(t)) sc += 2;
    if (it.orientation === 'portrait') sc += 1;
    if (it.durationSec >= 3) sc += 1;
    if (sc > bestScore) { bestScore = sc; best = it; }
  }
  return best;
}

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

async function main() {
  const docPath = arg('doc');
  const outPath = arg('out') ?? docPath?.replace(/\.json$/, '.bg.json');
  if (!docPath || !outPath) throw new Error('用法：--doc <json> --out <json>');

  const doc: any = JSON.parse(readFileSync(resolve(docPath), 'utf8'));
  const catalogPath = arg('catalog');
  let catalog: Catalog;
  if (catalogPath && existsSync(resolve(catalogPath))) {
    catalog = JSON.parse(readFileSync(resolve(catalogPath), 'utf8'));
  } else {
    catalog = await loadCatalog(arg('base', 'http://127.0.0.1:8899'));
    mkdirSync(resolve('build'), { recursive: true });
    writeFileSync(resolve('build/catalog.json'), JSON.stringify(catalog, null, 2));
    console.log(`catalog: ${catalog.items.length} 条 → build/catalog.json`);
  }

  const portrait = doc.project?.aspect === '9:16';
  const composites = (doc.items as any[]).filter((i) => i.type === 'composite');
  const captions = (doc.items as any[]).filter((i) => i.type === 'caption');
  const textOf = (shot: any) => {
    const cap = captions.find((c) => c.from === shot.from);
    const cardText = [shot.params?.title, ...(shot.params?.lines ?? []).map((l: any) => l.text)].filter(Boolean).join(' ');
    return `${cap?.cues?.[0]?.text ?? ''} ${cardText}`.trim();
  };

  // 语义匹配（embedding）；--no-semantic 可关
  const useSemantic = !process.argv.includes('--no-semantic');
  let embCache: EmbeddingCache | null = null;
  let queryVecs: number[][] = [];
  if (useSemantic) {
    const embPath = resolve('build/embeddings.json');
    try {
      if (existsSync(embPath)) {
        const c = JSON.parse(readFileSync(embPath, 'utf8')) as EmbeddingCache;
        if (Object.keys(c.items ?? {}).length === catalog.items.length) embCache = c;
      }
      if (!embCache) {
        console.log('构建素材向量（149 条）…');
        embCache = await buildEmbeddings(catalog.items);
        mkdirSync(resolve('build'), { recursive: true });
        writeFileSync(embPath, JSON.stringify(embCache));
      }
      const prior = arg('prior') ?? '';
      queryVecs = await embed(composites.map((s) => `${textOf(s)} ${prior}`.trim()));
      console.log(`语义匹配已启用（模型 ${embCache.model}，${embCache.dim} 维）`);
    } catch (e: any) {
      console.warn(`语义匹配不可用，回退词面匹配：${e.message}`);
      embCache = null;
    }
  }
  const used = new Set<string>();
  const bgItems: any[] = [];
  const assets: any = { ...(doc.assets ?? {}) };

  for (const shot of composites) {
    const cap = captions.find((c) => c.from === shot.from);
    const cardText = [shot.params?.title, ...(shot.params?.lines ?? []).map((l: any) => l.text)].filter(Boolean).join(' ');
    const text = `${cap?.cues?.[0]?.text ?? ''} ${cardText}`.trim();

    const sem = embCache ? semanticMatch(queryVecs[composites.indexOf(shot)], catalog.items, embCache, { text, usedIds: used, wantPortrait: portrait }) : null;
    let hit: any = sem
      ? { item: sem.item, score: sem.score, reasons: sem.reasons }
      : matchAsset({ text, usedIds: used, wantPortrait: portrait }, catalog.items);
    let via = sem ? 'semantic' : 'text';
    if (!hit || (!sem && hit.score < 3)) {
      const role = roleOf(shot);
      const fb = fallbackPick(catalog.items, role, used);
      if (!fb) { console.log(`-  ${shot.id}  无可用素材`); continue; }
      hit = { item: fb, score: 0, reasons: [`role:${role}`] };
      via = `role:${role}`;
    }
    used.add(hit!.item.id);
    const aid = `bg_${hit!.item.id}`;
    assets[aid] = {
      id: aid,
      hash: createHash('sha1').update(hit!.item.url).digest('hex').slice(0, 16),
      type: 'video',
      url: hit.item.url,
      durationSec: hit!.item.durationSec,
      width: hit!.item.width,
      height: hit!.item.height,
      orientation: hit!.item.orientation,
      provenance: { source: 'library', aiGenerated: !!hit!.item.aiGeneratedLook },
    };
    // 抽一帧当背景（视频逐帧解码太慢；静帧 + Ken Burns 观感接近）
    const stillDir = resolve('remotion/public/still');
    mkdirSync(stillDir, { recursive: true });
    const stillName = `${hit!.item.id}.jpg`;
    const stillPath = resolve(stillDir, stillName);
    if (!existsSync(stillPath)) {
      const tmp = resolve('build', `${hit!.item.id}.mp4`);
      const bin = Buffer.from(await (await fetch(hit!.item.url)).arrayBuffer());
      writeFileSync(tmp, bin);
      // 720 宽 + 压暗烘焙：减少运行时合成层与解码成本
      execFileSync(resolve('bin/ffmpeg'), [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-ss', '1', '-i', tmp,
        '-vf', 'scale=720:-2,eq=brightness=-0.30:saturation=0.92',
        '-frames:v', '1', '-q:v', '4', stillPath,
      ]);
    }
    bgItems.push({
      id: `bg${bgItems.length + 1}`,
      type: 'image',
      track: 't_bg',
      from: shot.from,
      durationInFrames: shot.durationInFrames,
      assetId: aid,
      src: `still/${stillName}`,
      fit: 'cover',
    });
    console.log(`+  ${shot.id}  ← ${hit!.item.id}  [${sem ? 'semantic' : via}]  cos=${sem ? sem.cos.toFixed(3) : '-'}  ${hit!.item.topics.slice(0, 4).join('/')}`);
  }

  doc.tracks = [...(doc.tracks ?? []), { id: 't_bg', type: 'video', z: 5, hidden: false, muted: true }];
  doc.assets = assets;
  doc.items = [...bgItems, ...doc.items];

  mkdirSync(dirname(resolve(outPath)), { recursive: true });
  writeFileSync(resolve(outPath), JSON.stringify(doc, null, 2));
  console.log(`\n挂载 ${bgItems.length}/${composites.length} 镜 → ${resolve(outPath)}`);
}

main().catch((e) => {
  console.error('ATTACH BROLL FAILED:', e?.message ?? e);
  process.exit(1);
});
