# 部署与换机指南（P5）

> 面向「本地开发受设备限制，未来部署到其他机器」。先跑 `npm run doctor`，再按本文配置。

## 1. 依赖

- Node.js **20+**（当前验证 22.23.5）
- pnpm（`pnpm install`）
- `bin/ffmpeg` + `bin/ffprobe`（仓库自带；其他机器可放同路径）
- Remotion 浏览器：`remotion/.browser/.../chrome-headless-shell`（首次渲染由 Remotion 下载/复用）
- 阿里云百炼 API Key（`DASHSCOPE_API_KEY` 或 `.env.local` 的 `API_KEY=`）

## 2. 安装与启动

```bash
pnpm install
npm run doctor          # node/ffmpeg/chrome/data/key/磁盘自检
npm run serve:api       # 8902；编辑器 http://127.0.0.1:8902/
```

出帧 worker 使用 `STILL_PORT`（默认 8910），由 API 自动拉起。

## 3. 环境变量

| 变量 | 默认 | 作用 |
|---|---|---|
| `DASHSCOPE_API_KEY` / `.env.local: API_KEY` | — | ASR/TTS/LLM/VideoRetalk/万相 |
| `MAICUT_DATA` | `<repo>/data` | 文档、历史、资产目录 |
| `MAICUT_MAX_UPLOAD_MB` | 512 | 视频导入上限 |
| `MAICUT_MAX_ASSET_MB` | 512 | 素材库上传上限 |
| `RENDER_CONCURRENCY` | `auto` | `auto` 取 `min(4, 可用核)`；可设 1/2/4 |
| `RENDER_VIDEO_THREADS` | 1 | OffthreadVideo 解码线程；8 核可试 2 |
| `RENDER_X264_PRESET` | `veryfast` | 编码 preset |
| `ENHANCE_CONCURRENCY` | 1 | 素材增强任务全局并发；默认串行避免版本冲突 |
| `ENHANCE_REDIS_URL` / `REDIS_URL` | 空 | 配置后增强任务改用 Redis 队列/锁；空=共享文件 |

增强任务默认存 `data/enhance-jobs/<id>.json`（旧 `enhance-jobs.json` 自动迁移）；多实例共享盘即可协调。
配置 `ENHANCE_REDIS_URL=redis://host:6379/0` 后，任务 JSON/队列/claim/文档锁全部走 Redis，并用 **Streams 消费组**（`maicut:enhance:stream/group`）跨实例投递；消息在任务终态后才 `XACK`，崩溃遗留 pending 用 `XAUTOCLAIM` 接管；Redis 侧持久化用 AOF/RDB，`npm run backup` 只覆盖文件后端任务。

监控：`GET /api/enhance/queue`（backend/streamLength/pending/consumers/messages），`/jobs.html` 顶部展示。

真实 Redis 集成测试：

```bash
redis-server --port 6379
REDIS_TEST_URL=redis://127.0.0.1:6379/15 npm run test:redis
```
| `RENDER_FRAME_SEQ` | 0 | 1=抽帧序列快路径（JPEG，默认关） |
| `LIPSYNC_PROVIDER` | 有 key 时 videoretalk | `fallback` 可强制静态回退 |
| `WAN_I2V_MODEL` | `wan2.6-i2v-flash` | 图片动态底片模型 |
| `LIPSYNC_TIMEOUT_MS` | 10min/长任务预估 | 口型任务超时 |

## 4. 渲染档位

`POST /api/render { quality: '720p' | '1080p' }`；UI「出片」旁可选。

- 数字人 i2v 源为 720P：推荐 **720p**（当前 1.5 核容器 3s 视频镜 179s vs 1080P 257s）。
- 当前开发容器：cgroup 1.5 核，Remotion 最大并发 1。
- 8 核机器：`RENDER_CONCURRENCY=auto` 会自动到 4；建议先用 720P 跑基准，再试 1080P。
- 冷渲染慢是 CPU/软件 GL 限制；改一镜后走缓存，无改动重渲接近拼装耗时。

## 5. 备份与恢复

```bash
npm run backup                 # data/docs + data/history + data/enhance-jobs + docs/PROJECT.md
npm run backup -- --with-assets  # 连 data/assets（可能很大）
```

产物：`build/backups/*.tar.gz` + `.manifest.json`（sha256）。

恢复：

```bash
tar -xzf build/backups/maicut-xxx.tar.gz -C /path/to/maicut
```

`.env.local`、`build/`、缓存不会进备份；换机后重新配置密钥。

## 6. systemd 示例

```ini
[Unit]
Description=MAICut API
After=network.target

[Service]
WorkingDirectory=/opt/maicut
ExecStart=/usr/bin/npm run serve:api
Environment=NODE_ENV=production
Environment=RENDER_CONCURRENCY=auto
Restart=on-failure
User=maicut

[Install]
WantedBy=multi-user.target
```

对外暴露时加反向代理与 token/鉴权；当前默认仅监听 `127.0.0.1`。

## 7. 换机检查清单

1. `npm run doctor` 全绿
2. `npm run serve:api` → `/health`、`/api/system`
3. 新建 3s 卡片 → 出片，确认 Chrome/ffmpeg
4. 新建图片数字人 → i2v → 口型（需 Wan/VideoRetalk 额度）
5. `npm run backup` 可生成/解压
