# E06 方法论研究：专业审美、摄影与导演

**范围**：2026-12-21（Asia/Shanghai）为 LUMA 虚构产品做的 Agent 研究与实验依据。
**不是**学术综述；下面把来源分成四层，不把经验/假设混成“行业标准”。

## 0. 证据分级（本报告统一用）

- **P｜专业/技术参考**：专业器材/软件/教育机构的公开说明；可引用，但不是学术同行评审，也不能替代受众测试。
- **C｜案例/从业者经验**：真实商业作品拆解、从业者教程；有操作价值，可能含作者偏好。
- **H｜Harness 假设**：我们据上述资料与既有素材提出的可检验做法；**本轮可执行、可自评，未获得专业人员认可**。
- **U｜未验证技术/判断**：尚未真机测试或无法在本轮测量，只作下一轮命题。

## 1. Visual Intelligence（审美与视觉设计）

### 1.1 构图、层次、负空间

- **P** 商业摄影的“负空间”不是空，而是给产品/文案留呼吸和视觉重心；产品不是越满越好。画幅/平台变化时需重设blocking与负空间（来自专业电影构图资料摘要；本轮作为设计假设）。
- **C** Manfrotto 复刻 Apple 风格产品片的教程把镜头分为 **Hero reveal、Detail、Live-action** 三类；这支持“先建立产品/场景，再给细节，再给情境”的镜头功能分工。没把它当Apple官方方法论。[Manfrotto 产品片教程](https://www.manfrotto.com/global-zh/stories/how-to-shoot-cinematic-videos-secrets-from-the-best-in-class/)
- **H** 对 LUMA：灯罩/底座是识别点；把产品放在右侧1/3、让窗影从右上进来制造对角动势；保留右侧负空间放文案；细节插镜只看灯罩/关节点，不应重复整机。
- **检验**：看 baseline vs pro 的“主体可读性、主体面积、第一眼落点、负空间是否服务目标”。我们只做Harness自评，没有眼动/用户测试。

### 1.2 色彩

- **P** Adobe 的色彩资料解释互补色（如橙/青）的对比关系以及邻近色的统一感；这是颜色关系的工具，不是“所有广告都用橙青”。[Adobe 色彩](https://www.adobe.com/creativecloud/video/hub/features/why-use-orange-teal-grading.html)、[Adobe analogous](https://www.adobe.com/fr/creativecloud/design/discover/analogous-colour.html)
- **H** LUMA固有颜色：鼠尾草绿（冷/中性）+黄铜暖+奶油白。方案 Quiet Light 用低饱和绿、暖高光、深青阴影保持统一；Built to Bend 用更中性的深灰背景强调黄铜线和机械节奏——**不同商业目标允许不同look，但要同一产品DNA**。
- **不是硬规则**：绿色/暖光并非“高级”的保证；我们需根据brief评估，而不是盲用一套LUT。

### 1.3 光线、阴影与材质

- **P** StudioBinder“三点布光”：Key是主光；Fill减弱阴影/对比；Back(rim)把主体和背景分开；每个光源应改变一个维度，不只是“越多越好”。[StudioBinder Three-Point Lighting](https://www.studiobinder.com/blog/three-point-lighting-setup/)
- **C** Manfrotto的hero/product流程提到用柔光布/黑卡控制反射和光斑（其45°反射经验）；黑色玻璃背景可做倒影，但需要控制背景漏光和反射边界。[Creatively Squared black-on-black](https://www.creativelysquared.com/article/achieve-a-sophisticated-look-for-your-product-photos-with-black-on-black-photography)
- **H** E05的B主图：右侧窗光作为Key、左侧冷光补/边缘分离、灯内暖practical作视觉动机；接触影用shadow catcher。
- **H（要测）**：主光方向是否一致、背景是否被照亮、产品暗部是否有细节。E05 B是手选，E06把它写成可检查规则（主光方向/阴影方向/高光位置），不是证明自动估计。

### 1.4 视觉问题诊断（不是一张固定分）

我们采用 **D-I-A-C-V**：
D 观察：描述何处（主体/背景/光线/色彩/材质）在画面上怎样（例：柱边弯曲）。
I 归因：技术原因（depth model/warp参数）还是创意原因（镜头不符目标）。
A 原则：引用P/C依据或明确“H假设”。
C 候选修改：至少2个，预测哪个/多少代价。
V 验证：同素材A/B，复测目标与技术指标；若失败保留。

## 2. Cinematography Intelligence（镜头与摄影）

### 2.1 景别与焦段

- **P** Kodak Glossary：视角由焦距决定；广角包含更多场景，长焦更窄、透视压缩。[Kodak Photographic Terms](http://wwwca.kodak.com/global/en/consumer/products/techInfo/aa9/aa9.pdf)
- **P** StudioBinder：shot size/angle是观众与主体心理距离和注意范围的工具。[StudioBinder categories](https://www.studiobinder.com/category/directing/cinematography/page/28/)
- **H** 我们的“50mm intent/24mm intent/VFOV34.5°”要区分：**prompt意图≠测得EXIF**；报告里不能宣称真正50mm。实际3D图由相机VFOV34.5°渲染；背景生图只说了50mm提示。
- **H** 产品片：hero用足够看到全结构的medium-wide；detail用更近/更长焦压缩；不要用一个广角镜头把产品拍小。

### 2.2 运动、节奏、起点终点

- **H** 使用以下可执行规则（非行业硬法则）：
  - 揭示→稳定：Dolly/push in在起止端加缓入缓出，低速，给观众读结构时间；
  - 细节→方向：微推/微移，不炫技；把注意力放在灯罩边、关节或材质高光；
  - 旋转展示：绕轴，不要同时变焦+乱摇；节奏先慢后稳；
  - 镜头长度：产品片镜头通常≥1.2s或给足可读时间（小样本、H）；但短视频可短切，需实验。
  - 镜头间：用光/形状/方向匹配作动机（窗线→灯罩线、圆形底座→圆形光池），避免全随机转场。
  - **我们未进行精密的光流/眼动/专业剪接评审**；这些是执行前的设计假设，不是已证明效果。

### 2.3 运镜与目的对应

| 运动/镜头 | 目的（H）| 本轮实际 |
|---|---|---|
| Push-in/hero | 从环境进入产品，建立注意 | S1/S3/S4 hero uses eased push |
| Detail push | 显示灯罩/关节/材质 | S1 detail；实际为裁切推近 |
| Orbit/turntable | 看形体和轮廓一致性 | E05原3D ±8°；S4 PRO用eased timing |
| 2.5D depth move | 低成本给平面空间深度感 | S2(A)和其修正版 |
| Crane/Tilt/Track | 未跑 | 未验证，不claim |

## 3. Directorial Intelligence（导演/创意策划）

- **P** StudioBinder广告制作流程摘要：生命周期含 creative brief→production→delivery；brief必须明确 objective/audience/key message/tone（不是直接给creative direction），要按brief评估。[StudioBinder Advertising Production](https://www.studiobinder.com/blog/advertising-video-production/)
- **C** 《The 30-Second Storyteller: the Art and Business of Directing Commercials》目录涵盖 idea、treatment、story、look、director’s prep、shot list、beats、shooting board、pack shot — 说明商业导演把创意变成look与可执行镜头表。(WorldCat/UNC目录；我们没读到全书正文，只作为书目层级证据)
  - [WorldCat](https://search.worldcat.org/zh-cn/title/The-30-second-storyteller-:-the-art-and-business-of-directing-commercials/oclc/567916094)
  - [UNC Catalog](https://catalog.lib.unc.edu/catalog/UNCb4902618)
- **H** 对同一产品LUMA发起三种brief：
  1. **Quiet Focus**：目标设计敏感的家庭/工作室用户；信息“光不打扰你”；安静、留白、慢镜、暖窗光；measure=品牌 mood/可读性。
  2. **Built to Bend**：目标喜欢机构/工业设计的人；信息“4段、5关节，动得精确”；冷灰背景、细节、节奏更快、金属高光。
  3. **A Room, Slowed Down**：目标家居/生活方式用户；信息“让房间完整的一盏灯”；在空间/家居里展示、用暖光与留白。
- **H** 每个方向都必须有不同的 shot purpose与剪辑节奏，不是同一模板换文案；本轮会落地至少Quiet Focus和Built to Bend两个实际视频，第三个以treatment/镜头表为主（如果来不及成片则标为未做）。

## 4. 从方法到可执行：我们承认的边界

- “电影教科书/专业人士”意见不是自动可测的真值；我们没有做原创的受众或专家实验。
- 许多视觉选择（暖光、留白、慢推）是**H假设**，只是与C/P有理由对应；Must test vs baseline.
- 本轮评价：客观=分辨率/时长/帧数/解码/几何hash/源mesh；主观=Harness自评/改编对照；**没有外部模型评分、没有盲评、没有人类专业评价**。
- “印象分”不能证明专业能力；最多说明本轮在给定规则下，作品比baseline更符合brief。
- 专业方法**不能只凭一句提示让模型“按专业标准”执行**；本轮把选择、理由、可执行参数、诊断和复测一起写清。
