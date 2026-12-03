#!/usr/bin/env tsx
/**
 * 配音清单 → 句子（带时长）→ 规则排镜 → document（P1-7）
 *
 * 与 `plan-document.ts` 的区别：这里没有词级时间，用 TTS 实测时长作为镜长，
 * 保证「画面时长 = 配音时长」。
 *
 * 用法：
 *   tsx scripts/plan-from-vo.ts --manifest build/vo/manifest.json --out build/doc.vo.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { planDocument } from '../src/plan/director.js';
import { validateDocument } from '../src/schema/document.js';
import { formatGate } from '../src/compliance/gate.js';
import { createHash } from 'node:crypto';
import type { Sentence } from '../src/ingest/types.js';

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

type Item = { index: number; text: string; file: string; durationSec: number };

async function main() {
  const manifestPath = arg('manifest');
  if (!manifestPath) throw new Error('缺少 --manifest');
  const manifest = JSON.parse(readFileSync(resolve(manifestPath), 'utf8')) as { items: Item[]; voice?: string };
  if (!manifest.items?.length) throw new Error('manifest 里没有句子');

  // 用实测时长构造句子（时间轴首尾相接）
  let t = 0;
  const sentences: Sentence[] = manifest.items.map((it) => {
    const from = +t.toFixed(3);
    const to = +(t + it.durationSec).toFixed(3);
    t = to;
    return { text: it.text, from, to, words: [{ w: it.text, from, to }] };
  });

  const fps = Number(arg('fps', '30'));
  const { doc, decisions, compliance } = planDocument(sentences, {
    fps,
    width: Number(arg('width', '1080')),
    height: Number(arg('height', '1920')),
    aspect: arg('aspect') as any,
  });
  // 追加配音轨：每句一条 audio item，指向 remotion/public/vo/<file>
  const audioAssets: Record<string, any> = {};
  const audioItems: any[] = [];
  let cursor = 0;
  manifest.items.forEach((it, i) => {
    const durFrames = Math.max(1, Math.round(it.durationSec * fps));
    const name = `vo${i + 1}`;
    const publicPath = `vo/${(it.file.split('/').pop() ?? `s${i + 1}.wav`)}`;
    audioAssets[name] = {
      id: name,
      hash: createHash('sha1').update(`${it.file}|${it.durationSec}`).digest('hex').slice(0, 16),
      type: 'audio',
      durationSec: it.durationSec,
      provenance: { source: 'ai-gen', aiGenerated: true, model: 'qwen3-tts-flash' },
    };
    audioItems.push({
      id: `vo${i + 1}`,
      type: 'audio',
      track: 't_voice',
      from: cursor,
      durationInFrames: durFrames,
      assetId: name,
      src: publicPath,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
    });
    cursor += durFrames;
  });
  (doc as any).tracks.push({ id: 't_voice', type: 'audio', z: 0, hidden: false, muted: false });
  (doc as any).assets = { ...(doc as any).assets, ...audioAssets };
  (doc as any).items = [...(doc as any).items, ...audioItems];

  validateDocument(doc);

  console.log(`句子 ${sentences.length} / 总时长 ${t.toFixed(2)}s`);
  console.log('角色         镜型      时长    卡文');
  for (let i = 0; i < decisions.length; i++) {
    const d = decisions[i];
    const item: any = (doc.items as any[]).find((x) => x.id === d.id);
    const card = item?.params?.lines?.[0]?.text ?? item?.params?.title ?? '';
    console.log(`${d.role.padEnd(11)} ${d.kind.padEnd(9)} ${(item.durationInFrames / fps).toFixed(2)}s  ${card}`);
  }

  if (compliance) {
    console.log('\n--- 合规体检 ---');
    for (const line of formatGate(compliance)) console.log(line);
    if (compliance.blocked && !process.argv.includes('--allow-issues')) {
      console.error(`\n有 ${compliance.blockCount} 处 block 级违规，已停止（--allow-issues 可继续）`);
      process.exit(1);
    }
  }

  const out = arg('out');
  if (out) {
    writeFileSync(resolve(out), JSON.stringify(doc, null, 2));
    console.log(`doc -> ${resolve(out)}`);
  }
}

main().catch((e) => {
  console.error('PLAN FROM VO FAILED:', e?.message ?? e);
  process.exit(1);
});
