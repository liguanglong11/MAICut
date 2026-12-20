# 04 · 可复用经验、失败原因、下一步

## 本轮确认了什么

1. **只给深度 ControlNet + 文字“保持几何”，不会自动保住零件级结构。** 512×288 SD1.5输出可以跟住大形、姿态；关节/按键/USB/点阵等细节仍漂。v2更强约束/更小denoise只是“更接近”，不是“锁住”。
2. **低强度 img2img 的几何保费是“更少变化”**：strength .36（3步）比.52（5步）更接近原3D，但也更少取得摄影质感。这是真实的 trade-off，不是可忽略的小差异。
3. **原3D mesh 的 Blender lookdev 是本轮唯一严格几何零漂移的路线**：同一GLB，只改材质/灯光/HDRI/相机，三视图（fold/open/side）无几何编辑。真实感是中等提升，仍非真实摄影。**非AI**，不要混淆。
4. **可用性限制是真实的实验变量**：HF ZeroGPU曾给GPU但随后abort并进入每日限额；本地 MPS 13分钟0步；Chrome node / CPU 路线可用但慢；Blender Metal挂起、CPU却10s/张。工具选路要包括计算后端，不只看模型卡。

## 失败机制的优先级

1. **图像重绘/条件模型的保真不足**（核心）：depth提供的是距离图，不是零件拓扑；低分辨率SD1.5在噪声去噪中用先验覆盖小部件。  
2. **结构表示/条件不足**：只加depth；没有canny/lineart/segmentation/关键点/多参考综合约束；没有阶段性质检来重试。  
3. **工具可用性/算力**：更高保真的Qwen/其它模型今天没有有效输出；本地CPU太大时间；GPU/MPS不可用。  
4. **评价工具不足**：当前靠肉眼，没有自动重投影/ mask IoU/关节一致性指标；容易只看“大致像”。  

视频模型不是主要卡点：静态图都没锁住，视频只会继承变形（上一轮已证）。

## 复用的操作经验

- 3D场景有 `window.__E4`，可不动源码直接导出 GLB、渲染 depth/normal。depth/normal前必须隐藏 Sprites/Points/透明且depthWrite=false的volume光束，否则条件图被发光大圆/彩色锥污染。
- DepthMaterial的 near/far 决定动态范围：0.1/100几乎全黑（0–10），near2/far8能到0–119；输入ControlNet前反转（near白远黑）+P2/P99.5归一化。
- Three.js `PerspectiveCamera.fov` 是**垂直FOV**；Blender相机要 `sensor_fit='VERTICAL'` + angle=fov，否则构图过紧（本轮踩过）。
- 8GB Mac：Blender Metal渲染会挂起；CPU 960×540/20samples ~10s/张。SD1.5 MPS在0步挂；CPU 512×288 3步约3分钟、5步约6分钟。别把GPU“能用”当“能在8GB上跑”。
- gradio_client最新版可直接接Gradio5 `/gradio_api/info`；匿名ZeroGPU额度会耗尽，网页登录的额度是另一份；Hugging Face每日ZeroGPU用尽后同一账户其它ZeroGPU Space也会受限。
- CUA上传文件：Qwen官方空间要用 window-directed **click** 上传按钮（invoke不触发file dialog）；原文件对话框先点文件再按“上传/Open”，不要盲按回车；下载回填、textSet value验证是必要的。
- 不要只看一次“成功”：每个结果都做并排/细节目视；不把“姿态像”当“几何像”。

## 下一步（按优先级）

1. **把深度和线/分割约束组合**：canny/lineart/depth、关键关节局部mask、多视角参考一起输入；用真正结构敏感的编辑器，而非只给深度+提示词。  
2. **首试阶段就做局部**：只重绘材质区域（mask），边缘/关节保持原像素；评估蒙版边界的seam与光连续性。  
3. **提升输入条件**：把4段链/5关节投影/关键点画成控制图；对不同状态/角度做自动比对（reprojection/mask IoU）。  
4. **换可用算力**：需要≥1024分辨率、更多steps、可重复3次×多状态。当前8GB CPU不能做系统实验。  
5. **3D lookdev继续作为安全基线**：HDRI/材质/镜头细调，并补动画验证；暂时不用AI替换几何。  

## 一句话

**深度 ControlNet 能约束“看起来像这个姿态”，还不能约束“就是这四段臂、五个关节”。下一步不是更长prompt，而是更细的几何条件和可用算力。**
