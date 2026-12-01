# DeepSeek Chat 第三期：System Prompt 配置面板

> 方案 B：每个会话独立配置 System Prompt，持久化到 IndexedDB。

---

## 一、目标效果

- 聊天窗口 header 区域新增"⚙️ 设置"按钮
- 点击弹出 Modal，内含 textarea 编辑当前会话的 System Prompt
- 提供 3-4 个预设模板可一键填入
- 保存后写入 IndexedDB，下次打开自动加载
- 发送消息时，System Prompt 自动注入到 messages 最前面

---

## 二、改动范围

| 文件 | 操作 | 说明 |
| --- | --- | --- |
| `src/types/conversation.ts` | 修改 | 加 `systemPrompt?: string` 字段 |
| `src/components/SystemPromptEditor.tsx` | 新建 | Modal 编辑器组件 |
| `src/hooks/useChat.ts` | 修改 | history 组装时注入 system prompt |
| `src/App.tsx` | 修改 | ChatPanel header 加设置按钮 + 挂载 Modal |
| `src/App.less` | 修改 | 添加 Modal 相关样式 |

后端 / DB 层无需改动（`updateConversation` 已支持 Partial 更新）。

---

## 三、任务清单

- [ ] **C1** `src/types/conversation.ts` 加 `systemPrompt` 字段
  - `systemPrompt?: string` — 可选，向后兼容旧数据
  - 验收：`npx tsc --noEmit` 通过

- [ ] **C2** 新建 `src/components/SystemPromptEditor.tsx`
  - Props：`{ open, initialPrompt, onSave, onClose }`
  - UI：Modal 遮罩 + 白色面板 + textarea + 预设按钮 + 保存/取消
  - 预设模板：
    - 通用助手（空）
    - 程序员助手
    - 翻译官
    - 写作教练
  - 验收：typecheck 通过

- [ ] **C3** 修改 `src/hooks/useChat.ts`
  - 在 `send` 的 history 组装逻辑中，如果 `conversation.systemPrompt` 存在，插入 `{ role: 'system', content: systemPrompt }` 到最前面
  - 验收：typecheck 通过

- [ ] **C4** 修改 `src/App.tsx` — ChatPanel 集成
  - header 加"设置"按钮
  - 管理 Modal 开关状态 + 当前 prompt 值
  - onSave 调用 `updateConversation` + `syncConversation` 双写
  - 验收：typecheck 通过

- [ ] **C5** 修改 `src/App.less` — Modal 样式
  - `.modal-overlay`：全屏半透明遮罩 + flex 居中
  - `.modal-panel`：白色圆角面板 + 阴影
  - `.modal-textarea`：全宽文本域
  - `.preset-btn`：预设模板按钮样式
  - 验收：视觉正确

- [ ] **C6** 完整验证
  - `npm run lint` 通过
  - `npm run build` 通过
  - 冒烟测试：设置 prompt → 发消息 → AI 按角色回复 → 刷新页面 → prompt 仍在

---

## 四、进度总览

| 任务 | 状态 |
| --- | --- |
| C1 · 类型扩展 | ✅ |
| C2 · SystemPromptEditor 组件 | ✅ |
| C3 · useChat 注入 prompt | ✅ |
| C4 · App.tsx 集成 | ✅ |
| C5 · Modal 样式 | ✅ |
| C6 · 完整验证（lint + build + 43 tests passed） | ✅ |
