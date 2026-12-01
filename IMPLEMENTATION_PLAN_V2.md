# DeepSeek Chat 第二期实施规划

> 基于第一期（单会话 + SSE 流式对话）已完成的基础上，扩展两个核心功能。
> 协作模式不变：AI 讲解 + 你手写，参考 AGENTS.md。

---

## 一、本期目标

| 功能 | 效果 |
| --- | --- |
| Markdown + 代码高亮 | AI 回复支持富文本格式，代码块有语法着色 + 一键复制 |
| 多会话 + 持久化 | 左侧边栏管理多个对话，刷新页面不丢失历史 |

---

## 二、实施顺序与依赖关系

```
Feature A: Markdown 渲染（独立，不影响现有架构）
    ↓ 完成后
Feature B: 多会话 + 持久化（需要重构状态管理层）
```

**先做 A 再做 B**，原因：
- A 改动范围小（仅 MessageBubble + 样式），风险低
- B 需要重构 useChat、新增存储层、改动 App 布局，工作量大
- A 做完后 B 可以直接在新架构上集成 Markdown 渲染

---

## 三、Feature A：Markdown + 代码高亮

### 目标目录变化

```
src/
├── components/
│   ├── MessageBubble.tsx     [改造] 用 ReactMarkdown 渲染 assistant 消息
│   └── CodeBlock.tsx         [新增] 代码块组件（带复制按钮）
├── styles/
│   └── markdown.less         [新增] Markdown 渲染样式 + 代码高亮主题
└── App.less                  [微调] 导入 markdown.less
```

### 新增依赖

| 包名 | 用途 |
| --- | --- |
| `react-markdown` | 将 Markdown 字符串渲染为 React 组件 |
| `remark-gfm` | 支持 GFM 扩展（表格、删除线、任务列表） |
| `rehype-highlight` | 代码块语法高亮（基于 highlight.js） |
| `highlight.js` | 提供高亮主题 CSS |

### 任务清单

- [x] **A1** 安装依赖
  ```bash
  npm i react-markdown remark-gfm rehype-highlight highlight.js
  ```
  - 验收：`package.json` 中出现上述 4 个依赖

- [x] **A2** 新建 `src/components/CodeBlock.tsx`
  - 目标：自定义代码块渲染组件，附带"复制"按钮
  - Props：`{ className?: string; children?: React.ReactNode }`
  - 关键要点：
    - 从 `className`（如 `language-typescript`）提取语言名
    - 右上角显示语言标签
    - "复制"按钮：点击后 `navigator.clipboard.writeText(code)`，按钮文字变为"已复制"，2 秒后恢复
    - `<pre><code>` 结构保留，让 rehype-highlight 自动着色
  - 验收：typecheck 通过

- [x] **A3** 改造 `src/components/MessageBubble.tsx`
  - 目标：assistant 消息用 ReactMarkdown 渲染，user 消息保持纯文本
  - 关键要点：
    - 导入 `ReactMarkdown`、`remarkGfm`、`rehypeHighlight`
    - 导入自定义 `CodeBlock` 组件
    - assistant 分支改为：
      ```tsx
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{ code: CodeBlock }}
      >
        {content}
      </ReactMarkdown>
      ```
    - user 分支保持 `{content}`（纯文本 + pre-wrap）
    - 流式生成中（content 还在增长时）也用 ReactMarkdown 实时渲染
  - 验收：AI 回复中的 `**粗体**`、代码块、列表等正确渲染

- [x] **A4** 新建 `src/styles/markdown.less`
  - 目标：Markdown 内容的排版样式 + 代码块样式
  - 关键要点：
    - 引入 highlight.js 主题：`@import 'highlight.js/styles/github-dark.css';`（或在 main.tsx 中 import）
    - `.bubble.assistant` 内部的 Markdown 样式：
      - `p` 段落间距
      - `ul/ol` 列表缩进
      - `blockquote` 引用样式
      - `table` 表格边框
      - `a` 链接颜色
      - `code`（行内代码）背景色
      - `pre`（代码块）圆角 + 背景 + 内边距 + 横向滚动
    - `.code-block-header`：语言标签 + 复制按钮的 flex 布局
    - 暗色模式适配（`@media (prefers-color-scheme: dark)`）
  - 验收：各种 Markdown 元素视觉美观

- [x] **A5** 在 `App.less` 或 `main.tsx` 中导入样式
  - 确保 `markdown.less` 和 highlight.js 主题被加载
  - 验收：浏览器中代码块有颜色

- [x] **A6** 冒烟测试
  - 发送："用 TypeScript 写一个快速排序"
  - 期望：AI 回复中代码块有语法着色 + 右上角显示"typescript" + 复制按钮可用
  - 发送："对比 React 和 Vue 的优缺点，用表格"
  - 期望：表格正确渲染
  - 流式过程中观察：Markdown 是否实时渲染（不会出现闪烁或格式跳动）

---

## 四、Feature B：多会话 + 持久化

### 目标架构

