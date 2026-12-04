# document schema v1（字段规格）

> 代码：`src/schema/document.ts`（Zod，唯一字段真源）　测试：11 条
> 评审方法：`docs/字段设计规范_v0.md` 的六问 + 三证。

## 一、单位约定（全项目统一）

| 类别 | 单位 | 理由 |
|---|---|---|
| 时间轴位置/长度 | **帧**（`from` / `durationInFrames` / `trimInFrames`） | 避免浮点累积误差；帧是渲染的原子单位 |
| 素材内部时间、字幕 cue、关键帧 | **秒**（相对片段起点） | 保留 ASR/词级时间戳精度（1 帧 = 33ms，不够） |
| 视觉尺寸 | **短边比例 S**（`min(width,height)`） | 9:16 与 16:9 共用一套版式（见 `画幅预设与多画幅版式.md`） |
| 坐标 | 归一化 0~1 | 与画幅无关 |

**不要混用**：`trimInFrames` 是帧，`cue.from` 是秒——字段名已自带单位，新字段必须照此命名。

## 二、顶层

| 字段 | 类型 | 值域 / 默认 | 谁读 | 怎么验 |
|---|---|---|---|---|
| `version` | `'1.0'` | 字面量 | 迁移器 | 版本不符 → 走迁移 |
| `source.type` | 枚举 | talking / audio / script / video / avatar | 统计、质检、入口回显 | 缺省即报错（强制登记来源） |
| `source.refId` | string? | 原始素材/数字人 id | 追溯 | 可选 |
| `source.assetId` | string? | 原片在 `assets` 的键 | 导出原始段/复跑 | 可选；有则必须存在于 assets |
| `source.durationSec` | number? | 原片时长 | 校验镜头入点 | 非负 |
| `source.language` | string? | ASR 语言（如 zh） | 断句/标点策略 | 可选 |
| `source.asrModel` | string? | 如 paraformer-realtime-v2 | 复现/质量归因 | 可选 |
| `source.avatarId` | string? | 数字人形象 id | P10 回流 | 可选 |
| `source.voiceId` | string? | 音色/克隆 id | P10 回流 | 可选 |
| `source.consentId` | string? | 授权凭证 id | 合规审计 | 数字人/口型必须 |
| `meta` | object? | `{title?,description?,createdAt?,lastEditSource?}` | 工程展示/审计 | title ≤80 / description ≤500；lastEditSource: manual/chat/api |
| `project` | object | 见下 | 渲染/排版 | — |
| `tracks[]` | 数组 | ≥1 | 渲染层序 | — |
| `items[]` | 数组 | ≥1 | 渲染/编辑器 | 引用完整性 + 同轨不重叠 |
| `assets{}` | 字典 | id → Asset | 渲染取素材 | item.assetId 必须存在 |

## 三、project（画幅预设，D3）

| 字段 | 类型 | 值域 / 默认 | 谁读 | 怎么验 |
|---|---|---|---|---|
| `aspect` | 枚举 | 9:16 / 16:9 / 1:1 / 4:5 | 排版 token 选择 | 与宽高一致性校验 |
| `width` / `height` | int | >0 | 画布 | 竖版必须 h>w；16:9 必须 w>h |
| `fps` | number | 默认 30 | 时间轴换算 | — |
| `background` | string | 默认 `#000000` | 渲染底 | — |
| `colorSpace` | `'bt709'` | 钉死 | 编码 | 不支持其它值（避免段间不一致） |
| `safeArea` | object? | 缺省按 aspect 取 `DEFAULT_SAFE_AREA` | 排版/质检 | 9:16 底部 0.14，16:9 底部 0.08 |
| `look` | object? | `{lut?,exposure(-2..2),contrast(0.5..1.5),saturation(0..2)}` | 素材类镜型调色 | 卡片类不吃；LUT 预览无 CSS 等价物，导出烘焙 |

