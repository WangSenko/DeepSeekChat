# DeepSeek Chat 实施规划

> 本文档是给开发者手动实施用的分阶段任务清单。按顺序完成每个阶段，勾选对应复选框即可。
> 每个任务都标注了：**目标文件** / **要做的事** / **关键要点** / **验收标准**。

---

## 一、总体架构

```
浏览器 (React 19 + Vite)
   │  fetch('/api/chat', POST, SSE)
   ▼
Vite Dev Server (5173) ── proxy /api ──▶ Hono Node Server (3001)
                                              │  fetch + Bearer Key
                                              ▼
                                    https://api.deepseek.com/chat/completions
```

- **API Key 只存在于后端 `server/.env`**，前端零暴露。
- **流式**：DeepSeek 返回 SSE → 后端透传 → 前端 `ReadableStream` 增量解析 → 打字机效果。
- **可中断**：前端 `AbortController.abort()` → 后端 `req.signal` 感知 → 中止上游请求。

---

## 二、目标目录结构

```
DeepSeekChat/
├── src/                             前端
│   ├── api/chat.ts                  [新增] SSE 消费封装
│   ├── hooks/useChat.ts             [新增] 会话状态与发送/中止
│   ├── components/
│   │   ├── ChatWindow.tsx           [新增] 消息列表 + 自动滚动
│   │   ├── MessageBubble.tsx        [新增] 单条消息气泡
│   │   └── ChatInput.tsx            [新增] 输入框 + 发送/停止
│   ├── types/chat.ts                [新增] Message / Role 类型
│   ├── App.tsx                      [改造] 组合页面
│   ├── App.less                     [重写] 布局与气泡样式
│   ├── index.less                   [保留]
│   └── main.tsx                     [修 bug] import 路径
├── server/                          [新增] 后端
│   ├── src/
│   │   ├── index.ts                 Hono 入口，监听 3001
│   │   ├── routes/chat.ts           POST /api/chat，透传 SSE
│   │   └── services/deepseek.ts     调用 DeepSeek，返回 ReadableStream
│   ├── .env.example                 DEEPSEEK_API_KEY=, PORT=3001
│   ├── .env                         本地真实 Key（不入库）
│   ├── tsconfig.json
│   └── package.json
├── package.json                     [改造] 加 concurrently 与 dev 脚本
├── vite.config.ts                   [改造] 加 server.proxy
├── .gitignore                       [追加] server/.env
└── IMPLEMENTATION_PLAN.md           本文档
```

---

## 三、技术选型与依赖清单

### 后端 (`server/package.json`)
| 依赖 | 类型 | 用途 |
| --- | --- | --- |
| `hono` | prod | Web 框架，原生 SSE 支持 |
| `@hono/node-server` | prod | Node 适配器 |
| `dotenv` | prod | 读取 `.env` |
| `tsx` | dev | 直接跑 TS，支持 watch |
| `typescript` | dev | 类型检查 |
| `@types/node` | dev | Node 类型 |

### 前端
本期**不新增任何 npm 依赖**，全部用 React 19 + 原生 `fetch` + `ReadableStream` 实现。

### 根目录 (`package.json`)
| 依赖 | 类型 | 用途 |
| --- | --- | --- |
| `concurrently` | dev | 一条命令同时起前后端 |

---

## 四、分阶段任务清单

### Phase 0 · 前置修复（5 分钟）

- [ ] **T0.1** 修复 `src/main.tsx` 的 import bug
  - 目标文件：`src/main.tsx`
  - 现状：第 3 行 `import './index.css'`，但实际文件是 `index.less`
  - 改为：`import './index.less'`
  - 验收：`npm run dev` 不再报 "Failed to resolve import './index.css'"

- [ ] **T0.2** 修复 `src/App.tsx` 的 import bug
  - 目标文件：`src/App.tsx`
  - 现状：第 2 行 `import './App.css'`，但实际文件是 `App.less`
  - 改为：`import './App.less'`

- [ ] **T0.3** 追加 `.gitignore`
  - 目标文件：`.gitignore`
  - 追加内容：
    ```
    # DeepSeek Chat
    server/.env
    .env
    .env.local
    ```
  - 说明：`node_modules` 和 `dist` 已经存在且无前置斜杠，会自动匹配 `server/` 下的同名目录，无需重复添加。

