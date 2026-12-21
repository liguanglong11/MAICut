#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
AI导演 · 视频DNA拆解流水线 v1.3.2
贴链接/上传 → 下载 → 7步分析 → DNA JSON + 候选配方 → 可直接入库

v1.3（2026-11-20 统筹批413 拍板）：新增 R8 来源线 `origin_line` 自动落卡。
  背景：11-17 统筹 01:22 拍板加 origin_line（分母问题：单窗件混进协作批会污染画面配比统计），
  当时是手工回填、没落进工具 → 11-18/11-19 两批 11 个 id 零例外全缺、R8 全红。
  口径：**不静默兜底**——不传 --origin-line 就**不写该字段**，让 R8 判「缺失」继续报红，
  「红着比绿着撒谎好」；传了才写合法值 + basis 依据。
  （原议「写 unknown + basis 待回填」已改：门禁对 unknown+basis 判 PASS，那样会把红变绿。）

v1.3.1（2026-11-20 02:1x）：堵「只给值不给依据」刷绿——`--origin-line` 必须配 `--origin-basis`，
  argparse 当场 exit 2；绕过 CLI 直接调 analyze() 时函数内双保险不写该字段。
v1.3.2（2026-11-20 09:4x）：`origin_line_evidence.analyzed_at` 与顶层 `analyzed_at` 对齐
  （原先一个在分析开始前、一个在总装时，同一张卡两个时间戳相差整段分析时长）。

用法：
  python3 analyze.py <url_or_file> [--tag 好/烂] [--note "备注"] [--keep]
  python3 analyze.py <url_or_file> --origin-line collab --origin-basis "统筹派单批次，共享工具链+门禁双库"
  python3 analyze.py ./my.mp4
  python3 analyze.py "https://v.douyin.com/xxxx/" --tag 好 --note "开头3s很炸"

