# 部署与换机指南（P5）

> 面向「本地开发受设备限制，未来部署到其他机器」。先跑 `npm run doctor`，再按本文配置。

## 1. 依赖

- Node.js **20+**（Linux 验证 22.23.5；Mac 验证 20.19.5 + pnpm 12.29）
- pnpm（`pnpm install`）
- `bin/ffmpeg` + `bin/ffprobe`（仓库自带；其他机器可放同路径，或做成指向本机 ffmpeg 的软链——Mac 上就是这么做的）
- Remotion 浏览器：**不用手动装**。找不到就交给 Remotion 自动下载到 `node_modules/.remotion/chrome-headless-shell/<平台-架构>/`（约 171MB）。想用指定浏览器时设 `MAICUT_CHROME` / `CHROME_PATH`
- 阿里云百炼 API Key（`DASHSCOPE_API_KEY` 或 `.env.local` 的 `API_KEY=`）——没有也能渲染/编辑，只有 TTS/ASR/i2v/口型不可用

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
| `MAICUT_OUTPUT_DIR` | 有 `/host` → `/host/剪辑素材/生成视频素材`；macOS → `~/Movies/MAICUT导出`；其他 → `build/export` | 出片归档目录（不可写只丢归档，不影响出片） |
| `MAICUT_CHROME` / `CHROME_PATH` | 空 | 指定 Chrome/Headless Shell；空=自动找（Remotion 自管 → 老目录 → 系统 Chrome → 自动下载） |
| `MAICUT_NAS_BROLL_ROOT` | `/host/longvideo`（不存在时 `materials/`） | B-roll 素材本地路径前缀（含 4 个 `broll_cloud_batch0x/` 目录） |
| `MAICUT_MUSIC_DIR` | `materials/music`（存在时） | 本地配乐库；素材服务 8899 不在时按文件名回退读本地 |
| `STILL_PREFETCH` / `STILL_PREFETCH_N` | 开 / 2 | 真实帧预取：每次出帧后后台预热后 N 帧（上限 8）；`0` 关闭 |
| `STILL_MAX_FILES` | 600 | 每个文档最多留多少张缓存帧（按 mtime 淘汰旧版本/旧帧） |
| `STILL_WORKER_TIMEOUT_MS` | 30000 | 出帧 worker 单次响应超时；超时杀进程组并回退一次性渲染 |
| `MAICUT_TOKEN` | 空（关） | 设了就要访问令牌：`x-maicut-token` 头 / `Authorization: Bearer` / Cookie `maicut_token` / `?token=`（浏览器打开一次自动种 cookie）；`/health` 豁免 |
| `MAICUT_ALLOWED_HOSTS` | 空 | Host 白名单（逗号分隔）——默认只认 localhost/127.0.0.1/[::1]，远程/隧道访问必须加 |
| `MAICUT_MAX_JSON_MB` | 64 | JSON 请求体上限 |
| `MAICUT_RATE_LIMIT_RPM` | 60 | 付费 AI 接口（new-project/ingest/chat/translate/broll 候选/auto-broll-plan/lipsync/avatar 生成/speaker import）每分钟共享上限 → 429 `RATE_LIMITED` + Retry-After；`0` 关闭 |
| `MAICUT_FETCH_ALLOW_HOSTS` | 空 | 设了后 `importSpeaker` 只能拉名单里的 host（SSRF 收紧）；云元数据地址永远拒 |
| `MAICUT_TRASH_KEEP_DAYS` | 30 | 回收站保留天数（启动 + 每小时清理；<=0 不清） |
| `MAICUT_MAX_SCRIPT_CHARS` | 20000 | `new-project` 文案字数上限（每句都真调 TTS，防打爆额度）；<=0 不限 |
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

### 3.1 对外暴露的正确姿势（2026-12-14 安全审计）

默认只监听 `127.0.0.1`，且有来源闸门（Host 白名单 + Origin 同源，见 `docs/安全与健壮性审计-20261214.md`）。
要经 Tailscale Funnel / 反代远程访问，**两件一起设**：

```bash
export MAICUT_ALLOWED_HOSTS=fnos-nas-1-2.tail2b10a6.ts.net     # 不然 Host 被 403
export MAICUT_TOKEN=$(openssl rand -hex 16)                    # 不然任何人拿到地址就能用
```

首次打开 `https://<host>/?token=<tok>` → 服务端种 HttpOnly cookie 并 302 去掉 query；之后同源 fetch 自动带 cookie。
脚本调用：`curl -H "x-maicut-token: $MAICUT_TOKEN" …` 或 `?token=`。

## 4. 渲染档位

`POST /api/render { quality: '720p' | '1080p' }`；UI「出片」旁可选。

- 数字人 i2v 源为 720P：推荐 **720p**。
- **Mac M1（8 核 / 8GB）实测**：3s 卡片 1080P 15.4s；3s 视频口播 1080P 并发 1→47.3s、并发 4→38.2s；540P 约 24s。视频镜头并发 4 有 ~20% 收益，纯卡片没有。
- `RENDER_CONCURRENCY=auto` → `min(4, 可用核)`；8 核机器自动 4，1.5 核容器自动 1。
- 换机后先跑 `npm run smoke`（固定 4 镜 / 540P，输出「秒/帧」），数字可直接和前一台比。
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

## 7. macOS（2026-12-14 迁机记录）

1. **ffmpeg**：`bin/ffmpeg`、`bin/ffprobe` 改成指向 `~/.local/bin/ffmpeg` 的软链即可（Linux 二进制已从 git 移除，别再 `git checkout -- .` 把它们还原回来）。
2. **Chrome**：不用装。首次渲染 Remotion 自动下载到 `node_modules/.remotion/chrome-headless-shell/mac-arm64/…`；
   想指定就 `export MAICUT_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`。