---

### Phase 1 · 后端骨架（30 分钟）

- [ ] **T1.1** 初始化后端目录
  - 新建目录：`server/`
  - 新建文件：`server/package.json`
    ```json
    {
      "name": "deepseek-chat-server",
      "private": true,
      "type": "module",
      "scripts": {
        "dev": "tsx watch src/index.ts",
        "build": "tsc",
        "start": "node dist/index.js",
        "typecheck": "tsc --noEmit"
      }
    }
    ```
  - 在 `server/` 下执行：
    ```bash
    npm i hono @hono/node-server dotenv
    npm i -D tsx typescript @types/node
    ```

- [ ] **T1.2** 新建 `server/tsconfig.json`
  - 关键要点：ESM + Node16+ 解析，输出到 `dist`
    ```json
    {
      "compilerOptions": {
        "target": "ES2022",
        "module": "ESNext",
        "moduleResolution": "Bundler",
        "strict": true,
        "esModuleInterop": true,
        "skipLibCheck": true,
        "resolveJsonModule": true,
        "outDir": "dist",
        "rootDir": "src",
        "types": ["node"]
      },
      "include": ["src"]
    }
    ```

- [ ] **T1.3** 新建 `server/.env.example`
  - 内容：
    ```
    DEEPSEEK_API_KEY=sk-your-key-here
    PORT=3001
    ```
  - 复制一份为 `server/.env`，填入真实 Key（此文件不入库）

- [ ] **T1.4** 新建 `server/src/services/deepseek.ts`
  - 目标：封装对 DeepSeek 官方接口的调用，返回上游 `ReadableStream`
  - 关键要点：
    - 常量 `BASE_URL = 'https://api.deepseek.com'`、`MODEL = 'deepseek-chat'`
    - 导出函数 `chatCompletionStream(messages, signal): Promise<ReadableStream<Uint8Array>>`
    - 用原生 `fetch` POST `/chat/completions`
      - Headers：`Authorization: Bearer ${KEY}`、`Content-Type: application/json`、`Accept: text/event-stream`
      - Body：`{ model, messages, stream: true }`
      - 透传 `signal`（用于中止）
    - 非 2xx：`throw new Error(\`DeepSeek ${res.status}: ${await res.text()}\`)`
    - 返回 `res.body!`（不解析，交给路由层透传）
  - 验收：`npm --prefix server run typecheck` 通过

- [ ] **T1.5** 新建 `server/src/routes/chat.ts`
  - 目标：定义 `POST /api/chat` 路由，透传上游 SSE
  - 关键要点：
    - 用 `Hono` 子路由 `new Hono()`
    - 请求体校验：
      - `messages` 必须是非空数组
      - 每项 `{ role: 'system'|'user'|'assistant', content: string }`
      - 不合法直接返回 `c.json({ error: '...' }, 400)`
    - 客户端断开联动：把 `c.req.raw.signal` 传给 `chatCompletionStream`
    - 响应：
      ```ts
      return c.body(upstream, 200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
      ```
    - `try/catch` 捕获上游错误：
      - 若 `err.name === 'AbortError'` → 直接返回 204，不写 body
      - 其他错误 → 返回一条 SSE 错误帧 + 502：
        ```
        event: error
        data: {"message":"..."}
        ```
  - 验收：typecheck 通过

- [ ] **T1.6** 新建 `server/src/index.ts`
  - 目标：Hono 应用入口
  - 关键要点：
    - 顶部 `import 'dotenv/config'`
    - 启动前断言：`if (!process.env.DEEPSEEK_API_KEY) throw new Error('DEEPSEEK_API_KEY is required')`
    - `const app = new Hono()`
    - `app.use('*', cors({ origin: 'http://localhost:5173' }))`（走 Vite proxy 时其实同源，此为兜底）
    - `app.use('*', logger())`（`hono/logger`，方便观察请求）
    - `app.route('/api', chatRoute)`（其中 chatRoute 内部再 `.post('/chat', ...)`）
    - `app.get('/health', c => c.text('ok'))`
    - `serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3001) }, info => console.log(\`API on :\${info.port}\`))`
  - 验收：
    ```bash
    npm --prefix server run dev
    curl http://localhost:3001/health    # 应输出 ok
    ```