输出：dna/<id>.json + 终端摘要
"""
import argparse, json, os, re, subprocess, sys, tempfile, time, hashlib, shutil
from pathlib import Path
from urllib.parse import urlparse

# 2026-11-14 修：scenedetect 在 import 阶段会 subprocess.call(["ffmpeg","-v","quiet"])，
# 这条命令没带 -nostdin，ffmpeg 会等 stdin 读到 EOF。正常终端下 stdin 是 tty 会立刻 EOF，
# 但在管道 / 后台 / nohup 里运行时 fd0 没有 EOF，ffmpeg 永久挂起 —— 表现为
# "[2/7] 镜头切点..." 之后完全没动静，CPU≈0，实测挂满 200s 无输出（faulthandler 定位到
# scenedetect/platform.py:259 get_ffmpeg_path）。必须在 import scenedetect 之前把 fd0 指到 /dev/null。
# analyze.py 本身不读 stdin，重定向无副作用。
try:
    _devnull_fd = os.open(os.devnull, os.O_RDONLY)
    os.dup2(_devnull_fd, 0)
    os.close(_devnull_fd)
except Exception:
    pass

# 双保险：scenedetect 用 subprocess.call(args) 不带 stdin 参数，会继承父进程 fd0。
# 上面 dup2 已把 fd0 指到 /dev/null，但实测在某些管道/后台场景下仍会挂住，
# 这里直接给所有 subprocess.call 兜一层 stdin=DEVNULL，杜绝子进程等 stdin。
# 2026-11-14 修（真正根因）：cwd 停在 fuse 云盘目录（/opt/coze/.fuse_drive/...）时，
# import scenedetect 会挂死 —— 实测同一句 import 在 /tmp 下 0.25s 完成，在 fuse cwd 下
# 90s 无返回（fd0 都是 /dev/null，排除了 stdin 因素）。scenedetect 导入链里有 subprocess
# 调用与模块探测，fuse 目录下会踩到内核级卡顿。开工第一件事就 chdir 到本机 /tmp。
# 所有路径常量都是绝对路径（ROOT=Path(__file__).parent），chdir 不影响行为。
try:
    os.chdir("/tmp")
except Exception:
    pass

import subprocess as _sp_mod
if not getattr(_sp_mod.call, "_stdin_guarded", False):
    _orig_sp_call = _sp_mod.call
    def _sp_call_guarded(*a, **kw):
        kw.setdefault("stdin", _sp_mod.DEVNULL)
        return _orig_sp_call(*a, **kw)
    _sp_call_guarded._stdin_guarded = True
    _sp_mod.call = _sp_call_guarded

ROOT = Path(__file__).parent                 # 03_拆片/tools
HOME = ROOT.parent                           # 03_拆片（我的领地，正本落这里）
DNA_DIR = Path("/tmp/azwork/dna_out")       # 机械产出落本机：云盘写不稳，小文件写也可能挂住
# 正本 dna_*.v1.json 由人复核后用 write_file 落到 03_拆片（md5 双端校验）
# 工作区放本机 /tmp：fuse 云盘顺序写极慢（75s 片提音轨 300s 超时），
# 机械中间件没必要落云盘；成品 DNA 才回 03_拆片 正本（KICKOFF 30「tmp 写快 3 倍」）
# 2026-11-14 修：原先是固定目录，两条片同跑时 audio.wav / kf_XX.jpg 会互相覆盖，
# 转写串号（片9 串成片6）。按 PID 分目录后可以并行 2-3 条，互不干扰。
# 2026-11-14 修（串号真凶）：按 PID 分目录仍不够 —— PID 会被系统复用，撞上上一轮
# 同 PID 留下的 audio.wav，于是 26s 的片子跑出 113 段「奇瑞汽车 K 型分化」的转写
# （那是几分钟前另一条 300s 财经片留下的音频）。改成 tempfile.mkdtemp，全局唯一，不复用。
_TMP_ROOT = Path("/tmp/azwork/run")
_TMP_ROOT.mkdir(parents=True, exist_ok=True)
_RUN_DIR = Path(tempfile.mkdtemp(prefix="r", dir=str(_TMP_ROOT)))
FRAMES_DIR = _RUN_DIR / "frames"
TMP_DIR = _RUN_DIR
# 2026-11-12 修：项目搬迁到「AI导演渲染服务」后旧路径失效，按候选列表取第一个存在的
_SECRET_CANDIDATES = [
    Path("/Coze/Drive/AI导演渲染服务/02_线上服务/render_probe/config.secret.json"),
    Path("/Coze/Drive/短视频剪辑/render_probe/config.secret.json"),
]
try:
    SECRET_PATH = next((x for x in _SECRET_CANDIDATES if x.exists()), _SECRET_CANDIDATES[0])
except OSError:
    SECRET_PATH = _SECRET_CANDIDATES[0]
# VLM 模型：doubao-vision-pro-32k 已于 2026-11 下线（返 404），换 seed-2-1-pro
VLM_MODEL = os.environ.get("VLM_MODEL", "doubao-seed-2-1-pro-260915")


# ★批 353 A 案（统筹 11-19 16:1x 拍板「A 落」）：moves 白名单全表注入 VLM prompt。
#   病根：原 prompt 的 moves_detected 只给了「如数字暴击/警告开场/大字冲击/对比揭示/CTA收尾/红圈标注等」
#   6 个举例，没喂 05_配方库/moves/index.json 的 48 条全表，也没约束「只能从中选」→ LLM 自由发挥成
#   「食欲暴击开场」「近景食材细节展示」这种，与白名单**精确命中率 0**（实测同一片跑三次，14 个招名
#   并集 0 命中；对照：归因卡层的 effect_distribution 因为喂了全表，9/9 全命中）。
#   下游后果：make_attribution.py 的「待认领补源」（L904-926）把 DNA 自由招名整批扫进待认领 →
#   每张卡固定带 7 条，其中假阳性 4-5 条（白名单其实有对应招，只是名字不同，如
#   「近景食材细节展示」→「细节暴击特写」、「口语化字幕提示」→「口播字幕」）。
#   落法：全表拼进 prompt 当**参考**，不强制（保留自由描述能力；真新招仍走 new_move_candidates）。
#   B 案（自由招名 → 白名单的语义映射层，多一次 LLM 调用）统筹拍「挂起，A 不够再升」。
_MOVES_IDX = Path("/Coze/Drive/AI导演渲染服务/05_配方库/moves/index.json")


def load_moves_whitelist():
    """读 moves 白名单全表 → [(name, id), ...]。读不到返回 []，prompt 退化成原 6 举例，不阻塞拆片。"""
    try:
        d = json.loads(_MOVES_IDX.read_text(encoding="utf-8"))
        items = d if isinstance(d, list) else d.get("moves", [])
        out = []
        for it in items:
            n = it.get("name") if isinstance(it, dict) else None
            if n:
                out.append((n, it.get("id", "")))
        return out
    except Exception:
        return []


def moves_whitelist_prompt_text():
    """把白名单拼成 prompt 里的参考清单（一行「名字（id）」× N）。空表返回空串。"""
    wl = load_moves_whitelist()
    if not wl:
        return ""
    lines = ["【moves 白名单（05_配方库/moves/index.json 全表，共 %d 条）】" % len(wl)]
    lines += ["- %s（%s）" % (n, i) if i else "- %s" % n for n, i in wl]
    lines.append("↑ 判 moves_detected 时**优先从上面这份名单里挑**，用名单里的原词（不要改字、不要加后缀）。")
    lines.append("  名单里确实没有对应招式的，再用自己的话描述——那种属于新招，同时填进 new_move_candidates。")
    return "\n".join(lines)



def _log_vlm_usage(tag, usage):
    """把每次 VLM 调用的 token 用量追加到 sidecar 日志（T-26 计费三问的补丁）。

    为什么记 usage 不记钱：方舟按 token 计费，单价随时会调，把单价写死进代码
    等于再造一个「cost_est_yuan = 0.16 硬编码」的坑。原始 usage 落盘，谁要算钱
    谁乘单价，口径不烂在代码里。
    为什么写 sidecar 不写卡：改卡 schema 会连带影响统计口径与既有 97 张卡的
    可比性；sidecar 只增不改，失败也只丢日志不影响主链。
    """
    if not usage:
        return
    try:
        p = HOME / "out" / "vlm_usage_log.jsonl"   # 03_拆片/out/，与台账同处，别落 /tmp（重启就丢）
        p.parent.mkdir(parents=True, exist_ok=True)
        rec = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "tag": tag,
               "model": VLM_MODEL, "prompt_tokens": usage.get("prompt_tokens"),
               "completion_tokens": usage.get("completion_tokens"),
               "total_tokens": usage.get("total_tokens")}
        with open(p, "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    except Exception as e:      # 记账失败绝不能拖垮拆片主链
        print(f"  (usage 记账跳过: {e})")

# 注意：import 阶段绝不 mkdir 云盘路径——fuse 上 mkdir 会卡死整个 import（2026-11-09 实测）
for d in (FRAMES_DIR, TMP_DIR):
    d.mkdir(parents=True, exist_ok=True)


def ensure_dna_dir():
    DNA_DIR.mkdir(parents=True, exist_ok=True)
    return DNA_DIR

# ─────────────── 工具函数 ───────────────
WORK = Path("/tmp/azwork")

def stage_local(file):
    """fuse 云盘顺序读慢（75s 片提音轨 60s 超时），先拷到 /tmp 再跑。"""
    p = Path(file)
    if str(p).startswith("/Coze/Drive"):
        WORK.mkdir(parents=True, exist_ok=True)
        dst = WORK / p.name
        if not dst.exists() or dst.stat().st_size != p.stat().st_size:
            shutil.copy2(p, dst)
        return str(dst)
    return str(p)


def sh(cmd, timeout=300, check=True):
    """跑shell，返回stdout。>3s 打印耗时——2026-11-09 排查「ffmpeg 无端卡 300s」时加的探针"""
    _t0 = time.time()
    try:
        r = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout)
    finally:
        _el = time.time() - _t0
        if _el > 3:
            print(f"  [sh {_el:.1f}s] {cmd[:90]}")
    if check and r.returncode != 0:
        raise RuntimeError(f"cmd fail: {cmd}\nSTDERR: {r.stderr[-800:]}")
    return r.stdout

def sh_log(cmd, timeout=600):
    """跑 shell，stdout+stderr 全写文件再读回，返回 (rc, text)。
    2026-11-09 排查实锤：同一条 ffmpeg 单独跑 0.36s，但在 analyze 流程内用
    capture_output=True 会挂满 300s 超时（管道读取被卡住，进程 CPU 几乎为 0）。
    改成重定向到文件后正常。凡是「必须拿到 stderr 文本」的 ffmpeg 调用都走这里。"""
    log = TMP_DIR / f"_sh_{abs(hash(cmd)) % 999983}.log"
    _t0 = time.time()
    try:
        rc = subprocess.run(f'{cmd} > "{log}" 2>&1', shell=True, timeout=timeout).returncode
    except subprocess.TimeoutExpired:
        rc = -1
    txt = ""
    try:
        txt = log.read_text(errors="ignore")
    except Exception:
        pass
    _el = time.time() - _t0
    if _el > 3:
        print(f"  [sh_log {_el:.1f}s rc={rc}] {cmd[:80]}")
    return rc, txt


def ffprobe(file, *fields, sel=None):
    """用ffprobe拿视频/音频元数据。
    sel: 流选择（如 "v:0" / "a:0"）。不传会遍历全部流，同名键后者覆盖前者——
    2026-11-15 二线复拆发现：音频流在后时 vcodec 被 aac 覆盖，必须按流选。"""
    args = ",".join(fields)
    _sel = f"-select_streams {sel} " if sel else ""
    out = sh(f'ffprobe -v error {_sel}-show_entries stream={args} -of default=noprint_wrappers=1 "{file}"')
    res = {}
    for line in out.strip().splitlines():
        if "=" in line:
            k, v = line.split("=", 1)
            res[k.strip()] = v.strip()
    return res

def ffprobe_duration(file):
    out = sh(f'ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "{file}"')
    try: return float(out.strip())
    except: return 0

# ─────────────── Step 0: 下载 ───────────────
def download(src):
    """返回本地文件路径。url走yt-dlp，本地文件直接用。"""
    if Path(src).exists():
        return str(Path(src).resolve()), None
    parsed = urlparse(src)
    if not parsed.scheme.startswith("http"):
        raise ValueError(f"不是URL也不是本地文件: {src}")
    # 简单判断平台
    host = parsed.netloc.lower()
    is_douyin = "douyin" in host or "iesdouyin" in host
    note = f"来源：{'抖音' if is_douyin else host}"
    tmp = TMP_DIR / f"dl_{int(time.time())}.mp4"
    print(f"[0/7] 下载中... ({note})")
    if is_douyin:
        # 抖音：走 douyin_fetch.py（f2 匿名 token + iesdouyin 分享页 + playwm→play），
        # 实测 1.8s/条、无水印；yt-dlp 对抖音必报缺 cookie，是误判（KICKOFF 43（11-07））
        fetch = ROOT / "douyin_fetch.py"
        outdir = TMP_DIR / f"dy_{int(time.time())}"
        sh(f'python3 "{fetch}" "{src}" -o "{outdir}"', timeout=180)
        got = sorted(outdir.glob("*.mp4"))
        if not got:
            raise RuntimeError("douyin_fetch 没产出 mp4")
        tmp = got[0]
    else:
        cmd = f'yt-dlp --no-warnings -f "best[ext=mp4]/best" -o "{tmp}" "{src}"'
        sh(cmd, timeout=120)
    if not tmp.exists() or tmp.stat().st_size < 10000:
        raise RuntimeError("下载失败或文件过小")
    return str(tmp), note

# ─────────────── Step 1: 物理参数 ───────────────
def step1_probe(file):
    print("[1/7] 物理参数...")
    v = ffprobe(file, "width,height,r_frame_rate,codec_name,bit_rate", sel="v:0")
    a = ffprobe(file, "codec_name,sample_rate,channels", sel="a:0")
    dur = ffprobe_duration(file)
    # r_frame_rate 是分数 "30000/1001"
    fps_frac = v.get("r_frame_rate", "30/1")
    try:
        num, den = fps_frac.split("/")
        fps = round(float(num)/float(den), 2)
    except: fps = 30
    w, h = int(v.get("width", 0)), int(v.get("height", 0))
    size_mb = round(Path(file).stat().st_size / 1024/1024, 1)
    return {
        "file": Path(file).name,
        "duration_sec": round(dur, 2),
        "duration_source": "ffprobe",
        "width": w, "height": h,
        "aspect": f"{w}:{h}" if w and h else "unknown",
        "orientation": "竖屏" if h > w else ("横屏" if w > h else "方屏"),
        "fps": fps,
        "vcodec": v.get("codec_name"),
        "acodec": a.get("codec_name"),
        "vbitrate_kbps": round(int(v.get("bit_rate", 0))/1000) if v.get("bit_rate","0").isdigit() else None,
        "sample_rate": int(a.get("sample_rate", 48000)),
        "channels": int(a.get("channels", 2)),
        "size_mb": size_mb,
    }

# ─────────────── Step 2: 镜头/节奏 ───────────────
def step2_scenes(file, dur):
    print("[2/7] 镜头切点...")
    # PySceneDetect 用 Python API：CLI 的 -s 写的是逐帧统计 CSV，
    # 当场景表解析会得到「每帧一个镜头」（2026-11-09 实测 30s 出 899 镜，假的）
    scenes, cuts = [], []
    try:
        from scenedetect import open_video, SceneManager
        from scenedetect.detectors import AdaptiveDetector
        # 必须显式指定 opencv 后端：默认自动挑后端会挑到 PyAV，而本机 av 版本与
        # 其他库冲突、解码会静默挂死（CPU≈0 干等，300s 片卡满 5 分钟无输出）——2026-11-09 实测
        video = open_video(file, backend="opencv")
        fps = video.frame_rate or 30.0
        sm = SceneManager()
        sm.add_detector(AdaptiveDetector())
        sm.detect_scenes(video, show_progress=False)
        for st, et in sm.get_scene_list():
            t0, t1 = st.get_seconds(), et.get_seconds()
            scenes.append({"t0": round(t0, 2), "t1": round(t1, 2), "dur": round(t1 - t0, 2)})
        cuts = [sc["t0"] for sc in scenes[1:]]
    except Exception as e:
        print(f"  scenedetect失败({e})，退回ffmpeg...")
        out = sh(f'ffmpeg -nostdin -hide_banner -nostats -i "{file}" -filter:v "select=\'gt(scene,0.35)\',showinfo" -f null - 2>&1 | grep pts_time | head -100', timeout=180, check=False)
        raw = []
        for m in re.finditer(r'pts_time:([0-9.]+)', out):
            t = float(m.group(1))
            if 0.3 < t < dur - 0.3:
                raw.append(round(t, 2))
        cuts = sorted(set(c for i, c in enumerate(raw) if i == 0 or c - raw[i - 1] >= 0.8))
        prev = 0
        for c in cuts + [dur]:
            if c - prev >= 0.8:
                scenes.append({"t0": round(prev, 2), "t1": round(c, 2), "dur": round(c - prev, 2)})
            prev = c
    # 2026-11-16 04:43 修（P2b-B 试跑撞出，非 83 条批）：单镜片（素材库 B-roll / 全程无切点的
    # 镜头）PySceneDetect 返回空表 → scene_count=0、scenes=[]，入库卡因此没有镜头表：
    # R7 直接 FAIL、逐镜 kind 标注没有输入。
    # **无切点本身就是「一个镜头」这个事实，不是「零镜头」。**
    # 归因订正：本改动由二线拆片助手01 跑 P2b-B 试跑（宇宙壹号 181 镜）时加，
    # 时间戳链 04:43:27 备份 → 04:43:28 改 → 04:44 出 batch_analyze_local.py，
    # 与 83 条批无因果（那批当时还没开工）。原注释写「83 条批撞出」不准确，此处改正。
    if not scenes and dur and dur > 0:
        scenes = [{"t0": 0.0, "t1": round(dur, 2), "dur": round(dur, 2)}]
        print("  单镜片（无切点）：补 1 段覆盖全片")
    n = len(scenes)
    # 旧版硬截断 cuts[:80] / scenes[:120]：长片（>4min）或高切点密度片会被砍掉尾段，
    # 实测 377.8s 的片声明 162 镜、列表只落 120 段（合计 283.6s，尾段 94s 全丢），
    # 导致「节奏曲线」「骨架时长比例」系统性偏前。改成大上限 + 显式截断标记，
    # 让下游知道这份 scenes 是不是全量（DNA 体积代价很小：2000 段约 100KB）。
    # 场景检测告警（2026-11-15 加，P0/bug1）：帧差法数镜不准（实测 7 镜数成 87，12 倍误差），
    # 所以不能拿它替代数镜，只能做异常告警——不改变 scenes / scene_count，只多一个字段。
    # 成本实话：scene_diag 内部按 160 宽全帧读（166s 片约 20s），**不是零成本**，
    # 规格书说的「正常片不增加成本」指的是不增加下游成本；这里多花一次低分辨率解码。
    detector_warning = None
    try:
        from scene_diag import analyze as _sd_analyze   # 函数内 import，缺文件不影响老流程
        _sd = _sd_analyze(file, expect_shots=n)
        detector_warning = _sd.get("detector_warning")
        if detector_warning:
            print(f"  ⚠ {detector_warning}")
    except ImportError:
        pass    # scene_diag.py 没拷过来，静默跳过
    except Exception as _e:
        print(f"  场景诊断跳过: {_e}")
    _CAP_C, _CAP_S = 2000, 2000
    return {"scene_count": n, "avg_shot_sec": round(dur / max(1, n), 2),
            "cuts": cuts[:_CAP_C], "scenes": scenes[:_CAP_S],
            "cuts_total": len(cuts), "scenes_total": n,
            "truncated": (len(cuts) > _CAP_C) or (n > _CAP_S),
            "cut_density_per10s": round(len(cuts) / max(1, dur) * 10, 2),
            # 场景检测告警（2026-11-15 P0/bug1）：None=正常（或 scene_diag 缺文件跳过），
            # 有值=帧差法与镜数对不上，原文透传。**不改变 scene_count / scenes**。
            "detector_warning": detector_warning,
            "shot_len_dist": sorted([sc["dur"] for sc in scenes], reverse=True)[:10]}


def _tc2sec(tc):
    try:
        parts = tc.split(":")
        if len(parts)==3:
            h,m,s = parts; return int(h)*3600+int(m)*60+float(s)
        return float(tc)
    except: return 0

# ─────────────── Step 3: 颜色 ───────────────
def step3_color(file):
    print("[3/7] 颜色分析...")
    # 每10秒抽一帧，统计主色
    tmp_png = TMP_DIR / "color_sample.png"
    # 亮度不用 ffmpeg signalstats：110s 片跑 97s 还超时（容器 CPU 吃紧，全片解码太贵）。
    # 直接复用下面的 cv2 抽样帧算，零额外开销（2026-11-09 实测）。
    brightness = None
    # 主色（16x16平均色）
    try:
        import cv2, numpy as np
        cap = cv2.VideoCapture(file)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        samples, sat_vals, gray_vals = [], [], []
        for fi in range(0, min(total_frames, 200), max(1,total_frames//20)):
            cap.set(cv2.CAP_PROP_POS_FRAMES, fi)
            ok, frame = cap.read()
            if not ok: continue
            small = cv2.resize(frame, (16,16))
            samples.append(small.reshape(-1,3).mean(axis=0))
            hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
            sat_vals.append(float(hsv[:,:,1].mean()))
            gray_vals.append(float(hsv[:,:,2].mean()))
        cap.release()
        if gray_vals:
            brightness = round(sum(gray_vals)/len(gray_vals)/255, 2)
        if samples:
            avg_bgr = np.mean(samples, axis=0)
            b,g,r = [int(x) for x in avg_bgr]
            main_color = f"#{r:02x}{g:02x}{b:02x}"
            saturation = round(sum(sat_vals)/len(sat_vals)/255,2) if sat_vals else None
        else:
            main_color = None; saturation = None
    except Exception as e:
        print(f"  cv2失败: {e}"); main_color=None; saturation=None
    return {"dominant_color": main_color, "brightness_0_1": brightness, "saturation_0_1": saturation}

# ─────────────── Step 4: 音频 ───────────────
def step4_audio(file, dur):
    print("[4/7] 音频分析...")
    import numpy as np
    wav = TMP_DIR / "audio.wav"
    sh_log(f'ffmpeg -nostdin -y -hide_banner -i "{file}" -ac 1 -ar 16000 -vn "{wav}"', timeout=600)
    if not wav.exists() or wav.stat().st_size == 0: return {}
    res = {}
    # BPM + beats（librosa）
    try:
        import librosa
        y, sr = librosa.load(str(wav), sr=22050)
        tempo, beats = librosa.beat.beat_track(y=y, sr=sr)
        # librosa 0.10+ tempo 返回 ndarray（shape (1,)），float(ndarray) 直接抛
        # "only 0-dimensional arrays can be converted to Python scalars"，
        # 一抛整块 try 全废（rms/energy_peaks 一起丢）——2026-11-09 实测
        res["bpm"] = round(float(np.atleast_1d(tempo).ravel()[0]), 1)
        # beats 是帧号，帧率就是 sr（load 时已重采样到 22050）；原写法 b/sr*22050 恒等于 b，单位是帧不是秒
        res["beats"] = [round(float(b)/sr, 2) for b in beats[:60]]
        # RMS能量曲线
        rms = librosa.feature.rms(y=y)[0]
        times = librosa.times_like(rms, sr=sr)
        res["rms_mean"] = round(float(rms.mean()),4)
        res["rms_max"] = round(float(rms.max()),4)
        # 情绪点（能量突变）
        rms_diff = np.diff(rms)
        peaks = []
        thresh = rms_diff.std() * 2
        for i,d in enumerate(rms_diff):
            if d > thresh and (not peaks or times[i]-peaks[-1]>0.8):
                peaks.append(round(float(times[i]),2))
        res["energy_peaks"] = peaks[:20]
    except Exception as e:
        print(f"  librosa失败: {e}")
    # 响度（ffmpeg loudnorm）
    try:
        _, out = sh_log(f'ffmpeg -nostdin -hide_banner -i "{wav}" -af loudnorm=print_format=json -f null -', timeout=120)
        m = re.search(r'\{[^}]+\}', out)
        if m:
            lufs = json.loads(m.group(0))
            res["integrated_lufs"] = round(float(lufs.get("input_i",-23)),1)
            res["true_peak_db"] = round(float(lufs.get("input_tp",-3)),1)
    except: pass
    # 静音段
    try:
        _, out = sh_log(f'ffmpeg -nostdin -hide_banner -i "{wav}" -af silencedetect=n=-30dB:d=0.5 -f null -', timeout=120)
        silences = []
        for sm in re.finditer(r'silence_start:\s*([0-9.]+).*?silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)', out, re.S):
            silences.append({"start": float(sm.group(1)), "end": float(sm.group(2)), "dur": float(sm.group(3))})
        res["silence_segments"] = silences[:20]
        # clamp 到 [0,1]：全程静音时 silence 总长会因 ffmpeg 时长精度略超 dur，
        # 1-tot/dur 出 -0.0（asrt_3d 实测），下游拿去做占比会算歪。
        # 另注：speech_ratio 是**有声占比**（silencedetect -30dB，人声+BGM+音效都算），
        # 不是人声占比——纯音乐片实测 0.93、粉噪 1.00，真·人声占比要看 step5 的
        # voice_ratio（VAD）。无音轨片走上面的 st_size==0 早退，不会产假 1.0。
        res["speech_ratio"] = round(min(1.0, max(0.0, 1 - sum(s["dur"] for s in silences)/max(0.1,dur))),2)
    except: pass
    return res


# ─────────────── Step 4b: 配乐（BGM）维度采集 v0.1 ───────────────
# ★T-141 配乐方法论（统筹 2026-11-22 23:3x 拍板「甲」案：analyze.py 加 BGM 采集，老片不补）。
#   背景：135 个存量 DNA 顶层键里**没有任何 audio/bgm/music 字段**，唯一能用的只有 bpm；
#   T-141 要铺全量，必须先让新拆的片自动带 BGM 维度，否则永远只能手工补标。
#
#   设计原则（与 v1.3 的「宁缺不假」一致）：
#   1. **只采「机器能测准」的 9 项**，听感类（有没有 BGM / 风格 / 记忆点 / 结构 / 人声-BGM 位置）
#      一律留 null + method 标 pending，由人耳或 VLM 后补——不许机器猜一个值糊上去。
#   2. **拆片阶段测不出「人声 vs BGM 的分离电平」**（没有源分离），所以 C1 vocal_bgm_margin_db
#      在拆片阶段恒为 null，只给一个「有没有真空档」的 non_silent_ratio 作旁证。
#   3. **duck_effective_db 是成片阶段量**（=20*log10(volume*duckTo)），拆片阶段必为 null。
#   4. 全程 try/except 包裹：BGM 采集失败绝不许废掉整条 DNA（跟 visualGrid 同策略）。
#
#   为什么单独 decode 一份 22050 而不是复用 step4 的 16000：
#   T-141 的核心发现是「短视频 hook 不在副歌里、在音色里」，音色判断靠 4k~8k 高频（pluck/镲），
#   16k 采样率在 8k 就截止，正好把要测的那一段砍掉。22050 的 rolloff 到 11k，够用。
BGM_EXC_DIR = HOME / "bgm_exc"      # 摘录件落云盘（试听/复核要用，/tmp 会被清）
BGM_EXC_SEC = 20.0                  # 摘录 20s：够听出 hook 与结构，128k 立体声约 320KB


def step4b_bgm(file, dur, vid_id):
    """采集 9 项机器可测的 BGM 维度 + 落 20s 听感摘录。返回 dict（失败返回 {skipped}）。"""
    print("[4b/7] 配乐维度采集...")
    out = {"version": "v0.1", "method": "T-141 甲案：librosa+loudnorm 实测 9 项，听感 5 项待填"}
    try:
        import numpy as np
        import librosa
    except Exception as e:
        return {"skipped": True, "reason": "librosa 不可用: %s" % str(e)[:80]}
    wav = TMP_DIR / "bgm22k.wav"
    try:
        sh_log(f'ffmpeg -nostdin -y -hide_banner -i "{file}" -vn -ac 2 -ar 22050 "{wav}"', timeout=600)
    except Exception as e:
        return {"skipped": True, "reason": "解码失败: %s" % str(e)[:80]}
    if not wav.exists() or wav.stat().st_size == 0:
        return {"skipped": True, "reason": "无音轨"}

    measured = {}
    try:
        y, sr = librosa.load(str(wav), sr=22050, mono=True)
        if len(y) < sr:      # 不足 1s，测不出东西
            return {"skipped": True, "reason": "音轨过短"}
        # ① BPM（与 audio.bpm 同源，独立记一份便于 T-141 单表取用）
        tempo = librosa.beat.beat_track(y=y, sr=sr)[0]
        measured["bpm"] = round(float(np.atleast_1d(tempo).ravel()[0]), 1)
        # ② onset 密度：快筛里 onset/s 是「穿透力」最强的单一预测子（10 号 5.35 排第一）
        on = librosa.onset.onset_detect(y=y, sr=sr, units="time")
        measured["onset_per_sec"] = round(len(on) / max(1.0, len(y) / sr), 2)
        # ③④ 频谱质心 + 85% rolloff：亮度代理，用来分「明亮电子/流行」vs「低沉氛围/Deep House」
        cen = librosa.feature.spectral_centroid(y=y, sr=sr)[0]
        measured["spectral_centroid_hz"] = int(np.mean(cen))
        rol = librosa.feature.spectral_rolloff(y=y, sr=sr, roll_percent=0.85)[0]
        measured["spectral_rolloff85_hz"] = int(np.mean(rol))
        # ⑤⑥ 八等分能量起伏：段间差是「loop 友好度」的代理（快筛里 10 号 1.40、Gypsy 0.55 最稳）
        rms = librosa.feature.rms(y=y)[0]
        k = 8
        seg = [float(rms[i*len(rms)//k:(i+1)*len(rms)//k].mean()) for i in range(k)]
        seg_db = [20*np.log10(max(1e-12, v)) for v in seg]
        measured["seg_rms_range_db"] = round(float(max(seg_db) - min(seg_db)), 2)
        measured["seg_rms_std_db"] = round(float(np.std(seg_db)), 2)
        # ⑦ 首尾差：>0 = 尾部不淡出（loop 硬接友好），<0 = 有淡出
        head = float(rms[:len(rms)//8].mean()); tail = float(rms[-len(rms)//8:].mean())
        measured["tail_minus_head_db"] = round(float(20*np.log10(max(1e-12, tail) / max(1e-12, head))), 2)
    except Exception as e:
        measured["partial_error"] = str(e)[:100]

    # ⑧⑨ 响度三件（LUFS / TP / LRA）——与 step4 的 loudnorm 分开跑，因为这里吃的是 22k 全带宽
    try:
        _, o = sh_log(f'ffmpeg -nostdin -hide_banner -i "{wav}" -af loudnorm=print_format=json -f null -', timeout=180)
        m = re.search(r'\{[^}]+\}', o)
        if m:
            d = json.loads(m.group(0))
            measured["integrated_lufs"] = round(float(d.get("input_i", -23)), 1)
            measured["true_peak_db"] = round(float(d.get("input_tp", -3)), 1)
            measured["lra"] = round(float(d.get("input_lra", 0)), 1)
    except Exception:
        pass

    # 旁证：真空档占比。BGM 连续铺底的片这里≈0，意味着「duck 抬不回去」（duck 补测的机制）
    try:
        _, o = sh_log(f'ffmpeg -nostdin -hide_banner -i "{wav}" -af silencedetect=n=-35dB:d=0.35 -f null -', timeout=180)
        sil = sum(float(x) for x in re.findall(r'silence_duration:\s*([0-9.]+)', o))
        measured["silence_total_sec"] = round(sil, 2)
        measured["non_silent_ratio"] = round(min(1.0, max(0.0, 1 - sil / max(0.1, dur))), 3)
    except Exception:
        pass

    out["measured"] = measured
    # 听感 5 项：**刻意留空**，不许机器猜。下游（人耳/VLM）补完把 judged_by 改成 hearing/vlm。
    out["judged"] = {
        "bgm_present": None,        # 有 / 无 / 部分
        "genre": None,              # 受控词表（电子/流行/氛围/轻音乐/古典/民族/摇滚/爵士/放克/嘻哈/DJ-EDM）
        "hook": None,               # 有 / 弱 / 无 —— 「能不能哼出来」
        "structure": None,          # 循环律动 / 分段副歌 / 渐进无段落
        "vocal_bgm_position": None, # 压人声 / 沉底 / 平行
        "judged_by": "pending",
    }
    # 拆片阶段测不出的两项，写 null + 原因，避免下游误以为「漏采」
    out["vocal_bgm_margin_db"] = None
    out["vocal_bgm_margin_note"] = "拆片阶段无源分离，测不出人声/BGM 分离电平；C1 只在成片层用 cfg 算"
    out["duck_effective_db"] = None
    out["duck_effective_note"] = "成片阶段量 =20*log10(volume*duckTo)；拆片阶段无 cfg，恒 null"

    # 听感摘录：取 25% 处 20s（短视频取全片），128k 立体声
    try:
        BGM_EXC_DIR.mkdir(parents=True, exist_ok=True)
        start = 0.0 if dur <= BGM_EXC_SEC else round(dur * 0.25, 2)
        seg_dur = min(BGM_EXC_SEC, dur)
        exc = BGM_EXC_DIR / f"{vid_id}.mp3"
        sh_log(f'ffmpeg -nostdin -y -hide_banner -ss {start} -t {seg_dur} -i "{file}" -vn '
               f'-ac 2 -ar 44100 -c:a libmp3lame -b:a 128k "{exc}"', timeout=180)
        if not (exc.exists() and exc.stat().st_size > 5000):
            # 兜底：dur 传错或起始点越界时会切出空文件（实测传 60s 给 10.8s 片，-ss 15 越界 → 621B）
            sh_log(f'ffmpeg -nostdin -y -hide_banner -t {seg_dur} -i "{file}" -vn '
                   f'-ac 2 -ar 44100 -c:a libmp3lame -b:a 128k "{exc}"', timeout=180)
            start = 0.0
        if exc.exists() and exc.stat().st_size > 5000:
            out["evidence"] = {"excerpt": str(exc), "from_sec": start,
                               "dur": round(seg_dur, 2),
                               "note": "抽样窗≠全片；窗口内无口播不代表全片无口播"}
    except Exception as e:
        out["evidence"] = {"skipped": True, "reason": "摘录失败: %s" % str(e)[:80]}
    return out

# ─────────────── Step 5: 词级ASR ───────────────
def step5_asr(file):
    print("[5/7] 词级转写...")
    # 复用local_asr.py逻辑（faster-whisper）
    try:
        from faster_whisper import WhisperModel
        # 同进程连跑多条时必须按源文件区分 wav，否则第二条复用第一条的音频（串号）
        _h = hashlib.md5(str(file).encode()).hexdigest()[:10]
        wav = TMP_DIR / f"asr_{_h}.wav"
        if not wav.exists():
            sh_log(f'ffmpeg -nostdin -y -hide_banner -i "{file}" -ac 1 -ar 16000 -vn "{wav}"', timeout=600)
        # 本地模型优先：容器内访问 huggingface 不可达，联网下载会直接抛
        # LocalEntryNotFoundError（2026-11-09 实测）；/root/whisper_models 有 base 权重
        local_root = "/root/whisper_models"
        # 2026-11-14 换 small：base 对中文口播的识别质量不够，实测把「生理惊吓钩子」识成
        # 「生理经下勾子」、「视觉钩子」识成「野狗狗子」；更糟的是 no_speech_prob 不可信——
        # 明确有口播的小红书那条 nsp 给到 0.92，纯音乐的片反而 0.81，拿它当阈值会两头误判。
        # small（464M）中文识别明显更准，nsp 也回到合理区间。
        _small_dir = os.path.join(local_root, "small")
        if os.path.isfile(os.path.join(_small_dir, "model.bin")):
            model = WhisperModel(_small_dir, device="cpu", compute_type="int8")
        else:
            msize = "base" if os.path.isdir(os.path.join(local_root, "models--Systran--faster-whisper-base")) else "small"
            model = WhisperModel(msize, device="cpu", compute_type="int8", download_root=local_root)
        # 绕开 PyAV：av 与本机 faster-whisper 版本不兼容
        # （TypeError: open() got an unexpected keyword argument 'metadata_errors'），
        # 自己用 ffmpeg 解成 f32 单声道数组喂给模型
        import numpy as np
        raw = subprocess.run(f'ffmpeg -nostdin -v error -i "{wav}" -f f32le -ac 1 -ar 16000 -',
                             shell=True, capture_output=True).stdout
        audio = np.frombuffer(raw, np.float32)
        # 2026-11-16 新增：真·人声占比 voice_ratio（VAD，只算人声，BGM/音效不计）
        # 跟 step4 的 speech_ratio 分开——那个是 silencedetect -30dB 出的「有声占比」，
        # 纯音乐片也能给 0.94/1.0；README 第 5 条要的是**人声占比**，两者差一个量级。
        # 实测（2026-11-16，4 条标定片，Silero VAD min_silence=500ms speech_pad=100ms）：
        #   纯音乐 99.75s → 0.000 | 粉噪 30s → 0.000 | 3d 无声 10.47s → 0.000 | 真口播 42.03s → 0.968
        # 判别力干净：非人声源全 0，真口播 0.97。字段并存不覆盖 speech_ratio，避免
        # 中途换口径把 83 条批的统计搞混；等下一版再决定要不要替。
        _vr = None
        _vr_algo = "vad:faster-whisper vad_filter segments(min_silence=500ms,pad=100ms)"
        # ★ 先分「有没有音轨」：83 条素材库 B-roll 实测 0/83 有音频流（纯画面素材，
        # 无音轨是正常设计）。此时 ffmpeg 解不出 PCM、raw 为空，VAD 自然给 0——
        # 但 0.0 的语义是「有音轨但没人说话」，跟「根本没音轨」不是一回事，混在一起
        # 会让下游以为「这条素材测过了、确认无人声」。所以无音轨直接给 None。
        # 顺带钉一个更严重的坑：step4 的 speech_ratio 用 silencedetect 算，
        # 无音轨时 ffmpeg 空转、silences 为空 → 1-0/dur = 1.00，是**测量失败**
        # 不是「有声占比高」。素材库那批 speech_ratio=1.0 全是这么来的。
        _has_audio = bool(raw)
        if _has_audio:
            try:
                from faster_whisper.vad import get_speech_timestamps as _gst, VadOptions as _VO
                _ts = _gst(audio, _VO(min_silence_duration_ms=500, speech_pad_ms=100))
                _vs = sum((t["end"] - t["start"]) for t in _ts) / 16000.0
                _vr = round(_vs / max(0.01, len(audio) / 16000.0), 3)
            except Exception as _e:
                print(f"  voice_ratio 计算失败（不影响主流程）: {_e}")
        # 先过 VAD：无口播片（纯音乐/纯画面）不硬转——base 模型在静音上会
        # 反复回吐 initial_prompt 当台词（2026-11-09 实测：三条知识片各吐几十条
        # 「作曲，涉及科普、情感话题。」），污染整份 DNA 且拖满 timeout
        # 2026-11-16 修：initial_prompt 去掉全部「内容词」，只留标点要求。
        # 原 prompt「以下是中文口播视频，涉及科技、财经、科普、情感话题。数字、百分比、人名、
        # 机构名要准确。」——这些内容词就是泄漏源：模型在无语音/低置信段会把 prompt 里的词
        # 当上下文重组成句子吐出来（实测泄漏样本「作曲，涉及科普、情感、话题。」「作词，涉及
        # 科普、情感、机构名要准确。」就是 prompt 词的重组）。
        # 实测（60s 中文口播，2026-11-16，四版对比）：
        #   旧内容型 prompt  字216 标点36 密度0.167  内容相似度 1.0000（基准）
        #   「以下是中文口播，请加标点。」 字215 标点35 密度0.163 相似度 0.9944  ← 采纳
        #   「以下是中文口播。」          字210 标点11 密度0.052 相似度 0.9944
        #   无 prompt                   字198 标点 0 密度0.000 相似度 0.9861
        # 两条硬结论：①内容型 prompt 对识别准确率零增益（四版相似度 0.986~0.994）；
        #            ②但完全不给 prompt 会丢光标点（密度 0），下游分句/文案结构全废。
        # 所以保留「请加标点」这一个纯格式指令，既保标点又不引入任何内容词。
        # 注意：本地 faster-whisper 只有 initial_prompt 一个入口，没有 system/user 角色概念，
        # 「角色隔离」方案在这套技术栈上不存在；真正根治就是清空内容词。
        segments, info = model.transcribe(audio, language="zh", word_timestamps=True,
                                          vad_filter=True,
                                          vad_parameters={"min_silence_duration_ms": 500},
                                          initial_prompt="以下是中文口播，请加标点。")
        words, sentences = [], []
        for seg in segments:
            sentences.append({"text": seg.text.strip(), "t0": round(seg.start,2), "t1": round(seg.end,2),
                              "_nsp": round(float(getattr(seg, "no_speech_prob", 0) or 0), 3)})
            if seg.words:
                for w in seg.words:
                    words.append({"w": w.word.strip(), "t0": round(w.start,2), "t1": round(w.end,2)})
        text_all = "".join(s["text"] for s in sentences)
        # 2026-11-14 修：base 模型在无口播片（纯音乐/纯画面）上会把 initial_prompt 原样吐出来，
        # 实测两条：「作曲，涉及科技、财经、科普、情感话题。」「作词，涉及科普、情感、机构名要准确。」
        # 这类文本不是识别结果，是 prompt 泄漏；之前只按字数阈值判无口播（<15 字），
        # 这两条分别 14 字 / 13 字刚好漏网，导致归因卡拿假文案编钩子和金句。
        # 判据：命中 3 个以上提示词残留词 → 判死；命中 2 个且总字数 < 40 → 也判死。
        # 2026-11-14 二次修：只靠「提示词残留词」还不够。实测海参那条（11.27s 纯视觉换人片）
        # 吐的是「这两年，汽车行业正在经历一场残酷的K型分化…」—— 和画面毫无关系的完整中文段落，
        # 是 base 模型在无语音音频上自由生成的结果，字面看不出任何破绽。
        # 唯一可靠信号是 whisper 自己的 no_speech_prob：真口播通常 <0.2，编造段落会 >0.5。
        _nsps = [x.get("_nsp") for x in sentences if x.get("_nsp") is not None]
        _avg_nsp = (sum(_nsps) / len(_nsps)) if _nsps else 0.0
        if _avg_nsp > 0.9:
            print(f"  ASR 幻觉：no_speech_prob 均值 {_avg_nsp:.2f}，判为无口播（模型在无语音上编造文本）")
            return {"text": "", "word_count": 0, "sentences": [], "words": [],
                    "chars_per_sec": 0, "status": "no_speech_prob", "avg_no_speech_prob": round(_avg_nsp,3),
                    "voice_ratio": _vr, "has_audio": _has_audio, "voice_ratio_algo": _vr_algo}
        for _x in sentences:
            _x.pop("_nsp", None)

        # 2026-11-16 二次修（拆片二线）：prompt 换成「以下是中文口播，请加标点。」后，
        # 泄漏词也跟着换了，但 _LEAK_WORDS 表没同步——实测 19bebc1d5f(11.9s) 重跑吐
        # 「请加标点。」、3ac8015105(134.4s) 吐「无伤心灵」，status 全是 ok、不再被判死。
        # 这比原来的泄漏更危险：污染件被静默放行，直接进 DNA 正库和归因卡。
        #
        # 2026-11-16 三次修（一线）：二线那版判据会误杀真口播，实测 4 例：
        #   「记得订阅我的频道，下期见」(24字) → 判 boilerplate ✗
        #   「感谢观看，我们下期再见」(16字) → 判 boilerplate ✗
        #   「这个数字必须准确，差一点就是事故」(15字) → 判 prompt_leak ✗
        #   「这件事涉及三方利益」(18字)       → 判 prompt_leak ✗
        # 根因两条：①_LEAK_WORDS 把「准确/涉及/百分比/人名」这种**正常口播天天说**的词
        # 也当泄漏词，且门槛是「命中 1 处 + <40 字」——40 字以内的短口播片段极常见；
        # ②_BOILER 的「订阅/感谢观看/下次再见」是正常口播结尾，且判定没有长度条件，
        # 出现即判死。**漏网的代价是脏数据，误杀的代价是真数据被丢**，两边都要防。
        # 改法：泄漏判据改成「短语级 + 组合级」，不再数单词。
        #   · 强短语（prompt 独有，正常口播不会说）→ 命中 1 处即判死
        #   · 组合（「涉及」+「科普/情感话题」）→ 这是原 prompt 的固定搭配，判死
        #   · 弱词（准确/百分比/人名/机构名/科普/涉及/作曲/作词）单独出现 → 一律不算
        # 2026-11-16 四次修（拆片二线，Nas值守 实测驱动）：判据整体搬到 tools/asr_gate.py，
        # 与门禁 check_dna_lib.py 共用同一份，不再各抄一张词表。
        # 触发原因：同一批 66 条卡上出现过三张互不相认的词表（analyze / 门禁 R5 / prompt），
        # 换 prompt 时三张都没跟，导致「analyze 判死的件门禁放行、门禁判死的件 analyze 放行」。
        # 另：三次修（一线）把「订阅/感谢观看/下次再见」从 _BOILER 去掉是对的，但判据仍是
        # 「命中即判死」，只要词表里还留着任何 CTA 词，片尾带 CTA 的真口播就会被整段清空。
        # 现判据改成占比/残留/复读三条形状判据（纯 CTA 幻觉件覆盖率实测 0.84~1.00，
        # 真口播 85 字里「记得订阅」只占 0.05），24 例回归见 tools/test_asr_gate.py。
        _audio_sec = len(audio) / 16000.0 if audio is not None else 0.0
        try:
            from asr_gate import gate as _asr_gate
        except ImportError:
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            from asr_gate import gate as _asr_gate
        _g = _asr_gate(text_all, _audio_sec)
        _asr_status = _g["status"]
        _asr_meta = {"asr_status": _asr_status, "asr_bare_chars": _g["bare_chars"],
                     "asr_reason": _g["reason"], "asr_audio_sec": round(_audio_sec, 2)}
        if _asr_status != "ok":
            print(f"  ASR 幻觉：{_asr_status} — {_g['reason']}，判为无有效口播")
            return {"text": "", "word_count": 0, "sentences": [], "words": [],
                    "chars_per_sec": 0, "status": _asr_status,
                    "leak_hits": len(_g.get("hit") or []), "asr_gate": _asr_meta,
                    "voice_ratio": _vr, "has_audio": _has_audio, "voice_ratio_algo": _vr_algo}
        # 粗略语速
        n_chars = len(re.sub(r'[，。！？、\s]','',text_all))
        return {"text": text_all, "word_count": len(words), "sentences": sentences,
                "words": words, "chars_per_sec": round(n_chars/max(1,sentences[-1]["t1"] if sentences else 0),1),
                "status": "ok" if sentences else "no_speech",
                "asr_gate": _asr_meta,
                "voice_ratio": _vr, "has_audio": _has_audio, "voice_ratio_algo": _vr_algo,
                "speech_sec": round(float(getattr(info, "duration", 0) or 0), 2) if not sentences else None}
    except Exception as e:
        print(f"  ASR失败: {e}"); import traceback; traceback.print_exc()
        return {"text":"", "words":[], "sentences":[], "voice_ratio": None, "has_audio": None, "voice_ratio_algo": None}

# ─────────────── Step 6: 像素/帧分析 ───────────────
def step6_pixels(file, scenes):
    print("[6/7] 像素/关键帧分析...")
    import cv2, numpy as np
    # 每镜头抽1帧
    cap = cv2.VideoCapture(file)
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)); h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    key_frames = []
    # 抽帧：每镜中点
    times = []
    for s in scenes.get("scenes", [])[:20]:
        mid = (s["t0"]+s["t1"])/2
        times.append((s.get("t0",0), mid, s.get("t1",0)))
    if not times:  # 没切镜，抽3帧
        dur = ffprobe_duration(file)
        times = [(0, dur*0.2, dur*0.3),(dur*0.4,dur*0.5,dur*0.6),(dur*0.7,dur*0.8,dur)]
    saved_frames = []
    for i,(t0,tm,t1) in enumerate(times):
        cap.set(cv2.CAP_PROP_POS_MSEC, tm*1000)
        ok, frame = cap.read()
        if not ok: continue
        fpath = FRAMES_DIR / f"kf_{i:02d}.jpg"
        cv2.imwrite(str(fpath), frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
        saved_frames.append(str(fpath))
        # 简单像素统计：白色像素占比（文字量估计）、边缘密度（动画感）
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        white_ratio = float((gray>230).mean())
        dark_ratio = float((gray<40).mean())
        edges = cv2.Canny(gray, 80, 160)
        edge_density = float(edges.mean())/255
        # OCR粗判：白色块数量（卡片/文字区域估计）
        _, th = cv2.threshold(gray, 200, 255, cv2.THRESH_BINARY)
        contours, _ = cv2.findContours(th, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        large_text = sum(1 for c in contours if 500 < cv2.contourArea(c) < w*h*0.3)
        key_frames.append({
            "at": round(tm,2),
            "white_pct": round(white_ratio*100,1),
            "dark_pct": round(dark_ratio*100,1),
            "edge_density": round(edge_density,3),
            "text_region_count": large_text,
            "frame_file": fpath.name,
        })
    cap.release()
    # 总结
    avg_white = round(np.mean([k["white_pct"] for k in key_frames]),1) if key_frames else None
    return {"key_frames": key_frames, "saved_frames": saved_frames,
            "avg_white_pct": avg_white,
            "text_heavy": bool(avg_white and avg_white > 10)}

# ─────────────── Step 6b: 动效强度 / 制作方式判定 ───────────────
def step6b_motion(file, dur):
    """静止像素占比 → 判定动效强度与成本档。

    2026-11-12：静止像素占比能区分「图层动画」和「全帧变化」，
    因为图层动画背景完全不动（像素风 58% 像素 SD<0.01）。

    2026-11-13：试过用 hf_time_ratio（相邻帧高频差异/高频能量）判 AI 生成 vs 实拍，
    实验失败——全片均匀采样下四条片都落在 1.5x，之前看到的 0.9/0.9/0.43/0.15
    是 6 段采样撞上不同内容造成的假差异。抖音压缩把高频抹平了，时间域指标不可靠。
    制作方式改由 step6c_method 用 VLM 看局部放大图判定（实测 11/12 判对）。
    """
    print("[6b] 动效强度/成本档...")
    import cv2, numpy as np
    cap = cv2.VideoCapture(file)
    if not cap.isOpened():
        return {"skipped": "cannot_open"}
    segs = []
    # 2026-11-12：3 段采样会撞上极慢段落导致误判（黑洞单段 92.6% vs 六段 62.4%），加到 6 段
    for frac in (0.12, 0.28, 0.44, 0.60, 0.76, 0.90):
        t = max(0.0, min(dur * frac, max(0.0, dur - 1.3)))
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        small = []
        for _ in range(30):
            ok, f = cap.read()
            if not ok:
                break
            g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
            small.append(cv2.resize(g, (320, 180), interpolation=cv2.INTER_AREA).astype(np.float32))
        if len(small) >= 8:
            segs.append(np.stack(small))
    cap.release()
    if not segs:
        return {"skipped": "no_frames"}

    statics, maes = [], []
    for arr in segs:
        sd = arr.std(axis=0)
        statics.append(float((sd < 0.5).mean() * 100))
        maes.append(float(np.abs(np.diff(arr, axis=0)).mean()))
    static = round(float(np.mean(statics)), 1)
    mae = round(float(np.mean(maes)), 3)

    if mae < 0.5 and static >= 85:
        tier, hint = "T4_极简动效", "元素少、变化慢，纯CSS/SVG可做，成本最低"
    elif static >= 50:
        tier, hint = "T1_图层动画", "背景静止+前景运动，代码或动效工具可做"
    elif static >= 30:
        tier, hint = "T2_混合", "局部生成+图层叠加，需部分图像模型"
    else:
        tier, hint = "T3_全帧变化", "每帧都在变，需实拍/AI生成/3D/逐帧代码，具体看 production_method"

    intensity = "极慢" if mae < 0.8 else ("中等" if mae < 2.5 else "明显")
    return {"static_pct": static, "adjacent_mae": mae,
            "motion_intensity": intensity,
            "cost_tier": tier, "production_hint": hint,
            "segments_sampled": len(segs)}


def _crop_center_b64(file, ats, total, dur):
    """按秒取帧 → 裁中心 50% → 放大到长边 900 → base64。"""
    import cv2, base64
    cap = cv2.VideoCapture(file)
    out = []
    for at in ats:
        cap.set(cv2.CAP_PROP_POS_MSEC, at * 1000)
        ok, fr = cap.read()
        if not ok:
            continue
        h, w = fr.shape[:2]
        ch, cw = int(h * 0.5), int(w * 0.5)
        c = fr[(h - ch) // 2:(h - ch) // 2 + ch, (w - cw) // 2:(w - cw) // 2 + cw]
        sc = 900.0 / max(ch, cw)
        c = cv2.resize(c, (int(cw * sc), int(ch * sc)), interpolation=cv2.INTER_CUBIC)
        ok2, buf = cv2.imencode(".jpg", c, [cv2.IMWRITE_JPEG_QUALITY, 92])
        if ok2:
            out.append({"at": round(at, 1), "b64": base64.b64encode(buf.tobytes()).decode()})
    cap.release()
    return out


# ⚠ 2026-11-15 17:40 总开关，**当前关闭**。
# 关掉的原因不是「改不动」，是判据本身没有区分力（拆片助手实测 + 我独立复现）：
#   1) texture_check.classify 在 31 条**实拍**素材上只有 7/31 判对（graphic_card 15 / pixel_art 8 /
#      ambiguous 1），6 条拿到 high 置信度被直接改判——`40275` 真人面部特写（VLM 连「面部痣、
#      睫毛自然、边缘光学虚化」都写出来了）被改成 graphic_card。
#   2) 根因是 `n_colors` 标定区间错：docstring 写实拍 0.008~0.030，实测多数 0.001~0.008，
#      与「图文卡 0.0006~0.0046」完全重叠，单量无法区分。人脸特写天然色相集中 + 浅景深天然平坦多，
#      正好撞上「色数少+平坦多=图文卡」——**越专业的特写越容易被误判**。
#   3) 更硬的一条：`flat_noise` 这个量**在实际素材上没有中间区间**——实拍是 0.31~0.50，
#      渲染/插画/暗部多的是 0.000（`mixkit_14540` 3D 渲染 flat_noise=0.000），中间 0.02~0.20 几乎不存在。
#      所以「flat_noise 低 = 不是实拍」不成立（3D 也是 0），「flat_noise 高 = 实拍」也不能反过来推。
#      加了三重门槛后 veto 变成**永不触发的死代码**，留着会让人以为它还在工作——所以显式关掉。
# 什么条件下能重开：texture_check 换掉 n_colors 这条主判据（改成边缘过渡宽度 / 色阶连续性这类
# 真正能分开「光学成像」和「数学渲染」的量），并在 ≥100 条实拍 + ≥30 条渲染/插画上验到 ≥90% 准确率。
# 在那之前，method 判定**只走改法 A（VLM prompt）**——四条验证片在纯 prompt 下已全过。
_TEX_VETO_ENABLED = False

# 纹理复核的实拍特征词：VLM 的 clue 里出现这些，说明它是靠结构证据判的实拍，
# 统计量不许推翻（见 _texture_veto 门槛 2）。
_TEX_LIVE_HINTS = (
    "光学虚化", "虚化", "景深", "皮肤", "纹理自然", "透视", "自然运动",
    "光影自然", "结构正常", "五官", "睫毛", "痣", "毛孔", "运动模糊",
)


def _texture_veto(shots, file):
    """纹理复核：VLM 判 live_action 但机器量说不是实拍的，**三重门槛都过**才改。

    工具文件不存在时直接返回空列表，不影响老流程。

    ⚠⚠ 2026-11-15 17:30 重大降级（拆片助手实测抓到，已复现）：
    上一版在 31 条**实拍**素材上，`texture_check.classify()` 只有 7/31 判对
    （graphic_card 15 + pixel_art 8 + ambiguous 1），其中 **6 条拿到 high 置信度
    被本函数直接改判**——`40275`（真人面部特写）被 VLM 判得完全正确
    （clue 写了「面部痣、睫毛自然、边缘有自然光学虚化」），却被本函数改成 graphic_card。
    根因：`n_colors` 的标定区间错了（docstring 写实拍 0.008~0.030，实测多数 0.001~0.008，
    与「图文卡 0.0006~0.0046」完全重叠），而 classify 先命中 `nc<0.005` 就 return，
    `flat_noise`（0.471，明明在实拍区间）根本没轮到。**越专业的特写越容易被误判**：
    人脸大面积肤色→色相集中，浅景深→一半画面平滑，正好撞上「色数少+平坦多=图文卡」。

    所以现在加三道门槛，**宁可漏改不可错改**（veto 是兜底层，不是主判据）：
      门槛 1  VLM 自己得是 `confidence=='low'`——它靠结构证据（五官/手指/透视/光学虚化）
              判的实拍，比任何统计量可靠；它都不确定时才轮到机器量说话。
      门槛 2  VLM 的 structural_clue 里不能出现实拍特征词（_TEX_LIVE_HINTS）。
      门槛 3  纹理判据自身要给 `high`，且 `flat_noise` 不是哨兵值。
    只单向改——VLM 判非实拍、纹理判实拍的不动。

    为什么必须原分辨率：缩到 480 宽会把传感器噪声和边缘锐度一起抹平，
    实拍和 3D 分不开（第一版实测 flat_noise 全变 0）。

    ⚠ import 必须在函数体内（v2 规格书第 67 行）：写成模块级 `from texture_check import ...`
    时，文件没拷到 tools/ 下，analyze.py **整个起不来**，三家全停。
    """
    if not _TEX_VETO_ENABLED:
        print("  纹理复核已停用（_TEX_VETO_ENABLED=False）："
              "texture_check.classify 在 31 条实拍上仅 7/31 判对，判据待重标定")
        return []
    try:
        from texture_check import metrics as _tex_metrics, classify as _tex_classify
    except ImportError:
        print("  纹理复核跳过：texture_check.py 不在 tools/ 下")
        return []
    import cv2
    NON_LIVE = {"graphic_card", "2d_illustration", "3d_render", "pixel_art"}
    cap = cv2.VideoCapture(file)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    changed = []
    skipped = 0
    for s in shots:
        if s.get("method") != "live_action":
            continue
        # 门槛 1：VLM 自己没把握时才兜底
        if str(s.get("confidence") or "").lower() != "low":
            continue
        # 门槛 2：clue 里有实拍结构证据，统计量不许推翻
        _clue = str(s.get("structural_clue") or "")
        if any(h in _clue for h in _TEX_LIVE_HINTS):
            continue
        t = float(s.get("at") or 0)
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(t * fps))
        ok, fr = cap.read()
        if not ok:
            continue
        m = _tex_metrics([fr])
        # 门槛 3a：flat_noise 是哨兵（<=0 = 算不出来 / 平坦区太小），不当证据
        _fn = m.get("flat_noise", -1)
        try:
            _fn = float(_fn)
        except (TypeError, ValueError):
            _fn = -1.0
        if _fn <= 0.02 or _fn >= 0.20:
            # <=0.02：算不出来，不能用；>=0.20：落在实拍区间（31 条实拍实测 0.31~0.50）
            skipped += 1
            continue
        cls, why, conf = _tex_classify(m)
        # 门槛 3b：纹理判据自身要 high
        if cls in NON_LIVE and conf == "high":
            changed.append({"at": t, "from": "live_action", "to": cls,
                            "why": why, "m": m})
            s["method"] = cls
            s["texture_override"] = {"from": "live_action", "why": why, "m": m}
    cap.release()
    if skipped:
        print(f"  纹理复核跳过 {skipped} 处（flat_noise 是哨兵值或落在实拍区间，不当证据）")
    return changed


def _vlm_probe_method(file, ats, dur, ark_key):
    """一次 VLM 调用判若干帧的制作方式。"""
    import json as _j, urllib.request
    imgs = _crop_center_b64(file, ats, None, dur)
    if not imgs:
        return []
    label = "、".join(str(i["at"]) for i in imgs)
    content = [{"type": "text", "text": f"""下面 {len(imgs)} 张图分别来自同一条视频的第 {label} 秒，都是中心区裁切后放大 2 倍。
