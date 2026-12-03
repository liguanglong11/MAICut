# 镜型清单（18 种）

> 来源：源码包 `01_渲染器/rs_build/src/kind-render.tsx` 的 `renderKind` 分派。
> 事实核对：18 个 `case` 分支 + `kinetic` 的 `bignews` 变体。
> **镜型 ≠ 卡片**：镜型决定「这一镜怎么拍」，卡片决定「上面压什么字」，两者可组合。

## 四组（含 pip 共 19 个分支；内容镜型 18 种）

### 真人（2）

| 镜型 | 用途 | 我们 |
|---|---|---|
| `talking` | 口播主讲：真人画面铺底 | ☐ |
| `pip` | 口播小窗：叠在任意镜头上（严格说是版式层，不是内容镜型） | ☐ |

> 除去 `pip`，内容镜型正好 18 种。

### 大字（5，含 bignews）

| 镜型 | 用途 | 我们 |
|---|---|---|
| `title` | 开场/章节标题（kicker + 大标题 + 竖条） | ☑ 已实现 |
| `bigword` | 一句狠话砸屏（单行/双行大字） | ☑ 已实现 |
| `kinetic` | 动态字：逐字蹦出 | ☐（当前回落成 bigword） |
| `kinetic` · `bignews` 变体 | 新闻式大字（kinetic 的 template） | ☐ |
| `reveal` | 逐条揭晓：多条依次点亮 | ☑ 已实现（按 staggerSec 依次点亮） |

### 图表（7）

| 镜型 | 用途 | 我们 |
|---|---|---|
| `stat` | 单个大数（数值 + 单位 + 标签） | ☑ 已实现 |
| `chart` | 柱状/折线图 | ☑ 已实现（bar/line，入场生长） |
| `datacard` | 数据卡（多指标） | ☑ 已实现（2–4 个 KPI 方块） |
| `compare` | 左右对比（不是贵，是选址错了） | ☑ 已实现（竖屏上下/横屏左右） |
| `timeline` | 时间轴 | ☑ 已实现（横向节点依次点亮） |
| `diagram` | 结构图 | ☐ |
| `formula` | 公式卡（逐项点亮） | ☑ 已实现（表达式 + 词条点亮） |

### 版式（5）

| 镜型 | 用途 | 我们 |
|---|---|---|
| `slide` | PPT 式整页（标题 + 若干条目） | ☑ 已实现（编号/标题/描述） |
| `still_kenburns` | 静图缓慢推拉（B-roll 底 + 轻微缩放） | ☑ 已实现（zoomFrom→zoomTo） |
| `fontspec` | 字体样张 | ☐ |
| `wavespec` | 波形卡（静态波形 + 播放头） | ☐ |
| `rhythm` | 节奏条（不同镜长的切点密度对比） | ☐ |

## 我们当前的渲染情况

`remotion/src/renderItem.tsx` 只实现 3 种 + 1 回落：

| kind | 渲染 |
|---|---|
| `stat` | 大数卡 |
| `title` | 章节标题 |
| `bigword` | 大字 |
| 其它全部 | **回落到 bigword**（`default:` 分支） |

现在有 **11 种真实镜型**（bigword / stat / title / compare / reveal / chart / slide / still_kenburns / datacard / timeline / formula）+ 1 种兜底。schema 里 `slide` 有参数定义但没渲染。

## 与其它层的关系

- **卡片**（12 种版式）：压在画面上的字块，和镜型正交
- **转场**（25 种）：镜与镜之间的过渡，我们目前全是硬切
- **字幕 / HUD / 口播小窗**：轨道层或装饰层，不属于镜型

## 补齐优先级建议（按短视频使用频率）

1. `reveal`（逐条揭晓）——口播讲解最常用
2. `compare`（左右对比）——「不是 A，是 B」句式，我们的排镜已经在拆对比句
3. `chart`（柱状/折线）——数据类口播
4. `slide`（PPT 整页）——清单/步骤
5. `still_kenburns`——B-roll 动态感（替代现在的静帧硬切）
6. 其余（`diagram`/`formula`/`fontspec`/`wavespec`/`rhythm`）按需