**六问**：读方=渲染+质检；画法=画布尺寸与安全区；值域=枚举+正数；默认=30fps/黑底/按画幅安全区；耦合=aspect↔width/height；验证=启动校验 + 出片后越界检测。

## 四、track

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `id` | string | — | item.track 引用它 |
| `type` | 枚举 | — | video / caption / audio / graphic |
| `z` | int | 0 | 层序（数字大在上） |
| `hidden` / `muted` | bool | false | 编辑器开关；渲染端须遵守 |

**用显式 `z` 而不是数组位置**：避免「第 0 个是最上还是最下」的歧义（Shotstack 专门为此写文档）。

## 五、asset

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `id` | string | — | 内容寻址的稳定 id |
| `hash` | string | — | 缓存键的一部分（同内容必须同 hash） |
| `type` | 枚举 | — | video/image/audio/font/svg/lottie |
| `durationSec` / `width` / `height` / `fps` | number? | — | 探测得出 |
| `orientation` | 枚举? | — | portrait/landscape/square，按画幅打分用 |
| `focus` | [x,y]? | — | 主体焦点，裁切用（横素材进竖版必需） |
| `mime` / `sizeBytes` | string? / number? | — | 上传校验 / 下载头 |
| `rotation` | 0/90/180/270? | — | 手机竖拍旋转修正 |
| `hasAudio` | bool? | — | 决定是否抽音/混音 |
| `provenance` | object? | source(ai-gen/avatar 等) / aiGenerated / model / seed / derivedFrom / enhancements / enhancedBy / consentId / avatarId | 来源审计、A/B、数字人合规 |

## 六、item（公共部分）

| 字段 | 类型 | 值域 / 默认 | 谁读 | 怎么验 |
|---|---|---|---|---|
| `id` | string | 唯一 | 全链路 | 重复即报错 |
| `track` | string | 必须存在 | 渲染 | 不存在即报错 |
| `from` | int | ≥0，帧 | 时间轴 | 同轨不得重叠 |
| `durationInFrames` | int | ≥1 | 时间轴 | — |
| `trimIn` | number | ≥0，秒 | 素材取用 | 超素材时长 → 告警（暂未实现） |
| `opacity` | number | 0~1，默认 1 | 渲染 | — |
| `transform` | object? | x/y 0~1，scale>0 | 渲染 | 越界由质检兜 |
| `blend` | 枚举 | normal/screen/overlay/multiply | 渲染 | — |
| `transitionIn` | object? | type + dur≤1.5s | 渲染 | **dur ≤ 较短侧 50%**（已校验） |
| `filter` | object? | 同 `project.look` | 渲染/导出 | 覆盖 project.look |
| `mask` | object? | `{shape,x,y,w,h,featherPct,invert}` | 渲染/预览 | 矩形/椭圆归一化坐标；导出不还原 |
| `keyframes` | 字典? | 属性 → [{at,value,easing}] | 渲染（**未实现，死字段**） | 见 `docs/字段补充清单.md` C4 |
| `reason` | string? | ≤200 字 | 审计/编辑器 | — |

## 七、item 子类型

### composite（AI 语义单元，D8）
| 字段 | 说明 |
|---|---|
| `kind` | 20 种镜型之一 |
| `params` | 按 kind 的结构；**19/20 已校验**（缺 `title`，见 `docs/字段补充清单.md` A0） |
| `overrides` | 声明未用（清理项） |
| `params.sourceAssetId` / `sourceInSec` | 素材类镜型（talking/pip/broll）的原片 asset id 与统一入点；`startFromSec` 保留为别名。导出原始段优先用它们 |

### video / image
| 字段 | 说明 |
|---|---|
| `assetId` | 必填 |
| `fit` | cover / contain（默认 cover） |
| `focus` | 覆盖 asset 级焦点 |
| `muted`（仅 video） | 默认 **true**：避免与 VO 打架 |

### text
`text` + `style{font,sizePct,color,align,maxLines}`