判断每帧是实拍、AI 生成、3D 渲染、图文卡还是屏幕录制。**优先看结构层证据，不要只看质感**——高质量 AI 生成的皮肤和织物可以做到以假乱真（实测只看质感会把一条画面标着 AI PRODUCTION 的片子判成实拍）。

结构层证据（按可靠度排序）：
1. **跨帧一致性（有条件才可用，绝不能无脑套——这是最容易翻车的一条）**：把这 {len(imgs)} 帧横向对比，但**必须先判断这几帧是不是同一个人、同一个场景**：
   - 这 {len(imgs)} 帧是**一条长片的多个时间点**，中间有剪辑。**换机位、换景别、换场景、换人物都是正常的**。不同人物长得不一样、不同场景结构不一样，**都不是「突变」**。
   - **只有确认「同一人物 + 同一场景 + 同一机位」时**，服装/发型/配饰/体型出现无逻辑改变，才算突变。
   - 场景结构同理：**换了地方就是不同场景**，窗格数不同是正常的；只有同一场景、同一视角下结构前后矛盾才算。
   - ⚠ **实拍剧/纪录片（多机位多场景多人物）里，把「不同人物」误认成「同一人物特征漂移」是最常见的误判**。看到白发老人和黑发中年人同时出现，先想「这是两个人」，不要想「AI 把发色改了」。
   - ⚠ **中心区裁切 + 放大 2 倍会制造伪影**：低分辨率转码片裁切放大后，手指边缘、栏杆线条会糊成「畸形」。**除非畸变清晰到能数出多余手指/明显断裂，否则不要拿它当判据**。
