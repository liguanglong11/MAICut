# 05 — CUA 重试 / HF 登录 / 豆包 Seedance 成功：补充记录

日期：2026-12-21 02:22–02:49（Asia/Shanghai）。触发：Human 指出 CUA 之前多次成功、是内置操作电脑插件；随后 Human 登录 HF，并提示「电脑里还有豆包等 AI 工具可以使用」。
**本文件纠正 01–04 中的状态表述**：之前“CUA 完成数=0”只适用于当时（Safari 访问审批超时）。后面重试后，CUA **工作正常**并完成了实际工作。

## 1. CUA 状态纠正

- 重试 `cua.getApp('com.apple.Safari')` 成功；`cua.getCapabilities()`: accessibility/screenRecording=true, sessionLocked=false。
- CUA 在 Safari 中新建窗口（`cmd+N`）、导航、上传源视频/style 图、填 prompt、点击 Restyle 均完成。Safari 后台时窗口缩成约137×144；需 `app.activate()` 切前台才恢复到1264×799。每次 tool 返回后 app 可能失焦，因此每回合需重新激活。
- CUA 还成功访问 **Doubao.app**（`com.bot.pc.doubao`，`/Applications/Doubao.app`）；`cua.findApps('豆包')` 为空是因为它是英文名 "Doubao"；`cua.findApps(null)` 找到。Human 批准后 `getApp` 成功、activate 后窗口600×799。
- 更正：CUA 不是不可用；此前只是审批超时。本轮后半段所有网页/App 操作都是 **CUA 实际执行**（不是 Playwright）。

## 2. Safari · HF Restyle（Human 登录后）

- Human 在 Safari 登录 HF（欢迎页出现头像）。回到 HF Space 后 **Guest quota 弹窗消失**。
- CUA 重传 3D 97帧视频 + LUMA hero style image + photoreal prompt；点击 Restyle。
- 页面显示 **“Successfully acquired a GPU”**、`ZeroGPU init` 80–98% → 随后红色 **“错误”**。
- 重复试：默认 768×448/97帧/8步 → 错误；Console 改成 512×288/49帧/4步 → 也无新输出。
- 用 Safari Web Inspector + iframe Console 查错误：DOM 只有 `<span class="error">错误</span>`，无 title/aria；检查 body HTML 中 Traceback/ValueError/RuntimeError/CUDA/out of memory/quota/Exception 全部 false；Console 无异常、Network 未进一步取。**没有得到可用输出**。
- 结论：HF 登录消除了 Guest quota，但 Restyle 推理在取得 GPU 后报错；**3D→AI 视频（restyle）仍未成功**，无法评估该路线质量。

## 3. Doubao App · Seedance 2.0 Mini（CUA 实际成功）

- 入口：Doubao.app → **AI 创作 → 视频**（模型 `Seedance 2.0 Mini`），上传同一 `luma_ref_h_folded.jpg`。
- 输入 prompt（中文，一次干净 copy，后经“视频生成参数确认”二次确认）：
  「以这张图的折叠台灯为唯一产品：让灯体四段折叠臂展开，鼠尾草绿灯罩升起，暖光点亮。保持完全相同的四段臂、黄铜铰链、奶油白底座、灯罩形状与深色桌面；真实商业产品摄影，柔和自然的光与反射，镜头轻微推进。不要改变结构，不要文字，不要人物。」
- 模型/参数：**Seedance 2.0 Mini，10s，16:9，720p**（用户消息自动带 `10s,720p`；App 的“视频生成参数确认”列出模型/时长/比例/创作方向/保持要求）。
- 时间：02:40 提交 → 02:43 已开始生成 → 02:47 “已完成工作”。“已开始…10 秒、16:9、720p…生成完成后会直接把成片交付”。
- 结果：点击视频缩略图 → 编辑/预览页（1280×720，00:10）→ 点击 **“下载视频”** → “下载完成” → 文件 `/Users/wang/Downloads/折叠台灯展开点亮.mp4`。
- 已移动并归档为：`evidence/outputs/doubao_seedance20_mini_unfold.mp4`；交付副本 **`deliverables/clips/03_direct_ai_Doubao_Seedance20Mini_unfold.mp4`**。
- ffprobe：**1280×720，24fps，241帧，10.08s，H.264 yuv420p + AAC，661,084B**；`deliverables/contact_doubao_seedance20mini.jpg`（1fps contact sheet），`..._frame6.jpg` 全帧。
- 观察（自评）：10s 展开→停留；光/材质/景深比 LTX2.5 更接近商业摄影，但**产品结构仍未保住**：四段折叠臂变 V 形双支杆/斜撑，铰链/关节位置不同，灯罩内侧变**棕底白色点阵**并出现疑似 logo，暖光内罩未保持。是 **B2 Direct AI**（CUA）——比 B1 LTX2.5 好，但仍不是 LUMA；不算通过。
- 额度：未看到付款/购买提示，未付费；可能计入用户豆包 App 的免费额度（具体数字未显示），不声称“零资源成本”。

## 4. 更新后的结论（只改与新增相关）

- CUA：**可用**（Safari & Doubao app；Cua findApps '豆包' 空是名字问题）。本文件补齐了 Human 要求的 CUA 路线。
- `01`/`02` 的分路线评价仍没有“3D→AI（restyle）成功”；新增 **B2 Direct AI（Doubao Seedance 2.0 Mini, 10.08s/720p）** 实际片段，可作为 B 路线的第二个样本；仍**没有**成功“3D film→AI视频”转换。
- B2 的自评：真实感3 / 材质3 / 产品一致性1 / 动态3 / 镜头3 / 环境融合3 / 可控性1 / 效率2（约7分钟总、生成4分钟）/ 成本4（未付款；可能消耗App免费额度）。详见本文件与 contact sheet，非正式。
- 40.47s 主实验片（Round21-05）**未重新剪辑**；本片段作为补充交付（不偷偷替换主片；若用户要正式并入，下一版再出）。A 3D baseline、B1 Upsampler LTX2.5仍正常。
- `qa/qa_summary.json` 的 `cua` 字段与 outputs 已更新；`qa/attempt_ledger.json` 增加对应记录。
