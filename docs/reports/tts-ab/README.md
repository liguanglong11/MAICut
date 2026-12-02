# TTS A/B 试听（2026-12-03）

> 同一段 56 字文案，5 个音色。打开 `index.html` 可直接听。

## 文案

> 很多老板以为，生意不好是因为位置差。其实真正的成本，藏在你没算过的地方。今天用三分钟，把这笔账算清楚。

## 样音

| 文件 | 引擎 / 音色 | 时长 | 大小 |
|---|---|---|---|
| `qwen-cherry.wav` | Qwen3-TTS Flash · Cherry（女） | 10.96s | 514KB |
| `qwen-serena.wav` | Qwen3-TTS Flash · Serena（女） | 10.08s | 473KB |
| `qwen-ethan.wav` | Qwen3-TTS Flash · Ethan（男） | 10.32s | 484KB |
| `cv-longanyang.wav` | CosyVoice v3-flash · longanyang（男） | 10.04s | 471KB |
| `cv-longxiaochun.wav` | CosyVoice v3-flash · longxiaochun_v3（女） | 10.08s | 473KB |

## 接口差异（实测）

| | Qwen3-TTS Flash | CosyVoice v3-flash | CosyVoice v3.5-flash |
|---|---|---|---|
| 端点 | `/aigc/multimodal-generation/generation` | `/audio/tts/SpeechSynthesizer` | 同 v3-flash |
| 系统音色 | ✅ Cherry/Serena/Ethan | ✅ longanyang 等 | ❌ **必须先用音色复刻/设计创建** |
| 返回 | 音频 URL | 音频 URL | 音频 URL |
| 单价 | 0.8 元/万字符 | 1.0 元/万字符 | 0.8 元/万字符 |

**v3.5-flash 虽然便宜，但没有系统音色**——要么复刻一段 5–20 秒参考音频，要么用音色设计。这是它本次没进 A/B 的原因。

## 判断方式

我**听不了音频**，只能给技术指标（时长/大小/响度）。音色好坏要你自己听：

1. 打开 `index.html`，五个播放器挨个听
2. 重点听：断句是否自然、有没有机械感、数字/英文读法、语速是否适合短视频
3. 选中后告诉我，我把它接进管线（TTS adapter 只改一个文件）