```
┌─────────────────────────────────────────────────────┐
│  App                                                 │
│  ┌──────────┬──────────────────────────────────────┐│
│  │ Sidebar  │  Main                                 ││
│  │          │  ┌─ header ─────────────────────────┐ ││
│  │ [+ 新建] │  │ 会话标题           [删除] [重命名]│ ││
│  │          │  └──────────────────────────────────┘ ││
│  │ 会话1    │  ┌─ ChatWindow ─────────────────────┐ ││
│  │ 会话2 ◀  │  │ 消息列表...                      │ ││
│  │ 会话3    │  └──────────────────────────────────┘ ││
│  │ ...      │  ┌─ ChatInput ─────────────────────┐  ││
│  │          │  │ [textarea]              [发送]  │  ││
│  └──────────┴──└────────────────────────────────┘──┘│
└─────────────────────────────────────────────────────┘
```

### 目标目录变化

```
src/
├── types/
│   ├── chat.ts                [保留] Message 类型
│   └── conversation.ts        [新增] Conversation 类型
├── db/
│   └── index.ts               [新增] IndexedDB 存储层
├── hooks/
│   ├── useChat.ts             [重构] 绑定到当前会话
│   └── useConversations.ts    [新增] 会话列表 CRUD
├── components/
│   ├── Sidebar.tsx            [新增] 左侧会话列表
│   ├── SidebarItem.tsx        [新增] 单个会话条目
│   ├── ChatWindow.tsx         [保留]
│   ├── MessageBubble.tsx      [保留]
│   └── ChatInput.tsx          [保留]
├── App.tsx                    [重构] 加入 Sidebar 布局
└── App.less                   [重构] 侧边栏 + 响应式样式
```

### 新增依赖

| 包名 | 用途 |
| --- | --- |
| `idb` | IndexedDB 的轻量 Promise 封装（比原生 API 好用 10 倍） |

### 数据模型设计

```ts
// types/conversation.ts
interface Conversation {
    id: string              // 唯一标识
    title: string           // 会话标题（默认取第一条 user 消息前 20 字）
    messages: Message[]     // 该会话的所有消息
    createdAt: number       // 创建时间戳
    updatedAt: number       // 最后更新时间戳
}
```

IndexedDB 结构：
- 数据库名：`deepseek-chat-db`
- 版本：`1`
- Object Store：`conversations`
  - keyPath：`id`
  - index：`updatedAt`（用于按时间排序）

### 任务清单

- [x] **B1** 安装依赖
  ```bash
  npm i idb
  ```

- [x] **B2** 新建 `src/types/conversation.ts`
  - 定义 `Conversation` 接口（如上）
  - 导出
  - 验收：typecheck 通过

- [x] **B3** 新建 `src/db/index.ts`（存储层）
  - 目标：封装 IndexedDB 的 CRUD 操作
  - 导出函数：
    - `getAllConversations(): Promise<Conversation[]>` — 按 updatedAt 倒序
    - `getConversation(id: string): Promise<Conversation | undefined>`
    - `createConversation(title?: string): Promise<Conversation>` — 生成 id，返回新会话
    - `updateConversation(id: string, updates: Partial<Conversation>): Promise<void>`
    - `deleteConversation(id: string): Promise<void>`
  - 关键要点：
    - 用 `idb` 的 `openDB` 打开/创建数据库
    - 首次打开时自动创建 Object Store
    - `createConversation` 初始 messages 为空数组
    - `updateConversation` 自动更新 `updatedAt` 为 `Date.now()`
  - 验收：在浏览器 console 手动调用能正确读写

- [x] **B4** 新建 `src/hooks/useConversations.ts`
  - 目标：管理会话列表的状态和操作
  - 返回值：
    ```ts
    {
      conversations: Conversation[]    // 所有会话（按时间倒序）
      currentId: string | null         // 当前选中的会话 id
      currentConversation: Conversation | null
      selectConversation(id: string): void
      createNew(): Promise<void>
      deleteConversation(id: string): Promise<void>
      renameConversation(id: string, title: string): Promise<void>
    }
    ```
  - 关键要点：
    - 组件挂载时从 IndexedDB 加载所有会话
    - `createNew`：调用 db 层创建 → 加入列表 → 自动选中
    - `selectConversation`：切换 currentId
    - `deleteConversation`：删除后自动选中下一个（或创建新的）
    - 首次使用（列表为空）时自动创建一个默认会话
  - 验收：typecheck 通过

- [x] **B5** 重构 `src/hooks/useChat.ts`
  - 目标：从"管理全局消息"变为"管理当前会话的消息 + 自动持久化"
  - 改动要点：
    - 接收参数：`conversationId: string | null`
    - `messages` 不再是内部 state，而是从 `useConversations` 传入或通过 db 读取
    - 方案（推荐）：useChat 接收 `conversation: Conversation | null`，内部维护 messages 为 state，但每次 messages 变化时 debounce 写入 IndexedDB
    - `send` 函数不变，但发送成功后额外更新 db
    - `reset` 改为清空当前会话的消息（而非全局）
    - 切换会话时：先 abort 当前请求 → 加载新会话的 messages
    - 自动生成标题：第一条 user 消息发送后，取前 20 字作为会话 title 写入 db
  - 验收：发送消息 → 刷新页面 → 消息还在