3. **启动**：`npm run serve:api`（8902）与出帧 worker（8910）都跑在 127.0.0.1；没有 systemd，需要常驻就用 `launchd` 或 `nohup`。
4. **数据**：`data/` 和 `remotion/public/assets/fonts/` 是 NAS 侧数据，不带在 git 里。没拷过来的话：
   - 能渲卡片、能编辑，但**花字/字幕的字体选择会回退系统字体**（doctor 报 `⚠ fonts`）；
   - **B-roll 匹配、配乐库**要连素材服务（`127.0.0.1:8899`）或用 `MAICUT_NAS_BROLL_ROOT` 指本地目录。
5. **出片归档**：默认 `~/Movies/MAICUT导出`；要落 NAS 就 `MAICUT_OUTPUT_DIR=/host/…` 或挂载 `/host`。
6. **验收**：`npm run doctor`（⚠ 项看清原因）→ `npm run smoke`（540P 秒/帧）→ 编辑器点一帧真实预览（走 8910）。

### 7.1 从 NAS 回迁数据（2026-12-14 实操）

同一局域网时 ssh 配置里已有 `nas-dsh`（192.168.50.179 / MartinNas，免密）：

```bash
rsync -a nas-dsh:/vol1/1000/dsh/apps/maicut/data/ ./data/
rsync -a nas-dsh:/vol1/1000/dsh/apps/maicut/remotion/public/assets/fonts/ ./remotion/public/assets/fonts/
rsync -a nas-dsh:/vol1/1000/dsh/apps/maicut/build/{music,broll-embedding,catalog}.json ./build/
rsync -a nas-dsh:/vol1/1000/dsh/apps/maicut/vendor/wsdeps/ ./vendor/wsdeps/
# 2026-12-14 第 3 批：B-roll 素材库 + 配乐库（8899 服务不在时的本地回退）
rsync -a nas-dsh:/vol1/1000/longvideo/broll_cloud_batch0{1,2,3,4}/ ./materials/
rsync -a nas-dsh:/vol1/1000/longvideo/work/ref/coverr-music-20261109/ ./materials/music/
chmod -R u+rwX data remotion/public/assets/fonts materials   # 见下
```

- **坑 1：权限**。NAS 上有 4 个 `data/assets/*` 文件是 `----------`（000），rsync 的 ACL 不保留，Mac 侧 `EACCES`。`chmod -R u+rwX data` 解决。
- **坑 2：`vendor/wsdeps`**。gitignore 里没有它（`vendor/` 被整个忽略），漏拷的话 `new-project` 的词级对齐会 `Cannot find module 'ws'` 并静默回退整句时间、实时 ASR 也用不了。**必须拷**（208K；`vendor/face` 706M 是视觉说话人，默认关闭，可不拷）。
- **坑 2.5：rsync 带上来的可执行位**。NAS 的 `remotion/public/assets/*` 是 755，rsync 后 git 会显示 66 个「修改」（其实只有 mode 100644→100755，内容 sha 一样）。`git diff --name-only -- remotion/public/assets | xargs chmod 644` 即可消掉。
- **坑 3：字体 679M 别入库**：已加入 `.gitignore`（`remotion/public/assets/fonts/` 以及 sync 出来的 broll/video/upload/avatar/enhanced/still）。
- **key**：`.env.local` 的 `API_KEY` 可直接取 DSH 的 `~/.dsh/.credentials.yaml` → `refs.ALIYUN_BAILIAN_API_KEY`（实测 `qwen3.7-flash`/`qwen3-tts-flash`/`paraformer-realtime-v2` 都能用；`qwen-turbo`/`qwen-plus` 该 key 有额度限制）。`.env.local` 被 `.gitignore` 的 `.env.*` 忽略。
- **离线缓存**：`build/music.json`（242 首配乐清单）、`build/broll-embedding.json`（语义 B-roll 向量）、`build/catalog.json`（素材台账）拷过来后不再依赖 `127.0.0.1:8899`。
- **坑 4：B-roll 批次/配乐目录权限**。NAS 上 `broll_cloud_batch02/03/04` 曾整目录 `---------`（000，属主是 MartinNas）→ rsync 报 Permission denied / 协议错。`ssh nas-dsh 'chmod -R u+rwX /vol1/1000/longvideo/broll_cloud_batch0{2,3,4}'` 后再 rsync；本地失败残留的 000 目录同样 `chmod -R u+rwX materials`。
- **materials/ 不入库**（`.gitignore`，1.1G：4 个 B-roll 批次 743M + 242 首配乐 422M）。`loadCatalog()` 的清单在 HTTP 8899 拿不到时读 `materials/<batch>/manifest.json`（`materialsRoot()`：`MAICUT_NAS_BROLL_ROOT` → `/host/longvideo` → `materials/`），`ensureBgmFile()` 先按文件名读 `materials/music/`；这样 Mac 上 B-roll 候选/自动配乐/语义匹配无需再起 8899。

## 8. 换机检查清单

1. `npm run doctor` 无 ✗（⚠ 要看清是字体/key/浏览器中的哪一项）
2. `npm run serve:api` → `/health`、`/api/system`
3. `npm run smoke` → 出片且秒/帧合理；编辑器真实帧能出（API 8902 / 出帧 worker 8910）
4. 新建 3s 卡片 → 出片，确认 Chrome/ffmpeg/归档目录
5. 新建图片数字人 → i2v → 口型（需 Wan/VideoRetalk 额度）
6. `npm run backup` 可生成/解压
