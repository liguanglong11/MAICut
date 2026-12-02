#!/usr/bin/env tsx
/**
 * 帧回归：18 镜型 × 2 画幅 = 36 帧基线，秒级抓版式回归。
 *
 * 用法：
 *   tsx scripts/frame-regression.ts --selftest
 *       不依赖渲染器，验证 SSIM 比对链路本身是对的
 *
 *   tsx scripts/frame-regression.ts --record --renderer '<命令模板>'
 *       渲染基线帧 → baseline/<id>.png（命令模板占位符：{cfg} {shot} {frame} {out}）
 *
 *   tsx scripts/frame-regression.ts --check --renderer '<命令模板>'
 *       渲染当前帧 → frames/<id>.png，与 baseline 比 SSIM，低于阈值即失败
 *
 * 为什么值得做：全片渲染 8–12 分钟，单帧渲染秒级；版式回归 90% 能在单帧上看出来。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const BASE = join(ROOT, 'baseline');
const FRAMES = join(ROOT, 'frames');
const CASES = join(BASE, 'cases.json');
const DEFAULT_THRESHOLD = 0.995;

const KINDS = [
  'title', 'still_kenburns', 'reveal', 'datacard', 'compare', 'talking',
  'bigword', 'slide', 'stat', 'chart', 'timeline', 'diagram', 'kinetic',
  'pip', 'formula', 'fontspec', 'wavespec', 'rhythm',
];
const ASPECTS = [
  { aspect: '9:16', width: 1080, height: 1920 },
  { aspect: '16:9', width: 1920, height: 1080 },
];

type Case = {
  id: string;
  aspect: string;
  width: number;
  height: number;
  kind: string;
  cfg: string | null;
  shot: number;
  frame: number;
  status: 'pending' | 'recorded';
  sha256?: string;
};

function parseArgs(argv: string[]) {
  const o: { mode: 'selftest' | 'record' | 'check'; renderer?: string; threshold: number; only?: string } = {
    mode: 'check',
    threshold: DEFAULT_THRESHOLD,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--selftest') o.mode = 'selftest';
    else if (a === '--record') o.mode = 'record';
    else if (a === '--check') o.mode = 'check';
    else if (a === '--renderer') o.renderer = argv[++i];
    else if (a === '--threshold') o.threshold = Number(argv[++i]);
    else if (a === '--only') o.only = argv[++i];
  }
  return o;
}

function ensureCases(): Case[] {
  if (existsSync(CASES)) return JSON.parse(readFileSync(CASES, 'utf8'));
  const cases: Case[] = [];
  for (const a of ASPECTS) {
    for (const k of KINDS) {
      cases.push({
        id: `${a.aspect.replace(':', 'x')}__${k}`,
        aspect: a.aspect,
        width: a.width,
        height: a.height,
        kind: k,
        cfg: null,
        shot: 0,
        frame: 30,
        status: 'pending',
      });
    }
  }
  mkdirSync(BASE, { recursive: true });
  writeFileSync(CASES, JSON.stringify(cases, null, 2));
  return cases;
}

/** 用 ffmpeg 算 SSIM，返回 0~1（结果打在 stderr，成功/失败都要解析） */
function ssim(a: string, b: string): number {
  const r = spawnSync(
    FFMPEG,
    ['-hide_banner', '-i', a, '-i', b, '-lavfi', 'ssim', '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  const text = `${r.stderr ?? ''}\n${r.stdout ?? ''}`;
  const m = text.match(/All:([0-9.]+)/);
  if (!m) throw new Error(`SSIM 解析失败（exit=${r.status}）：${text.slice(-300)}`);
  return Number(m[1]);
}

function selftest() {
  mkdirSync(FRAMES, { recursive: true });
  const a = join(FRAMES, '_st_a.png');
  const b = join(FRAMES, '_st_b.png');
  const c = join(FRAMES, '_st_c.png');
  const gen = (out: string, draw: boolean) => {
    const vf = draw
      ? 'drawbox=x=40:y=40:w=600:h=1000:color=red@1:t=fill'
      : 'null';
    execFileSync(FFMPEG, [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=black:s=1080x1920',
      '-vf', vf, '-frames:v', '1', out,
    ]);
  };
  gen(a, false);
  gen(b, false); // 与 a 完全相同
  gen(c, true); // 有明显差异

  const same = ssim(a, b);
  const diff = ssim(a, c);
  console.log(`[selftest] 相同帧 SSIM = ${same.toFixed(5)}（期望 1.00000）`);
  console.log(`[selftest] 不同帧 SSIM = ${diff.toFixed(5)}（期望 < 阈值）`);

  let ok = true;
  if (!(same > 0.9999)) { console.error('✗ 相同帧 SSIM 未达 1'); ok = false; }
  if (!(diff < DEFAULT_THRESHOLD)) { console.error('✗ 不同帧 SSIM 未低于阈值，比对链路失效'); ok = false; }
  for (const f of [a, b, c]) rmSync(f, { force: true });
  if (!ok) process.exit(1);
  console.log('✓ SSIM 比对链路正常');
}

function renderOne(c: Case, renderer: string, out: string): void {
  // 有的渲染器不需要 cfg（例如最小 Clip 静帧），模板里不含 {cfg} 就放行
  if (renderer.includes('{cfg}') && !c.cfg) throw new Error(`case ${c.id} 还没有 cfg（status=pending）`);
  const cmd = renderer
    .replaceAll('{cfg}', String(c.cfg ?? ''))
    .replaceAll('{shot}', String(c.shot))
    .replaceAll('{frame}', String(c.frame))
    .replaceAll('{out}', out);
  execFileSync('bash', ['-lc', cmd], { stdio: 'inherit', cwd: ROOT });
  if (!existsSync(out)) throw new Error(`renderer 未产出 ${out}：${cmd}`);
}

function run() {
  const o = parseArgs(process.argv.slice(2));
  const cases = ensureCases();

  if (o.mode === 'selftest') return selftest();

  if (!o.renderer) {
    console.error('缺少 --renderer。示例：');
    console.error(`  tsx scripts/frame-regression.ts --${o.mode} --renderer 'node 下载源包/01_渲染器/rs_build/tools/render_still.cjs {cfg}:{shot}:{frame}:{out}'`);
    process.exit(2);
  }

  const selected = cases.filter((c) => (o.only ? c.id.includes(o.only) : true));
  mkdirSync(BASE, { recursive: true });
  mkdirSync(FRAMES, { recursive: true });

  let pass = 0;
  let fail = 0;
  let skip = 0;
  const rows: string[] = ['case                        SSIM    结果'];

  const needsCfg = o.renderer.includes('{cfg}');
  for (const c of selected) {
    const basePath = join(BASE, `${c.id}.png`);
    if (needsCfg && !c.cfg) { skip++; continue; }
    if (o.mode === 'check' && !existsSync(basePath)) { skip++; continue; }

    const out = join(FRAMES, `${c.id}.png`);
    try {
      renderOne(c, o.renderer, out);
    } catch (e: any) {
      fail++;
      rows.push(`${c.id.padEnd(28)} RENDER-ERR`);
      console.error(`✗ ${c.id}: ${e.message}`);
      continue;
    }

    if (o.mode === 'record') {
      writeFileSync(basePath, readFileSync(out));
      c.status = 'recorded';
      pass++;
      rows.push(`${c.id.padEnd(28)} recorded`);
      continue;
    }

    const v = ssim(basePath, out);
    const ok = v >= o.threshold;
    ok ? pass++ : fail++;
    rows.push(`${c.id.padEnd(28)} ${v.toFixed(5)} ${ok ? '✓' : '✗'}`);
  }

  writeFileSync(CASES, JSON.stringify(cases, null, 2));
  console.log(rows.join('\n'));
  console.log(`\n通过 ${pass} / 失败 ${fail} / 跳过 ${skip}（阈值 ${o.threshold}）`);
  if (fail > 0) process.exit(1);
}

run();
