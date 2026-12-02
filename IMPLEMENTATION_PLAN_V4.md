# DeepSeek Chat 第四期：消息级操作 · 草稿保留 · 模型参数化

> 范围（用户选定）：消息级操作（复制/重新生成/编辑重发）+ 输入草稿保留（始终按会话独立）+ 模型/温度/max_tokens 参数化（含 reasoner 思考过程展示）。

---

## 一、目标效果

**Feature A · 消息级操作**
- 每条消息 hover 时浮现操作条：用户消息【编辑】【复制】，assistant 消息【复制】【重新生成】（仅最后一条 assistant 消息可重新生成）
- 复制：原始 Markdown 文本进剪贴板，按钮短暂反馈"已复制"
- 重新生成：丢弃该 assistant 消息及其后内容，以相同历史重新请求
- 编辑重发：用户消息进入编辑态（textarea 就地替换气泡），保存后截断该轮及之后的消息并重发

**Feature B · 草稿保留（始终按会话独立保留）**
- 每个会话的输入草稿独立存储：A 会话输入未发送文字 → 切到 B → 切回 A，草稿仍在
- 发送成功或清空会话时清除对应草稿
- 无全局开关（对齐主流 IM 的会话级草稿直觉，避免“关闭→清空、再开→复活”的语义冲突）

**Feature C · 模型参数化**
- header 新增【设置】按钮，打开设置 Modal：模型（deepseek-chat / deepseek-reasoner）、temperature 滑杆（0-2）、max_tokens 输入框
- 设置全局生效（localStorage 持久化），发送时随请求透传后端
- reasoner 模型：思考过程（reasoning_content）以可折叠块展示在回答上方

---

## 二、改动范围

| 文件 | 操作 | 说明 |
| --- | --- | --- |
| `src/types/chat.ts` | 修改 | Message 加 `reasoning?: string`；新增 `ChatSettings` 类型 |
| `src/components/MessageActions.tsx` | 新建 | 消息操作条（复制/重新生成/编辑） |
| `src/components/MessageBubble.tsx` | 修改 | 集成操作条 + 编辑态 + reasoning 折叠块 |
| `src/components/SettingsModal.tsx` | 新建 | 设置 Modal（模型/温度/max_tokens） |
| `src/hooks/useChat.ts` | 修改 | `regenerate` / `resendFrom` 动作；payload 带设置；reasoning 累积 |
| `src/hooks/useSettings.ts` | 新建 | 全局设置 + 草稿存储（localStorage） |
| `src/components/ChatInput.tsx` | 修改 | 草稿受控化（外部初始值 + onChange 上报） |
| `src/api/chat.ts` | 修改 | payload 扩展 model/temperature/max_tokens；解析 reasoning_content |
| `src/App.tsx` / `App.less` | 修改 | 设置按钮 + Modal 挂载 + 操作条/编辑态样式 |
| `server/src/routes/chat.ts` | 修改 | 接收并校验新参数 |
| `server/src/services/deepseek.ts` | 修改 | 透传 model/temperature/max_tokens |

---

## 三、任务清单

### Feature A · 消息级操作

- [x] **A1** 新建 `src/components/MessageActions.tsx`
  - Props：`{ role, isLastAssistant, onCopy, onRegenerate?, onEdit? }`
  - 气泡 hover 时显示（CSS `.bubble:hover .msg-actions { opacity: 1 }`）
  - 复制按钮点击后 1.5s 内显示"已复制"再恢复
  - 验收：lint + build 通过

- [x] **A2** 复制消息接入 `MessageBubble.tsx`
  - 复制内容为 `message.content` 原始文本（`navigator.clipboard.writeText`，失败回退 `execCommand`）
  - 验收：手动复制含代码块的消息，粘贴为原始 Markdown

- [x] **A3** `useChat.ts` 新增 `regenerate(assistantMsgId)`
  - 定位该 assistant 消息及其前一条 user 消息；截断 messages 至该 user 消息（含）
  - 以截断后的历史重新走 send 流程（复用内部流式逻辑，抽 `streamRequest(history, assistantMsg)` 私有函数供 send/regenerate 共用）
  - loading 中禁止触发
  - 验收：单测覆盖「重新生成截断正确 + 历史不含被丢弃回复」

