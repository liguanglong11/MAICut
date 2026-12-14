#!/usr/bin/env tsx
/** 部署自检：node/ffmpeg/chrome/fonts/data/key/磁盘；失败退出码 1（⚠ 只提醒不判死）。 */
import { systemInfo } from '../src/server/system.js';

const info = systemInfo();
console.log(`MAICut doctor · ${info.platform}/${info.arch} · node ${info.node}`);
console.log(`CPU 核心 ${info.cpu.cores}（可用 ${info.cpu.available}，cgroup ${info.cpu.cgroupQuotaCores ?? 'n/a'} 核）`);
console.log(`内存 ${info.memory.totalGB}GB（free ${info.memory.freeGB}GB）· 磁盘 ${info.disk.freeGB ?? '?'}GB free`);
console.log(`渲染并发 env=${info.render.concurrency} · x264=${info.render.x264Preset} · videoThreads=${info.render.videoThreads} · frameSeq=${info.render.frameSeq}`);
for (const c of info.checks) console.log(`${c.ok ? (c.warn ? '⚠' : '✓') : '✗'} ${c.name}: ${c.detail}`);
if (!info.ok) process.exit(1);