- [ ] **T1.7** 手工验证后端 → DeepSeek 链路
  - 命令：
    ```bash
    curl -N -X POST http://localhost:3001/api/chat \
      -H 'Content-Type: application/json' \
      -d '{"messages":[{"role":"user","content":"你好"}]}'
    ```
  - 验收：终端持续输出 `data: {...}` 帧，最后以 `data: [DONE]` 结束

---

### Phase 2 · 前后端联调配置（10 分钟）

- [ ] **T2.1** 修改 `vite.config.ts`
  - 在 `defineConfig({...})` 里追加：
    ```ts
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true,
        },
      },
    },
    ```

- [ ] **T2.2** 修改根 `package.json`
  - 安装：`npm i -D concurrently`
  - 脚本改为：
    ```json
    {
      "scripts": {
        "dev": "concurrently -n web,api -c cyan,magenta \"vite\" \"npm --prefix server run dev\"",
        "dev:web": "vite",
        "dev:api": "npm --prefix server run dev",
        "build": "tsc -b && vite build",
        "lint": "eslint .",
        "preview": "vite preview"
      }
    }
    ```
  - 验收：根目录 `npm run dev` 能同时看到 `[web]` 与 `[api]` 两个前缀的日志

---

### Phase 3 · 前端类型与数据层（30 分钟）

- [ ] **T3.1** 新建 `src/types/chat.ts`
  - 内容：
    ```ts
    export type Role = 'system' | 'user' | 'assistant'

    export interface Message {
      id: string          // 前端生成，仅用于 React key
      role: Role
      content: string
    }

    export interface ChatRequestPayload {
      messages: Array<Pick<Message, 'role' | 'content'>>
    }
    ```
  - 注意：`tsconfig.app.json` 里开启了 `verbatimModuleSyntax: true`，导入类型时必须用 `import type { Message } from '...'`

- [ ] **T3.2** 新建 `src/api/chat.ts`
  - 目标：封装 `sendChat(messages, { signal, onDelta, onDone, onError })`
  - 关键要点：
    - `fetch('/api/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({messages}), signal })`
    - `if (!res.ok || !res.body) throw new Error(\`HTTP \${res.status}\`)`
    - `const reader = res.body.getReader()`、`const decoder = new TextDecoder('utf-8')`
    - 循环读取，维护 `buffer` 字符串：
      ```
      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split('\n\n')
      buffer = frames.pop() ?? ''      // 最后一段可能不完整，留到下次
      for (const frame of frames) { ...解析... }
      ```
    - 每帧内按行处理：
      - 忽略空行与以 `:` 开头的注释行
      - 只取 `data: ` 开头的行的 payload
      - 若 payload === `[DONE]` → 结束循环
      - 否则 `JSON.parse(payload)`，取 `choices?.[0]?.delta?.content`，非空则 `onDelta(text)`
      - 兼容后端自定义的 `event: error` 帧：若解析出 `{ error: { message } }` 结构 → `onError(msg)` 并 return
    - `finally` 里 `reader.releaseLock()`，调用 `onDone?.()`
    - `signal.aborted` 引发的错误要吞掉（不当作真错误）
  - 验收：typecheck 通过；能在浏览器 console 手动 import 试跑

---

### Phase 4 · 前端状态与 UI（60 分钟）