- [x] **A4** 编辑重发：`MessageBubble` 编辑态 + `useChat.resendFrom(userMsgId, newText)`
  - 编辑态：气泡内 textarea + 保存/取消按钮（Enter 保存 / Esc 取消）
  - `resendFrom`：截断该 user 消息及其后全部消息，以新文本重发
  - 验收：lint + build + 手动验证编辑后上下文截断正确

- [x] **A5** Feature A 冒烟测试（手动）—— ✅ S1–S9 全部通过（2026-12-02）
  - 前置：`npm run dev` 起前后端；新建会话并产生 ≥2 轮历史，其中一条 assistant 回复含代码块
  - 用例逐条执行，通过一条勾一条：

  | 编号 | 操作 | 期望 |
  | --- | --- | --- |
  | S1 | hover assistant 消息（含代码块）→ 点气泡下方**操作条**的【复制】（非代码块右上角的【复制代码】）→ 粘贴到文本编辑器 | 粘贴内容为整条消息的原始 Markdown（含 ``` 围栏及正文）；按钮变「已复制」约 1.5s 后恢复 |
  | S2 | hover user 消息 →【复制】→ 粘贴 | 与发送文本完全一致 |
  | S3 | 观察各类消息的操作条 | user：【复制】【编辑】；最后一条 assistant：【复制】【重新生成】；历史 assistant：仅【复制】；不 hover 时隐藏；流式中的空气泡无操作条 |
  | S4 | hover 最后一条 assistant →【重新生成】 | 旧回复被流式新回复替换，消息总数不变，之前历史不受影响 |
  | S5 | 并发拦截（流式期间全入口封禁）：打开 DevTools Network 面板，点【重新生成】开始流式，期间依次：① hover 流式气泡观察操作条；② 尝试点【重新生成】和 user 消息的【编辑】；③ 在输入框敲字按 Enter、观察发送按钮；④ 点流式消息的【复制】 | ① 操作条在内容到达后正常浮现；② 两按钮均置灰（opacity 0.4 + not-allowed 光标）不可点，Network 无第二个请求，当前流不中断；③ 按钮显示【停止】、Enter 无效，需停止或等完成后才能发新消息；④ 复制不受禁用影响，可复制已生成部分 |
  | S6 | 编辑重发（截断历史）：前置——会话已有 ≥2 轮对话（如 u1→a1→u2→a2），打开 DevTools Network。① hover 历史消息 u1（其后还有轮次）点【编辑】；② 修改文本后点【保存并重发】；③ 查看新请求的请求体；④ 再编辑一条 user 消息，清空全部文本后点【保存并重发】；⑤ 流式结束后刷新页面 | ① 气泡就地替换为 textarea：预填 u1 原文、自动聚焦、行数自适应，下方出现【取消】【保存并重发】；② u1 内容更新为新文本（位置不变），其后的 a1/u2/a2 全部被截断消失，紧随 u1 流式产生新回复（先闪烁光标再逐字输出），页面自动滚到底部；③ 请求体 messages 仅含 system（若建会话时选了角色）+ 编辑后的 u1，不含任何被截断消息；④ 空内容不发起请求，编辑态关闭、原消息保持不变；⑤ 刷新后列表只剩编辑后的 u1 + 新回复（已落库，旧消息不复活），侧边栏该会话时间变「刚刚」 |
  | S7 | 编辑态按 Esc 或【取消】；再编辑不改内容直接保存 | 取消后恢复原气泡、不发请求；内容无变化保存也不发起重发 |
  | S8 | 编辑态用拼音输入法，组字候选期间按回车 | 组字期间回车不触发保存；完成组字后回车才保存重发 |
  | S9 | S4/S6 完成后刷新页面 | 列表与截断/重生成后状态一致（旧回复不复活，已落库） |

### Feature B · 草稿保留

- [x] **B1** 新建 `src/hooks/useSettings.ts`
  - localStorage key：`deepseek-chat-settings`（设置对象）、`deepseek-chat-drafts`（`Record<convId, string>`）
  - 暴露：`settings`、`updateSettings(patch)`、`getDraft(convId)`、`setDraft(convId, text)`、`clearDraft(convId)`
  - `ChatSettings`：`{ model: 'deepseek-chat' | 'deepseek-reasoner'; temperature: number; maxTokens: number | null }`，默认 `{ 'deepseek-chat', 1.0, null }`（草稿保留已从设置中移除，改为始终按会话独立保留）
  - 验收：单测覆盖读写与默认值回退（localStorage mock 或 jsdom 原生）

- [x] **B2** `ChatInput.tsx` 草稿受控化
  - 新增 Props：`initialDraft?: string`、`onDraftChange?: (text: string) => void`
  - 内部 state 惰性初始化 `useState(() => initialDraft ?? '')`；onChange 时同步上报
  - 验收：lint + build 通过，现有测试不回归

- [x] **B3** `App.tsx` 串联草稿
  - ChatPanel 挂载时 `getDraft(conv.id)` 无条件传入 ChatInput；`onDraftChange` 始终 `setDraft` 写存；发送成功/清空会话时 `clearDraft`
  - 无全局开关：草稿始终按会话独立读写
  - 验收：手动验证跨会话切换草稿保留 + 刷新页面草稿仍在

- [x] **B4** Feature B 冒烟测试（手动）—— ✅ D1–D7 全部通过（2026-12-02）
  - 前置：`npm run dev` 起前后端；至少存在两个会话 A、B（便于来回切换）；打开 DevTools → Application → Local Storage，观察 `deepseek-chat-drafts` 键
  - 说明：草稿保留已改为「始终按会话独立保留」，设置中不再有开关，以下用例无需任何开关前置
  - 用例逐条执行，通过一条勾一条：

  | 编号 | 操作 | 期望 |
  | --- | --- | --- |
  | D1 | 在会话 A 输入框敲入未发送文字「草稿A」→ 切到会话 B → 再切回 A | A 输入框仍显示「草稿A」（切换未丢失）；`deepseek-chat-drafts` 中 A 的 id 对应「草稿A」 |
  | D2 | 在会话 B 输入「草稿B」→ 在 A/B 间来回切换 | 两会话草稿互不串扰：A 显示「草稿A」、B 显示「草稿B」；drafts 表含两条独立记录 |
  | D3 | 在会话 A 点【发送】把草稿发出去 → 待流式结束后切到 B 再切回 A | 发送后输入框立即清空；切回 A 仍为空（发送成功即清除该会话草稿）；drafts 表中 A 的条目被删除 |
  | D4 | 在会话 A 输入「待清除」→ 点 header【清空当前对话】→ 切走再切回 A | 输入框为空；drafts 表中 A 的条目被删除 |
  | D5 | A 输入「持久草稿」不发送 → 刷新整个页面 → 停留在/切回 A | 刷新后 A 输入框仍为「持久草稿」（草稿落 localStorage，刷新不丢） |
  | D6 | A 输入若干文字后全部删空（输入框变为空串）→ 切走再切回 | 空串等价于清除：drafts 表中 A 条目被删除，切回输入框为空 |
  | D7 | 打开设置 Modal 检查 | Modal 中已无「草稿保留」开关（仅剩模型 / Temperature / Max Tokens）；草稿功能对全部会话默认生效 |

### Feature C · 模型参数化

- [x] **C1** 后端透传与校验
  - `routes/chat.ts`：body 新增可选 `model`（白名单二选一）、`temperature`（0-2 数字）、`max_tokens`（正整数）；非法 400
  - `deepseek.ts`：参数拼入请求 body；`max_tokens` 为 null 时不传该字段
  - 验收：`npm --prefix server run typecheck` 通过 + curl 验证非法参数返回 400

- [x] **C2** 新建 `src/components/SettingsModal.tsx`
  - 复用 Modal 样式体系；模型 radio、temperature 滑杆（带当前值显示）、max_tokens 数字输入（空 = 不限）
  - 保存写 localStorage 并即时生效；取消不保存
  - 验收：lint + build 通过

- [x] **C3** 前端链路集成
  - `api/chat.ts`：payload 加 `model/temperature/max_tokens`
  - `useChat`：send/regenerate 从 useSettings 读设置组装 payload
  - `App.tsx`：header 加【设置】按钮挂载 SettingsModal
  - 验收：lint + build + useChat payload 单测更新通过

- [x] **C4** reasoner 思考过程展示
  - `api/chat.ts`：解析 delta 中 `reasoning_content`，新增 `onReasoning` 回调
  - `useChat`：累积到 assistant 消息的 `reasoning` 字段并持久化
  - `MessageBubble`：`reasoning` 非空时渲染 `<details className="reasoning-block"><summary>思考过程</summary>…</details>`（Markdown 渲染复用）
  - 验收：切 reasoner 发一条消息，思考块可折叠、刷新后仍在

- [x] **C5** 完整验证
  - [x] 自动化：`npm run lint` + `npm run build` + `npm test` 全绿（73 tests，服务端 `typecheck` 同步通过）
  - [x] **手动冒烟（Feature C · 模型参数化）** —— ✅ M1–M11 全部通过（2026-12-03，含截断修复后的回归验证）
    - 前置：`npm run dev` 起前后端；打开 DevTools Network（看请求体）与 Application → Local Storage（看 `deepseek-chat-settings`）
    - 用例逐条执行，通过一条勾一条：

    | 编号 | 操作 | 期望 |
    | --- | --- | --- |
    | M1 | 有会话时点 header【设置】；无会话时在空状态点【设置】 | 两处入口均能打开设置 Modal；Modal 含标题「设置」与说明文案 |
    | M2 | 首次打开 Modal（未改过设置）观察各字段默认值 | 模型选中 `deepseek-chat`；Temperature 滑杆值 1.0（右侧显示「1.0」）；Max Tokens 输入框为空（placeholder「留空 = 不限」）；Modal 内无草稿保留开关 |
    | M3 | 在 Max Tokens 依次输入 `0`、`-5`、`1.5` | 每种非法值均提示「必须是正整数或留空」，输入框标红，【保存】按钮置灰不可点 |
    | M4 | 改动若干字段后点【取消】；再次打开改字段后点遮罩空白处关闭 | 两种方式均不保存：重新打开 Modal 字段回到上次保存值；`deepseek-chat-settings` 不变 |
    | M5 | 选 `deepseek-reasoner`、Temperature 拖到 0.5、Max Tokens 填 256 → 保存 → 发一条消息，看 Network 请求体 | 请求体含 `model: "deepseek-reasoner"`、`temperature: 0.5`、`max_tokens: 256`；设置保存后立即对下一次发送生效 |
    | M6 | Max Tokens 留空 → 保存 → 发一条消息，看请求体 | 请求体 `max_tokens` 为 `null`（或不下发），后端不向上游传该字段；其余参数正常 |
    | M7 | 保存一组非默认设置 → 刷新页面 → 重新打开 Modal | 刷新后设置持久化：Modal 各字段与刷新前一致（localStorage 生效） |
    | M8 | 切 `deepseek-reasoner` 发一条需要推理的消息，观察回答 | 回答上方出现可折叠块「思考过程」（`<details>`）；默认折叠，点击可展开显示思考正文，再点可折叠；思考块与最终回答分区展示 |
    | M9 | M8 完成后刷新页面，重新展开该条消息的思考块 | 思考过程已持久化（`reasoning` 字段入库），刷新后仍可展开查看，内容不丢失 |
    | M10 | 切回 `deepseek-chat` 发一条普通消息 | 无「思考过程」折叠块（reasoning 为空不渲染）；正常流式输出回答 |
    | M11 | 后端参数校验（curl 直接打 `/api/chat`）：分别发 `temperature: 3`、`model: "gpt-4"`、`max_tokens: -1` | 三种非法请求均返回 400 且带明确 error 文案（temperature 0-2 / model 白名单 / max_tokens 正整数），不打崩上游 |

---

## 四、进度总览

| 任务 | 状态 |
| --- | --- |
| A1 · MessageActions 组件 | ✅ |
| A2 · 复制消息 | ✅ |
| A3 · 重新生成 | ✅ |
| A4 · 编辑重发 | ✅ |
| A5 · Feature A 冒烟测试（手动） | ✅ |
| B1 · useSettings 存储层 | ✅ |
| B2 · ChatInput 草稿受控 | ✅ |
| B3 · 草稿串联 | ✅ |
| B4 · Feature B 冒烟测试（手动） | ✅ |
| C1 · 后端透传校验 | ✅ |
| C2 · SettingsModal | ✅ |
| C3 · 前端链路集成 | ✅ |
| C4 · reasoner 思考展示 | ✅ |
| C5 · 完整验证 | ✅ 自动化 + 手动冒烟 M1–M11 全部通过（2026-12-03） |

---

## 五、关键设计决策

1. **设置为全局而非会话级**：角色（systemPrompt）是会话的"出生属性"（创建时选定、只读）；模型参数是运行时偏好，全局一份更符合直觉（同 ChatGPT 设置模型），避免设置爆炸。
2. **regenerate/resend 共用流式内核**：抽 `streamRequest` 私有函数，send/regenerate/resendFrom 只是历史组装策略不同，避免三份流式逻辑漂移。
3. **草稿存 localStorage 而非 IndexedDB**：草稿是轻量临时数据、按 id 键值访问，localStorage 同步读更简单；IndexedDB 留给会话正文。
4. **reasoning 与 content 分字段存储**：Message 加 `reasoning?: string`，持久化后刷新仍可查看思考过程；折叠展示不干扰正文阅读。
5. **草稿保留改为会话级、去掉全局开关（2026-12 更新）**：原设计用全局 `keepDrafts` 开关控制所有会话，但草稿数据本就按 `convId` 分存，全局开关与会话级数据语义错配，导致“关闭→全部清空、再开→旧草稿复活”的冲突感。改为对齐主流 IM（微信/Slack/Telegram）的会话级草稿直觉：始终按会话独立保留、无开关，从根上消除冲突；`ChatSettings` 随之移除 `keepDrafts` 字段，SettingsModal 不再渲染草稿开关。

---

## 六、进度日志（按日）

### 2026-12-02

- ✅ **Feature B 草稿保留重构完成**：去掉全局 `keepDrafts` 开关，改为「始终按会话独立保留」（见关键设计决策 5）。改动 4 个源码文件（`useSettings.ts` / `SettingsModal.tsx` / `App.tsx` / `useSettings.test.ts`）+ 本文档。
- ✅ **自动化校验全绿**：`npm run lint` + `npm run build` + `npm test`（65 passed），服务端 `typecheck` 同步通过。
- ✅ **A5 / B4 手动冒烟完成**：Feature A（S1–S9）与 Feature B（D1–D7）冒烟用例全部通过。
- ⏸️ **Feature C（模型 / 温度 / max_tokens）手动冒烟延后**：本期不执行 M1–M11，代码实现（C1–C4）与自动化校验已完成，仅手动验证往后排。
- 📝 **本期收尾状态**：除 Feature C 手动冒烟（已明确延后）外，Feature A / B / C 的实现与验证均已完成。

### 2026-12-03

- ✅ **Feature C 手动冒烟完成**：M1–M11 全部通过（含 M11 后端参数校验 curl 三条 400 用例）。
- ✅ **M5 截断问题修复落地并回归验证**：`finish_reason` 解析与透传、`truncated` 标记持久化、琥珀色截断提示 + 【清空 max_tokens 并重发】救回出口、设置 Modal 对 reasoner + max_tokens < 4096 非阻断提醒；新增 8 个单测（73 passed）。技术层见 `BUG_NOTES.md` 第 9 条（仅本地不入 Git），规划层复盘见 `PLAN_LESSONS.md` 第 1 条（随本次提交入库）。
- ✅ **提交前校验全绿**：`npm run lint` + `npm run build` + `npm run test`。
