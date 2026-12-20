# 03 · 实际效率与成本账

时间为 2026-12-21 Asia/Shanghai。本轮从约04:11开始到约05:15结束；全程无付款、无订阅。数值是实际观察，不是报价估算。

## 1. 实际产出（image/video）

| 步骤 | 方式 | 实测时间 | 结果 |
|---|---|---:|---|
| 3D depth/normal/multi-view + GLB | 本地 Playwright/Three.js；原场景 | 约1分钟量级（脚本运行） | RGB×3、depth×2系列、normal×3、GLB×2 |
| SD1.5 ControlNet-depth open v1 | CPU，512×288，strength .55（5 actual steps） | 368.7s（不含加载） | `sd15_controlnet_depth_open_cpu.png` |
| SD1.5 ControlNet-depth open v2 | CPU，512×288，strength .36（3 steps） | 180.3s | `..._open_cpu_v2.png` |
| SD1.5 ControlNet-depth folded | CPU，512×288，strength .36（3 steps） | 281.1s | `..._folded_cpu.png` |
| SD1.5 ControlNet-depth side | CPU，512×288，strength .36（3 steps） | 202.7s | `..._side_cpu.png` |
| Blender lookdev open/folded/side | CPU，960×540，20samples | 约9.7–11.6s/张 | `blender_studio_*_preview.png` |
| 本轮证据片 | ffmpeg/Playwright/aabient合成 | 数分钟 | 44.1333s / 5,323,810B |

**模型准备**：torch/diffusers/SD1.5/ControlNet 权重安装+下载为一次性时间，未逐项计；整个过程含在总时长内。

## 2. 无输出 / 不可用

| 尝试 | 关键状态 | 结果 |
|---|---|---|
| Qwen-Image-Edit 官方 Space（匿名 API） | ZeroGPU quota: 240s requested vs −120s left | 无输出；不能算模型失败 |
| 同上，Safari已登录 HF，CUA上传原3D open+几何锁prompt | 处理到66.7/54.2s → `ZeroGPU worker error / GPU task aborted`；后续重试显示 **You've hit your daily ZeroGPU limit** + PRO $9/month 链接 | 无输出；未订阅 |
| Doubao App · 标记改图 | 上传原3D open→灯罩区域#1→局部提示→提交；打开“灯罩材质与光照修改”页；等待/刷新/切会话无可视结果 | 无输出；原因未知 |
| 本地 SD1.5 MPS | 13分钟后仍在0/12步，无进度；终止 | 耗时不作为产出；改CPU |
| Blender Cycles Metal | 960×540预览17.5分钟无输出、CPU0.4%；终止 | 改CPU后成功（约10s/张） |
| HF VACE-1.3B / Seedance 2.5-2.6 | VACE shared UI要L40s约$1.80/h；Seedance点选弹“豆包订阅” | 按边界不付费，未运行 |

**付费**：$0；未购买/订阅/充值。HF免费额度被消耗（一次66.7s中止）；没有精确扣量的凭据。

## 3. 成品QA

- `LUMA_E4A_GeometryLock_Evidence_44s_1920x1080_30fps.mp4`
  - 44.133333s · 1324帧 · 30fps · 1920×1080 · H.264 yuv420p (tv/bt709) + AAC 48k stereo
  - 5,323,290 B · SHA-256 `33cdd2a50fd8f6b9b4b94eb27b1786ad69fcea94f62af930059c0310f073d36d`
  - −20.0 LUFS · true peak −9.2 dBFS · LRA 5.8
  - full decode errors 0；blackdetect 0 hits
- All file hashes in `deliverables/checksums.sha256`.
- 字幕/卡片：`production/cards/lab_cards.html`，Playwright截图；输出中文字体正常。
