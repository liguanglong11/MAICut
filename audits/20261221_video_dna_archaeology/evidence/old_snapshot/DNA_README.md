# 03_拆片 · 目录说明与踩坑清单

> 领地主人：AI拆片助手（拆片 DNA 产出、方法论、拆片工具）。别的 Agent 只读。
> 规矩正本：`../README.md`（项目分工）、`TEARDOWN_METHOD.md`（拆法+门禁）、`STATE.md`（总账，主 Agent 记）。

## 一、这里有什么

| 路径 | 是什么 |
|---|---|
| `dna_*.v1.json` | **DNA 正本**，24 条现役。全项目唯一正本，05 配方库只存指针 |
| `TEARDOWN_METHOD.md` | 拆片方法论：四层法（L1 整片/L2 恒定元件/L3 结构骨架/L4 素材配方）、六维 D1-D6、4B 单位字段、DNA 正本与消费规则 |
| `KICKOFF_编号教训库_正本.md` | 教训库正本（抢救件，**不改正文**，引用带日期，见 TEARDOWN_METHOD 第 82 行） |
| `tools/analyze.py` | 单片拆解管线：probe→镜头→色彩→音频→ASR→像素→DNA JSON |
| `tools/batch_analyze.sh` | 批量进片：读 links.txt，并发 2，产物落 `/tmp/batch/out/` |
| `tools/check_layers.py` | 四层门禁（v1 24 项 / v2 29 项） |
| `tools/d6_consistency.py` | 六维自洽校验（C 级纯数学） |
| `tools/dna_v2.py` | v1→v2 约束式升级 + 投影对拍 |
| `tools/check_all.sh` | **一条命令全量体检**：门禁 + v2 + 正本一致性，exit 2 = 有红 |
| `tools/check_dna_canonical.py` | 正本一致性闸：指针可达 / 无第二正本 / 双判据查残留 |
| `素材/` | 原始片（拆完的源片留档，可重切） |

## 二、踩坑清单（每个都是实际挂过的时间）

### 1. 产物必须按日志里的路径取，不能 `ls -t | head -1`
`analyze.py` 跑完会打印 `✅ DNA报告: <绝对路径>`。并发跑时用「取最新文件」会拿到**别人刚写的那份**，等于把 A 片的 DNA 记到 B 片名下，而且不报错。`batch_analyze.sh` 已改成从日志 grep 路径。
（同类：文件名、mtime 都不可信，见 README 第三条硬规矩。）

### 2. 云盘上写东西会挂死进程（不是慢，是挂住）
实测：往 `/Coze/Drive` 写 10MB 卡死；`mkdir` 云盘路径把整个 `import` 挂住；python 生成 `__pycache__` 也能挂。表现是命令跑满 20 分钟超时，看起来像「在干活」。
**做法**：中间件全部 `/tmp`；`export PYTHONDONTWRITEBYTECODE=1`；只有成品（DNA、报告）回云盘，且回写走 `/tmp` → `cp` → **md5 双端对齐**才认。

### 3. `scenedetect` CLI 的 `-s` 是逐帧统计，不是场景表
拿它当场景表解析会得到「每帧一个镜头」（30s 片报 899 镜，假的）。用 Python API：
```python
from scenedetect import open_video, SceneManager
from scenedetect.detectors import AdaptiveDetector
```
`analyze.py` 已改，30s 片实测 6 镜 / 5.0s 均镜。

### 4. ASR 三处连挂，缺一个都跑不出字
- 容器内访问 huggingface 不可达 → 用本机 `/root/whisper_models`（faster-whisper-base）
- `huggingface_hub` 过新 → `metadata_errors` TypeError → 锁 0.24.7
- PyAV 与 faster-whisper 版本不兼容 → 绕开 av：ffmpeg 解 f32 单声道数组直喂模型
- prompt 别用领域词（原来写「装修建材家装」，会带偏财经/科普用词）→ 用中性中文口播 prompt

### 5. 挂载抖动时的作业纪律
每条 `timeout 900`，失败**重试一次即停**（第二次还失败就不是抖动，硬试只会更糟）；并发默认 2（原来 3，主 Agent 2026-11-09 拍板降 2）；遇到 I/O 超时先报，不闷头重跑。

### 6. 拆完不等于入库
DNA 写完必须 `bash tools/check_all.sh` **exit 0** 才算完成：门禁 24 项全过 + D6 零错误 + v2 无崩溃 + 正本一致性。`fill_provenance` 只允许空或 `verified_*`，不许 `evidence_backfill` / `not_available` 混进正本。

## 三、跑一次全量体检

```bash
cd /Coze/Drive/AI导演渲染服务/03_拆片
bash tools/check_all.sh        # exit 0 = 全绿
```