2. **画面里的文字/字母能不能读**：真实拍摄的文字即使虚化也符合字形规律；AI 生成的经常乱码、字母粘连、拼不成词
3. **肢体结构**：手指数量对不对、关节能不能分辨、手臂和躯干是否连接正常、有没有肢体残缺
4. **重复结构是否规整**：格栅、砖块、瓷砖、栏杆、窗户的格数和间距是否均匀，AI 经常格数错、间距漂移
5. **直线是否笔直**：窗框、门框、建筑边缘、栏杆有无弯折
6. **物体有无穿透/悬浮**：植物穿过玻璃、手指穿过衣物、物体悬空无投影
7. **透视是否统一**：同一平面上远近物体的消失点是否一致

质感层证据（辅助，但**判 graphic_card / 3d_render / 2d_illustration 时是主判据**）：
**先看纹理，再看内容。** 按下面的优先级问，**任何单条都不足以定案**：

**第一优先（最可信，判非实拍主要靠这两条）：边缘过渡 + 色阶连续性**
1. **边缘是几像素过渡？** 实拍有光学模糊 + 镜头 MTF，边缘 1.5~3px 渐变，而且**不同距离的边缘模糊程度不同**（近处锐、远处糊）；渲染/矢量是硬跳变，1px 内完成，且**全画面锐度一致**（远景近景一样锐 = 渲染的典型特征）。
2. **色阶连不连续？** 实拍和插画色阶连续过渡；图文卡/矢量用色极少、大面积纯色、边界是数学直线。

