# 源码包 ↔ 当前实现 ↔ v49 前端 三方审计

> 2026-12-06 · 依据：`下载源包/`、`/tmp/coze_dl/src`、当前 `src/`、`remotion/`、`web/`、`frontend/`
> 目的：确认哪些是参考、哪些是重写、哪些原包已有但当前没接，避免继续凭空补功能。

## 0. 结论

1. **源码包确实存在，而且包含后端/渲染器/拆片工具**，不是只有前端原型。
2. 当前 `src/` 是另一套实现，不是原包 `02_线上服务/render_probe/server.js` 的直接移植。
3. 最近 UI 工作主要参考 `frontend/` v49 静态页；对 `下载源包/` 的复用很有限。
4. 原包能力明显大于当前实现；但原包自身也有已记录的成片质量问题，不能盲目全量迁。

## 1. 资产盘点

| 目录 | 文件数 | 内容 |
|---|---:|---|
| `下载源包/01_渲染器/` | 182 | `rs_build`：原 Remotion 渲染器、`plan.js` 278KB、`qc.js` 138KB、18 种镜型、cards2、fx、HUD、pip |
| `下载源包/02_线上服务/` | 244 | `render_probe`：原线上服务、B-roll 索引/匹配、任务队列、素材/配方 |
| `下载源包/03_拆片/` | 381 | 拆片方法论、DNA、打标、ASR、人脸/深度、overlay/SFX planner |
| `下载源包/05_设计/` | 83 | 设计稿、mix 页、look 行、M8 建议区 |
| `下载源包/07_运维/` | 42 | 体检、发版单、诊断、容量 |
| 当前 `src/` | 153 | 我们重写的服务/管线/测试 |
| 当前 `remotion/` | 10 | 简化渲染器 |
| `frontend/` | 38 | v49 18 页静态 UI 原型 |

## 2. 原包已有、当前没接的能力

### 2.1 线上服务 API

原 `server.js` 中可见的关键路由（节选）：

| 域 | 原包路由 | 当前 |
|---|---|---|
| B-roll 索引 | `/api/broll/index|commit|keys|keywords|match|normalize|purge|put|retire|thumb|thumbs` | 只有 `/api/broll` 只读目录 + 简化匹配；无入库/退役/关键帧 |
| Look/LUT | `/api/looks`、`/api/look/apply`、`lut.js` | 当前只有 exposure/contrast/saturation 字段，无 LUT 预设/应用 |
| 动效 | `/api/motion/schema`、motion-guard/wire | 当前无动效 API/字段入口 |
| 混剪 | `/api/montage/plan`、`/api/montage/transitions` | 当前只有 mix v1（选片/入出点/音量），无转场/自动编排 |
| 数字人 | `/api/avatar/premake`、`selftest`、`avatars/upload|video/chunk|finish`、`avatars/voice`、`/api/voices`、`/api/tts/preview` | 当前只有 plan/generate + lipsync providers；无 premake/自检/音色克隆/试听 |
| 文案 | `/api/copy/classify`、`/api/copy/optimize` | 当前无 |
| 项目/回收站/备份 | `/api/projects`、`/api/projects/recycle`、`/api/backup/*` | 当前只有文档 CRUD，无项目级/回收站/备份 UI |
| 媒体上传 | `/api/upload/precheck`、`/api/media/chunk`、`finish`、`status` | 当前直接整文件上传 |
| 生成/构建 | `/api/gen`、`gen/status`、`build`、`build/status` | 当前是 render jobs；没有 gen/L2 分层 |
| 拆片库 | `/library`、`/library/add|list|remove|retag|update` | 当前只有 `/api/broll` + `/library.html` v1 分析页 |
| 素材 | `/api/broll` 的向量索引/缩略图/提交 | 当前有 assets/catalog/embedding，但没有完整索引维护 |

### 2.2 渲染器

| 能力 | 原包 | 当前 |
|---|---|---|
| 镜型 | `kind-render.tsx` 完整 18 种 | `renderItem.tsx` 约 20 个简化组件 |
| 卡版式 | `cards2.tsx` 12 种 + 自适应 | 无 cards2，简化卡片 |
| 动效 | `fx.ts` 13 种、motion schema/guard | 无 |
| 四角 HUD | `components.tsx` + `cornerInset.ts` | 无 |
| 持续层/重叠 | `persistent.tsx`、layers | 无 |
| 口播小窗 | `pip.tsx` | 有简化 `Pip` |
| 逐词/beat | `wordbeat.tsx`、`subband.ts` | 有简化字幕，无逐词 beat |
| 转场 | `transitions-extra.tsx` | 有基础 `transitions.tsx` |
| 镜内音效/音量 | `shot-sfx.ts`、`shot-vol.ts` | 无 |
| 横屏版式 | `landscape-grid.ts` | 无 |
| QC | `qc.js` 138KB | 简化 QC |

**判断**：当前渲染器是“能出片的最小实现”，不是原渲染器的移植版；原包的版式/HUD/动效/逐词能力没有系统搬过来。

### 2.3 拆片

原包 `03_拆片` 有 381 个文件：方法论、DNA、打标、ASR、人脸/深度、overlay/SFX planner、拆片报告。

当前 `/library.html` 只是：

- 上传参考视频
- 复用导入/ASR
- 展示逐镜/时长/字幕

**差距**：没有原包的模板/DNA/结构分析/打标/配方产出。

## 3. 当前实现与原包行为不一致

1. **渲染默认风格**：当前 v49 UI 是黑绿卡；原包 cards2/fx/HUD 是另一套更重的版式系统，二者没有对齐。
2. **Look**：当前只有基础三参数；原包有 LUT 预设与 `look/apply`。
3. **B-roll**：当前匹配是 catalog/embedding 简化；原包有索引/向量/提交/退役/关键帧。
4. **数字人**：当前只有选择性口型；原包有 premake、自检、人像视频分片、音色克隆、TTS 试听。
5. **混剪**：当前 mix v1 只做拼接；原包 montage 有转场/自动编排。
6. **项目管理**：当前没有回收站/项目级备份；原包有。
7. **上传**：当前整文件；原包有 precheck/chunk/status。
8. **前端页面**：当前 10 个真实路由；v49 原型 18 页，`script/design/digital/admin-*` 没有对应真实页。

## 4. 原包已知问题（不要盲目迁）

来自原包自己的 `07_运维/v7成片逐帧体检_20261202.md`：

- B-roll 选材命中率低（报告写 1.7%，后续有改善但仍低）；
- 卡文案直接截口播，出现「这一镜的要点 / 看完就懂」；
- 卡与字幕重复；
- 版式大片空白、HUD/小窗冲突；
- 音频层未混音：响度低、静音段、0.1s 内 20dB 硬切；
- 字幕字号偏小；
- 原包 `功能完成度清单` 也明确：口播画面/数字人/音色克隆等链路当时并未真正走通。

**结论**：原包适合参考架构/接口/版式/工具，不适合当“已完成后端”整体覆盖当前实现。

## 5. 建议迁移顺序

### P0：先对表，不要先写代码

1. 建立**页面级**对照：v49 18 页 ↔ 当前 10 路由 ↔ 原包 `05_设计`；
2. 建立**能力级**对照：原包 API ↔ 当前 API，标“可直接迁 / 需适配 / 原包本身有问题”；
3. 先选一条垂直链做试点，不要同时搬 B-roll、动效、数字人。

### P1：优先考虑复用

- 原包 **cards2/fx/HUD/persistent**：若当前版式质量不足，优先评估移植；
- 原包 **B-roll 索引/向量匹配**：与当前 assets/embedding 对照；
- 原包 **montage plan/transitions**：补当前 mix v1；
- 原包 **look/LUT**：补当前 Look；
- 原包 **media chunk/precheck**：大文件上传稳定性。

### P2：谨慎

- 原包数字人/音色克隆：链路多、外部依赖多，先确认当前 API key/供应商；
- 原包拆片 DNA/配方：先明确产品目标，不要直接搬 381 个工具；
- 原包 QC/判据：可借鉴指标，但原包自己也存在“只报不拦”。

## 6. 当前 UI 的定位

- `frontend/` v49：**视觉/交互参考 + 编辑器 CSS 直接复用**；
- 当前 `web/`：按真实 API 适配的 10 个路由；
- 原包 `01/02`：**尚未成为当前 UI 的后端基线**。

## 7. 待确认

1. 是否以原包 `02_线上服务/server.js` 为权威，而不是当前 `src/`？
2. 是否接受原包的重版式/动效方向，还是保持现在 v49 黑绿简洁风？
3. 是否要迁原包数字人/音色克隆链路？
4. 原包 B-roll 索引数据（`data/broll_vec_i8.json`）是否可用，还是必须重建？