- [ ] **T4.1** 新建 `src/hooks/useChat.ts`
  - 目标：管理会话状态，暴露 `send / stop / reset`
  - 关键要点：
    - State：
      ```ts
      const [messages, setMessages] = useState<Message[]>([])
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState<string | null>(null)
      const abortRef = useRef<AbortController | null>(null)
      ```
    - `send(text: string)`：
      - `text.trim()` 为空或 `loading` 中 → 直接 return
      - 生成 `userMsg` 与占位 `assistantMsg`（`content: ''`），一次性 `setMessages([...prev, userMsg, assistantMsg])`
      - `const ctrl = new AbortController(); abortRef.current = ctrl`
      - `setLoading(true); setError(null)`
      - 调用 `sendChat(historyForRequest, { signal: ctrl.signal, onDelta })`
        - `historyForRequest`：**不含刚 push 的空 assistant**，只发 user/assistant 已完成的轮次
        - `onDelta(t)`：`setMessages(prev => prev.map(m => m.id === assistantMsg.id ? { ...m, content: m.content + t } : m))`
      - `catch`：非 abort 的错误 `setError(err.message)`
      - `finally`：`setLoading(false); abortRef.current = null`
    - `stop()`：`abortRef.current?.abort()`
    - `reset()`：`stop()` 后 `setMessages([]); setError(null)`
    - 返回 `{ messages, loading, error, send, stop, reset }`

- [ ] **T4.2** 新建 `src/components/MessageBubble.tsx`
  - Props：`{ message: Message }`
  - 关键要点：
    - 外层 `div.bubble.\${role}` 便于样式区分
    - 内容用 `<div className="content">{message.content}</div>`
    - assistant 且 `content === ''` 时显示一个闪烁的光标占位（`<span className="typing-dot"/>`）
    - 样式靠 CSS `white-space: pre-wrap; word-break: break-word;` 保留换行

- [ ] **T4.3** 新建 `src/components/ChatWindow.tsx`
  - Props：`{ messages: Message[] }`
  - 关键要点：
    - 容器 `div.chat-window` + `ref`
    - `useEffect(() => { el.scrollTop = el.scrollHeight }, [messages])`
    - 空列表时展示欢迎语（"发送一条消息开始对话"）
    - `messages.map(m => <MessageBubble key={m.id} message={m} />)`

- [ ] **T4.4** 新建 `src/components/ChatInput.tsx`
  - Props：`{ loading: boolean; onSend(text): void; onStop(): void }`
  - 关键要点：
    - 内部 `useState<string>('')` 管理输入
    - `<textarea>` 高度自适应（可选：`rows={Math.min(6, value.split('\n').length)}`）
    - 键盘：`Enter` 发送、`Shift+Enter` 换行；`onKeyDown` 中拦截 Enter
    - 按钮：
      - `loading` 为 true → 显示"停止"，点击调 `onStop`
      - 否则 → 显示"发送"，`disabled = !value.trim()`，点击后 `onSend(value); setValue('')`

- [ ] **T4.5** 重写 `src/App.tsx`
  - 结构：
    ```tsx
    function App() {
      const { messages, loading, error, send, stop, reset } = useChat()
      return (
        <div className="app">
          <header className="app-header">
            <h1>DeepSeek Chat</h1>
            <button onClick={reset} disabled={loading && messages.length === 0}>
              新对话
            </button>
          </header>
          <main className="app-main">
            <ChatWindow messages={messages} />
            {error && <div className="error-banner">{error}</div>}
            <ChatInput loading={loading} onSend={send} onStop={stop} />
          </main>
        </div>
      )
    }
    ```
  - 记得 `import './App.less'`

- [ ] **T4.6** 重写 `src/App.less`
  - 当前文件是 Vite 模板遗留（`.counter` / `.hero` 等），**整个替换**为聊天布局样式
  - 至少覆盖：
    - `.app` 全屏 flex column
    - `.app-header` 顶栏（标题 + 新对话按钮，`border-bottom`）
    - `.app-main` flex:1，内部 column
    - `.chat-window` `flex:1; overflow-y:auto; padding:16px;`
    - `.bubble` 通用气泡（`max-width: 70%; padding:10px 14px; border-radius:12px;`）
    - `.bubble.user` 右对齐、 accent 底色
    - `.bubble.assistant` 左对齐、灰底
    - `.typing-dot` 闪烁动画（`@keyframes blink`）
    - `.error-banner` 红底白字
    - `.chat-input` 底部固定，textarea + button 横向布局
  - 提示：`src/index.less` 里可能已经定义了 CSS 变量（`--accent` 等），可直接复用

---

### Phase 5 · 冒烟测试（15 分钟）

