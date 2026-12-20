# 01 · 实验报告：几何锁定与 AI 真实感增强

日期：2026-12-21 04:11–05:15（Asia/Shanghai）  
EXPERIMENT-04 E4-A · Harness-only H1 · 虚构 LUMA 折叠台灯

## 0. 起点：问题不是“再生成一条灯的视频”

上一轮（`e4a_structural_reality`）表明：Seedream 5.5 关键帧重绘 → 两张关键帧 → Seedance 2.0 Mini 可以做到摄影感与连续运动，但 **Seedream 的重绘阶段已经改了大关节、铜座等几何**；视频只能继承改形。因此本轮的目标改为：**在保留原始 3D 几何的前提下提升视觉真实感**。

本轮不从旧“两关键帧”工作流默认开始。先建立可检验的 3D 真值与约束资产，再测试可免费接入的几何约束图像生成。

## 1. 实际做了什么

### 1.1 3D 真值和几何约束资产（原模型，不改 mesh）

从原 `e4a_execution/production/scene.html` 读取暴露的 `window.__E4`，用原相机参数渲染：

- 折叠：`openness 0`，相机 [1.55,1.12,4.0]、target [.08,.34,0]、FOV33；
- 展开：`openness 1`，相机 [1.95,1.38,4.35]、target [.18,.88,0]、FOV34.5；
- 侧面：围绕目标旋转约60°，相机 [-2.70,1.38,3.75]；
- 同源输出 RGB、**真实3D depth**（临时相机 near2/far8 以便利用动态范围）、view-space normal；
- 用 GLTFExporter 从原 `lampRoot` 导出 `luma_open.glb` / `luma_folded.glb`（不重建几何）。

**结构定义校验**：`scene.html` 中 `LENS` 长4、`linkGroups` 4个、`jointObjects` 5个 → 原 LUMA 是 **4段链 / 5个黄铜关节**。这个不是由视觉猜的。

**约束资产修正经过**：第一版 depth/normal 混入了透明光束cone、发光sprites、尘埃点，产生大橙圆/彩色锥；之后在 depth/normal 渲染时隐藏 Sprites/Points/透明非depthWrite mesh 才得到干净图。depth先因near/far过宽只有0–10级，后改near2/far8到0–119，再反转归一到 `depthcn_*`。

### 1.2 本地 SD1.5 + ControlNet-depth（实际产出）

模型：`stable-diffusion-v1-5/stable-diffusion-v1-5` + `lllyasviel/control_v11f1p_sd15_depth`（fp16，diffusers 0.36，torch 2.8，CPU）。  
方式：`StableDiffusionControlNetImg2ImgPipeline`；原3D图作为 img2img 初始图，真实3D深度作为 control_image；固定 seed 20261221，CFG7.0，512×288，ControlNet scale .95，DDIM。

因为8GB RAM/M1的 MPS在0/12步卡了13分钟后终止，之后改CPU。CPU实际跑了三组：

| 输入状态 | 设置 | 实际步数 | 时间 | 输出 |
|---|---|---:|---:|---|
| open | strength .55，10 steps | 5 | 368.7s | `sd15_controlnet_depth_open_cpu.png` |
| open | strength .36，10 steps | 3 | 180.3s | `..._open_cpu_v2.png` |
| folded | strength .36，10 steps | 3 | 281.1s | `..._folded_cpu.png` |
| side | strength .36，10 steps | 3 | 202.7s | `..._side_cpu.png` |

Prompt（v1/v2核心）：“…all four thin articulated arm links and five fine brass hinges…realistic contact shadows and reflections, 85mm product photo”；negative 含 CGI/cartoon/distorted/extra parts 等。完整见 `production/try_sd15_controlnet_*.py`。

**观察（真实图像检查）**

- 三状态都能跟住粗轮廓/姿态；v2 降低 strength 后比 v1 更接近原 3D。
- 但四段链/五关节**没有可证实保留**；关节、灯罩顶帽、底座按钮/USB等细节被重生成或丢失；folded的铜棕白点内衬变平/斜纹。
- 视觉仍是明显的 clean 3D/插画感，**没有显著摄影真实感提升**。
- 多角度（open / folded / side）只做到粗形跟住；不能证明同一产品身份/几何一致。
- 没有动态AI约束样本。原3D 97帧 clip 只作ground truth。

### 1.3 其它几何约束 AI 入口：实际尝试，均无输出

- **Qwen-Image-Edit 官方 Space**：匿名 API 的 ZeroGPU quota 已耗尽（240s requested vs −120s left）；改用 Safari 已登录HF，上传 `luma_ref_h_open.jpg`，prompt 要求“Preserve EXACTLY … four arm links … five brass hinges … only materials/lighting”。处理到 `66.7/54.2s` 后显示 **“ZeroGPU worker error — GPU task aborted”**；重试/改设置时出现 **“You've hit your daily ZeroGPU limit”** 与订阅PRO提示。**无输出，不付费**。
- **Doubao App · AI创作 → 标记改图**：上传原3D open，单击绿色灯罩选中 #1 区域，输入“只提升这个灯罩的材质和光照，不改变轮廓/大小/位置…其他区域保持原样”，提交后打开“灯罩材质与光照修改”页。等待、切会话、滚动后始终没有结果图/错误文本。**无输出，不当作 success**。
- **Doubao / HF 其它**：VACE公开Space需把shared UI复制到自己的**L40s私卡≈$1.80/h**；Seedance 2.5/2.6点击后是“豆包订阅”。本轮未付费。
- 这些是可用性/额度限制，不等于模型能力差。