以上四项确认后，才能决定“搬原包”还是“继续当前实现 + 选择性参考”。

## 8. 决策锁（2026-12-06）

Martin 确认：

1. **当前实现为权威**，原包只用于补全现包；
2. **UI 采用原包的重版式/动效方向**，不是继续简化；
3. 原包数字人/音色链路**只借鉴**，不整体替换；
4. 原包 B-roll 索引**可用并需检验**。

## 9. B-roll 索引校验结果

文件：`下载源包/02_线上服务/render_probe/data/broll_vec_i8.json`

- 339 条向量
- `text-embedding-v4`，维度 1024
- int8 base64 + scale，解码后 50 条抽样 norm ≈ 1.000
- 结构完整，可被原 `lib/broll-vec.js` 读取

**结论：向量数据本身可用。**

但：

- 向量 ID 形如 `broll_nas_mx_42310`、`broll_tech_44644`；
- 当前素材目录没有对应 ID（当前本地 B-roll 只有 1 个文件，远端 catalog 是另一套 ID）；
- 原包也未随附这 339 条素材的 manifest/URL 映射。

**因此不能直接插到当前匹配链路。** 需要二选一：

1. 找回原 339 条素材的 ID→文件/URL 映射；
2. 用当前 catalog 重新离线计算向量（复用原 `build_broll_vec.cjs` 思路）。

## 10. 下一阶段建议

按决策 #2，先做**原包视觉/动效试点**，但只选一镜/一页验证，不一次性重写渲染器：

1. 抽原包 `cards2.tsx` + `fx.ts` + `cornerInset.ts` 的最小组合；
2. 在当前 Remotion 里新建一个受控试点组件；
3. 用同一段真实素材对比当前卡 vs 原包卡；
4. 通过后再决定是否替换 `renderItem.tsx`。

B-roll 索引并行做映射/重建，不与视觉试点混在一个提交里。

## 11. 视觉试点结果（2026-12-06）

已把原包 vendor 为：

- `remotion/src/vendor/cards2.tsx`
- `remotion/src/vendor/fx.ts`
- `remotion/src/vendor/fonts.tsx`
- `remotion/src/vendor/cornerInset.ts`
- `remotion/src/vendor/subband.ts`
- `remotion/src/subband.js`（CJS 转 ESM）

新增试点 composition：

- `PilotSource`：原包 `big_dark` 卡
- `PilotCurrent`：当前 `Bigword`

同文案、同画幅 1080×1920 出帧对比：

- `docs/screenshots/pilot-card-source.png`
- `docs/screenshots/pilot-card-current.png`

结果：原包卡的层级（眉题/大数字/分隔线/副行）明显更完整；当前版只有单行大字。

**尚未替换正式渲染器**，等 Martin 确认是否把 Card2 接入 `renderItem` / 文档卡字段。


## 12. 正式链路接入：bigword / title / slide（2026-12-06）

- 新增文档字段：`CompositeItem.card`（可选，显式 layout 优先）
- `renderItem` 对 `bigword/title/slide` 自动映射：
  - 多行 bigword → `list_line`
  - 单行 bigword / title → `big_dark`
  - slide → `list_line`
- 显式 `item.card.layout` 优先于自动映射
- 旧 `Bigword/ChapterTitle/Slide` 保留为 fallback
- 真实 `doc_1` 第 30 帧验证：`docs/screenshots/card2-real-doc1.png`

未启用：HUD、12 版式全量映射、fx 动效参数、正式预览同步。


## 13. Web 预览同步（2026-12-06）

`web/app.js` 的 `selectShot` 预览已对 `bigword/title/slide` 使用 Card2 结构：

- 单行 bigword / title → `big_dark` HTML 预览
- 多行 bigword / slide → `list_line` HTML 预览
- 字号按舞台宽度（container query）缩放，不再用 vw
- `#card` 层级提到真实帧上方；字幕保持在最上
- 旧非 Card2 镜型继续走原预览

截图：`docs/screenshots/card2-preview-web.png`


## 14. HUD + 卡动效（2026-12-06）

- `project.hud` 可选字段：品牌/作者/章节/tag/进度/开关
- HUD 只在 `Film` 合成层渲染；`ShotClip` 不包含 HUD，保持增量缓存纯净
- 编辑器高级工具新增 HUD 控件与舞台预览
- `bigword/title/slide` 的 `card.motion` 已暴露到「卡动效」：
  `fade_up / slide_left / pop / roll / wipe`
- 真实文档 HUD 帧：`docs/screenshots/card2-hud.png`

未启用：原包完整 HUD 变体、头像 HUD、HUD 四角避让全链路。


## 15. 12 版式选择器与更多映射（2026-12-06）

编辑器新增「卡版式」选择器（12 个 layout）和「卡动效」（5 档），写入 `item.card`。

新增自动映射：

- `stat` → `big_dark`
- `compare` → `vs_split`
- `datacard` → `list_line`
- `reveal` → `list_line`
- `timeline` → `list_line`
- `kinetic` → `big_dark/list_line`
- `bignews` → `paper_big`

仍保留原渲染 fallback：`chart / formula / diagram / fontspec / wavespec / rhythm`。


## 16. 12 版式真实抽帧验收（2026-12-06）

生成 12 镜测试文档，每镜一个 layout，同文案真实出帧；联系表：`docs/screenshots/card2-12-layouts.png`。

结果：

- 12/12 均能渲染，无崩溃；
- 版式顺序与 `LAYOUTS2` 对齐；
- 观察到的问题：
  - `big_dark` 无背景素材时下半屏空黑（依赖 b-roll/背景图）；
  - `vs_split` 下半绿色块在无文案时显得很空；
  - `overlay_tag` 在 216×384 缩略图上字号偏小，正式 1080 下需复核；
  - `paper_note` 的便签条颜色/对比度依赖 palette，当前默认色可读；
  - `neon_block` 大面积荧光色，适合短促强调，不适合连续镜。
- 未做：真实视频背景、字幕带让位、像素级对比。


## 17. 暗色卡无背景修复（2026-12-06）

- `Card2Shot` 对 `big_dark/list_line/quote_dark/gauge/collage` 且无 `item.img` 的卡自动置 `card.bgFill=true`
- 启用原包 `BgDeco` 暗舞台装饰（暖深底/柔光/底部几何/斜纹/底沿）
- 移除 vendor 对缺失素材 `assets/backgrounds/noise-grain.png` 的依赖；斜纹保留，颗粒层暂缺
- 真帧：`docs/screenshots/card2-bgfill.png`

vs_split 下半空块属于源版式本身，暂不改；后续可用 `right` 内容或 palette 调节。


## 18. 安全区/内容下限（2026-12-06）

- Film/ShotClip 把本镜 caption 传给 Card2 的 `subCfg`（size/bottomNorm/cues）
- Card2 调用原包 `measureSub/cardShift`，有副行时按字幕带让位
- HUD 开启时自动给 Card2 传 `avoidCorners` 与 HUD 品牌/作者/章节/tag
- 内容下限 guard：
  - `vs_split` 缺一侧 → `big_dark`
  - `gauge` 无 value/pct → `big_dark`
  - `paper_note` 少于 2 条 → `big_dark`
- 注意：`cornerInset` 只对卡内 svg 图形生效；`vs_split` 顶部标题仍可能和 HUD 相撞，待后续做 HUD 文本避让。


## 19. HUD × vs_split 安全区（2026-12-06）

复现：`vs_split` 顶部标题与 HUD 左上品牌/章节重叠。

修复：

- `L_vs_split` 读取 `card.avoidCorners`
- 有 HUD 时上半区整体下移 `0.075H`
- 标题/左标签/左值同步下移，右半区不动
- 真帧：`docs/screenshots/hud-vs-split-safe.png`

未做：其他版式顶部文本的 HUD 避让（目前只有 vs_split 有顶部标题位）。


## 20. Web 预览真实帧对齐（2026-12-06）

- 预览改为「真实帧优先」：
  - 出帧成功后隐藏 HTML card/sub/bg/HUD 覆盖层
  - 只显示 Remotion 真帧，预览与成片同一路径
  - 出帧前/失败时才用 HTML 近似层
- 真实帧请求避开镜首第 0 帧（入场动画全透明），取 `from + 0.5s`
- 单帧缓存加入 `CACHE=card2-20261206-2`，Card2/HUD 改动后不会命中旧帧
- `hasBg` 判断：同镜已有背景层时不启用 `bgFill`，避免暗舞台盖住背景
- 截图：`docs/screenshots/preview-real-frame.png`

注意：doc_1 的 t_bg 图片实际在 `remotion/public/still/`，之前黑底是旧单帧缓存与 `bgFill` 误覆盖共同导致；清缓存并修 hasBg 后已恢复。