按顺序执行，任何一步失败先停下来 debug：

- [ ] **T5.1** `npm run dev` 启动，浏览器打开 http://localhost:5173
- [ ] **T5.2** 发送"你好，请自我介绍"
  - 期望：user 气泡立即出现 → assistant 气泡从空 → 逐字增长 → 结束
- [ ] **T5.3** 发送"写一篇 500 字的短文"，在流式过程中点【停止】
  - 期望：前端立刻停止追加，后端日志出现 abort，无异常堆栈
- [ ] **T5.4** 手动把 `server/.env` 里的 Key 改成无效值，重启后端，再次发送
  - 期望：页面顶部出现红色 error banner，不白屏、不卡死
- [ ] **T5.5** 多轮对话（连续发 3 条）
  - 期望：assistant 回复能引用前面的上下文（说明历史消息正确带上）
- [ ] **T5.6** 点【新对话】
  - 期望：消息列表清空，可开始新会话

---

## 五、常见坑位与提示

1. **`verbatimModuleSyntax: true`**
   前端 `tsconfig.app.json` 开了这个选项，**导入类型必须用 `import type`**：
   ```ts
   import type { Message } from '../types/chat'
   import { sendChat } from '../api/chat'
   ```

2. **`erasableSyntaxOnly: true`**
   前端不允许 enum / namespace / 参数属性等需要运行时代码的 TS 语法，只用类型即可。

3. **React 19 + StrictMode**
   `main.tsx` 里有 `<StrictMode>`，dev 下 effect 会跑两次。SSE 请求写在事件回调里而不是 effect 里，不会受影响。

4. **SSE 拼包**
   一个 chunk 不一定包含完整帧，一定要用 buffer 累积到 `\n\n` 再切分，最后一帧留给下一轮。

5. **中止语义**
   `AbortError` 是**正常路径**，不要显示为错误。判断方式：
   ```ts
   if ((err as Error).name === 'AbortError') return
   ```

6. **Vite proxy 只在 dev 生效**
   生产构建后 `dist/` 是静态资源，需要单独部署后端并让前端请求指向后端域名。本期只跑 dev，不涉及。

7. **DeepSeek 模型选择**
   - `deepseek-chat`：通用对话（本期使用）
   - `deepseek-reasoner`：推理模型，返回结构多了 `reasoning_content` 字段，本期不接入

---

## 六、下一期扩展方向（不在本期范围）

- [x] Markdown + 代码高亮渲染（`react-markdown` + `rehype-highlight`）——已完成，见 IMPLEMENTATION_PLAN_V2.md「Feature A」
- [x] 多会话管理（左侧边栏 + IndexedDB 持久化）——已完成并提交，持久化 bug 已修复，见 IMPLEMENTATION_PLAN_V2.md「Feature B」
- [x] System Prompt 配置面板——第三期已完成（创建时弹窗选角色、右上角 chip 只读展示、空状态引导），见 IMPLEMENTATION_PLAN_V3.md
- [x] 模型 / 温度 / max_tokens 参数化——第四期已完成（含 reasoner 思考过程展示），见 IMPLEMENTATION_PLAN_V4.md「Feature C」（手动冒烟 M1–M11 已明确延后）
- [x] 消息级操作：复制、重新生成、编辑重发——第四期已完成，见 IMPLEMENTATION_PLAN_V4.md「Feature A」
- [ ] 生产部署方案（Docker / Vercel Serverless / 云服务器）
- [x] 单元测试（Vitest + Testing Library）——已落地，见「八、单元测试」
- [ ] E2E 测试（Playwright）
- [x] **输入草稿保留**——第四期已完成，且从“可配置开关”改为“会话级始终保留”（无全局开关），见 IMPLEMENTATION_PLAN_V4.md「Feature B」与关键设计决策 5
  - 背景：第二期修复 `set-state-in-effect` 时，`useChat` 的会话切换重置改为 **key 重挂载** 方案（见 `App.tsx` 的 `ChatPanel`），副作用是切换会话会重置输入框，未发送的草稿丢失
  - 实现：草稿按会话 `id` 缓存于 `deepseek-chat-drafts`（localStorage）；`ChatInput` 草稿受控化（外部初始值 + onChange 上报）；发送成功 / 清空会话时清除对应草稿
  - 验收：任意会话输入未发送文字 → 切到 B → 切回 A，草稿仍在；刷新页面草稿不丢（已手动冒烟 D1–D7 通过）

