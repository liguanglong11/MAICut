# 视觉说话人检测（face-api + 嘴部开合度）

> 状态：可用，**可选开关**（慢）。默认走剧本级检测。

## 它做什么

对每个候选机位按时间采样帧，检测人脸 68 点，计算**嘴部开合度（MAR）的波动**：

```
MAR = 上下内唇距离 / 嘴角宽度
activity = MAR 的标准差（嘴动得越多越像在说话）
```

哪台机位在句子里嘴部动作最大，就用哪台。样本里检测不到人脸（detected < 2）的机位不参与。

## 依赖（不进仓库）

```bash
mkdir -p vendor/face && cd vendor/face && npm init -y
npm i --legacy-peer-deps @tensorflow/tfjs-node @vladmandic/face-api
```

约 700MB（含模型与 libtensorflow）。`vendor/` 已在 `.gitignore`。

## 用法

```bash
# CLI
npx tsx scripts/detect-speakers.ts --clips a.mp4,b.mp4 --start 0.5 --dur 2

# 新建口播项目
POST /api/new-project { "style":"talking", "visualSpeaker":true, ... }
```

## 实测

- 两张咖啡馆素材：人脸检测 6/6，activity 0.051 vs 0.023
- 4 句口播 + 视觉检测：**83 秒**（4 机位 × 4 句 × 4 帧推理）
- 推荐机位记录在 `item.reason = "visual:<file>"`
- **可控多机位验证**：双人时间交换测试 4/4 窗口判定正确，详见 `docs/reports/multicam-validation.md`
- **真实双人对话验证**：B 站对谈视频左右裁两机位，2s 窗口下人工抽帧发现至少 2 处误判，详见 `docs/reports/real-multicam-20261203.md`；结论：真实对话需要更高采样 + 音频包络相关性

## 限制

1. **慢**：每句要过所有机位，只能按需开
2. 人脸太小/侧脸/遮挡时检测不到 → 该机位不参与
3. 素材不是同一场景的多机位时，「谁在说话」意义有限
4. 没有口型/语音对齐，只有嘴部动作强度

## 回退

依赖缺失或全部检测不到人脸时，自动回退剧本级说话人映射（`speaker:A/B`）。