## 21. B-roll 索引可用性验收（2026-12-06）

当前不再依赖原包 339 条旧向量；现有 catalog 已有 qwen 1024 维缓存。

发现并修复：

- catalog 149 条里有 4 个 ID 跨批次重复（`mx_39855/39857/4953/101370`）
- 重复 ID 会让向量覆盖、usedIds 去重错误
- `loadCatalog` 现在对重复 ID 追加批次后缀
- `scripts/build-broll-cache.ts` 重建缓存：149/149
- `scripts/eval-broll.ts` 30 条查询：组合策略 30/30

结论：当前 B-roll 语义匹配可用；原包 339 条旧向量不需要接。


## 22. NAS 素材优先（2026-12-06）

Martin 确认素材在 NAS，不在项目本地。

实测：

- NAS 根：`/host/longvideo`
- B-roll 批次：`broll_cloud_batch01..04`
- catalog 149 条，**149/149** 有 `localPath`
- 取 `mx_10401` 直接 `putAssetFromFile` 落库：3,922,715 bytes

实现：

- `CatalogItem.localPath`（存在才带）
- `MAICUT_NAS_BROLL_ROOT` 可覆盖，默认 `/host/longvideo`
- `new-project` 的 `download` 优先读 NAS 本地文件，再回落 HTTP URL
- 8899 仍保留，作为非 NAS 环境和远程兜底

注意：B-roll 插入仍只在 `talking/pip` 口播版式生效；`cards` 版式本来就不插 B-roll。


## 23. 真实 talking + B-roll 验收（2026-12-06）

- API 创建 `style=talking, broll=true`
- 文档第 2 镜成功变成 `broll`
- 落库文件：`assets/broll/a8fa3f94d0c46647.mp4`（3.1MB）
- 反查 SHA1 前缀 = NAS `broll_cloud_batch01/video/mx_39856.mp4`
- 抽帧：`docs/screenshots/nas-talking-broll.png`

说明：该句命中为 `broll:weak:手/白纸`，属于弱词面兜底；NAS 链路通了，但素材相关性还需继续调。


## 24. B-roll 弱命中门槛（2026-12-06）

病：`先定结构，再改画面` 词面只有 2 分（`desc×1` + 竖屏），却走了 weak 兜底，命中「手/白纸」。

修：

- `MAICUT_BROLL_WEAK_MIN`，默认 **3**
- 弱词面低于 3 分不再插 B-roll
- 真实 `talking` 复跑：同一句不再插「手/白纸」，三镜均保持 talking

代价：B-roll 数量会下降；这是“宁可少插，不插泛素材”的取舍。


## 25. B-roll 候选选择（2026-12-06）

新增：

- `POST /api/doc/:id/broll/candidates` `{shotId}`
  - 取该镜字幕 + 卡文
  - 返回 3 条候选（id/topics/description/cos/thumb）
- `GET /api/broll/thumb/:id`
  - 从 NAS 本地素材 ffmpeg 抽 360px 缩略图，缓存到 `build/broll-thumbs`
- `POST /api/doc/:id/broll/apply` `{shotId,candidateId}`
  - NAS 文件 `putAssetFromFile`
  - 以 `t_bg` 视频层插入，不把整镜改成 broll，卡和字幕保留
  - 同 from 已有背景则替换
- 编辑器控台新增「B-roll 候选」：找 3 个候选、缩略图、点「用这个」插入

实测：

- doc_1 复制后候选 3 条；
- 应用 `mx_34486` 成功替换 t_bg；
- 缩略图 200，JPEG 360×640。


## 26. B-roll 候选排序 v2（2026-12-06）

- 候选请求支持 `query` 覆盖：不填用字幕+卡文，填了用人工补充词
- 排序在 cos 上增加“具体题材”加分（泛词/人物/环境不占优）
- 返回 `confidence`：high / medium / low
- UI 显示「置信度低 · 匹配偏弱」，并提供「补充词：办公室 电脑」输入

实测：

- doc_1 自动文本：low（相机/浴室/握手，泛）
- 补充词 `办公室 电脑 剪辑`：high
  - mx_44748 0.550 办公室/职场
  - mx_39850 0.506 办公室/电脑
  - mx_101540 0.488 办公室/打字


## 27. B-roll 候选动态预览（2026-12-06）

- `GET /api/broll/preview/:id`
  - 按 catalog ID 从 NAS 本地流式返回 MP4
  - 支持 `Range`（206），可拖动进度
- 候选接口返回 `preview` URL
- 编辑器候选卡从缩略图改为 `<video poster=thumb controls>`，可先看 2–3 秒再插入

实测：

- `mx_44748` 预览 200，3,539,487 bytes，`video/mp4`
- Range `bytes=0-1023` 返回 206，1024 bytes


## 28. B-roll 合成预览 → 确认插入（2026-12-06）

- `POST /api/doc/:id/broll/preview` `{shotId,candidateId}`
  - 用候选临时构造成 t_bg 背景层
  - 创建临时文档并渲染真实合成帧
  - 返回 PNG，不落正式文档；渲染后删除临时文档
- 编辑器候选卡：视频预览 + 「合成预览」按钮
- 弹窗显示真实合成帧，确认后才写 t_bg
- 修复：Film 的 t_bg 视频层现在走 `staticFile`，否则候选视频无法被 Remotion 加载
- 截图：`docs/screenshots/broll-composite-preview.png`

实测：办公室候选 + 卡 + 字幕合成帧 200，540×960。


## 29. 整机 720P 验收（2026-12-06）

项目：8 句 / 18.8s / 720×1280 / HUD 开 / talking + 1 条自动 B-roll。

结果：

- 整片渲染 2m36s；
- 响度归一 `-22.41 → -13.82 LUFS`；
- HUD 品牌/作者/TC/tag 进入成片；
- 联系表：`docs/screenshots/accept-hud-contact.png`

发现：

1. **HUD 修复成立**：项目启用 HUD 时改走整片 `Film`，不再用不含 HUD 的 `ShotClip` 拼装。
2. **测试口播素材本身有问题**：现有 `data/assets/video` 是美食/烧字幕片段，不是真实口播；成片里能看到原片烧死字幕。
3. **B-roll 仍可能语义偏**：本片自动命中的是食物类素材，和“结构/素材/调色”不匹配。
4. 卡在 talking 版式下本来就不出现，因此本次没有卡验收。

结论：渲染/HUD/音频链路是通的；下一轮必须用 Martin 真实口播素材，而不是现有测试片。


## 30. 真实口播 40s 验收（2026-12-06）

素材：`/host/剪辑素材/口播视频素材/copy_A5F525D5-6E6D-4A66-81F7-C159B2C7513C.MOV`（原片 241s / 366MB / 1080×1440）。
测试用前 40s 裁片，原片未动。

结果：

- 导入：20 句，40s，60fps；
- 720P 整片渲染 10m46s，44.7MB；
- 音频响度 `-14.38 → -14.02 LUFS`；
- HUD 可见，字幕正常，真实人脸；
- 联系表：`docs/screenshots/real-accept-contact.png`。

发现并修复：

- `talking` 全屏口播会完全盖住 `t_bg` 背景，候选 B-roll 插了也看不见。
- 现在候选应用到 talking 镜时改为 **B-roll 切镜**（改 kind，不动音频轨）；卡片/其他镜型仍用 t_bg。
- 切镜预览：`docs/screenshots/real-talking-cutaway.png`。

注意：本次整片是在切镜修复前渲染的，所以成片仍是纯口播；切镜逻辑需下一次渲染验收。


## 31. 真实口播切镜版 720P（2026-12-06）

在 doc_32 上应用 3 个手工候选切镜：

- s1 创业/办公
- s6 兼职/技能/办公
- s12 商场/餐饮/文旅

渲染：

- 39.466s / 720×1280 / 39.5MB
- 10m14s
- 响度 -14.02 LUFS
- HUD / 字幕 / 切镜均可见
- 联系表：`docs/screenshots/real-cutaway-contact.png`

观察：

- 切镜处不再被全屏 talking 盖住，t_bg 问题已绕开；
- 切镜点字幕仍跟随原句；
- B-roll 语义仍一般（咖啡/办公/绿植），但已经是可见的真实切镜。


## 32. 真实口播 PIP 画中画（2026-12-06）

- 候选「画中画」模式：`POST /api/doc/:id/broll/apply` `mode:'pip'`
  - 从候选生成背景静帧
  - 口播镜转为 `pip`：B-roll 背景 + 右下圆形真人小窗
  - 音频轨不动
- 合成预览支持 `mode:'pip'`
- 编辑器候选卡新增「画中画」按钮，先看合成帧再确认

实测（doc_32 副本 s2，mx_42639）：

