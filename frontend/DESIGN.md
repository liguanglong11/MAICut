# 前端源码：来源、可复用边界、缺失清单

> 来源：coze 分享链接（2026-12-03），包内 `前端源码/public/`。
> 已入仓：`frontend/`（17 文件 / 2.55 MB）。

## 一、它是什么

**纯静态前端，无构建步骤。** 原生 HTML/CSS/JS，没有 React/Vue，没有前端路由。
页面之间靠 `fetch` 调后端；每个页面是一个大 HTML，CSS 与 JS 全内联。

| 文件 | 大小 | 作用 |
|---|---|---|
| `index.html` | 168 KB | **可视化分镜台 v272**（左项目树 / 中画布 / 右参数） |
| `intake.html` | 145 KB | 四类输入：文案 / 图片 / 口播视频 / 配音 |
| `templates.html` | 52 KB | 模板库（存/取/学镜头配方） |
| `split.html` | 19 KB | 拆片工位 |
| `home.html` | 20 KB | 项目列表 / 新建 / 回收站 |
| `library.html` | 14 KB | 素材池 |
| `cmp.html` | 3.8 KB | 两版成片并排对比 |
| `player.html` | 1 KB | 实时预览壳 |
| `player.bundle.js` | 809 KB | 分镜台预览器（esbuild 产物，**源不在包内**） |
| `player.js` | 743 KB | 预览器运行时（同上） |
| `upload-chunks.js` | 10 KB | 大文件分片上传 |
| `assets/live_preview.js` | 4.6 KB | 预览薄封装 |
| `assets/default_cfg.js` | 2.7 KB | 默认参数（画幅/字号/时长） |
| `fonts/fonts.css` | 667 KB | `@font-face` 声明（字体文件本身未随包） |
| `sfx-map.json` / `sfx-plan-map.json` | 7 KB | 音效映射 |

## 二、设计语言（可复用）

从 `index.html` 提取的 8 个 CSS 变量：

```css
--bg:     #0b0e12;   /* 页面底 */
--panel:  #12161c;   /* 面板 */
--panel2: #1a1f27;   /* 面板二层 */
--line:   #242b34;   /* 分隔线 */
--txt:    #e6edf3;   /* 主文字 */
--mut:    #8b949e;   /* 次要文字 */
--acc:    #e8a33d;   /* 品牌强调色（金） */
--ok:     #36d39a;   /* 成功/通过 */
```

- 字体：等宽优先 `ui-monospace, Menlo, monospace`（界面）；内容字体见 `fonts.css`（Noto Sans CJK 等）
- 布局：三栏（左树 / 中画布 / 右参数），顶部动作条
- 页面流：home → intake → index（分镜台）→ 出片 → cmp（对比）

**这 8 个变量 + 三栏布局 + 页面流，可以原样搬进新前端。**

## 三、交互规格（可参考，不直接复用）

`index.html` 有 105 个 id、104 个函数，全部手写。它们是一份**可读的交互规格**：

- 分镜台：项目树、镜头列表、画布、参数面板、历史、质检面板、构建摘要
- 输入页：四类输入的 tab 切换、文案优化建议、配音选择
- 预览：`player.bundle.js` 挂载到 `playerMount`

**做法**：按这些函数的行为重写成 React 组件，而不是搬代码（无框架代码难以嵌进 React 树）。

## 四、缺失清单（影响落地）

| 缺失 | 影响 | 应对 |
|---|---|---|
| `02_线上服务/remotion_app/src`（预览器源码） | 现有预览无法改 | 用 `@remotion/player` + 我们的 Clip 重写 |
| `public/fonts/`（20 MB 字体分片） | 界面与成片字体会回退 | 从 NAS 素材库取，或先只用系统字体 |
| `public/assets/`（251 MB B-roll） | 素材预览为空 | 走 8899 素材服务按需拉 |
| `public/bgm/`（13 MB）、`sfx/`（720 KB） | 无配乐/音效 | 同上 |
| 后端 `server.js` | 本包不含 | 我们已有（`下载源包/02_线上服务/render_probe`） |

## 五、对决策锁的影响

- **D1（只借模型）**：不变。前端也不是 React 源码，只能借设计语言和交互规格。
- **D5（单轨时间轴）**：现有 `index.html` 是「镜头列表 + 画布 + 参数面板」，**不是时间轴**。时间轴仍需新做。
- **视觉一致性**：8 个色值 + 三栏布局可以完全保留，观感不会跑偏。

## 六、前端包里的接口清单（26 个）

```
GET  /api/projects            POST /api/projects          DELETE /api/projects/recycle/:id
GET  /api/avatars             POST /api/avatars/select    POST /api/avatars/video/chunk|finish
GET  /api/voices              POST /api/tts/preview       POST /api/asr/ark
POST /api/copy/optimize       POST /api/copy/classify
POST /api/gen                 GET  /api/gen/status/:id
POST /api/upload/precheck     POST /api/avatar/premake    GET /api/avatar/premake/status/:id
POST /api/export/jianying     POST /api/ai/task
GET  /split  /split/clips     POST /split/learn
GET  /template/list           POST /template/save|learn|delete
GET  /recipe/list             POST /build
```

这条清单可直接当新后端的兼容性检查表。