---

## 七、进度总览

| Phase | 任务数 | 预计耗时 | 完成状态 |
| --- | --- | --- | --- |
| 0 · 前置修复 | 3 | 5 min | ✅ |
| 1 · 后端骨架 | 7 | 30 min | ✅ |
| 2 · 联调配置 | 2 | 10 min | ✅ |
| 3 · 前端数据层 | 2 | 30 min | ✅ |
| 4 · 前端 UI | 6 | 60 min | ✅ |
| 5 · 冒烟测试 | 6 | 15 min | ✅ |
| **合计** | **26** | **≈ 2.5 h** | **全部完成** |

完成一个 Phase 就把上表对应状态改成 ✅，便于回溯进度。

---

## 八、单元测试（已落地）

> 2026-12 补充：为前端接入 Vitest 单元测试体系，仅覆盖前端（`src/`）。

### 技术栈

| 库 | 用途 |
| --- | --- |
| `vitest` | 测试运行器（复用 Vite 管线） |
| `jsdom` | 浏览器环境模拟 |
| `@testing-library/react` | 组件/Hook 渲染与查询（`render`/`renderHook`/`act`/`waitFor`） |
| `@testing-library/user-event` | 模拟用户交互 |
| `@testing-library/jest-dom` | DOM 断言扩展（`toBeInTheDocument` 等） |
| `fake-indexeddb` | 在 Node 中模拟 IndexedDB |
| `@vitest/coverage-v8` | 覆盖率报告 |

### 配置与约定

- 独立配置文件 `vitest.config.ts`（`environment: jsdom` + `setupFiles`），与生产 `vite.config.ts` 隔离，测试环境不引入 react-compiler。
- 全局 setup：`src/test/setup.ts`（引入 jest-dom、每例后 `cleanup()`）。
- 测试文件与源码同目录，命名 `*.test.ts(x)`；已在 `tsconfig.app.json` 的 `exclude` 中排除，`npm run build` 不会编译测试文件。
- IndexedDB 相关测试用 `import 'fake-indexeddb/auto'`，并在 `beforeEach` 清库保证用例独立。

### npm 脚本

| 命令 | 作用 |
| --- | --- |
| `npm run test` | 单次运行全部测试（`vitest run`） |
| `npm run test:watch` | 监听模式 |
| `npm run test:coverage` | 生成覆盖率报告 |

### 覆盖范围（6 文件 / 43 用例）

| 测试文件 | 覆盖点 |
| --- | --- |
| `src/api/chat.test.ts` | `parseFrame` SSE 帧解析（内容累积、`[DONE]`、error 事件、非法 JSON、空 delta、注释行） |
| `src/db/db.test.ts` | IndexedDB CRUD、按 `updatedAt` 倒序、缺失 id 处理 |
| `src/components/SidebarItem.test.tsx` | 渲染、点击选中、删除阻止冒泡、双击重命名、Esc 取消 |
| `src/components/Sidebar.test.tsx` | 列表渲染、新建按钮、active 高亮、空列表 |
| `src/hooks/useConversations.test.ts` | 首次加载空列表不自动创建、增删改查、删除末位后列表空且 currentId 置空、选中切换 |
| `src/hooks/useChat.test.ts` | 惰性初始化、send 与 onDelta 累积、历史构造、空/loading 拦截、自动标题、onError、stop 中止、reset |

> **附带修复**：单测发现并修复了 `useConversations.removeConversation` 在 `setConversations` 更新函数内调用 `setCurrentId` 导致的执行顺序 bug（删除最后一个会话后 `currentId` 会变成 `null`，界面失去选中）。

### 后续可扩展

- 服务端（Hono 路由 / deepseek service）单测（需单独配置 + mock fetch）
- E2E（Playwright）覆盖完整用户流程
- CI 中接入 `npm run lint && npm run test && npm run build`