- apply 后 s2 kind=pip
- bg=assets/still/9a818c1b9d45d984.jpg
- 预览：`docs/screenshots/real-pip-preview.png`

正式 1080P（doc_32 v8）已出：1080×1920 / 39.466s / 71MB；当前为 3 切镜版，尚未加 PIP。


## 33. 源码排镜规则移植 v0（2026-12-06）

不是完整 `plan.js`，先落最稳的三类：

- 数字句 → talking 上叠 `overlay_giant`（数值，不带重复副行）
- 案例句 → talking 上叠 `overlay_tag`
- 主题句 → talking 上叠 `overlay_tag`（去口癖/取主题短语）
- “不是 A，而是 B” → `compare` 切镜
- 强结论句（一定/必须/核心/关键/本质）→ `bigword` 切镜

新增：

- `src/plan/talking-rules.ts`
- `POST /api/doc/:id/plan-shots`（dryRun 可预览）
- 编辑器「按源码规则排镜」按钮
- talking 卡片叠加渲染 `TalkingWithCard`

doc_32 副本实测 4 镜命中：

- s3 `overlay_giant`：35岁 / 40岁
- s10 `overlay_tag`：案例 / 比如00后
- s14 `overlay_tag`：传统行业
- s15 `overlay_tag`：文旅行业

样例：`docs/screenshots/planner-overlay-tag.png`

边界：大数字仍会压脸；完整 plan.js 的镜头时长/卡片数量/LLM 语义判断还没迁。


## 34. 排镜 v0.1：stat / title / 去重复字幕（2026-12-06）

- 数字句从 overlay_giant 升级为 `stat` 切镜（doc_32 s3）
- 主题句升级为 `title` 切镜（doc_32 s15）
- 切镜时删除同 from 的 caption，避免卡文和字幕重复；音频轨不动
- 继续保留 `overlay_tag` 给不换脸的主题/案例句
- 主题词提炼：`传统行业`、`文旅行业`，去“呃/尤其是/着重要讲一下”

doc_32 副本命中 5 镜：

| 镜 | 结果 |
|---|---|
| s3 | stat：35岁 / 40岁 |
| s10 | talking + overlay_tag：案例 / 00后 |
| s14 | talking + overlay_tag：传统行业 |
| s15 | title：重点 / 文旅行业 |
| s16 | talking + overlay_tag：文旅行业 |

样例：`docs/screenshots/planner-contact.png`

边界：stat/title 正在替换整镜，会暂时没有人脸；这是源码“内容镜型”的取舍，不是 bug。完整 plan.js 的时长/卡数/LLM 语义规则仍未迁。


## 35. slide / reveal / timeline 规则（2026-12-06）

新增：

- 序数/步骤句（第一/第二/第三/首先/其次/最后）→ `slide`
- 数量词 + 顿号/分号枚举（三个要点：A、B、C）→ `reveal`
- 时间词/年份序列（过去/现在/未来，2024/2025）→ `timeline`
- 切到这些整镜卡型时删除同镜 caption；talking 叠卡保留字幕

单测：`src/plan/talking-rules.test.ts`

- 6 句合成口播一次命中 slide/reveal/timeline/stat/title/overlay_tag
- 断言切镜后字幕从 6 条降到 1 条（只留 talking 叠卡的那条）

边界：`doc_32` 前 40 秒没有“第一/第二”“三个要点：A、B、C”“过去/现在/未来”这类句式，所以真实片不会硬套；这是规则准确性的取舍。


## 36. 真实后段转写与镜型命中（2026-12-06）

完整原片 241s 已转写（10 个 ASR 长句）。

后段实际内容：

- 38–78s：第二个（北方气候）、第三个（商场/商户对立）、第四个（商业配套少）
- 119–180s：第一个（门店设计）、第二个（流量赋能）、第四个（连锁加盟），并出现“投500万”
- 191s 后：电商/连锁加盟/资本

实测 `doc_40`（119–180s，28 句）：

- s15 → `stat`：500万
- s21/s25 → `overlay_title`：第二个/第一个
- 没有命中 `slide`/`timeline`

原因：ASR 把“第一个/第二个/第三个”拆成了不同 sentence，当前规则是**单句枚举**才出 slide；跨句归并还没做。这不是没规则，是规则边界。

下一步若要真实片出现 slide/reveal/timeline，需要做“跨句要点归并”：
- 在 20–30 秒窗口内收集“第 N 点”句子
- 合并成一个 slide/reveal，或每个点用 overlay_title
- 处理音频/时长，不切断口播


## 37. 跨句要点归并（2026-12-06）

问题：后段“第一个/第二个/第三个/第四个”被 ASR 拆成多句，单句规则无法生成 slide。

实现：

- 在 45 秒窗口内收集“第 N 点/个/条/方面”句子
- 按中文序数排序，最多 4 条
- 把**第一个点**改成一张 `slide` 汇总卡（标题“要点”）
- 其余点保持 talking，不再叠卡，避免重复
- 删除被汇总镜的 caption，音频不动

单测：

- 两句“第一个/第二个” → 第一镜 `slide`，第二镜 `talking`
- 原有 6 句单句规则测试继续通过

边界：目前只归并到第一个点所在镜；不会把后续几个点变成多张 slide，也不会延长镜头。


## 38. 后段真实片 slide 验收（2026-12-06）

后段 119–180 秒重新建项目 `doc_41`，跨句归并命中：

- s21 → `slide`：要点 ×2
- s15 → `stat`：500万
- s14 → `overlay_tag`
- s25 的重复 overlay 已清理

成片：

- 61.4s / 720×1280 / 52MB
- 43s 帧可见 slide 两条要点
- HUD 保留，字幕在切镜处按规则删除
- 截图：`docs/screenshots/late-slide-real.png`

注意：渲染过程中服务重启导致 job 状态丢失，但渲染子进程完成，文件有效。


## 39. 真实中段 reveal / timeline 命中（2026-12-06）

中段 38–78 秒重新建项目 `doc_42`，跨句归并 + 时长规则：

- s6 → `reveal`：3 个“第 N 点”
- s8 → `timeline`：休半年 / 挣半年
- s1 → `overlay_tag`
- s6 的 caption 已删除，音频不动

帧证据：

- `docs/screenshots/real-reveal-mid.png`
- `docs/screenshots/real-timeline-mid.png`

说明：reveal/timeline 在采样帧只看到首项，是组件逐项入场/播放头位置；不是只生成一项。


## 40. 原生 Reveal/Timeline 恢复（2026-12-06）

病：之前把 `stat/compare/reveal/datacard/timeline/kinetic/bignews` 都映射到 Card2，导致：
- reveal 渲染成 list_line，不是逐条揭晓
- timeline 渲染成 list_line，不是时间轴

修：

- Card2 只保留 `bigword/title/slide`
- `stat/compare/reveal/datacard/timeline/kinetic/bignews` 恢复原生组件
- 单帧验证：
  - reveal 3 条依次点亮
  - timeline 双节点 + 进度线

帧证据：
- `build/native-reveal.png`
- `build/native-timeline.png`

中段 720P 需按新渲染器复渲。


## 41. 中段 720P 原生卡片成片（2026-12-06）

- 中段 38–78s，39.27s / 720×1280 / 35.8MB
- HUD 开
- s6 原生 `reveal`：3 条依次点亮
- s8 原生 `timeline`：半年/半年双节点
- 响度 -14.05 LUFS
- 成片：`build/jobs/job_3.mp4`
- 证据：
  - `docs/screenshots/final-reveal-mid.png`
  - `docs/screenshots/final-timeline-mid.png`

说明：timeline 标签仍是旧 doc 参数“然后休 / 挣的钱”；代码已修标签，但这条成片未再复渲。


## 42. 中段最终 720P（2026-12-06）

- timeline 标签改为：周期 / 半年 / 休 / 挣
- 39.27s / 720×1280 / 35.8MB
- HUD 保留，响度 -14.05 LUFS
- 成片：`build/jobs/job_4.mp4`
- 证据：`docs/screenshots/final-timeline-labels.png`


## 43. chart / datacard 规则（2026-12-06）

新增：

- 跨句多指标（≥2 个不同镜，60 秒窗口）→ `datacard`
- 单句 3 个以上数值 + 增长/下降/占比/比例/趋势 → `chart`
- 单句两个数字仍交给 `stat`，避免一镜变 datacard
- datacard/chart 切镜时删除 caption

单测：

- “2400平 / 500万” → datacard 2 项
- “增长10% / 20% / 30%” → chart 3 点

边界：`doc_42` 中段没有满足“多镜指标”的句子，所以这条真实片暂不命中；整条 241 秒项目里有 2400 平/500 万，具备命中条件。


## 44. 全片 241s 数据镜型验收（2026-12-06）

完整 241s 原片导入：113 句，ASR 6.9min。

