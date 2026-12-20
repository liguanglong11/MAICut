# 03 · 效率与成本账（实际发生）

时间均为 2026-12-21 Asia/Shanghai。没有可用API用量单时只写观察值，不猜。

## 本轮成功路径

| 步骤 | 平台/方式 | 时间/额度 | 结果 |
|---|---|---|---|
| 3D 关键帧（折叠/展开） | 上轮 Three.js 场景原图；仅读取，不改模型 | 沿用资产 | 1920×1080 两张 |
| Seedream 5.5 折叠重绘 | Doubao App → AI创作→图像；CUA 上传/提示/下载 | 发送03:29；观察≤1分钟出现结果；未出现付款 | 2048×1152 PNG，972,629B |
| Seedream 5.5 展开重绘 | 同上 | 发送03:36；观察≤~2分钟（轮询有延迟） | 2048×1152 PNG，1,991,613B |
| Seedance 2.0 Mini 两关键帧视频 | Doubao App → AI创作→视频；CUA；两张图+首尾prompt；视频生成参数二次确认 | 确认03:42 → 约03:48完成；App提示约5分钟；**消耗每日免费额度1次** | 10.08s，720p/24fps，905,064B |
| 下载 | CUA → 视频编辑预览 → 保存/下载；`~/Downloads/生成折叠臂展开视频.mp4` | ~1分钟（含等待界面） | 已移入工作区 |
| 成片剪辑/音频/QA | 本地 ffmpeg、Playwright/Chromium、numpy | 数分钟；本机 | 41.2667s，主片8,500,284B |

**付费：$0。未订阅、未充值、未购买。** Doubao App 声称该视频“本次生成将消耗每日免费额度”；额度数字未显示，不称“零资源消耗”。

## 尝试但没得到输出的路线

| 路线 | 方法 | 耗时/成本 | 实际结果 |
|---|---|---|---|
| HF LTX-2.3 ReStyle，3D视频→AI | Safari CUA 上传 3D 97帧；Human 已登录 HF；点击 Restyle | 前轮已发生；曾见 “Successfully acquired a GPU”、ZeroGPU init 80–98% | 红色“错误”，无输出；未付费 |
| Wan2.1 VACE-1.3B（HF fffiloni） | 查 `/gradio_api/info` + 源码 | 未提交推理 | Space 为 shared UI，README源码写明需 duplicate 到 L40s 私卡(约$1.80/h)；其他副本 CPU/PAUSED/BUILD_ERROR。**按边界不付费 -> 未跑** |
| Seedance 2.5 / 2.6 | Doubao模型菜单点选 | 未付费 | 弹“豆包订阅”后关闭，未订阅 |
| Seedance 2.0 Mini 的“视频参考”上传 | “＋”文件框选择 3D MP4 | 尝试 | 只显示/接受 jpg；打开按钮禁用 |
| 普通对话上传 3D MP4 作参考 | 上传文件或图片 -> mp4 | 尝试 | 对话框关闭但无附件出现；未参与生成 |
| 上一轮 Seedance 单图视频 | 上轮已做 | 记录 | 10.08s / 720p，成功但结构不合；不计本轮新成功 |

## 误操作（已纠正，未扣额度）

在两关键帧任务初试时，CUA paste 错误地把一段**旧剪贴板 MAIBuild 文本**放进输入框，而我们的读回并未找到“参考图1...”；仍点击发送后出现“MAIBuild…参数确认”，**没有生成**。我们立即回复“不确认，请取消这次生成…不要开始，不消耗额度”，豆包回复：“好的，已经取消本次视频生成，不会消耗额度。”

随后 Shift+Cmd+K 开新对话→重新选两张图→用 `typeText` 输入→**读出“参考图1是首帧…”且出现1次、无MAIBuild**→才发送→确认→生成成功。  
教训：CUA `paste` 的 dispatched 不等于内容正确；重要输入必须读回。该失败不是付费任务，不计输出。

## QA/计算

- 编码：主片 41.2667s / 1238帧 / 1920×1080 / 30fps / yuv420p(tv,bt709)；AAC 48k stereo；8,500,284B；SHA256 `ced2a99b…925d13`。
- 音频合成：−24.8→经 +4.8dB → **−20.0 LUFS / true peak −9.2 dBFS / LRA5.3**（本轮中性ambient，不是音乐版权素材）。
- 全片 decode error 0；blackdetect 0；色域统一后 reformat warning 0。
- 所有交付文件 SHA256 在 `deliverables/checksums.sha256`。