**第二优先（弱证据，只能同向加权，绝不能单独定案）：平坦区噪点**
3. **平坦区（天空、墙面、纯色背景、大面积色块）里有没有噪点？** 真实拍摄通常有传感器噪声；渲染/插画/图文卡的平坦区是数学上干净的。
   ⚠ **这条极不可靠**：**低码率转码会把传感器噪声整个抹掉**——抖音/B站二次上传、1~2MB/s 的片，实拍也会出现「平坦区干净」。**看到平坦区干净，不能因此判非实拍**，必须回到第一优先去确认边缘和色阶。

判断规则（**判非实拍需要至少 2 条同向，单条不够**）：
- 边缘 1px 硬跳变 **且** 全画面锐度一致 **且** 色数极少 → 不是实拍，是渲染/插画/图文卡
- 画面里出现「整块纯色 + 文字」的版式 → graphic_card（**这条可单独定案**，版式本身就是证据）
- 像素格子对齐、边缘呈阶梯状 → 像素风插画，不是 3d_render
- **以下情况即使平坦区干净，也要判 live_action**（别被转码骗了）：
  - 边缘有 1.5px 以上光学渐变、**有景深层次**（前景锐、背景虚，模糊程度随距离变化）、有运动模糊 → 实拍
  - 有真实人物/手/道具的自然运动、光照有渐变与衰减、有高光溢出 → 实拍
  - 画面有颗粒感但**颗粒是逐帧变化的** → 实拍（转码后会变弱但通常还在）