排镜命中 16 镜，其中：

- s48 → `datacard`：2400平（空间）+ 500万（投入）
- s25 → `reveal`：跨句要点 ×4
- s26 → `timeline`：干半年/休半年
- s3 → `stat`：35/40岁
- s15 → `title`：文旅行业

datacard 标签已从原始转写改为语义单位：

- 平 → 空间
- 万/亿 → 投入
- % → 占比
- 岁 → 年龄

帧证据：`docs/screenshots/full-datacard.png`

chart 未在真实片命中：口播里没有“增长/下降/占比/比例/趋势 + 3 个数值”的单句；规则已由单测覆盖。


## 45. Chart 合成数据验收（2026-12-06）

- 合成 3 点增长数据：2024 10% / 2025 20% / 2026 30%
- `chart` 原生柱状图渲染成功
- 截图：`docs/screenshots/chart-synthetic.png`

说明：真实 241 秒口播没有“增长/占比 + 3 个数值”的单句，所以真实片不硬命中 chart。


## 46. Diagram 结构图规则（2026-12-06）

- 跨句要点组附近出现“维度/要素/结构/组成”时，生成 `diagram`
- 中心节点固定“四个维度”，分支取要点条目
- 单测：3 个第 N 点 + “四个维度” → diagram 3 nodes

真实全片边界：

- “四个维度”在 10059 帧
- 真正的“第一/第二个”在 9613/10183/11573
- 当前组窗口 45 秒从首点起算，未把 10059 句纳入，故真实片暂未命中 diagram
- 需要把“维度句”作为锚点反查邻近要点，才算真正跨段结构图


## 47. 真实全片 diagram 命中（2026-12-06）

锚点归并成功：

- 原片 s81（10059 帧）“这个赋能总共四个维度来体现”
- 反查邻近 4 个“第 N 点”
- 生成 `diagram`：结构 / 四个维度 / 4 个分支
- 截图：`docs/screenshots/diagram-real.png`

这解决了之前“四个维度”句与要点距离太远、45 秒首点窗口包不进来的问题。


## 48. kinetic / bignews 规则（2026-12-06）

- 强钩子短句（≤18 字，含一定/必须/就是/核心/关键）→ `kinetic`
- 新闻句（最新/刚刚/宣布/重磅/快讯/消息/正式启动）→ `bignews`
- 都删除同镜 caption，音频不动
- 单测：强钩子→kinetic；新闻句→bignews

真实 241s 原片没有命中：
- “我一定要创业…”超过 18 字
- “那一定要…”超过 18 字
- 没有新闻式句子

因此真实片不硬套；规则已由单测覆盖。


## 49. formula / fontspec / wavespec / rhythm（2026-12-06）

- 公式句（公式/等于/=）→ `formula`
- 字体/字号/字重/排版 → `fontspec`
- 波形/音频/声音/音量 → `wavespec`
- 节奏/卡点/节拍/快慢 → `rhythm`
- 四个规则放在所有主规则之后，只接没被 slide/reveal/timeline/stat/title 认领的句子
- 单测覆盖四类

未做：

- `still_kenburns` 需要静图 src，不能从纯口播文本凭空生成；
- 这四类规则在真实口播里出现概率低，不硬套。


## 50. still_kenburns 独立入口（2026-12-06）

- 候选 B-roll 抽 1080 静帧 → `putStillFromFile`
- 转 `still_kenburns`（zoomFrom 1 → zoomTo 1.07）
- 音频轨不动
- 预览支持 `mode:'still'`，确认后才写入
- 编辑器候选卡新增「静图」按钮

实测：

- doc_32 副本 s2
- 静帧：`assets/still/afe9f9c34fe51d38.jpg`
- 预览 200，540×960
- 截图：`docs/screenshots/still-kenburns.png`

这补上了纯口播文本无法生成的最后一种镜型入口。


## 51. 手动数据镜（2026-12-06）

真实 241s 没有可成序列的数据（35/40岁、2400平、500万，单位不同且无趋势），因此 chart 不自动硬命中。

新增手动入口：

- 编辑器「数据镜」：标题 + 每行“标签 数值 单位”
- `POST /api/doc/:id/data-shot`
  - `type: chart | datacard`
  - 至少 2 行
  - 改当前镜 kind/params，移除同镜 caption，音频不动
- 实拍副本 s25 填 2024/2025/2026 10/20/30%，chart 正常
- 截图：`docs/screenshots/data-chart-manual.png`

这样 chart 不再依赖“刚好有趋势句”，但也不会从口播里硬造数据。


## 52. 完整 241 秒 720P 成片（2026-12-06）

- 113 镜 / 14399 帧 / 240.8s
- 720×1280 / 198MB
- QC pass
- 响度 -14.95 LUFS
- 成片：`build/full-241.mp4`
- 联系表：`docs/screenshots/full-241-contact.png`

本次是增量渲染，**不含 HUD**（HUD 项目走整片 Film 路径，未启用）。

验收发现：

- 中段 reveal/slide/diagram 可见；
- 末尾 slide 组被 ASR 断句污染，出现“个呃/个/个就是…”条目；
- 完整片没有 B-roll 和 datacard 在抽样帧内出现；
- 需要下一版做“要点标签清洗 + 低于长度阈值的条目丢弃”。


## 53. Slide/overlay 标签清洗（2026-12-06）

病：完整 241s 末尾 slide 出现“个呃 / 个 / 第四个第三个第四个就是…”碎片。

修：

- `cleanPoint` 去掉最后一个“第 N 个/点”之前的所有前缀
- 去“个/呃/然后/就是”等碎片与尾部标点
- 少于 2 字的条目丢弃
- 清洗后不足 2 条，放弃 slide/reveal 组
- `overlay_title` 也统一走 cleanPoint，不再保留原始断句
- 单测覆盖碎片过滤

边界：完整 241s 旧成片未重渲，新规则已写入排镜。


## 54. 清洗版完整 241s 重渲（2026-12-06）

- 113 镜 / 240.8s / 199MB / 720P
- 缓存命中 109，重渲 4（overlay_title 去重字幕）
- QC pass
- 成片：`build/full-241-clean2.mp4`
- 联系表：`docs/screenshots/full-241-clean.png`
- 末尾帧：`docs/screenshots/full-241-clean-tail.png`

修复：

- 末尾 slide/overlay 不再出现“个呃/第四个第四个”
- overlay_title 镜删除同镜字幕，避免同一句说两遍
- diagram/kinetic 节点去口癖

剩余：

- 50s 处 overlay_title 长句仍有横向裁切；需要按 16 字截断或自动缩字号
- 本版仍无 HUD


## 55. overlay 长句降级最终版（2026-12-06）

- overlay 内容 ≤10 字 → `overlay_title`
- 超过 10 字 → 底部 `overlay_tag`
- 两者都删除同镜字幕，避免重复
- 长句不再横向裁切

重渲：

- 113 镜 / 240.8s / 199.8MB / 720P
- 缓存命中 110，重渲 3
- QC pass
- 成片：`build/full-241-clean3.mp4`
- 证据：`docs/screenshots/full-241-clean3.png`、`docs/screenshots/full-241-overlay-tag.png`


## 56. HUD 版完整 241s（2026-12-06）

- 720×1280 / 240.8s / 221MB
- 整片 Film 渲染（含 HUD）
- HUD：左上 MAICut · Martin / 右上 Martin / TC
- QC 通过，响度 -14.95 LUFS
- 成片：`build/full-241-hud.mp4`
- 证据：`docs/screenshots/full-241-hud.png`、`docs/screenshots/full-241-hud-frame.png`

修复：Remotion 默认单帧 30s 超时 → `render-document.ts` 改为 120s；此前在 frame 4481 失败。


## 57. 1080P 尝试失败（2026-12-06）

尝试 `render-document.ts --doc build/hud-full.json --out build/full-241-1080.mp4`（无 scale，1080×1920）：

- 运行约 100 分钟
- 在 frame 7722 失败
- 错误：waiting for page to render React component failed: timeout 123000ms exceeded
- 不是内容错误，是整片 Film 1080P 单帧渲染超过 Remotion 页面等待上限
- 已把 `timeoutInMilliseconds` 从 120s 提到 300s，但未重跑（预计仍约 2 小时且可能再现）

当前可交付为 720P HUD 版 `build/full-241-hud.mp4`。


## 58. 自动 B-roll 编排提案（2026-12-06）

- `POST /api/doc/:id/auto-broll-plan`
  - 从 talking 镜中挑 1–4 个切点
  - 复用候选排序，输出候选/缩略图/预览/置信度
  - 不自动改片
- `POST /api/doc/:id/auto-broll-apply`
  - 只应用勾选提案
  - 写成 `kind=broll` 切镜，保留 caption 与音频
