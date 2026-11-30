# DeepSeekChat

一个对接 [DeepSeek API](https://platform.deepseek.com/) 的极简聊天应用，前端使用 **React 19 + TypeScript + Vite** 构建，后端使用 **Hono + Node.js** 作为代理层，支持流式（SSE）响应，密钥安全地保留在服务端。

## 功能特性

- 与 DeepSeek 模型多轮对话，支持流式增量输出（打字机效果）
- 支持随时中断正在生成的回复（基于 `AbortController`）
- API Key 仅在服务端持有，前端不接触任何密钥
- 组件化聊天界面：消息气泡、消息列表、输入区分离
- 前后端一键启动（`concurrently`），开发环境开箱即用

## 技术栈

| 层次 | 技术 |
| --- | --- |
| 前端框架 | React 19、TypeScript |
| 构建工具 | Vite 8、`@vitejs/plugin-react` |
| 样式 | Less |
| 后端框架 | Hono 4、`@hono/node-server` |
| 运行时 | Node.js（通过 `tsx` 直接运行 TS） |
| 环境变量 | dotenv |
| 代码规范 | ESLint + typescript-eslint |

## 目录结构

```
DeepSeekChat/
├── src/                        # 前端源码（React）
│   ├── api/
│   │   └── chat.ts             # 调用后端 /api 接口的封装
│   ├── components/
│   │   ├── ChatInput.tsx       # 输入框与发送/停止按钮
│   │   ├── ChatWindow.tsx      # 消息列表容器（自动滚动到底部）
│   │   └── MessageBubble.tsx   # 单条消息气泡（区分用户/AI）
│   ├── hooks/
│   │   └── useChat.ts          # 聊天状态管理 Hook（messages/loading/error）
│   ├── types/
│   │   └── chat.ts             # 前后端共享的类型定义
│   ├── App.tsx                 # 应用入口组件
│   ├── App.less                # 应用样式
│   ├── main.tsx                # React 挂载入口
│   └── index.less              # 全局样式
│
├── server/                     # 后端源码（Hono）
│   ├── src/
│   │   ├── routes/
│   │   │   └── chat.ts         # /api/chat 路由：转发并流式返回 DeepSeek 响应
│   │   ├── services/
│   │   │   └── deepseek.ts     # DeepSeek API 客户端封装
│   │   └── index.ts            # Hono 服务入口（CORS、日志、路由挂载）
│   ├── .env                    # 本地环境变量（不提交）
│   ├── .env.example            # 环境变量模板
│   ├── package.json            # 后端依赖与脚本
│   └── tsconfig.json           # 后端 TS 配置
│
├── public/                     # 前端静态资源
├── index.html                  # Vite 入口 HTML
├── package.json                # 根依赖与一键启动脚本
├── vite.config.ts              # Vite 配置
├── tsconfig.json               # 前端 TS 项目引用配置
├── tsconfig.app.json           # 前端 src/ 的 TS 配置
├── tsconfig.node.json          # Vite 配置文件的 TS 配置
└── eslint.config.js            # ESLint 配置
```

## 快速开始

### 1. 环境要求

- **Node.js** ≥ 20（推荐使用 LTS 版本）
- **npm** ≥ 10
- 一个可用的 **DeepSeek API Key**（在 [DeepSeek 开放平台](https://platform.deepseek.com/) 申请）

### 2. 安装依赖

项目分为「根目录（前端）」和 `server/`（后端）两份依赖，都需要安装：

```bash
# 在项目根目录 DeepSeekChat/ 下执行
npm install
npm --prefix server install
```

> `--prefix server` 等价于「进入 server 目录再执行 npm install」，无需 `cd`。

### 3. 配置环境变量

复制模板文件并填入你的 API Key：

```bash
cp server/.env.example server/.env
```

然后编辑 [server/.env](server/.env)：

```env
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
PORT=3001
```

| 变量 | 是否必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `DEEPSEEK_API_KEY` | 必填 | 无 | DeepSeek 平台申请的密钥。**未配置时服务会直接退出**（见 `server/src/index.ts` 的启动校验） |
| `PORT` | 可选 | `3001` | 后端 HTTP 服务监听端口。修改后需同步调整前端 `src/api/chat.ts` 中请求的地址 |

> **注意**：`.env` 文件已在 `.gitignore` 中被忽略，**绝不要提交到仓库**。

### 4. 启动开发服务

推荐在项目根目录执行**一键启动**，会同时拉起前端 Vite 和后端 Hono：

```bash
npm run dev
```

启动成功后：

- 前端页面：<http://localhost:5173>
- 后端 API：<http://localhost:3001>
- 健康检查：<http://localhost:3001/health> （返回 `ok` 表示后端就绪）

如果你希望**分别启动**（例如只调试一端）：

```bash
npm run dev:web   # 仅启动前端（Vite）
npm run dev:api   # 仅启动后端（tsx watch，文件变动自动重启）
```

## 常用命令

在**项目根目录**执行：

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 同时启动前后端开发服务 |
| `npm run dev:web` | 仅启动前端 Vite 开发服务 |
| `npm run dev:api` | 仅启动后端 Hono 开发服务（带热重载） |
| `npm run build` | 前端类型检查 + 生产构建（输出到 `dist/`） |
| `npm run preview` | 预览前端生产构建产物 |
| `npm run lint` | 运行 ESLint 检查 |

在 `server/` 目录下（或使用 `npm --prefix server run <脚本>`）：

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 使用 `tsx watch` 启动后端（开发模式） |
| `npm run build` | 使用 `tsc` 编译到 `server/dist/` |
| `npm run start` | 运行编译后的 `dist/index.js`（生产模式） |
| `npm run typecheck` | 仅做类型检查，不产出文件 |

## 后端接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/health` | 健康检查，返回 `ok` |
| POST | `/api/chat` | 发送消息数组，返回 DeepSeek 的流式响应（SSE） |

后端已在 [server/src/index.ts](server/src/index.ts) 中配置 CORS，仅允许来自 `http://localhost:5173` 和 `http://127.0.0.1:5173` 的跨域请求。

## 项目结构说明

### 前端数据流

```
ChatInput  ──用户输入──▶  useChat Hook  ──调用──▶  api/chat.ts
                              │                        │
                              │                        ▼
                              │                  后端 /api/chat
                              │                        │
                              ▼                        ▼
                        messages 状态 ◀──流式增量──  DeepSeek API
                              │
                              ▼
                        ChatWindow ──▶ MessageBubble × N
```

- **`useChat`**：核心 Hook，管理 `messages`、`loading`、`error` 状态，暴露 `send`、`stop`、`reset` 方法；使用 `AbortController` 支持中断请求，通过 `onDelta` 回调处理流式增量。
- **`ChatWindow`**：使用 `useRef` + `useEffect` 在新消息到达时自动平滑滚动到底部。
- **`MessageBubble`**：根据消息 `role`（`user` / `assistant`）动态切换样式；AI 消息内容为空时展示闪烁光标。
- **`ChatInput`**：受控 `textarea`，支持 Enter 发送、Shift+Enter 换行；按钮在 `loading` 时切换为「停止」。

### 后端分层

- **`services/deepseek.ts`**：使用 `fetch` 调用 DeepSeek 的 `chat/completions` 接口（`stream: true`），返回原始响应体流。
- **`routes/chat.ts`**：Hono 路由，接收前端请求，调用 service，将 SSE 流透传给前端。
- **`index.ts`**：应用入口，加载 dotenv、注册 logger/cors 中间件、挂载路由，并做启动前的 API Key 校验。

## 常见问题

**Q1：启动后端时提示 `[fatal] DEEPSEEK_API_KEY is missing.`**
未配置密钥。请确认已在 `server/` 目录下创建 `.env` 文件，并填入有效的 `DEEPSEEK_API_KEY`。

**Q2：前端请求报 CORS 错误**
检查前端访问地址是否为 `http://localhost:5173` 或 `http://127.0.0.1:5173`；如果修改了 Vite 端口，需同步更新 `server/src/index.ts` 中的 CORS 白名单。

**Q3：修改后端端口后前端无法连接**
`PORT` 变更后，需要在前端 `src/api/chat.ts` 中把请求地址里的端口一并改掉。

**Q4：`npm run dev` 只启动了一端**
确认根目录已安装 `concurrently`（`npm install` 会带上），也可以退回到分别执行 `dev:web` 和 `dev:api` 的方式。

## License

仅用于学习和个人研究目的。