- 加了纸纹/胶片颗粒的画面**不要**因为「有噪点」就判实拍——要看噪点是逐帧变化的（传感器）还是静止的（后期贴的纹理）

**五类怎么分（容易混的三组）**：
- `3d_render`：三维建模渲染出来的画面（有立体光影、有透视景深、有材质反射），**包括三渲二/卡通渲染动画**。
- `2d_illustration`：**平面画出来的**——手绘、像素画、纸纹/水彩/版画风、矢量插画、莎草纸质感。判据是**边缘阶梯状硬跳变 + 色块平涂 + 像素格对齐**，没有三维立体光影。**像素风动画、手绘插画一律归这里，不要塞 3d_render 或 graphic_card**。
- `graphic_card`：**版式化信息图**——整块纯色/简单背景 + 大字标题 + 列表条目 + 数据条，主体是「文字 + 版式」而不是「画面」。有真实画面内容的不算。

另外判 `sub`（只对 method=live_action 有意义，其余填「不适用」）：
- **口播机位**：画面主体是正对镜头讲述的人（主讲人/主持人/出镜博主），背景被弱化、构图以人为主
- **实拍素材**：真实拍摄的空镜/场景/产品/展会/街景/操作特写，**没有人对镜头讲述**
- **录屏**：手机或电脑屏幕界面本身（聊天记录、网页、App、数据后台）
口播片里插的空镜素材是最容易漏的一类，看到没有主讲人的实拍画面一律记「实拍素材」。

**出答案前逐条自查（这一条会直接判你对不对）**：你给的 `structural_clue` 必须能支撑你的 `method`，**不能自相矛盾**：
- clue 里写的是「光学虚化自然 / 景深合理 / 透视统一 / 运动符合真实物理 / 岩层纹理自然 / 反光真实」→ **method 只能是 live_action**，写别的就是错。
- clue 里写的是「边缘 1px 硬跳变 / 色数极少 / 全画面锐度一致 / 纯色块 + 文字版式 / 像素格对齐」→ 才能给 3d_render / graphic_card / 2d_illustration。
- clue 里只有「跨帧人物变了」而没有具体的结构缺陷（多余手指、断裂、穿透、透视崩坏）→ **证据不足，给 live_action + confidence=low**，不要给 ai_generated。