- 编辑器「自动编排」：low 置信度默认不勾选，high/medium 默认勾选

实测 doc_32 副本：

- s3 cos 0.39 medium：女性/办公/电脑
- s8/s13/s17 low：孩子上学/编程/浴室
- 应用 s3 成功，kind=broll

边界：自动提案质量仍依赖 ASR 文本，low 只作为建议，不默认应用。


## 59. Look / LUT 预设（2026-12-06）

新增预设：

- 清透 clean
- 电影感 cinematic
- 暖调 warm
- 冷调 cool
- 胶片 film

实现：

- 预设写入 `project.look.lut` + 数值 exposure/contrast/saturation
- 渲染器 `filterCss` 追加 preset tint（sepia/hue-rotate/saturate）
- 编辑器 Look 区新增预设下拉，选预设自动填参数
- 真实口播帧 cinematic 验证：`docs/screenshots/look-cinematic.png`

不是 3D LUT 文件；是 CSS 滤镜组合，渲染/预览一致。


## 60. 镜头运动效果（2026-12-06）

- talking / broll 支持 `zoomFrom` → `zoomTo`
- 编辑器「镜头运动」：
  - 无
  - 轻推近 1→1.04
  - 轻拉远 1.04→1
  - 慢推 1→1.08
  - 应用到当前镜 / 全片
- 真实口播副本验证出帧：`docs/screenshots/motion-frame.png`

这是缓慢 scale，不做抖动/复杂运镜，避免在真人脸上产生廉价感。


## 61. BGM / 切点音效验证（2026-12-06）

不是新开发，是验证现有链路：

- `/api/music`：242 首，60 首返回
- `add-bgm`：写入 t_music，0.12 音量，fadeIn 0.8 / fadeOut 1.2
- `add-transition-sfx`：19 个切点各插入 whoosh
- 实测 doc_32 副本：1 个 BGM item + 19 个 t_sfx
- 内容寻址资产 `assets/bgm`、`assets/sfx` 正常

结论：BGM/切点音效已可用，UI 入口在时间轴工具。


## 62. 自动音频编排（2026-12-06）

- `POST /api/doc/:id/auto-audio`
  - 按片长从 242 首曲库选曲
  - 铺 t_music，默认音量 0.1
  - 自动补 19 个切点 whoosh
- 编辑器时间轴工具新增「自动音频编排」

实测 doc_32 副本：

- 曲目 `Origami`（mus_coverr_0DduDudFm4）
- 1 个 BGM item：0–2367 帧，音量 0.1
- 19 个 t_sfx 切点

边界：选曲是“时长优先”的确定性策略，不是情绪推荐；BGM 还没有 sidechain ducking。


## 63. BGM 人声避让（2026-12-06）

- `POST /api/doc/:id/bgm-duck`
  - 按 t_voice 区间切分 BGM
  - 人声段音量 0.04，句间回抬 0.10
  - 段首尾 0.08s 淡入淡出
  - 保留 trimIn 连续
- 编辑器时间轴新增「人声避让」

实测 doc_32 副本：

- 自动配乐后 1 条 BGM
- 人声区间几乎连续，避让后 1 段（0–2367 帧），音量 0.04
- 没有高音量段，因为原片没有可用句间空隙

边界：当前是“按人声区间分段”的静态避让，不是连续 sidechain 包络。


## 64. 自动转场编排（2026-12-06）

- `POST /api/doc/:id/auto-transition`
  - `soft` / `dynamic`
  - 只在镜型变化或间隔 ≥3 秒的切点加
  - 最多 8 个
  - 镜型变化 0.35s，普通段落 0.25s
  - 会先清掉旧 transitionIn
- 编辑器时间轴新增「自动转场」

实测 doc_32 副本：

- 8 个 fade
- B-roll → talking 用 0.35s
- 普通 talking 切点 0.25s
- 无超上限（schema 50% 规则）

边界：默认 soft fade；动态 wipe/slide 需要接口传 `style:'dynamic'`，UI 暂未暴露。


## 65. 风格组合渲染失败（2026-12-06）

应用：

- Look cinematic
- 全片 talking/broll 轻推 1→1.035
- 8 个自动 fade 转场
- HUD

渲染 `build/full-241-styled.mp4` 720P：

- 运行约 1 小时 38 分
- 失败：waiting for page to render React component failed: timeout 303000ms exceeded
- 不是 schema/内容错误
- 判断为整片 Film 下 filter+transform+transition 叠加导致单帧过重

未交付风格版成片；720P HUD 基础版仍有效。


## 66. 540P 风格版成片（2026-12-06）

`build/full-styled.json`：

- Look cinematic
- 全片 talking 轻推 1→1.035
- 8 个 fade 转场
- HUD

渲染：

- 540×960 / 240.8s / 153.6MB
- 约 80 分钟
- 成功
- 成片：`build/full-241-styled-540.mp4`
- 帧：`docs/screenshots/full-241-styled-540.png`

720P 风格版仍因页面超时失败；540P 是当前可用风格版。


## 67. 生成视频默认归档目录（2026-12-06）

用户指定：

- 宿主机：`/vol1/1000/剪辑素材/生成视频素材`
- 容器内映射：`/host/剪辑素材/生成视频素材`

实现：

- 服务端渲染完成后 `publishRender` 自动复制
- 默认目录可用 `MAICUT_OUTPUT_DIR` 覆盖
- 文件命名：`项目名_jobId_日期.mp4`
- 复制失败不影响渲染任务（`published:null`）
- 文件 chmod 644，便于 NAS 侧读取

已归位：

- `MAICUT_241s_HUD_720p_20261208.mp4`
- `MAICUT_241s_clean_720p_20261208.mp4`
- `MAICUT_241s_styled_540p_20261208.mp4`
- `MAICUT_mid_39s_HUD_720p_20261208.mp4`


## 68. 字幕单行化（2026-12-06）

规则：

- 去掉 `，。！？；：、` 等标点
- 按标点/语义连接词切成每行 ≤12 字
- cue 时间轴按字符比例分配，不改变 caption 总时长
- 渲染端 `whiteSpace: nowrap`，保证不折行
- 第 2 行起不重复英文/逐字高亮

入口：

- `POST /api/doc/:id/normalize-captions`
- 编辑器时间轴「字幕单行化」

实测 doc_32 副本：

- 20 句 → 39 行
- “我们要在大连西郊的一片沙” / “漠绿洲里造一个创业孵化器”
- 无逗号句号，出帧单行

截图：`docs/screenshots/caption-single-line.png`


## 69. 字幕单行化自动执行（2026-12-06）

- `createDoc` 入库前统一 `normalizeCaptionDoc`
- `planTalkingShots` 返回前再跑一次
- 因此：新导入 / 新建项目 / 规则排镜都会自动单行化
- 已有文档可点「字幕单行化」补跑

验证：doc_32 副本 POST 入库后，c1 已自动变成两行 cue，无标点。


## 70. 字幕词边界修复（2026-12-06）

问题：按字符硬切把“沙漠”拆成“沙/漠”。

修：

- 使用 `Intl.Segmenter('zh', {granularity:'word'})`
- 按词打包，不拆词
- 单字/超长词整词保留，宁可略超 12 字
- 复合词保护：器/园/者/中心/平台/配套/流量/模式/团队等后缀，与前词合并
- 保证“创业孵化器”“沙漠绿洲”不被切开

实测 doc_32 副本：

- 我们要在大连西郊的一片
- 沙漠绿洲里造一个
- 创业孵化器


## 71. 气口检测（2026-12-06）

- `POST /api/doc/:id/silence-plan`
- ffmpeg `silencedetect=noise=-30dB:d=0.25`
- 返回静音区间、段数、总时长、最长段
- 编辑器时间轴「气口检测」只提示，不自动改时间轴

真实 doc_32：

- 检测 0 段
- 说明该片在 -30dB 下没有可安全切除的长静音
- 不硬切，避免削掉真实停顿

注意：音频层切除尚未做，因为会重排字幕、原片入点、B-roll/转场；字幕层去口癖已有。


## 72. 音频去气口（2026-12-06）

流程：

1. `silencedetect=noise=-25dB:d=0.20`
2. `removeSilence` 按区间切分 composite / caption / audio
3. 原片 `sourceInSec/startFromSec`、音频 `trimIn` 前移
4. 所有 item `from` ripple 重排
5. 字幕 cue 按区间裁剪
6. 编辑器「去气口」写回文档

真实 doc_32 副本：

- 检测 5 段静音，合计 1.835s
- 40s 片缩到 37.62s
- 19 个 talking 仍存在
- 67 个 item，字幕/音频同步

修复：`execFileSync` 只读 stdout，ffmpeg 日志在 stderr，导致此前一直检测为 0；改 `spawnSync` 读 stderr。


