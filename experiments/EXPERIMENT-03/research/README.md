# EXPERIMENT-03 research 目录说明

## 这里有什么

- `sample_registry.csv`：本轮实际看的 4 支抖音视频 + 4 篇同赛道图文，含链接、作者、发布、当前数据、观看方式。
- `douyin_16_recheck_20261220.csv` / `douyin_current_16.json`：项目旧 16 条池本轮重采状态（7 成功、9 被反爬阻断；未用旧值冒新值）。
- `xhs_leads_not_samples.md`：XHS 搜索线索及为什么不算样本。
- `observation_notes/`：逐支视频时间线观察、真实评论、推断边界。
- `raw/`：分享页 item JSON、视频页/图文页保存的文本；可读评论、粉丝/获赞、标注。
- `tools/make_contact_sheets.py`：接触表脚本（一次性研究工具，不是 MAICut 产品）。

## 不在 git 里的本地证据（版权/体积）

- `videos/*.mp4`：本轮下载的4支完整视频（公开页面；不是我们的版权）——未入git。
- `frames/*.jpg|png`：从视频抽帧做的带时间码接触表、页面截图——未入git。
- `notes/<id>/*.webp`：4篇公开图文的全部图片——未入git。

`evidence_manifest.csv` 对它们记录了 sha256/大小；**不在 git 是因为这不是我们的内容、公开仓不适合复制**。复核者可用报告里的公开链接重新获取；数字为2026-12-20页面快照，会变。

## 如何复现关键数据（本轮实际路径）

1. **元数据**：`https://www.iesdouyin.com/share/video/<aweme_id>/`。项目旧工具 `下载源包/03_拆片/tools/douyin_fetch.py` 的 `fetch_meta` 可解析 `_ROUTER_DATA`；本轮发现在无 cookie 情况下也可直接读（前8条），9条之后转2492B反爬页（不是作品不存在）。
2. **页面评论/粉丝**：Playwright + Chrome for Testing headless 打开 `https://www.douyin.com/video/<aweme_id>`；页面公开默认评论/粉丝/获赞/标注可见；没有登录、没有绕过验证。
3. **视频下载**：`play_addr.url_list` 取出后把 `/playwm/` 换 `/play/`，用 UA/Referer 下载 720p（实际1920→1280/720等，见观察笔记）。
4. **接触表**：`make_contact_sheets.py <mp4> research/frames <step> 4 3`，用 FFmpeg 每step秒抽一帧、PIL拼图（带时间标）。
5. **图文**：`item['images'][*]['url_list'][0]`下载 webp；脚本在 shell 中执行（没有保留完整download脚本，路径和步骤在报告/哈希里可复核）。
6. **旧池重采**：见 `douyin_16_recheck_20261220.csv` 的 `status` 字段；#5、#9–16 为 `failed: 2492B anti-bot/share page`。

## 缺失/不能证明

- 没有小红书正文/评论/数据；没有同赛道抖音视频；没有用户问卷/盲测/平台后台；没有听到音频；没有逐秒播放；没有低表现对照。
- 看到的是页面默认评论，并非全量；显示的数字只是某一时点的快照。
- 样本的数字、形态、发布时间都可能被账号/推荐/分发等因素混杂；所有「机制」均为假设。
- `videos/`、`frames/`、`notes/` 只在本地，你无法仅凭 git 快照重看原片；公开链接可重新打开（但内容可能变更/不可用）。