- [x] **B6** 新建 `src/components/SidebarItem.tsx`
  - Props：`{ conversation: Conversation; active: boolean; onSelect(); onDelete(); onRename() }`
  - 关键要点：
    - 显示标题（截断到一行）+ 最后更新时间（相对时间，如"3分钟前"）
    - active 时高亮背景
    - 右键或 hover 出现操作菜单（删除、重命名）
    - 本期简化：hover 时右侧显示 × 删除按钮即可，重命名用双击标题触发
  - 验收：渲染正确，点击可切换

- [x] **B7** 新建 `src/components/Sidebar.tsx`
  - Props：从 `useConversations` 透传
  - 关键要点：
    - 顶部："+新对话"按钮
    - 中间：会话列表（`SidebarItem` 的 map）
    - 底部：可选的"清空所有"按钮
    - 移动端响应式：默认隐藏，通过汉堡按钮展开（本期可简化为始终显示）
  - 验收：能看到会话列表，能新建、切换、删除

- [x] **B8** 重构 `src/App.tsx`
  - 目标：引入 Sidebar + 新布局
  - 结构变化：
    ```tsx
    function App() {
      const convHook = useConversations()
      const chatHook = useChat(convHook.currentConversation)
      return (
        <div className="app">
          <Sidebar {...convHook} />
          <div className="app-content">
            <header>...</header>
            <ChatWindow messages={chatHook.messages} />
            <ChatInput ... />
          </div>
        </div>
      )
    }
    ```
  - 验收：左侧边栏 + 右侧聊天区并排显示

- [x] **B9** 重构 `src/App.less`
  - 关键样式变化：
    - `.app`：`display: flex; flex-direction: row;`（从 column 变 row）
    - `.sidebar`：`width: 260px; border-right; overflow-y: auto; flex-shrink: 0;`
    - `.app-content`：`flex: 1; display: flex; flex-direction: column;`
    - `.sidebar-item`：hover 效果、active 高亮
    - 响应式（可选）：`@media (max-width: 768px)` 时侧边栏变为 overlay
  - 验收：布局正确，侧边栏不挤压聊天区

- [x] **B10** 冒烟测试
  - 新建 3 个会话，分别发送不同内容
  - 切换会话，确认消息互不干扰
  - 刷新页面，确认所有会话和消息都还在
  - 删除一个会话，确认列表更新
  - 双击重命名，确认标题变化
  - 在 AI 流式输出中切换会话，确认请求被中止、不串流

---

## 五、注意事项与难点提示

### Feature A 难点

| 难点 | 应对 |
| --- | --- |
| 流式渲染时 Markdown 格式不完整（如只收到 ` ```ts ` 还没收到结尾） | ReactMarkdown 能容忍不完整输入，不会崩溃，只是中间状态格式可能怪异，可接受 |
| highlight.js 主题与暗色模式冲突 | 选择 `github-dark` 主题，或根据 prefers-color-scheme 切换两个主题 |
| `components={{ code: CodeBlock }}` 的类型 | react-markdown v9+ 的 components prop 类型较严格，CodeBlock 的 props 需匹配 |

### Feature B 难点

| 难点 | 应对 |
| --- | --- |
| 频繁写 IndexedDB（每收到一个 delta 就写？） | 用 debounce：流式结束后才写一次，或每 500ms 最多写一次 |
| useChat 与 useConversations 的状态同步 | 推荐：useChat 内部维护 messages state，切换会话时从 db 加载；变更时 debounce 写回 |
| 切换会话时 abort 旧请求 | 在 `selectConversation` 里先调 `stop()`，再切换 |
| 首次打开（无任何会话）| useConversations 检测到空列表时自动创建一个默认会话 |
| 会话标题自动生成 | 第一条 user 消息发出后取前 20 字 + "..." 作为标题，后续可改为调 AI 生成 |

---

## 六、预计工作量

| Feature | 任务数 | 预计耗时 |
| --- | --- | --- |
| A · Markdown + 代码高亮 | 6 | ≈ 1.5 h |
| B · 多会话 + 持久化 | 10 | ≈ 3 h |
| **合计** | **16** | **≈ 4.5 h** |

---

## 七、进度总览

| Phase | 任务数 | 完成状态 |
| --- | --- | --- |
| A · Markdown + 代码高亮 | 6 | ✅ 已完成并提交（代码高亮 / 复制 / 表格渲染均已验证） |
| B · 多会话 + 持久化 | 10 | ✅ 已完成并提交；持久化 bug 已修复，刷新/切换不丢数据经实测通过 |
| **合计** | **16** | ✅ 全部完成 |

完成一个 Phase 就把上表对应状态改成 ✅。
