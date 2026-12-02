# AI 生成类字段设计（A/B/C 三类）

> 优势点：剪映只能放素材，这套工具可以让「生成素材」成为编排的一步。
> 风险点：AI 生成会破坏「JSON 唯一真值」——必须先立规则。

## 一、铁律：JSON 引用 `assetId`，不引用 `prompt`

```
❌ 渲染输入里带 prompt → 同一份 JSON 重渲出不同结果
✅ 渲染只读 assetId；prompt/model/seed 只做 provenance，用于「要不要重新生成」
```

**资产必须内容寻址、不可变、带指纹。** 这样 JSON 才是真值；否则真值被 AI 的外部状态劫持。

推论：
- 资产表 `assets{}` 必须有 `hash`、`createdAt`、`model`、`seed`
- 重新生成 = 新增一个 asset 版本，不是覆盖旧资产
- 旧 JSON 永远能渲出旧片子（可回滚、可对比）

## 二、三类 AI 生成，字段形态不同

| 类 | 例子 | 确定性 | 成本 | 资产 | 字段 |
|---|---|---|---|---|---|
| **A 渲染期代码生成** | CSS/SVG/Lottie/Canvas/图表 | 确定 | 0 | 不存 | `anim{}` / `composite.chart{}` |
| **B 渲染前预生成** | AI 图、AI 视频、局部重绘 | 不确定 | 按次/按秒 | 必须存 | `assetId` + `gen{}` + `fallback` |
| **C 混合** | AI 底图 + 代码动效 | 底图不确定、动效确定 | 低 | 存底图 | `assetId` + `keyframes{}` |

**性价比：C > A > B。** 口播/知识片主体应走 C；B 只给钩子和 CTA。

## 三、可行性逐项判断

| 能力 | 可行性 | 约束 | 建议 |
|---|---|---|---|
| CSS/SVG 动画 | ✅ | 无 | 首选；现有 18 镜型就是这个路子 |
| Lottie | ✅ | `lottie-web` MIT；需换色能力 | 图表/图标动效用它 |
| Rive | ✅ | runtime 体积；中文支持一般 | 少量使用 |
| 代码图表 | ✅ 已有 | **必须代码画** | AI 只出数据，不出像素 |
| AI 生图 | ✅ 已有 | **禁止图内文字**（假字实测 7/7 错） | 底图 + 代码叠字 |
| AI 视频（文生/图生） | ⚠️ | 需转帧/OffthreadVideo；按秒计费 | 只用于钩子，≤5s |
| 局部重绘 | ⚠️ | 供应商绑定 | 做成资产新版本，匹配「只重渲该镜」 |
| 3D / 实时无限画布 | ❌ | swangle 软渲染 0.34s/帧 | 用分层视差伪 3D |
| TTS / 音效 | ✅ 已有 | 逐句对齐 | per-clip 音频 |

### 关于「无限画布 / 一镜到底」

若指连续运镜：两条可行路径

1. **视频生成 + 首尾帧约束**：生成 5–8 秒连续镜头，作为 asset 播放。
2. **分层视差**：前景/中景/背景三层，按不同速度平移 = 伪 3D，成本接近 0。

**不要走实时 3D**：软渲染下每帧 0.34 秒，60 秒片光 3D 就要 10 分钟以上。

## 四、字段草案

```jsonc
// A 类：渲染期代码生成
{ "type": "composite",
  "anim": { "type": "svg-path", "asset": "svg/a1", "duration": 1.2,
            "strokeDash": true, "easing": "ease-out" } }

// B 类：预生成资产
{ "type": "video", "assetId": "v_7f3a",
  "gen": { "kind": "text-to-video", "model": "veo-3", "seed": 42,
           "promptHash": "sha1:…", "prompt": "…",
           "status": "ready", "costCents": 40, "moderation": "passed" },
  "fallback": { "assetId": "img_9c21" } }

// C 类：AI 底图 + 代码动效
{ "type": "image", "assetId": "img_9c21",
  "keyframes": { "transform.scale": [{ "at": 0, "value": 1.0 },
                                     { "at": 1, "value": 1.09, "easing": "ease-out" }] } }

// AI 数据 + 代码图表
{ "type": "composite",
  "composite": { "layout": "chart",
    "chart": { "type": "bar", "unit": "万",
               "data": [{ "label": "Q1", "value": 12 }, { "label": "Q2", "value": 18 }] } } }
```

三个必填：`gen.status`（未 ready 不得出片）、`fallback`（生成失败的降级）、`costCents`（让编排学会克制）。

## 五、质量与合规

| 项 | 规则 | 为什么 |
|---|---|---|
| AI 标识 | `aiGenerated:true` 必须挂 badge | 合规 |
| 图内文字 | 禁止 AI 生成文字 | 实测中文假字 7/7 错 |
| 角色一致性 | 同角色复用 assetId + LUT | 每次重生成会漂 |
| moderation | 结果落 `gen.moderation` | 视频生成需审核 |
| 失败降级 | 无 fallback 不许进 JSON | 生成失败不能整片挂 |

## 六、编排侧的新决策

AI 生成字段给编排增加一个成本判断：**这一镜值不值得生成？**

规则建议：
- 钩子（前 3 秒）：允许 B 类
- 正文：默认 C 类（AI 底图 + 代码动效）
- 一镜内 AI 视频 ≤1 个
- 没有 fallback 的生成字段不许进 JSON
- 单条片子 AI 生成总成本上限（例如 ≤30 元），超了编排要降级

## 七、与 spec 的关系

这类字段要额外过两问（在六问之外）：

7. **资产怎么存？** 内容寻址 + 不可变 + 指纹
8. **生成失败怎么办？** 必须有 fallback

答不上这两问，字段不进 spec。
