# 04 — 经验、淘汰项、下一轮挑战

## 1. 本轮真正学到的（有证据的）

1. **直接AI（同一3D参考图）可以做出更摄影的光，但不会自动保住产品结构。**
   实际 LTX2.5 2.04s：展开、亮灯成立；但四段折叠臂变两根支杆、铰链不见、罩/底座形变。**“生成成功”与“产品可用”是两件事**；静态第一帧/开头一秒好看不足以证明。
2. **3D 给 AI 的是“可指定的首帧/构图/身份”，不是“运动结构约束”。**
   我们确实把同一张折叠态3D参考图给了直接AI；它没有保有几何。只有继续把 depth/pose/keyframes 送进去，才可能谈“3D的额外价值”；仅reference image不行。
3. **免费、免登录 ≠ 有免费GPU可用。**
   Upsampler网页宣称No Sign-Up，匿名队列确实成功1次，但随后“today’s free runs used”；HF Space网页匿名可开，但ZeroGPU配额是负的（restyle 240s请求 vs −120s left；Qwen 360 vs −180）；Movoa匿名clip被用了却要登录才能继续，而且我们自动化没取回；Pollinations edit 403需要API key。**必须把“可访问”/“可试”/“有实际输出”分开记录。**
4. **“无 GPU 的本地免费”可能很慢。** Upsampler Real-ESRGAN on-device在无显卡机器：46%时页面称还有约13分钟；我的等待窗口没有等到。免费不=省时。
5. **自动化的证据守门必须比“看起来生成完成”更严格。** 我们犯了3次误导：
   - 把页面自带 showcase video 当自己的输出；
   - 把还没排到的 loading/示例图当结果；
   - 把 FAQ 的「Clip is ready」当成完成；
   - 还漏了用户“See result”，一直等到超时。
   这提醒：**baseline 记录、进度状态、明确 CTA、只信新文件/新URL**；任何 automated success 必须过 h/ffprobe 与内容检查。
6. **“同题公平”真的很难。** Direct AI 是2s而3D是4s；我们只在同一静态起点/同目标上可比，不是同步帧A/B。这限制必须写，不要造一个“同镜头”的错觉。
7. **CUA 权限/登录是实际产物条件。** 我们只有 capability；Safari权限申请超时，没能通过 CUA 完成任何网页动作。必须诚实归类为 Playwright fallback。

## 2. 可以沉淀为方法（下一轮继续用）

- **先写清楚输入/比较约束**：同一起始静帧（本run `luma_ref_h_folded.jpg`）、同目标动作、同风格 prompt；每个 route 单独标注时长/分辨率/是否有音频/是否同一时间和空间。
- **3D baseline 仍有价值**：它给可控参考（几何/动作/相机）与可量化的失败对照（4-link 对 2-leg）；但只能作为对照，不要自称是一个 winner。
- **记录每次提交的“状态轨迹”**：WAITING FOR GPU→GENERATING→RESULT READY→See result→download；保存截图/原JSON；别只保存最后“成功”文件。
- **所有未知/失败不要拿样本补**：错误下载、空帧画面、被截的旧相机 clip、加载器示例全部扔`failed_attempts`；不进入成片或提升为结果。
- **fade through black 作为章间过渡**（承继上轮转场反馈）：本lab用0.22–0.25s黑色淡入淡出，避免上轮同布景硬切瞬变；研究片的内容边界清晰。
- **成本账本写额度和时间**：$0并不等于免费；Upsampler日额度/ HF ZeroGPU / Movoa guest quota 都记清楚。

## 3. 应淘汰 / 不应作为结论

- 不要把“参考图给AI→有视频”当“3D模型给AI加值已验证”；它没锁住四段臂。
- 不要把看第一帧/静态图当动态质量评价；更不能只靠最漂亮一帧。
- 不要默认免费anonymous入口可用——先记录实际限额/是否要登录；不要在额度用尽后换个入口悄悄继续绕过。
- 不要把 Computer Use 的 Playwright fallback写成CUA；不要把HF API config可读写成成功生成。
- 不要把本轮的 3D baseline 当产品原生能力 / MAICut product native / L4；它是H1本地Harness演示。
- 不要在没独立盲评时给自己“质量通过”；正式状态UNRESOLVED。

## 4. 下一轮（最值得挑战，非授权）

**核心挑战：geometry-constrained AI product motion。**
用3D提供depth/pose/keypoint/关键帧结构，让AI重绘保留同一台LUMA；而不是只给一张参考图加prompt。优先序：

1. **解决账号/免费GPU**：Human 协助登录并确认可用额度（不购买）→ 重跑 HF LTX-2.3 ReStyle 和 Qwen Image Edit，同一 3D 97帧动画、同一style image和prompt；记录成功/失败、等待、输出。
2. **3D深度/姿态控制对照**：同一折叠动作做4组最小对照：
   - reference image→video（本轮已做，基线）；
   - reference image + depth/pose control（新）；
   - 3D video→video restyle（本轮尝试但额度阻塞）；
   - 3D→AI image→image-to-video。
3. **同镜头/同seed/同提示/同时长**；输出至少一个完整展开，而不是漂亮首帧。
4. **独立评价**：6–8目标受众盲评 + 独立人耳 + 同题A/B，不能再用作者自评当质量。
5. **制作端**：在比较页里同时给静态截图与动态对比，保留所有失败；用更高分辨率（若免费额度允许）。
6. **产品原生化另走授权**：本轮只H1；不能直接转P0/P1/P2或产品代码。

## 5. 长期问题

- 3D control的“保真—自然”取舍：强depth约束可能限制AI自然光影/材质；松约束可能漂几何。需要测一条权衡曲线。
- 可否用3D关键帧+首尾帧约束得到稳定 unfold，再由AI填材质/光照？
- 有没有既有免费额度又不需登录的网页产品？本轮未见；需用人类登录/授权资源。
- CUA能否成为后续可直接操作的路径？本轮Safari权限未获；需Human配合授权。
