# MAICUT

AI 编排 + 确定性渲染 + 时间轴编辑的视频生产工具。

> **开发总纲在 [`docs/PROJECT.md`](docs/PROJECT.md)。**
> 新会话 / 新 Agent 先读它，按「6. 下一步」继续，改完回写。

## 快速开始

```bash
pnpm install            # 首次
npx tsc --noEmit        # 类型检查
npx vitest run          # 单测

# 帧回归（18 镜型 × 2 画幅 = 36 例）
npx tsx scripts/frame-regression.ts --selftest
npx tsx scripts/frame-regression.ts --record --renderer '<命令模板 {cfg} {shot} {frame} {out}>'
npx tsx scripts/frame-regression.ts --check  --renderer '<同上>'
```

## 目录

| 路径 | 说明 |
|---|---|
| `docs/PROJECT.md` | **唯一入口**：决策锁 / 进度台账 / 下一步 / 已知坑 |
| `src/schema/` | document schema（Zod，字段唯一真源） |
| `scripts/` | 开发脚本（帧回归等） |
| `baseline/` | 帧基线 + 36 例矩阵 |
| `bin/` | 随项目 ffmpeg/ffprobe（不入 git） |
| `下载源包/` | 原始技术资产（旧渲染器/服务/Markdown），不入 git |