严格 JSON，不要其他文字：
{{"shots":[{{"at":秒,"method":"live_action/ai_generated/3d_render/graphic_card/2d_illustration/screen_recording","sub":"口播机位/实拍素材/录屏/不适用","confidence":"high/medium/low","structural_clue":"结构层最关键的一条证据","text_readable":"可读/乱码/无文字"}}],
"overall":"全片主要制作方式，混合填 mixed","mixed":true/false}}"""}]
    for im in imgs:
        content.append({"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{im['b64']}"}})
    body = _j.dumps({"model": VLM_MODEL,
                     "messages": [{"role": "user", "content": content}],
                     "max_tokens": 2500, "temperature": 0.1}).encode()
    req = urllib.request.Request("https://ark.cn-beijing.volces.com/api/v3/chat/completions",
                                 data=body, headers={"Authorization": f"Bearer {ark_key}",
                                                     "Content-Type": "application/json"})
    _resp = _j.loads(urllib.request.urlopen(req, timeout=600).read())
    _log_vlm_usage("probe_method", _resp.get("usage"))   # T-26 计费补丁：原始 token 用量
    txt = _resp["choices"][0]["message"]["content"]
    m = re.search(r'\{[\s\S]+\}', txt)
    if not m:
        return []
    return _j.loads(m.group(0)).get("shots", [])


# ── v2.3（统筹 2026-11-14 13:51 拍板）：live_action 内再分口播机位 / 实拍素材 ──
# 为什么必须分：「纯口播」和「口播+素材混剪」是两种生意，统计里永远同一个数等于这条统计白做。
# 为什么在 VLM 同一次调用里要：多问一个字段几乎不增加成本（同一次请求的输出多几十 token），
# 另开一次采样要再花一次全量费用。旧 12 张不回头重拆，sub_type 自本版起新卡生效。
_SUB_ALIAS = (
    ("口播机位", ("口播", "对镜头", "讲述", "主讲", "主持人", "出镜", "talking", "presenter")),
    ("实拍素材", ("素材", "空镜", "场景", "街景", "产品", "展会", "特写", "b-roll", "broll", "b_roll")),
    ("录屏", ("录屏", "屏幕", "截图", "界面", "网页", "app", "ui", "screen")),
)
_SUB_NA = ("不适用", "none", "null", "n/a", "na")


def _norm_sub(raw, method):
    """把 VLM 的 sub 归一化到 口播机位/实拍素材/录屏/不适用/未细分 五态。

    归一化在前、校验在后（统筹口径）：模型常给「口播」「出镜讲述」「无人空镜」这类变体，
    直接判越界会把正确答案打掉；只挡真的判不出来的（→ 未细分，记证据缺口）。
    """
    if method == "screen_recording":
        return "录屏"
    if method in ("ai_generated", "3d_render", "graphic_card", "2d_illustration", "pixel_art"):
        return "不适用"
    s = str(raw or "").strip().lower()
    if not s or s in _SUB_NA:
        return "未细分"
    for canon, _ in _SUB_ALIAS:
        if s == canon:
            return canon
    for canon, al in _SUB_ALIAS:
        if any(a in s for a in al):
            return canon
    return "未细分"


def step6c_method(file, dur):
    """判制作方式：均匀 8 点采样 + 混合时二分补点 → 输出时间段。

    2026-11-13 为什么不用数值指标：
    sharp_cv / chroma_ratio / hf_time_ratio 全部失效，抖音压缩把高频抹平了。
    唯一稳定有效的是「局部放大 + 视觉模型看肌理」：实拍能看到毛孔、胡茬、发丝毛鳞片、
    传感器颗粒；AI 生成是涂抹感、纹理无规律重复、结构歪斜。

    2026-11-13 为什么从 3 点加到 8 点：
    3 点抽 25/55/80% 会整段跳过插播素材——C 片 138.7s 插了评论区截图，
    3 点正好跳过去没抓到。8 点（11/22/.../89%）抓到了。
    实测 8 点：10619 输入 + 2513 输出 ≈ 0.074 元/次。

    为什么不再按镜抽：
    试过用直方图+灰度差聚类合并视觉段，合不动——口播片 60 镜里连最相似的 10%
    相邻镜灰度差都有 20（换机位/换景），corr 中位数 0.895 但 mean 中位数 60。
    60 镜就是 60 个视觉段，逐镜抽要 60 张 ≈ 0.55 元 / 5 分钟，性价比不值。
    """
    print("[6c] 制作方式判定（8点采样 + 混合二分补点）...")
    if not SECRET_PATH.exists():
        print("  没找到API key，跳过"); return {"method_skipped": "no_api_key"}
    try:
        import json as _j
        ark_key = _j.loads(SECRET_PATH.read_text())["ark_api_key"]
        # 2026-11-14：8 点 → 12 点。实测 8 点在 35s 片上不够密，同一条片两次跑出
        # ai_generated / live_action 两个结果（尕小花儿那条标题明写 OiiOii AI 生成）。
        # 12 点把采样间隔从 11.1% 压到 7.7%，跨帧一致性才有足够的对照样本。
        base_ats = [round(dur * i / 13, 1) for i in range(1, 13)]
        shots = _vlm_probe_method(file, base_ats, dur, ark_key)
        if not shots:
            return {"method_skipped": "vlm_empty"}

        # 混合时二分补点：相邻两帧类型不同 → 补中点，最多补 6 个（成本上限 2 次调用）
        methods = [s.get("method") for s in shots]
        mixed = len(set(methods)) > 1
        if mixed:
            extra = []
            for i in range(len(shots) - 1):
                if shots[i].get("method") != shots[i + 1].get("method"):
                    extra.append(round((shots[i]["at"] + shots[i + 1]["at"]) / 2, 1))
            extra = sorted(set(extra))[:6]
            if extra:
                shots += _vlm_probe_method(file, extra, dur, ark_key)
                shots.sort(key=lambda x: x.get("at", 0))
                methods = [s.get("method") for s in shots]

        # 纹理复核（2026-11-15 加，P0/bug2）：VLM 判 live_action 但机器量说不是实拍的，改掉。
        # 位置很关键：必须在下面 counts/overall/segs 重算**之前**，否则改判只改了 shots，
        # overall_method / method_counts / segments 还是旧的（「改了但没生效」的经典形态）。
        _tex_changed = []
        try:
            _tex_changed = _texture_veto(shots, file)
            if _tex_changed:
                print(f"  纹理复核改判 {len(_tex_changed)} 处："
                      + "、".join(f"{c['at']}s→{c['to']}" for c in _tex_changed))
                methods = [s.get("method") for s in shots]
        except Exception as _tex_err:
            # 规格书只要求「文件不在时跳过」，但机器量这一步自己也可能崩（cv2 打不开、
            # 帧形状异常）。复核是加固层，不能因为它把整条 method 分析废掉——
            # 与 six_grid.py 同一原则：辅助步骤可失败、可重跑、不能连带主链。
            # 注意：改判是逐镜就地改 s["method"] 的，抛错时已改的那几镜不回滚，
            # 所以 texture_veto 里能看到实际改了几处（异常时截断到抛出点为止）。
            print(f"  纹理复核跳过（不影响主流程）: {_tex_err}")

        # 相邻同类合并成时间段，边界取两个采样点的中点
        # v2.3：合并键从 method 改成 (method, sub_type)——口播片里插的空镜素材必须单独成段，
        # 否则「口播 100%」会把素材段吞掉（#11 温义飞展会实勘就是这么被吞的）。
        for s in shots:
            s["sub"] = _norm_sub(s.get("sub"), s.get("method"))
        segs = []
        for i, s in enumerate(shots):
            mt = s.get("method", "unknown")
            sb = s.get("sub") or "不适用"
            lo = 0.0 if i == 0 else (shots[i - 1]["at"] + s["at"]) / 2
            hi = dur if i == len(shots) - 1 else (s["at"] + shots[i + 1]["at"]) / 2
            if segs and segs[-1]["method"] == mt and segs[-1]["sub_type"] == sb:
                segs[-1]["t1"] = round(hi, 1)
                segs[-1]["n"] += 1
            else:
                segs.append({"t0": round(lo, 1), "t1": round(hi, 1), "method": mt,
                             "sub_type": sb, "n": 1})

        counts = {}
        for s in shots:
            counts[s.get("method")] = counts.get(s.get("method"), 0) + 1
        overall = max(counts, key=counts.get) if counts else "unknown"

        # sub_type 按时长聚合（配方选型看的是时长占比，不是采样点个数）
        _sub_sec = {}
        for g in segs:
            k = g["sub_type"]
            _sub_sec[k] = _sub_sec.get(k, 0.0) + max(0.0, float(g["t1"]) - float(g["t0"]))
        _tot = sum(_sub_sec.values()) or 1.0
        sub_counts = {k: {"sec": round(v, 1), "pct": f"{v / _tot * 100:.0f}%"}
                      for k, v in sorted(_sub_sec.items(), key=lambda x: -x[1])}
        _live = sum(v for k, v in _sub_sec.items() if k in ("口播机位", "实拍素材", "未细分"))
        _unsplit = _sub_sec.get("未细分", 0.0)
        return {"shots": shots, "segments": segs,
                # 纹理复核改判明细（2026-11-15 P0/bug2）：每项 {at, from, to, why, m}。
                # 空列表 = 跑了但没改判（不是「没跑」）；没跑会打印「纹理复核跳过：texture_check.py 不在」。
                "texture_veto": _tex_changed,
                "overall_method": overall if not mixed else "mixed",
                "production_method": overall if not mixed else "mixed",
                "method_counts": counts, "mixed": mixed,
                # v2.3：method 全同但 sub 不同也算混合（口播片插空镜就是这种），
                # 否则 #11 那类片会显示「口播 100%」把素材段藏起来。
                "mix_note": "；".join(f"{g['t0']}-{g['t1']}s {g['method']}"
                                      + (f"/{g['sub_type']}" if g["sub_type"] != "不适用" else "")
                                      for g in segs)
                            if (mixed or len({g["sub_type"] for g in segs
                                             if g["sub_type"] != "不适用"}) > 1) else "",
                "sub_type_version": "v2.3",
                "sub_type_counts": sub_counts,
                "live_action_split": (f"口播机位 {(_sub_sec.get('口播机位', 0) / _live * 100):.0f}% / "
                                      f"实拍素材 {(_sub_sec.get('实拍素材', 0) / _live * 100):.0f}%"
                                      + (f" / 未细分 {_unsplit:.1f}s" if _unsplit else ""))
                                     if _live > 0 else "",
                "probes": len(shots)}
    except Exception as e:
        print(f"  制作方式判定失败: {e}")
        return {"method_skipped": str(e)[:200]}



def _visual_grid(file, dur, production, out_dir, vid_id):
    """视觉六格（规格 P1 第 3 项）：六帧拼一张图，人和 VLM 一次看完整条片的画面节奏。

    为什么在 sub_type 判定**之后**跑（统筹 2026-11-15 14:10 定）：
    口播片整片是人在说话，六格看来看去同一张脸、没信息量。要不要跑取决于 step6c 的
    sub_type 结果，不是命令行参数——所以这里读 production["sub_type_counts"]，不读 argv。

    输出挂在 production 下、与 sub_type 平级，字段名按统筹定：
      {img, layout:'3x2'|'2x3', frames:[{idx, atSec}], skipped, reason?}

    失败一律 skipped + reason，不抛：六格是辅助证据，不能连带整条拆片主链
    （同 _texture_veto 的规矩）。
    """
    try:
        from six_grid import build as _six_build
    except Exception as e:
        return {"skipped": True, "reason": "six_grid 不可用：%s" % str(e)[:120]}

    sc = (production or {}).get("sub_type_counts") or {}
    talk = float((sc.get("口播机位") or {}).get("sec") or 0)
    total = sum(float((v or {}).get("sec") or 0) for v in sc.values())
    if not total:
        # 没拿到 sub_type（无 key / 片太长 / VLM 空）：不猜「应该没口播」，直接不跑并记原因
        return {"skipped": True,
                "reason": "没有 sub_type 结果（%s），判不了是不是口播，按规格不跑"
                          % ((production or {}).get("method_skipped") or "未产出")}
    pct = talk / total
    if pct >= 0.5:
        return {"skipped": True, "reason": "口播机位占 %.0f%%，按规格跳过视觉六格" % (pct * 100)}

    out_png = os.path.join(out_dir, "%s_sixgrid.png" % vid_id)
    try:
        info = _six_build(file, out_png)
    except Exception as e:
        return {"skipped": True, "reason": "拼图失败：%s" % str(e)[:120]}
    rr, cc = info["grid"]
    return {"img": out_png,
            "layout": "%dx%d" % (rr, cc),          # 行 x 列：横屏 2x3 / 竖屏 3x2
            "frames": [{"idx": f["no"], "atSec": f["at"]} for f in info["frames"]],
            "skipped": False,
            "dur": info["dur"], "size": info["size"], "note": info["note"]}



def _attach_visual_six(dna, dna_path):
    """视觉六格（规格改动 3，2026-11-15）：无口播片的视觉层归因。

    构图 / 光 / 色 / 材质 / 转场 / 文字版式，每格「逐段观测（带时间戳）+ 可复用 + 证据 + 置信度」。

    三处与规格书示例不同，都是实测改的：
    1. 示例写 `_vs_one(file, nframes=6)` —— 传视频路径。实测 one() 吃的是 **dna 路径**
       （它要读 cuts/scenes/color 做 auto_fill 客观量），传视频会 json 解析失败。
       所以这一步必须放在 dna 落盘之后。
    2. 示例的闸是 `if not (asr or {}).get("text")`。这里改成按「去掉标点后的字数 >= 15」
       判——ASR 会给纯音乐片回一段元描述（NOVOICE 那种），有 text 不等于有口播。
    3. 示例用 `out["visual_six"]`；这里挂在 dna["visual_six"]，跟 visualGrid（六帧拼图）分开：
       visualGrid 是「一张图给人看画面节奏」，visual_six 是「六格结构化结论」，两件事。

    失败一律 skipped + reason，不抛：六格是补证据，不能连带整条拆片主链。
    """
    # 2026-11-16 修（Nas值守实测）：只读 text.transcript 会漏——存量卡 text 块只有
    # {asr_status, asr_gate_recheck}，转写在顶层。两处都读，顶层兜底。
    txt = ((dna.get("text") or {}).get("transcript") or dna.get("transcript") or "")
    if len(re.sub(r"[\s，。！？、,.!?]", "", txt)) >= 15:
        return {"skipped": True, "reason": "有口播（转写 %d 字），文案层已经够用" % len(txt)}
    try:
        from visual_six import one as _vs_one
    except ImportError:
        return {"skipped": True, "reason": "visual_six.py 不在 tools/ 下"}
    except Exception as e:
        return {"skipped": True, "reason": "visual_six 导入失败：%s" % str(e)[:120]}
    try:
        p, err = _vs_one(str(dna_path), nframes=6, out_dir=str(DNA_DIR / "visual_six"))
    except Exception as e:
        return {"skipped": True, "reason": "六格异常：%s" % str(e)[:120]}
    if not p:
        return {"skipped": True, "reason": "六格没出结果：%s" % (err or "未知")}
    try:
        rec = json.loads(Path(p).read_text(encoding="utf-8"))
    except Exception:
        return {"skipped": True, "reason": "六格结果读不回来：%s" % p}
    return {"skipped": False, "json": str(p), "model": rec.get("模型"),
            "一句话": rec.get("视觉一句话"),
            "grids": {k: rec.get(k) for k in ("构图", "光", "色", "材质", "转场", "文字版式")},
            "客观量": rec.get("客观量"), "采样帧": rec.get("采样帧")}


# ─────────────── Step 7: VLM+LLM高层理解 ───────────────
def step7_vlm(meta, asr, key_frames, tag, note):
    print("[7/7] 高层语义理解(VLM+LLM)...")
    if not SECRET_PATH.exists():
        print("  没找到API key，跳过VLM"); return {"skipped": "no_api_key"}
    try:
        import base64, urllib.request
        secrets = json.loads(SECRET_PATH.read_text())
        ark_key = secrets["ark_api_key"]
        # 抽6个代表帧送VLM（2026-11-12 从3帧加到6帧：3帧看不出包装体系，版式/装饰件会漏）
        import cv2
        frames_to_send = []
        if key_frames:
            n = len(key_frames)
            if n >= 6:
                picks = sorted({round(i*(n-1)/5) for i in range(6)})
            elif n >= 3:
                picks = sorted({0, n//2, n-1})
            else:
                picks = list(range(n))
            for pi in picks:
                kf = key_frames[pi]
                fp = FRAMES_DIR / kf["frame_file"]
                if fp.exists():
                    b64 = base64.b64encode(fp.read_bytes()).decode()
                    frames_to_send.append({"at": kf["at"], "b64": b64})
        content = []
        _wl_txt = moves_whitelist_prompt_text()
        content.append({"type":"text","text": f"""分析这段短视频的视觉风格和内容。
视频基本信息：时长{meta['duration_sec']}秒，{meta['orientation']}，{meta.get('aspect','')}，平均镜长{meta.get('avg_shot_sec',0)}秒。
ASR文本（前300字）：{asr.get('text','')[:300]}
用户标签：{tag or '未标'}
用户备注：{note or '无'}

{_wl_txt}