### caption
`cues[{from,to,text,words[],speaker?,confidence?}]` + `karaoke` + `style?`
- `words` 是逐词高亮的唯一来源；`words[].confidence` 可选（词级置信度）
- `speaker: 'A'|'B'|'0'`（'0' = 未知/旁白）
- `to > from` 强制校验

### audio
`assetId` + `volume(0~2)` + `fadeInSec/fadeOutSec(≤5)`
- 继承 `item.trimIn`：混音时 `atrim` 从该秒起播，预览 `Audio.startFrom` 同源；口播导入的原声按句裁剪

## 八、校验规则清单（已实现）

1. `aspect` 与 `width/height` 方向一致
2. `item.track` 必须存在
3. `item.assetId` 必须存在
4. `item.id` 不得重复
5. 同轨 item 不得重叠
6. `cue.to > cue.from`
7. 转场 `dur ≤ min(prev,cur)/fps*0.5`
8. 已知 kind 的 `params` 结构（19/20；缺 `title`）

## 九、与旧 cfg 的映射（迁移用）

| 旧 cfg | 新 document | 说明 |
|---|---|---|
| `cfg.project.{width,height,fps}` | `project.*` | 直接映射，补 `aspect` |
| `cfg.shots[]` | `items[type=composite]` | `shot.kind → item.kind`，其余进 `params` |
| `cfg.shots[].dur`（秒） | `durationInFrames`（帧） | ×fps 取整 |
| `cfg.shots[].cards[]` | 暂并入 `params.cards` | 后续拆成独立 item 或 composite 子结构 |
| `cfg.shots[].subtitleCues` | `items[type=caption].cues` | 拆到 caption 轨 |
| `cfg.global.audio.bgm` | `items[type=audio]` | 放 audio 轨，整片长度 |
| `cfg.global.accent` | TODO | 需要 `project.theme` 字段（未定） |
| `cfg._gate` / `planIssues` | 不进 document | 属于「渲染报告」，单独存 |

## 十、未完成 / TODO

| 项 | 影响 | 优先级 |
|---|---|---|
| `title` params | 模板参数写错不报错 | P0（见补充清单 A0） |
| ~~来源/转写元数据~~ | 已补：`source.assetId/durationSec/language/asrModel`、`cues[].speaker/confidence`、`meta`、asset 媒体元数据（2026-12-04） | ✅ |
| `project.export` | 导出参数还在 API body，JSON 非唯一真值 | P0（补充清单 A9） |
| ~~导出/互通字段~~ | 已补 `params.sourceAssetId/sourceInSec`、`assets.rotation/hasAudio`（2026-12-04）；Transition 补 6 种仍 P4 | ✅ |
| `keyframes` 死字段 | 声明未渲染 | P2（补充清单 C4） |
| `project.theme`（accent/字体） | 渲染器读 `project.accent` 但 schema 没有 | P1（补充清单 E） |
| `project.safeArea` | 声明未用 | P2（补充清单 C3） |
| 响度字段（LUFS/峰值） | D2 音频层需要 | P1（P2 阶段） |
| `composite` 展开/折叠协议 | 双层模型只定了形状，没定算法 | P0（P3 之前） |

> 完整字段清单与优先级见 [字段补充清单.md](字段补充清单.md)。

## 十一、本次评审记录（2026-12-03）

| 改动 | 原因 |
|---|---|
| 新增 `source` | 五条输入线必须登记来源（项目路线要求） |
| 新增 `reason` | 编排留痕，配合 `why` 覆盖率判据 |
| caption 增加 `style` | 字幕需独立字号（9:16 用 0.060 S，与标题不同） |
| 已知 kind 的 params 校验 | 原来 `params` 是开放 record，写错不报 |
| 转场按轨道内相邻校验 | 全局排序会把跨轨相邻误判为转场相邻（写错一次，测试抓到） |
| 单位约定写进注释 | 原来 `trimIn`(秒) 与 `from`(帧) 混用无说明 |