## 73. 40 秒组合验收（2026-12-06）

链路：

- 音频去气口：删 1.835s，40s → 37.62s
- 字幕单行化
- cinematic Look
- 全片轻推
- 6 个自动 fade 转场
- 自动 BGM + 19 切点 whoosh
- HUD

成片：

- 37.632s / 720×1280 / 38.8MB
- QC pass
- `build/accept-40.mp4`
- 证据：`docs/screenshots/accept-40-combo.png`
- NAS：`MAICUT_40s_combo_720p_20261208.mp4`

修复：去气口拆分时，未切开的后继 item 也要按删除前缀 ripple，否则 s17/s18 重叠 14 帧。


## 74. 完整组合片渲染过慢（2026-12-06）

`build/full-combo.json`：

- 去气口后 224.2s，590 个 item
- 8 转场 + 全片轻推 + cinematic + HUD
- 540P 整片 Film 渲染 3.5 小时只到 67MB，仍无输出
- 已停止

结论：完整片不要直接跑“去气口后 590 item + 转场 + 运动 + HUD”的 Film。  
40 秒组合片已通过；完整片需要先优化编排/渲染路径。


## 75. 预切源片尝试失败（2026-12-06）

实现：

- `precut-silence`：ffmpeg 物理切掉静音，生成新源
- `rebuildAfterSourceCut`：把原 113 镜映射到新源，不拆分 item
- 40s 文档：61 个原始 item / 37.62s（对比去除气口 87 个 item）

但 40s 组合片 720P 渲染：

- 81 个 item（61 + 模板/BGM/转场）
- 跑了 1 小时 26 分
- 仍页面超时，无输出

结论：瓶颈不只是 item 数量；Look + 全片轻推 + 转场 + HUD 的整片 Film 本身就是主因。预切源片不能单独解决问题。


## 76. 预切 + 纯 HUD 基线仍超时（2026-12-06）

- 预切后文档：224.23s，339 item（无拆分）
- 720P HUD 整片 Film
- 运行 78 分钟
- frame 7917 页面超时（303s）
- 无输出

结论：当前机器上，241s / 720P 的单次整片 Film 渲染不可靠。  
不是 Look/运动/转场单独导致；纯 HUD + 预切仍会超时。

下一步应改“分段渲染 + 拼接”，而不是继续调时间轴或效果。


## 77. 30fps 预切 HUD 基线成功（2026-12-06）

- 预切源片：224.23s，49 段静音删除
- 文档：raw v1 的 113 个 talking（未套排镜，因此无卡片）
- 30fps 重定时：13411 → 约 6720 帧
- 720P HUD 渲染成功
- 224.3s / 170MB / 30fps
- 成片：`build/precut-full-hud-30.mp4`
- 证据：`docs/screenshots/precut-hud-30.png`
- NAS：`MAICUT_224s_precut_HUD_720p30_20261209.mp4`

结论：30fps 是可行的长片渲染降载路径；下一步在预切文档上套排镜（会加入卡片）再渲染。


## 78. 预切 + 排镜 + 30fps HUD 成功（2026-12-06）

流程：

1. raw v1 预切去气口（49 段，224.23s）
2. `plan-shots`：107 talking + 6 卡片
3. 30fps 重定时：6727 帧
4. 720P HUD 整片

成片：

- 224.3s / 720×1280 / 30fps / 157MB
- HUD、卡片、字幕正常
- `build/precut-plan-30.mp4`
- 证据：`docs/screenshots/precut-plan-30.png`
- 卡片帧：`docs/screenshots/precut-plan-card.png`
- NAS：`MAICUT_224s_precut_plan_HUD_720p30_20261209.mp4`

已知问题：

- s3 stat 的「35岁 / 40岁」大字换行成「35岁 / 40 / 岁」，需要按值长度自动降字号或拆两行。


## 79. 字体库接入（2026-12-06）

源码包字体库：`/host/longvideo/work/ref/official-fonts-20261109`，38 个文件 / 522MB。

当前接入 12 个：

- 思源黑体 Regular/Bold/Heavy
- 思源宋体 Regular/Bold
- 阿里巴巴普惠体 Regular/Bold/Black
- MiSans Regular/Bold
- 霞鹜文楷 Regular
- 得意黑 Oblique

实现：

- `remotion/src/vendor/fonts.tsx` 的 `FONT_DEFS` 改为真实文件
- `useFontsReady()` 接进 `Film`，加载完才渲染
- 字体加载失败自动重试一次
- 字幕 `Caption` 改用 `fontFamilyOf`
- Card2 默认字体从 `sans` 改 `CnBlack`
- 编辑器字幕字体下拉扩到 9 项

字体文件不进 Git；用 `scripts/install-fonts.sh` 从 NAS 安装。

证据：`docs/screenshots/font-library.png`（思源宋体大字号验证）。


## 80. 38 字体与每卡字体（2026-12-06）

- 字体库源：38 个 OTF/TTF
- 运行时目录：`remotion/public/assets/fonts`（679MB，不入 Git）
- `scripts/install-fonts.sh` 全量安装
- 生成 `fontCatalog.generated.ts`：38 族 + 中文标签 + alias
- 字幕字体下拉：38 项
- `useFontsReady` 加载全部（失败重试一次）
- Card2 根节点设置 `--card-font`，每张卡 `params.font` 独立
- 编辑器新增「花字字体」下拉 + 应用到当前卡

实测：

- bigword 卡使用「得意黑 · Oblique」正常
- 字幕使用「思源宋体 · Bold」大字号正常
- 证据：`docs/screenshots/card-font.png`、`docs/screenshots/font-library.png`


## 81. 字幕字号/字重/颜色（2026-12-06）

- 字号：任意 `0.03–0.2`（相对短边），不再只有三档
- 字重：400 / 500 / 700 / 900
- 颜色：任意 picker
- schema 的 cue.style 新增 `fontWeight`
- Caption 渲染读取 `st.fontWeight`

真实帧：`docs/screenshots/subtitle-style.png`（思源宋体 Bold、900、金黄色）。


## 82. 每卡字号/字重/颜色（2026-12-06）

- Card2 根节点 CSS 变量：
  - `--card-font`
  - `--card-font-scale`
  - `--card-font-weight`
  - `--card-ink`
- `T` / `Roll` 统一消费这些变量
- `params.fontScale/fontWeight/color` 透传
- 编辑器「花字字体」增加字号倍数、字重、颜色
- 未设置时保留模板原字重/颜色

实测：bigword 卡「得意黑 · Oblique」、×1.2、900、金黄色正常。
证据：`docs/screenshots/card-typography.png`


## 83. 字体按需加载（2026-12-06）

问题：38 个字体全量加载约 679MB，首次渲染慢。

修：

- `useFontsReady(names)` 只加载文档实际使用的字体
- Film 从字幕 cue.style.font、卡片 params.font、card.font 收集
- 默认始终加载 CnBlack（F03）
- 无字体名时仍可全量
- 实测思源宋体单字体渲染通过

这样 38 字体仍可选，但普通片只读 1–3 个字体。


## 84. 每卡位置/对齐（2026-12-06）

- Card2 根节点整体 `translate`
- `params.offsetX/offsetY`：归一化屏宽/屏高，范围 -0.25–0.25
- `params.align`：left/center/right，左右各 8% 屏宽近似锚点
- 不修改 38 个版式内部坐标
- 编辑器「花字字体」增加 X/Y/对齐

实测 bigword 卡：offsetX .1 / offsetY -.05 / align left 正常。
证据：`docs/screenshots/card-position.png`


## 85. 字体完整片验收超时（2026-12-06）

- 输入：224.2s / 30fps / 排镜 + 全片字幕思源黑体 + 卡片 MiSans
- 720P HUD 整片
- 运行 1 小时 44 分仍无输出，已停止
- 字体单帧/单卡验证通过，但整片字体验收不具备可交付性

结论：字体不是主要问题，长片单次 Film 本身已到机器极限。  
后续只做 540P 或分段渲染，不再跑 720P 长片。


## 86. 渲染验收约定（2026-12-06）

用户拍板：之后测试都跑 **540P / 30fps**。

- 540P：720×1280 项目输出 540×960，约半量
- 30fps：帧数减半
- 不再默认跑 720P 长片
- 720P/1080P 需用户明确要求

已写入 `AGENTS.md` §2 与 `docs/PROJECT.md` §6。


## 87. 分段渲染 + 拼接（2026-12-06）

新增：`remotion/scripts/render-segmented.ts`

- 按 frameRange 分段渲染，每段独立 mp4
- ffmpeg concat 拼接
- 最后全片 loudnorm
- HUD/字幕使用全局帧号
- 默认 `--segment-frames 900`，可指定
- `--no-loudnorm` 可跳过

