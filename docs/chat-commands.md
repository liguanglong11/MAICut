# P6 对话式编辑 · 受控指令表（2026-12-04）

> 目标：用自然语言改片，但**只落到白名单命令**；不执行任意脚本/ops。
> 实现：`src/chat/{intents,parse,llm,execute}.ts`；接口 `POST /api/doc/:id/chat`（预览）与 `/chat/apply`（落盘）。

## 1. 流程

```
用户一句话
  → 规则解析（常见中文指令，确定）
  → 未命中则 LLM 转 Intent JSON（qwen，temperature=0）
  → Intent 白名单校验
  → dry-run 执行：返回 summary + 变更 id + 影响区间（不落盘）
  → 用户点「确认应用」
  → 执行并 replaceDoc（版本 +1，可 undo）
```

- 低置信度 / 缺参数 / 非法动作 → `clarify` 反问，不落盘。
- 每次 apply 生成一个版本；`撤销` 走同一历史。
- `render` 动作在 apply 前过合规闸门；`add_bgm` 确认后才下载素材。

## 2. 受控动作（24 条）

| # | action | 参数 | 用户示例 |
|---|---|---|---|
| 1 | `delete_shot` | shot | 删除第 2 镜 |
| 2 | `delete_shots` | from,to | 删除第 1 到第 2 镜 |
| 3 | `split_shot` | shot,atSec | 在 1.5 秒切开第 2 镜 / 第 2 镜切一刀 |
| 4 | `move_shot` | shot,to | 把第 2 镜移到第 4 位 / 排到最前面 |
| 5 | `duplicate_shot` | shot | 复制第 2 镜 |
| 6 | `set_kind` | shot,kind | 第 2 镜改成标题 / 第 1 镜换成柱状图 |
| 7 | `delete_sentence` | shot | 删除第 2 句 |
| 8 | `delete_word` | shot,word | 删除第 2 句第 1 个词 |
| 9 | `set_caption_text` | shot,text | 把第 2 句字幕改成「新文案」 |
| 10 | `set_transition` | shot,type,dur | 第 2 镜转场改成左滑 0.6 秒 |
| 11 | `toggle_bilingual` | shot,on | 第 2 句开/关双语 |
| 12 | `set_bilingual_batch` | mode | 全片开双语 / 全部关闭 / 仅标题句 |
| 13 | `toggle_karaoke` | on | 打开/关掉卡拉 OK |
| 14 | `apply_highlights` | mode | 数字高亮 / 取消高亮 |
| 15 | `apply_sentence_styles` | preset | 标题句高亮 / 重置样式 |
| 16 | `apply_caption_animation` | inAnim | 字幕淡入 / 字幕上滑 |
| 17 | `apply_jcut` | sec | J-cut 0.3 秒 |
| 18 | `add_template` | position,title? | 加片头 / 加片尾，标题「谢谢观看」 |
| 19 | `apply_template` | templateId,title? | 应用模板 tpl_x |
| 20 | `add_bgm` | trackId?,volume? | 加配乐 |
| 21 | `add_transition_sfx` | volume? | 加转场音 |
| 22 | `render` | withoutCaptions? | 出片 |
| 23 | `undo` | — | 撤销 / 回退 |
| 24 | `clarify` | question | 模型反问（不执行） |

镜型 `kind` 与转场 `type` 分别限定在 `SHOT_KINDS` / `TRANSITION_TYPES`；参数由 Zod 二次校验，越权直接 400。

## 3. 接口

```http
POST /api/doc/:id/chat
{ "message": "删除第2镜", "baseVersion": 3, "currentShotId": "s2", "llm": true }
→ 200 {
  "reply": "删除第 2 镜，后面内容左移",
  "intent": { "action": "delete_shot", "shot": 2 },
  "confidence": 1, "source": "rule",
  "needsConfirm": true, "baseVersion": 3,
  "preview": { "summary": "...", "changed": ["s2"], "ranges": [{ "from": 30, "to": 59 }] }
}
```

```http
POST /api/doc/:id/chat/apply
{ "baseVersion": 3, "intent": { "action": "delete_shot", "shot": 2 } }
→ 200 { "version": 4, "changed": ["s2"], "reply": "...", "compliance": {...} }
```

- 预览和 apply 都带 `baseVersion` 乐观锁；版本变了返回 409。
- apply 只接受 `Intent` schema；任意 ops/脚本 400 `BAD_INTENT`。
- `render` 被合规拦截时返回 422 `COMPLIANCE_BLOCK`。
- 落盘文档写 `meta.lastEditSource = "chat"`（审计）。

## 4. 回归与边界

- `src/chat/parse.test.ts`：32 条中文指令回归集，规则解析 32/32；另有“当前镜”和反问用例。
- `src/chat/execute.test.ts`：删/切/移/复制/改镜型/改字幕/转场/删词/双语/高亮/片头/转场音/越界。
- `src/server/http.test.ts`：dry-run 不落盘、apply 版本 +1、undo、clarify、越权 400、409、合规拦截。
- LLM 仅用于规则未命中的自然语言（实测「帮我把第二个镜头弄成大字报」→ `set_kind shot=2 kind=bigword`，confidence 0.95）。
- 不做：任意脚本执行、无时间轴的纯聊天、未白名单的批处理。