请以严格JSON输出，不要其他文字：
{{
  "arc_guess": "problem_solution_reveal/fast_info_feed/story_tension/product_showcase/talking_head 选一个",
  "look_guess": "科技蓝/大字报/暖色生活/暗调高级/清新明快/其他描述",
  "moves_detected": ["识别出的套路名——优先用上面 moves 白名单里的原词；名单里没有的才用自己的话描述"],
  "hook_type": "反常识/数字冲击/警告/提问/直接展示/其他",
  "cta_type": "关注/收藏转发/点赞/购买/无CTA",
  "card_style": "卡片形状和风格描述（圆角/直角/透明/毛玻璃/大字横幅/小字幕条等）",
  "typography": "字体风格（粗黑/细黑/圆体/手写/宋体等）、字号大/中/小",
  "color_palette": ["主色1","辅色2","强调色"],
  "emotion": "整体情绪(紧张/轻松/专业/震撼/搞笑/温暖)",
  "rhythm_feel": "节奏(极快/快/中/慢)",
  "strengths": ["好的地方1-3条"],
  "weaknesses": ["不好的地方0-3条"],
  "aesthetic_kernel": "这套包装的审美内核（如广电HUD/监控台/金融终端/杂志排版/手账等），一句话",
  "layout_types": [{{"name":"版式名","desc":"这个版式长什么样、什么时候用","seen_at":"第几秒"}}],
  "hud_elements": ["画面上的固定装饰元素（四角框线/时间码/REC指示/章节进度条/角标/水印等），逐个列出"],
  "reusable_recipes": [{{"name":"配方名","what":"做什么","how":"怎么做（具体到位置/字号/颜色/时长）","when":"什么时候用"}}],
  "new_move_candidates": [{{"name":"新套路名","desc":"一句话描述","for_type":"hook/stat/bigword/cta"}}]
}}"""})
        for f in frames_to_send[:6]:   # 2026-11-12 修：原来切片 [:3] 把 picks 的 6 帧又砍回 3 帧
            content.append({"type":"image_url","image_url":{"url":f"data:image/jpeg;base64,{f['b64']}"}})
        body = json.dumps({
            "model": VLM_MODEL,  # 豆包视觉（可用环境变量 VLM_MODEL 覆盖）
            "messages": [{"role":"user","content":content}],
            "max_tokens": 3000, "temperature": 0.3
        }).encode()
        req = urllib.request.Request(
            "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
            data=body, headers={"Authorization":f"Bearer {ark_key}","Content-Type":"application/json"})
        resp = urllib.request.urlopen(req, timeout=600)   # 2026-11-12 修：6帧+3000tokens 输出，120s 会超时
        data = json.loads(resp.read())
        _log_vlm_usage("semantic", data.get("usage"))   # T-26 计费补丁：原始 token 用量
        txt = data["choices"][0]["message"]["content"]
        # 抠JSON
        m = re.search(r'\{[\s\S]+\}', txt)
        if m: return json.loads(m.group(0))
        return {"raw": txt[:500]}
    except Exception as e:
        print(f"  VLM失败: {e}"); import traceback; traceback.print_exc()
        return {"error": str(e)[:300]}

# ─────────────── 主流程 ───────────────
def analyze(src, tag=None, note=None, keep=False, origin_line=None, origin_basis=None):
    t0 = time.time()
    file, src_note = download(src)
    file = stage_local(file)
    print(f"文件: {file} ({Path(file).stat().st_size//1024//1024}MB)")
    # R8 来源线证据（v1.3，统筹批413 拍板）：值 + 依据一起落卡，缺依据的值不算数。
    # ★不传参时**不写 origin_line 字段**（而非写 unknown）：门禁 check_origin_line 只对
    #   「缺字段」判 ERR、对「unknown 且有 basis」判 PASS——若按原议写 unknown+basis「待回填」，
    #   门禁会变绿，等于用一句占位话把红变绿，与「红着比绿着撒谎好」相反。
    #   故本实现取「宁缺不假」：不写 → R8 报「缺失」ERR，逼拆片人补 --origin-line。
    if origin_line in ("single_window", "collab", "unknown"):
        _ol = origin_line
        _ol_basis = (origin_basis or "").strip()
        if not _ol_basis:  # 双保险：绕过 CLI 直接调 analyze() 时也不许裸值落卡
            print("  ⚠ --origin-line 无 --origin-basis：本卡不写 R8 来源线，门禁将判「缺失」ERR")
            _ol = None
            _ol_evidence = None
        _ol_evidence = {
            "basis": _ol_basis,
            # 批目录：本地路径取所在目录（拆片人常按 /tmp/batchN 分批发）；URL 输入记 host，便于回溯派单批次
            "batch": (str(Path(src).parent) if not str(src).startswith("http")
                      else "url:" + (str(src).split("/")[2] if "//" in str(src) else str(src))),
            "analyzed_at": time.strftime("%Y-%m-%d %H:%M:%S"),
            "filled_by": "analyze.py v1.3.2",
        }
    else:
        _ol = None
        _ol_evidence = None
        print("  ⚠ 未传 --origin-line：本卡不写 R8 来源线，门禁将判「缺失」ERR（拆完必须补）")
    try:
        meta = step1_probe(file)
        dur = meta["duration_sec"]
        scenes = step2_scenes(file, dur)
        meta.update({"avg_shot_sec": scenes.get("avg_shot_sec"),
                     "scene_count": scenes.get("scene_count"),
                     "cut_density_per10s": scenes.get("cut_density_per10s")})
        color = step3_color(file)
        # DNA id 提前算（T-141：BGM 摘录文件名要用它；只依赖 src+time，提前无副作用）
        vid_id = hashlib.md5(f"{src}{time.time()}".encode()).hexdigest()[:10]
        audio = step4_audio(file, dur)
        # ★T-141 甲案：配乐维度采集。失败只记 skipped，绝不废卡。
        try:
            audio["bgm"] = step4b_bgm(file, dur, vid_id)
        except Exception as _bgm_err:
            audio["bgm"] = {"skipped": True, "reason": "BGM 采集异常: %s" % str(_bgm_err)[:100]}
        asr = step5_asr(file)
        pixels = step6_pixels(file, scenes)
        production = step6b_motion(file, dur)
        production.update(step6c_method(file, dur) if dur < 900 else {"method_skipped": "too_long"})
        # DNA id 已在 step3 之后算好（T-141 提前），此处不再重算
        # 视觉六格（2026-11-15 P1 第 3 项）：必须在 step6c 之后——闸读的是 sub_type 结果。
        # 整个包在 try 里：辅助证据失败不许把整条卡废掉。
        try:
            production["visualGrid"] = _visual_grid(file, dur, production,
                                                    str(DNA_DIR / "visual_six"), vid_id)
        except Exception as _vg_err:
            production["visualGrid"] = {"skipped": True,
                                        "reason": "六格异常：%s" % str(_vg_err)[:120]}
        # VLM只在有API key且视频不太长时跑
        vlm = step7_vlm(meta, asr, pixels["key_frames"], tag, note) if dur < 900 else {"skipped":"too_long"}
        # DNA总装
        # ★v1.3.2（2026-11-20 09:4x）：evidence.analyzed_at 与顶层 analyzed_at 对齐。
        #   原先 evidence 的时间取在解析参数后（分析开始前），顶层取在总装时，同一张卡出现两个
        #   相差整段分析时长的时间戳（实测 09:38:36 vs 09:42:17），人眼回溯会误判「谁写了这条」。
        _ts = time.strftime("%Y-%m-%d %H:%M:%S")
        if _ol:
            _ol_evidence["analyzed_at"] = _ts
        dna = {
            "id": vid_id,
            "source": src,
            "source_note": src_note,
            "analyzed_at": _ts,
            # R8 来源线（v1.3，统筹批413）：位置紧跟 analyzed_at——R8 判「analyzed_at >= 11-17 必须有值」，
            # 两键相邻，人眼复核与脚本 grep 都不用翻文件。未传参时不写这两键（见 analyze() 开头注释）。
            **({"origin_line": _ol, "origin_line_evidence": _ol_evidence} if _ol else {}),
            "duration_sec": dur,
            "user_tag": tag,
            "user_note": note,
            "meta": meta,
            "scenes": scenes,
            "color": color,
            "audio": audio,
            "text": {"transcript": asr.get("text",""), "words": asr.get("words",[])[:200],
                     "sentences": asr.get("sentences",[]), "chars_per_sec": asr.get("chars_per_sec"),
                     # ★批 349 修（11-19 14:1x）：voice_ratio 一直算出来了却**没落进 DNA**。
                     #   step5_asr 的返回 dict 里有 voice_ratio / has_audio / voice_ratio_algo 三键，
                     #   但这里只挑了 transcript/words/sentences/chars_per_sec/asr_*，三键被**静默丢弃**
                     #   → 全库 DNA 无 voice_ratio（「存量全缺」的根因之一：另一部分是 DNA 早于
                     #   11-16 字段新增，那批只能重拆或重算）。补上，三条一起落。
                     #   注意：voice_ratio 的语义是**真·人声占比**（Silero VAD），跟 audio.speech_ratio
                     #   （silencedetect -30dB 的有声占比）不是一回事，两者并存不覆盖。
                     "voice_ratio": asr.get("voice_ratio"),
                     "has_audio": asr.get("has_audio"),
                     "voice_ratio_algo": asr.get("voice_ratio_algo"),
                     # 2026-11-16 落卡：ASR 闸的判定必须跟着卡走，否则下游分不清
                     # 「真无口播 / 跑失败 / 幻觉被过滤」三种空 transcript，门禁也只能靠字符串猜。
                     **(asr.get("asr_gate") or {"asr_status": asr.get("status") or "unknown"})},
            "visual": {"key_frames": [{k:v for k,v in kf.items() if k!='frame_file'} for kf in pixels["key_frames"]]},
            "production": production,   # 2026-11-12 新增：动效强度 + 成本档
            "semantic": vlm,
            "matched_moves": vlm.get("moves_detected",[]) if isinstance(vlm,dict) else [],
            "new_move_candidates": vlm.get("new_move_candidates",[]) if isinstance(vlm,dict) else [],
            "cost_est_yuan": 0.16,  # 大致
            "analysis_sec": round(time.time()-t0,1),
        }
        out_path = DNA_DIR / f"{vid_id}.json"
        DNA_DIR.mkdir(parents=True, exist_ok=True)   # 2026-11-12 修：目录不在时 write_text 直接 FileNotFoundError
        out_path.write_text(json.dumps(dna, ensure_ascii=False, indent=2))
        # 视觉六格（规格改动 3）：dna 落盘之后才能跑——one() 读的是 dna 文件本身。
        # 结果写回 dna 再存一次，失败只记 skipped，不影响主链。
        try:
            _vs = _attach_visual_six(dna, out_path)
            if _vs:
                dna["visual_six"] = _vs
                out_path.write_text(json.dumps(dna, ensure_ascii=False, indent=2))
                print("  视觉六格 OK" if not _vs.get("skipped") else "  视觉六格跳过: %s" % _vs.get("reason"))
        except Exception as _vs_err:
            print("  视觉六格异常（不影响主链）: %s" % str(_vs_err)[:120])
        print(f"\n{'='*50}")
        print(f"✅ DNA报告: {out_path}")
        print(f"⏱  耗时: {dna['analysis_sec']}s")
        return dna
    finally:
        if not keep:
            # 清临时下载文件
            if src != file and Path(file).exists() and str(file).startswith(str(TMP_DIR)):
                try: Path(file).unlink()
                except: pass

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src", help="URL或本地文件路径")
    ap.add_argument("--tag", choices=["好","烂","一般"], help="人工标签")
    ap.add_argument("--note", help="备注")
    ap.add_argument("--keep", action="store_true", help="保留下载的原视频")
    # R8 来源线（v1.3，统筹批413 拍板）：值域三选一；不传则不写该字段，让 R8 判「缺失」报红（v1.3.1 修正注释）
    ap.add_argument("--origin-line", dest="origin_line",
                    choices=["single_window", "collab", "unknown"],
                    help="R8 来源线：统筹派单+共享工具链+门禁双库=collab；单人单窗独立产出=single_window")
    ap.add_argument("--origin-basis", dest="origin_basis",
                    help="来源线依据（派单来源/批次目录/是否单窗），写进 origin_line_evidence.basis")
    args = ap.parse_args()
    # ★v1.3.1（2026-11-20 02:1x 拆片一线补）：值必须带依据，缺依据当场拒跑，不写占位话。
    #   理由：check_origin_line 对「值合法 + basis 非空」判 PASS——若允许 analyze 自己写一句
    #   「未给 --origin-basis（依据待补）」占位，门禁会绿，等于用占位话把红变绿（与批413 ③ 同一类洞）。
    if args.origin_line and not (args.origin_basis or "").strip():
        ap.error("--origin-line 必须配 --origin-basis（写清派单来源/批次目录/是否单窗）；"
                 "只给值不给依据会被门禁当合法值放绿")
    dna = analyze(args.src, tag=args.tag, note=args.note, keep=args.keep,
                  origin_line=args.origin_line, origin_basis=args.origin_basis)
    # 终端摘要
    print(f"\n📊 摘要:")
    print(f"  时长: {dna['duration_sec']}s | {dna['meta']['orientation']} | 镜长: {dna['meta'].get('avg_shot_sec')}s | {dna['meta'].get('scene_count')}镜")
    if dna['audio'].get('bpm'):
        print(f"  BPM: {dna['audio']['bpm']} | 响度: {dna['audio'].get('integrated_lufs')} LUFS")
    print(f"  文字: {len(dna['text']['transcript'])}字 | 语速: {dna['text'].get('chars_per_sec')}字/s")
    s = dna.get('semantic',{})
    if isinstance(s,dict) and s.get('arc_guess'):
        print(f"  AI判断: {s.get('look_guess')} | Arc={s.get('arc_guess')} | Hook={s.get('hook_type')}")
        if s.get('moves_detected'): print(f"  识别套路: {', '.join(s['moves_detected'])}")
        if s.get('new_move_candidates'):
            for nm in s['new_move_candidates']:
                print(f"  🆕新套路候选: {nm.get('name','')} - {nm.get('desc','')}")
    # v1.7 批次8-8：本地写完提示同步进线上配方库（硬闸门：库产物必须接线到线上）
    print(f"""
🔔 已存入本地配方库: {DNA_DIR}/ 和 ai-director-config/
   线上配方库（/templates 配方页）要看到它，需要同步发版：
   - 发版前 render_probe/scripts/sync_config.sh 会自动全量同步（含 dna/）
   - 现在就想同步：让主 Agent 跑 sync_config.sh 并发版，或下次发版自动带上""")

if __name__ == "__main__":
    main()
