# 02 · 时间、成本、自动化与可重复性账

日期窗口：2026-12-21 08:39–约09:00（Asia/Shanghai），Harness-only。**免费额度/本地计算不等于零成本**：现金0，但使用免费UI配额与本地CPU、电力和时间；没有测能耗/硬件折旧。

## 1. 时间/成本账（实测或标注为估计）

| 步骤 | 工具/版本 | 实测 | 现金 | 说明 |
|---|---|---:|---:|---|
| 环境图1「摄影棚空镜」 | Doubao App AI创作→Seedream 5.5（窗口级CUA） | 约30s内出图，手动轮询精度不足 | 界面标“免费” | 2048×1152 PNG；从生成URL保存；不是API计费 |
| 环境图2「商业中庭」 | 同页Seedream5.5 | 约40s内出图 | “免费” | 同上；未付费/未订阅 |
| 原GLB 3D matte（B） | Blender 5.3，Cycles CPU，1600×900/24spp | **38.6s** | 本地 | 右侧窗光+Cycles shadow catcher；不改mesh |
| 转台动画（C） | Blender5.3，CPU，24f/960×540/8spp | 首帧08:47:42→末帧08:49:41≈**119s** | 本地 | 含加载/渲染；真实±8° |
| 环境深度×2 | Depth Anything V2 Small（CPU） | 加载1.7s；推理2.26s+2.16s | 本地 | 960×540；模型已缓存 |
| 2.5D空间推镜 | numpy双线性采样/Pillow | **5.82s**/60帧 | 本地 | 24fps→2.5s；可见边界拉伸 |
| 四场景clips首次构建 | build_scene_clips.py+Pillow+ffmpeg | **29.8s** | 本地 | 含章节卡、5条视频 |
| orchestrator正常run | preflight+assemble+QA | **31.09s** | 本地 | =重建clips + ffprobe/decode/black；**QA_PASS** |
| Agent整轮wall time（含调查/写报告/多次读图） | Harness | 约20–25分钟量级 | — | 非纯生产时间；探索+写文件+修错全含；不要当商业生产SLA |
| 服务器/订阅/API | 无 | 0 | **$0** | 没有收费、充值、订阅；Seedream走已有免费UI |

**现金**：$0。**本地计算**：至少 Blender约158s + Depth两图约6s + 2.5D5.8s + 构建/编排约61s；未计电/折旧。**人工时间**：没有逐步批准/操作；我们自行操作。**Agent时间**：≈20–25min整轮（含探索）。
**调用次数**：未做严格计费式计数；主要阶段=2次Seedream生成、3次Blender渲染/动画、2次Depth、1次2.5D、2次完整clips重建、多次ffprobe/解码/读图。它不是一个统一调用计数器的审计数据。

## 2. 自动化实际范围

`production/run_e5_agent.py`：
1. **preflight**：必需素材/工具存在 + `luma_open.glb` SHA必须等于 `64b2609b…`；缺文件即exit2、写`BLOCKED_PREFLIGHT_MISSING_INPUT`，不覆盖产物。
2. **assemble**：调用 `build_scene_clips.py`，从已保存的B主图/细节、C转台帧、A空间2.5D帧、MyBuild内景和章节卡，重建4个场景片+1个总览片。
3. **QA**：ffprobe核对1920×1080/24fps/时长/帧数、全片decode、blackdetect；结果写`qa/agent_run_summary.json`。
4. 失败注入（`E5_TEST_MISSING=1`）：**rc2 / BLOCKED_PREFLIGHT_MISSING_INPUT**，已保存为`qa/agent_failure_recovery_test.json`。

**能力边界**：
- 这是**局部可重跑的录制/装配/QA脚本**，不是“从一句需求开始，LLM自主选工具、生成环境、匹配光照、审美评审、自动纠错”的完整Agent。
- 上游环境是Harness在Doubao UI内输入prompt所得；模型选择、灯光方向、阴影/尺度、镜头和文案均由Harness/AI决策，非通用自动化策略；没有MCP/HTTP服务或调度器。
- 未使用Remotion/MCP/SDK的服务化调用。Blender/FFmpeg/Depth是CLI或Python；Seedream是GUI/CUA。
- 这仍不是“产品原生能力”；没有修改MAICut main或产品架构。

## 3. 重复与可恢复

- **重复**：把同一build重跑一次后，5个MP4的SHA-256与上次**全部一致**（`qa/hashes_before_agent_run.sha256` / `hashes_after_agent_run.sha256`，`diff`无输出）。这是本地固定输入的确定性重复，不是跨机/跨版本稳定性。
- **可恢复**：本轮真正遇到并修复：
  1. 首张3D转台 “帧差=0”：根`Node_0`是QUATERNION，写rotation_euler被忽略；改`rotation_mode='XYZ'`，重渲后raw frame MAE0.626。
  2. 章节卡出现在对应场景之后：重排concat列表，重做总览片（14.708s不变）。
  3. `build_scene_clips.py`先用系统python3缺PIL：换用DSH Python（有Pillow），非算法失败。
  4. 早期E04的SD1.5环境失败（缺variant）与这次无直接关系，不当作本轮新成功。
- **未能做**：GPU/MPS失败、网络超时、窗口关闭后的Doubao视频没有重试；这些是真实中途中止/未测，不是验证通过。

## 4. 质量指标（客观可测部分）

见`qa/agent_run_summary.json`和`deliverables/agent_run_summary.json`：
- 4场景：3.0s/72f；2.5s/60f；2.0s/48f；2.0s/48f；1920×1080 /24fps / H.264 yuv420p；`decode_errors_bytes=0`、black_hits=0。
- 总览：14.7083s /353f /1920×1080 /24fps；decode0、black0。
- C转台：真实运动（raw frame1↔12 MAE0.626；合成后0.350），无黑帧。只测了帧差代理，不是光流/用户连续性评价。
- 几何：`luma_open.glb` SHA固定为原E04值；B/C用原GLB透明渲染，非AI重绘。未做三角面/关节重投影自动测量。
- **视觉真实感/镜头质量是主观Harness自审**（见01），没有盲测、专业评审或消费者测试。

## 5. 失败/负结果（保留）

- E04历史：AI全图重绘/Seedance改变几何；本地ControlNet只粗形；真实影像简单2D合成贴图感；单目Depth只2.5D；SD1.5环境石墙。
- 本轮：Google `generate_images`缺API Key；HF API curl http000；SD1.5未在本轮重复；“商业空间2.5D”有明显边缘拉伸；MyBuild内景截图灯罩瑕疵；AI视频未新增；无HDRI/多视角自动匹配。
- 不能把“当前工具不可用”归因模型能力；也不能把“免费UI”当零成本生产。
