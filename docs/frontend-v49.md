# 前端 v49 交接（2026-12-03）

> 来源：`https://www.coze.cn/s/kkjr8tjrL2U/`（tar.gz）→ 解包为 `frontend/`。
> 版本：MAICut 黑绿前端 v49（2026-11-25，38 文件，18 页，6.0MB）。

## 一、包里是什么

- **18 个纯静态 HTML**，无构建、无框架，样式/脚本全内联（单页 130–350KB）
- 黑绿主题：`--bg:#191919`、`--grn:#3DFF7C`、`--tx:#F5F5F3`（`body.light` 另有白底绿）
- `assets/`：动效包（maicut-motion.css/js）、favicon、演示图 14 张、B-roll 索引（演示）
- **没有后端**：接口调用会 404，页面用演示数据也能走

## 二、核心页面

```
choice.html        入口（文案/口播视频/录音）
input-copy.html    输入文案
script.html        AI 编排（脚本+分句+配音）
design.html        全局设计（画幅/字幕/配乐/风格）
storyboard.html    分镜控台（核心：逐镜改画面）
render-wait.html   出片中
done.html          成片预览+下载
index.html         工作台首页
```

截图：`docs/reports/fe49-index.png`、`docs/reports/fe49-storyboard.png`

## 三、接口层（与我们的关键差异）

每个页面内联一份「接口层 v3」（约 800 行），基址：

```js
var DEF = 'https://hfx7szty3b.coze.site';   // 旧引擎，CORS 全开、无鉴权
```

**三条硬约束**（页面代码注释里写明）：
1. 一次只跑一个 render
2. gen/build 结果只留 10 分钟
3. `POST /render` 必须显式 `render:true`

**页面引用的端点（33 个）**：
```
/api/drafts          /api/gen              /api/render         /api/jobs
/api/asr/ark         /api/tts/preview      /api/broll/index    /api/voices
/api/montage/plan    /api/motion/schema    /api/recipe         /api/styles
/api/copy/optimize   /api/export/jianying  /api/avatars/*      /api/still
```

**我们的后端只有 6 个**：`/api/docs`、`/api/doc/:id`、`/api/doc/:id/versions`、`/api/render`、`/api/jobs/:id`、`/api/jobs/:id/file`。

## 四、数据模型差异

前端草稿：`shotLists[].shots[]` + 每镜 `{素材, 镜型, 字体, 字号, 位置, 字幕}`，走 `localStorage` + `/api/drafts`。
我们的文档：`tracks[] / items[]`（composite/primitive 双层），走 `doc` + `ops`。

**不是字段改名，是模型翻译**——这是 P3 的主要工作量。

## 五、三条路线（建议 A）

| 方案 | 做法 | 成本 | 风险 |
|---|---|---|---|
| **A. 兼容层（建议）** | 我们的服务实现旧端点的子集，内部翻译 `draft.shots ⇄ doc.items` | 中 | 要维护两套模型的映射 |
| B. 改页面 | 把 18 页内联 API 层改成我们的接口 | 高（18 份拷贝） | 页面逻辑深度依赖旧结构 |
| C. 新做编辑器 | 只借视觉，重写页面 | 最高 | 丢掉已完成的交互原型 |

**A 的第一步（最小闭环）**：
`/api/drafts`（增删改查）→ `/api/gen`（文案→doc）→ `/api/render`（我们的增量渲染）→ `/api/jobs/:id`（进度）→ `/api/still`（预览帧）

## 六、需要清理的「即将支持」

storyboard 里有两处标着「即将支持」：**字体选择、字号/位置**。按约定，前端不应出现点了没反应的控件——接后端时要么实现，要么删掉。

## 七、注意

- 页面里 `LIVE_ORIGIN = 'https://93njdy5kpx.page.coze.site'` 用于把相对素材路径拼成公网 URL（服务端渲染要抓图）。接我们后端时改成我们的素材服务/公网地址。
- 本地打开默认 `offline`（demo 数据）；`?live=1` 强制连后端。