实测：前 10s / 2 段 / 540P：

- 10.07s / 540×960
- HUD 在第二段仍显示全局 00:00:05:00
- `build/seg-test.mp4`
- 证据：`docs/screenshots/segmented-render.png`

此后长片验收优先用此脚本，按 540P/30fps。


## 88. 完整字体版分段渲染成功（2026-12-06）

- 224.5s / 540×960 / 30fps / 107MB
- 8 段，每段 900 帧
- 预切去气口
- 全片字幕思源黑体 Regular
- 卡片 MiSans Bold
- HUD / 卡片 / 字幕正常
- loudnorm -11.77 → -14.08 LUFS
- 成片：`build/precut-typography-540.mp4`
- 证据：`docs/screenshots/typography-540.png`
- NAS：`MAICUT_224s_typography_540p30_20261210.mp4`

这也是第一次完整长片通过“分段渲染 + 拼接”交付。


## 89. 口癖清理加强（2026-12-06）

- 单字气口扩到：嗯/啊/呃/哦/噢/喔/唉/哎/呀/嘛/欸/诶/唔/嘿
- 新增字符级 `stripFillerChars`，处理夹在句中的口癖
- `额` 只在独立出现时删除，避免误删“额度/金额”
- 字幕入库 `normalizeCaptionDoc` 自动执行
- 仍保留原 `stripFillers` 词级逻辑（话语标记/停顿规则）

测试：

- `嗯嗯呃我们啊要去` → `我们要去`
- `额度是500万` 不变
- `呃，额度是500万` → `额度是500万`


## 90. 540P 风格版分段渲染中止（2026-12-06）

- 输入：224s / 30fps / 字体版 + cinematic + 全片轻推 + 8 转场
- 540P 分段 900 帧
- 27 分钟只完成第 1 段（15MB）
- 预计 3 小时以上，已停止

结论：Look+运动+转场叠在整片上，即使 540P 分段也过慢。  
当前可交付仍是纯字体版 `build/precut-typography-540.mp4`。


## 91. Look-only 540P 验证中止（2026-12-06）

- 纯字体版 + 仅 cinematic Look
- 540P / 30fps / 900 帧分段
- 第 1 段约 16 分钟才完成
- 8 段预计 2 小时以上，已停止

结论：**逐帧 CSS Look 滤镜是主要瓶颈**，不是运动/转场。  
后续 Look 必须改成渲染后 ffmpeg 烘焙，不再走 Film 的 CSS filter。


## 92. ffmpeg Look 烘焙（2026-12-06）

新增 `src/media/look-bake.ts`：

- CSS Look 数值 → ffmpeg `eq` + `colorbalance`
- `--bake-look` 分段渲染时先移除 `project.look`
- 整片拼接后一次性烘焙
- 不再逐帧做 CSS filter

实测 10s / 2 段 / 540P：

- 10.07s / 4.2MB
- 烘焙成功，loudnorm -14.04
- 证据：`docs/screenshots/look-baked.png`

修复：/tmp 到项目目录不能 rename，改为 copy。


## 93. Look 烘焙完整片中止（2026-12-06）

- 224s / 540P / 30fps / 8 段 / `--bake-look`
- 50 分钟只完成 4 段，第 4 段单独卡 20 分钟
- 系统同时有其他 Chromium/GPU 占用
- 已停止，无最终输出

Look 烘焙短测已通过；完整片需在机器空闲时再跑。  
当前可交付仍是纯字体版 `precut-typography-540.mp4`。


## 94. 批量矩阵引擎 v0（2026-12-06）

方案 B 第一版：

- `src/batch/matrix.ts`
  - 槽位/变体/JSON ops
  - 全组合 → seed 确定性洗牌 → 取 count
  - 无重复组合
  - ops set/remove 应用
- API：
  - `POST /api/batch/matrix/plan`
  - `POST /api/batch/matrix/create`
- 测试：doc_32 + look 2 × font 3 → 6 组合，seed 7 取 4 条；4 个独立文档创建成功

下一步：批量页、预览、渲染队列、manifest、素材槽位/去重。


## 95. 批量页 v1（2026-12-06）

新增 `/batch.html`：

- 选择基准文档
- 填槽位 JSON
- Plan 预览组合
- 创建独立变体文档
- 逐条以 540P 入渲染队列
- 下载 manifest

API：

- `POST /api/batch/matrix/plan`
- `POST /api/batch/matrix/create`
- `POST /api/render` 新增 `quality='540p'` → scale 0.5

首页已加入「批量矩阵」入口。


## 96. 批量预览与任务页（2026-12-06）

- `/batch.html`
  - 变体首帧真实预览：`POST /api/doc/:id/still`
  - 批量任务状态轮询 `/api/jobs`
  - manifest 写入 localStorage
- `/batch-jobs.html`
  - 独立批量任务页
  - 状态 / 进度 / 下载 / 取消
- 静态路由加入 `/batch-jobs.html`


## 97. 素材槽位 + 去重层（2026-12-06）

- `src/batch/slots.ts`
  - lookSlot / fontSlot / dedupSlot / materialSlot
  - materialSlot 把素材写成 broll item ops
- `project.dedup` schema：
  - enabled / seed / strength / mode
- Film 新增 `DedupLayer`
  - seed 固定透明光斑 + 暗角
  - 不碰字幕/卡片
- 批量页默认槽位加入去重 A/B

真实帧：`docs/screenshots/dedup-layer.png`


## 98. 批量素材池点选（2026-12-06）

- `/api/batch/material-pool` 返回 `data/assets/broll` 视频
- `/batch.html` 新增：
  - 目标镜头下拉
  - 加载素材池
  - 多选 B-roll
  - 自动生成 `broll` 槽位 variants
- 每个素材变体直接写完整 item ops
- 素材标签优先从 catalog topics 回填；未命中时回落 hash 文件名

批量矩阵现在可以：
- Look / 字体 / 去重 / B-roll 素材 四类槽位组合


## 99. 批量持久化与重试（2026-12-06）

- `src/batch/store.ts`
  - data/batches/<id>.json
  - 保存 items/choices/jobId/status/output
- `POST /api/batch/matrix/create` 支持 `render:true,quality:'540p'`
  - 服务端统一入队，不再由页面逐条调 `/api/render`
- `GET /api/batches`
- `GET /api/batch/:id`
- `POST /api/batch/:id/retry` 失败/未完成重试
- `GET /api/batch/:id/manifest`
- `/batch-jobs.html` 增加重试按钮

实测 render:false 创建 batch、get/list 正常；测试文档与 batch 文件已清理。


## 100. 账号/门店素材隔离（2026-12-06）

- BatchSpec 新增 `groups`：
  - `id/label/allowedAssetIds`
- MatrixVariant 记录 `group`
- 组合 key 前置 group id
- 每个 group 只允许自己的 `allowedAssetIds`
- `materialSlot` variant 带 `assetId`，可直接被 group 过滤
- batch manifest 记录 groups
- 批量页新增「账号分组」JSON

这样同一批模板不会把同一组 B-roll 分给不同账号/门店。


## 101. 批量产物汇总/归档（2026-12-06）

- `src/batch/archive.ts`
  - `batchSummary`
  - `batchIsTerminal`
  - `archiveBatchManifest`
- `GET /api/batch/:id` 返回 summary
- 全部 done/failed/canceled 后自动写：
  - `/host/剪辑素材/生成视频素材/<batchId>.json`
- `archivedAt/archiveFile` 记入 manifest
- `/batch-jobs.html` 读服务端 batch，显示完成/失败/缺产物，manifest 下载

注意：归档触发依赖状态轮询；批量页/任务页打开时会触发。


## 102. 批量后台 watcher（2026-12-06）

- `src/batch/watcher.ts`
  - 每 5s 刷新 batch items
  - 终态自动 `archiveBatchManifest`
  - 不依赖页面打开
- GET `/api/batch/:id` 复用 `syncBatch`
- 实测：render:false 创建 batch，手动标 done，watcher 自动归档到 NAS
- 批量 manifest 归档路径已清理测试文件


## 103. 批量队列优先级（2026-12-06）

- RenderJob/QueueItem 新增 priority
- `enqueueRender(..., {priority})`
- 队列按 priority 降序、同优先级 FIFO
- batch create / batch retry 使用 batch.priority
- `/api/render` 支持 priority
- 批量页新增优先级输入

注意：全局仍串行；优先级只影响排队，不抢占正在渲染的任务。


## 104. 去重质量约束 / 分组统计（2026-12-06）

- `dedupSlot`：
  - strength 夹到 0.02–0.12
  - seed 自动避重
- Film DedupLayer 同样夹到 ≤0.12
- BatchItem 保存 group
- `batchSummary.groups`：按 group 统计 total/done/failed