### 1.4 Blender Cycles lookdev（非AI，几何零漂移）

原LUMA GLB导入 Blender 5.3；未改几何。删掉导入的体积cone（Mesh_38，非灯体）；把材质 Principled 刷新为更真实的 cream/sage/brass 参数，加微噪 bump、clearcoat、环境反射；建深绿台面/背景；用 Blender 自带 `studio.exr` 作光照与反射，三盏面积灯+灯芯暖点光；按原垂直FOV与相机重建构图。

- GPU/Metal路径在960×540预览17.5分钟后无输出，终止；**CPU成功**：640×360/8samples预览13.6s；三视图 open/folded/side 960×540/20samples 全部完成（`blender_studio_*_preview.png`）。
- 结果：柔和高光、HDRI反射、接触影、材质感比原3D好；**同一原mesh，几何零漂移**。但仍是清晰的程序化/3D质感，提升中等，不是“真实摄影替代”。非 AI。

### 1.5 本轮证据短片

`deliverables/LUMA_E4A_GeometryLock_Evidence_44s_1920x1080_30fps.mp4`

- 44.133333s / 1324帧 / 30fps / 1920×1080 / H.264 yuv420p(tv,bt709) + AAC48k。
- −20.0 LUFS，TP −9.2dBFS；全片decode0、blackdetect0。
- 内容：定义→3D真值/depth/normal→motion(3D baseline)→ControlNet v1→v2→folded/side→失败入口→Blender lookdev→verdict→end。
- **没有AI动态成功片段**；片中的动态是原3D baseline，已用文字标注。

## 2. 七个必答问题

**1) 是否找到能够有效锁定3D产品结构的AI增强方法？**  
**没有。** 有实际输出的本地 ControlNet-depth 也只能守住粗轮廓，零件级几何不一致；更高质量的Qwen/标记改图没有输出。非AIBlender lookdev可严格锁几何，但不算AI增强。

**2) AI是否能够在不改变几何结构情况下显著提升真实感？**  
**本轮未验证到 YES。** ControlNet-depth v1/v2改变了几何细节，视觉仍未达摄影级。不能把“没有输出”的Qwen/标记改图记成结论，也不能把一次不理想结果推广为AI不可能。

**3) 静态图像增强是否已可行？动态视频增强是否可行？**  
- AI静态（几何锁定）：**未通过**；有真实输出但失败。  
- 非AI 3D lookdev静态：**可行（几何零漂移，真实感中等提升）**。  
- AI动态（几何锁定）：**本轮未产出**；只有3D baseline动态真值。上一轮 Seedance 2key 摄影感好但继承改形，不算结构通过。

**4) 多角度和运动状态下能否保持一致？**  
多角度ground truth一致（同源3D）。AI在folded/open/side的输出仅粗形相似：folded点阵变平、open按钮/USB/顶帽细节变化、side细节不可证；故多角度一致性 **未通过**。运动状态本轮没有AI约束样本，未验证。

**5) 哪些技术约束真正有效，哪些只是增加输入复杂度？**  
- 有点作用：**真实3D深度 + ControlNet + 低strength** 能影响粗轮廓和姿态；从 .55→.36 更接近原图，说明控制强度和denoise确实在起作用。  
- 不足：**只有depth**不能锁机械零件；增加“四段/五关节”文字并不能把细节锁回来（SD1.5也未能）；把3D控制图引入但不给分辨率/算力只增加成本。  
- 最有效的是 **保持原mesh的3D lookdev**（改变材质/光而非生成像素形状）；但它不是AI。

**6) 哪条路线最值得继续投入？**  
若目标写实AI：**depth+（canny/lineart）+ mask/多参考的局部高强度约束、在 GPU 上做更高分辨率**，并加自动结构/关节评测；ControlNet-depth单独不够。  
若目标是尽快结构安全的生产提升：先继续 **3D lookdev**（HDRI/材质/柔光）并补动态；不要用它冒充AI。

**7) 未解决时瓶颈是？**  
这是两层的：  
- **表示/模型层：** depth只给表面几何，不能给零件拓扑；图像重绘模型在低分辨率/弱约束下会回退到先验（简化关节/细节）。  
- **工具/算力层：** HF ZeroGPU日额度、付费门、Win/Mac本地 MPS挂起；仅CPU每次静帧3–6分钟且512×288。  
视频模型不是本轮主瓶颈——静态结构都没锁住。

## 3. 结论

**没有一条经过实际验证、可同时兼顾原几何与显著真实感提升的AI路线。**  
有意义的正面结果只有：原3D lookdev（非AI）在几何绝对安全下带来真实感中等提升；以及本地ControlNet-depth给出了粗轮廓约束的真实证据。  
下一轮应当先做 “**更高保真、可用的结构约束**” 与自动评测，而不是再用更长的prompt或把失败路线包装成成功。
